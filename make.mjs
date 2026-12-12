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
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { durationOf, speak, ttsEngine } from './tts.mjs'
import { MUSIC, VOICES, VOICE_NAMES } from './validate.mjs'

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

// 캐릭터 목소리: 배역의 voice(Chirp 3 HD 이름 끝부분) → 없으면 나이·이름으로 고른다. 나레이터(Puck)와 겹치지 않게
const BIX_VOICE = 'Achird'
function voiceFor(id, who, narrator) {
  const lang = (narrator ?? 'en-US-Chirp3-HD-Puck').slice(0, 5)
  let name = who?.voice
  if (!VOICE_NAMES.includes(name)) {
    if (id === 'bix') name = BIX_VOICE
    else {
      const pool = who?.age === 'elder' ? [...VOICES.oldman, ...VOICES.oldwoman] : who?.age === 'adult' ? [...VOICES.man, ...VOICES.woman] : [...VOICES.boy, ...VOICES.girl]
      const h = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)
      const pick = pool.filter((v) => v !== BIX_VOICE)
      name = pick[h % pick.length]
    }
  }
  return `${lang}-Chirp3-HD-${name}`
}

// 나레이션을 따옴표 기준으로 나눈다: 따옴표 안은 말하는 캐릭터, 밖은 나레이터
export function splitQuotes(text) {
  const parts = []
  const re = /["\u201c]([^"\u201d]+)["\u201d]/g
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), quote: false })
    parts.push({ text: m[0], quote: true })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), quote: false })
  return parts.filter((p) => /[A-Za-z0-9가-힣]/.test(p.text)).map((p) => ({ ...p, text: p.text.trim() }))
}

// 컷의 말하는 캐릭터: speaker 가 있으면 그 배우, 없으면 talk:true 인 첫 배우
function speakerOf(shot) {
  if (shot.speaker && shot.actors?.some((a) => a.id === shot.speaker)) return shot.speaker
  return shot.actors?.find((a) => a.talk)?.id ?? null
}

// 한 컷의 음성: 따옴표가 있고 말하는 캐릭터가 있으면 조각마다 다른 목소리로 만들어 이어 붙인다
async function shotVoice(shot, story, ttsDir) {
  const narrator = story.voice?.google
  const rate = story.voice?.rate ?? 1
  const who = speakerOf(shot)
  const parts = who && story.voices !== false ? splitQuotes(shot.say) : []
  if (!parts.some((p) => p.quote) || parts.length === 0) {
    const r = await speak(shot.say, { voice: narrator, rate, dir: ttsDir })
    return { ...r, chunks: timeChunks(shot.say, r.seconds) }
  }
  const voice = voiceFor(who, story.cast?.[who], narrator)
  const pieces = []
  for (const p of parts) {
    const text = p.text.replace(/["\u201c\u201d]/g, '')
    let r
    try {
      r = await speak(text, { voice: p.quote ? voice : narrator, rate, dir: ttsDir })
    } catch (e) {
      // 캐릭터 목소리가 실패하면 나레이터 목소리로라도 만든다(영상이 멈추지 않게)
      if (!p.quote) throw e
      console.log(`  경고: ${voice} 목소리 실패, 나레이터로 대신: ${e.message.slice(0, 120)}`)
      r = await speak(text, { voice: narrator, rate, dir: ttsDir })
    }
    pieces.push({ ...p, ...r })
  }
  const PAUSE = 0.08
  const id = createHash('sha1').update(pieces.map((p) => p.file).join('|')).digest('hex').slice(0, 16)
  const file = `mix-${id}.wav`
  const out = join(ttsDir, file)
  if (!existsSync(out)) {
    // 모두 24kHz 모노로 맞춰 사이에 짧은 쉼을 두고 잇는다
    const inputs = pieces.flatMap((p) => ['-i', join(ttsDir, p.file)])
    const f = pieces.map((_, i) => `[${i}:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=${PAUSE}[a${i}]`).join(';')
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${f};${pieces.map((_, i) => `[a${i}]`).join('')}concat=n=${pieces.length}:v=0:a=1[o]`, '-map', '[o]', '-c:a', 'pcm_s16le', out])
  }
  const chunks = []
  const talkSpans = []
  let at = 0
  for (const p of pieces) {
    for (const c of timeChunks(p.text, p.seconds)) chunks.push({ ...c, start: c.start + at, end: c.end + at })
    if (p.quote) talkSpans.push([at, at + p.seconds])
    at += p.seconds + PAUSE
  }
  return { file, seconds: durationOf(out), chunks, speaker: who, talkSpans }
}

// 이야기 → 시간표(음성 길이에 맞춘 컷 시작·길이, 자막 덩어리)
export async function buildTimeline(story, log = console.log) {
  const ttsDir = resolve(ROOT, 'public', 'tts')
  log(`TTS 엔진: ${ttsEngine()}`)
  let at = 0
  const shots = []
  for (const shot of story.shots) {
    const { file, seconds, chunks, speaker, talkSpans } = await shotVoice(shot, story, ttsDir)
    chunks[chunks.length - 1].end = seconds + GAP // 마지막 덩어리는 다음 컷 직전까지 남긴다
    shots.push({ ...shot, start: at, dur: seconds + GAP, audio: `tts/${file}`, chunks, ...(speaker ? { speaker, talkSpans } : {}) })
    at += seconds + GAP
  }
  // 시그니처: 사라지는(vanish) 첫 컷에 자정 종소리. 대본이 효과음을 따로 정했으면 그대로 둔다
  const firstVanish = shots.find((sh) => (sh.actors ?? []).some((a) => a.pose === 'vanish'))
  if (firstVanish && !firstVanish.sfx) firstVanish.sfx = 'midnight'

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
  return { ...story, look: story.look ?? process.env.LOOK ?? 'plastic', fps: FPS, total: at + 0.6, shots, music: music.filter((m) => m.mood !== 'none') }
}

// 번들은 한 번만 만든다. 번들을 만들 때 public/ 이 복사되므로, 그 뒤에 생긴 음성 파일(다음 편의 TTS)은
// 렌더 전에 번들 안 public/ 에 따로 넣어 준다. 안 그러면 두 번째 편부터 404 로 렌더가 멈춘다(2026-12-07 사고)
let bundled = null
async function serveUrl(timeline) {
  bundled ??= await bundle({ entryPoint: resolve(ROOT, 'src/index.ts'), publicDir: resolve(ROOT, 'public') })
  for (const sh of timeline?.shots ?? []) {
    if (!sh.audio) continue
    const dst = join(bundled, 'public', sh.audio)
    if (!existsSync(dst)) {
      mkdirSync(dirname(dst), { recursive: true })
      copyFileSync(resolve(ROOT, 'public', sh.audio), dst)
    }
  }
  return bundled
}

const browserExecutable = () => process.env.CHROME || null // 일반 크롬은 프레임이 깨져 깜빡였다. headless 셸만 쓴다
const chromiumOptions = () => ({ gl: process.env.GL ?? 'swangle' }) // GPU 없는 서버: 소프트웨어 WebGL

// 시간표 → mp4. 끝나면 음량을 쇼츠·유튜브 기준(약 -14 LUFS)으로 맞춘다
export async function renderTimeline(timeline, { long = false, output, log = console.log }) {
  const url = await serveUrl(timeline)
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
  const url = await serveUrl(timeline)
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
