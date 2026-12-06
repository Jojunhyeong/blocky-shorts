// 이야기 JSON → (TTS) → 컷 시간표 → mp4
//   node make.mjs stories/ep01-block-dog.json                쇼츠 9:16 → out/ep01-block-dog.mp4
//   node make.mjs stories/ep01-block-dog.json --long         롱폼 16:9 → out/ep01-block-dog-long.mp4
//   node make.mjs stories/x.json --out out/today-short.mp4   출력 파일 이름 지정
//   node make.mjs stories/x.json --stills 1,5,9              각 컷의 한 프레임만 png 로(빠른 확인)
// 환경변수: TTS·GOOGLE_TTS_API_KEY(tts.mjs 참고), CHROME(headless 셸 경로, 비우면 자동 다운로드),
//           GL(기본 swangle), CONCURRENCY(기본 2), FRAMES(예: 0-149, 일부만 렌더)
import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { speak, ttsEngine } from './tts.mjs'
import { MUSIC } from './validate.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const FPS = 30
const GAP = 0.25 // 컷 사이 숨 고르는 시간(초)

// 나레이션을 화면 자막 덩어리로. 한국어: 두세 어절·8자 안팎 / 영어: 2~3단어·14자 안팎
export function chunkWords(text) {
  const words = text.split(/\s+/).filter(Boolean)
  const korean = /[가-힣]/.test(text)
  const maxChars = korean ? 8 : 14
  const out = []
  let cur = []
  const len = (ws) => ws.join('').length
  for (const w of words) {
    if (cur.length && (len(cur) + w.length > maxChars || cur.length >= 3)) {
      out.push(cur.join(' '))
      cur = []
    }
    cur.push(w)
  }
  if (cur.length) out.push(cur.join(' '))
  return out
}

// 덩어리마다 글자 수에 비례해 말하는 시간을 나눠 준다
function timeChunks(text, seconds) {
  const parts = chunkWords(text)
  const weights = parts.map((p) => p.replace(/\s/g, '').length + 1)
  const total = weights.reduce((a, b) => a + b, 0)
  const begin = 0.05
  const span = Math.max(0.3, seconds - 0.12) - begin
  let at = begin
  return parts.map((p, i) => {
    const d = (span * weights[i]) / total
    const c = { text: p, start: at, end: at + d }
    at += d
    return c
  })
}

// 이야기 → 시간표(음성 길이에 맞춘 컷 시작·길이, 자막 덩어리)
export async function buildTimeline(story, log = console.log) {
  const ttsDir = resolve(ROOT, 'public', 'tts')
  log(`TTS 엔진: ${ttsEngine()}`)
  let at = 0
  const shots = []
  for (const shot of story.shots) {
    const { file, seconds } = await speak(shot.say, { voice: story.voice?.google, rate: story.voice?.rate ?? 1, dir: ttsDir })
    const chunks = timeChunks(shot.say, seconds)
    chunks[chunks.length - 1].end = seconds + GAP // 마지막 덩어리는 다음 컷 직전까지 남긴다
    shots.push({ ...shot, start: at, dur: seconds + GAP, audio: `tts/${file}`, chunks })
    at += seconds + GAP
  }
  // 배경음악 구간: 컷의 music 이 바뀔 때까지 이어진다(처음 값이 없으면 story.music, 그것도 없으면 happy)
  const music = []
  let cur = MUSIC.includes(story.music) || story.music === 'none' ? story.music : 'happy'
  shots.forEach((sh, i) => {
    if (sh.music && (MUSIC.includes(sh.music) || sh.music === 'none')) cur = sh.music
    const last = music[music.length - 1]
    if (last && last.mood === cur) last.end = sh.start + sh.dur
    else music.push({ mood: cur, start: sh.start, end: sh.start + sh.dur })
    if (i === shots.length - 1) music[music.length - 1].end = at + 0.6
  })
  return { ...story, fps: FPS, total: at + 0.6, shots, music: music.filter((m) => m.mood !== 'none') }
}

let bundled = null
async function serveUrl() {
  bundled ??= await bundle({ entryPoint: resolve(ROOT, 'src/index.ts'), publicDir: resolve(ROOT, 'public') })
  return bundled
}

const browserExecutable = () => process.env.CHROME || null // 일반 크롬은 프레임이 깨져 깜빡였다. headless 셸만 쓴다
const chromiumOptions = () => ({ gl: process.env.GL ?? 'swangle' }) // GPU 없는 서버: 소프트웨어 WebGL

// 시간표 → mp4. 끝나면 음량을 쇼츠·유튜브 기준(약 -14 LUFS)으로 맞춘다
export async function renderTimeline(timeline, { long = false, output, log = console.log }) {
  const url = await serveUrl()
  const inputProps = { timeline }
  const id = long ? 'StoryLong' : 'Story'
  const composition = await selectComposition({ serveUrl: url, id, inputProps, browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions() })
  mkdirSync(dirname(output), { recursive: true })
  const started = Date.now()
  let last = -1
  await renderMedia({
    composition, serveUrl: url, codec: 'h264', outputLocation: output, inputProps,
    browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions(),
    concurrency: Number(process.env.CONCURRENCY ?? 2),
    ...(process.env.FRAMES ? { frameRange: process.env.FRAMES.split('-').map(Number) } : {}),
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10)
      if (p !== last) { last = p; log(`  ${id} ${p * 10}%`) }
    },
  })
  const tmp = output.replace(/\.mp4$/, '.loud.mp4')
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', output, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', tmp])
  renameSync(tmp, output)
  log(`${output} (${((Date.now() - started) / 1000).toFixed(0)}초)`)
  return output
}

export async function renderStills(timeline, { long = false, shots, prefix }) {
  const url = await serveUrl()
  const inputProps = { timeline }
  const composition = await selectComposition({ serveUrl: url, id: long ? 'StoryLong' : 'Story', inputProps, browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions() })
  const outs = []
  for (const n of shots) {
    const sh = timeline.shots[n - 1]
    const output = `${prefix}-shot${n}.png`
    mkdirSync(dirname(output), { recursive: true })
    await renderStill({ composition, serveUrl: url, output, frame: Math.round((sh.start + sh.dur * Number(process.env.STILL_AT ?? 0.6)) * FPS), inputProps, browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions() })
    outs.push(output)
  }
  return outs
}

// 명령줄로 직접 부를 때
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null)
  const storyPath = args.find((a, i) => !a.startsWith('--') && !['--out', '--stills'].includes(args[i - 1]))
  if (!storyPath) {
    console.log('쓰는 법: node make.mjs <이야기.json> [--long] [--out 파일.mp4] [--stills 1,5,9]')
    process.exit(1)
  }
  const long = args.includes('--long')
  const name = basename(storyPath, '.json') + (long ? '-long' : '')
  const story = JSON.parse(readFileSync(storyPath, 'utf8'))
  const timeline = await buildTimeline(story)
  mkdirSync('out', { recursive: true })
  writeFileSync(`out/${name}.timeline.json`, JSON.stringify(timeline, null, 2))
  console.log(`총 ${timeline.total.toFixed(1)}초, 컷 ${timeline.shots.length}개`)
  const stills = opt('--stills')
  if (stills) {
    for (const f of await renderStills(timeline, { long, shots: stills.split(',').map(Number), prefix: `out/${name}` })) console.log(f)
  } else {
    await renderTimeline(timeline, { long, output: opt('--out') ?? `out/${name}.mp4` })
  }
}
