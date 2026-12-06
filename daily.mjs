// 하루치 전체: 이야기 쓰기 → 음성 → 롱폼·쇼츠 렌더 → 썸네일 → 업로드(롱폼 먼저, 쇼츠 설명에 롱폼 링크)
//   node daily.mjs                       오늘(한국 시간) 이야기로 전부
//   node daily.mjs --date 2026-12-07     날짜 지정
//   node daily.mjs --no-long             쇼츠만
//   node daily.mjs --no-upload           렌더까지만(결과는 out/ 에)
//   node daily.mjs --one-short           쇼츠 1편만(기본은 2편: 롱폼 압축판 + 독립된 이야기)
//   node daily.mjs --reuse               stories/<날짜>/ 가 이미 있으면 다시 쓰지 않고 그걸로 렌더·업로드
// 공개 시각(UTC, 환경변수): LONG_PUBLISH_UTC(기본 22:00 = 미국 동부 오후 5시), SHORT_PUBLISH_UTC(기본 23:00 = 오후 6시),
//                         SHORT2_PUBLISH_UTC(기본 17:00 = 낮 12시)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generate, generateExtraShort, todayKST } from './generate.mjs'
import { buildTimeline, renderStills, renderTimeline } from './make.mjs'
import { setThumbnail, uploadVideo } from './upload.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const date = args.includes('--date') ? args[args.indexOf('--date') + 1] : todayKST()
const wantLong = !args.includes('--no-long')
const upload = !args.includes('--no-upload')
const twoShorts = !args.includes('--one-short') && (process.env.SHORTS_PER_DAY ?? '2') !== '1'
const dir = join(ROOT, 'stories', date)
const FOOTER = "\n\nA new story every day at Bix's Block Shop. Subscribe and see who walks in tomorrow!\n\n※ Made with the help of AI tools."
const FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'

// 다음 HH:MM(UTC). 30분 안쪽이면 다음 날로
function nextUtc(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  const t = new Date()
  t.setUTCHours(h, m, 0, 0)
  if (t.getTime() < Date.now() + 30 * 60_000) t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

const hashtags = (tags) => tags.slice(0, 3).map((t) => `#${t.replace(/[^a-z0-9]/gi, '')}`).filter((t) => t.length > 1).join(' ')

function glitchCheck(mp4) {
  try {
    console.log(execFileSync('python3', ['-B', join(ROOT, 'tools', 'find-glitches.py'), mp4]).toString().trim())
  } catch (e) {
    console.log(`  깨진 프레임 검사를 건너뜀: ${e.message.split('\n')[0]}`)
  }
}

// 롱폼 썸네일: 가장 감정적인 컷 한 장 + 굵은 글씨
async function makeThumbnail(timeline, thumb) {
  const shot = Math.min(Math.max(1, thumb?.shot ?? 1), timeline.shots.length)
  const [png] = await renderStills({ ...timeline, clean: true }, { long: true, shots: [shot], prefix: join(ROOT, 'out', `${date}-thumb`) })
  const out = join(ROOT, 'out', `${date}-thumbnail.png`)
  const textFile = join(ROOT, 'out', `${date}-thumb.txt`)
  writeFileSync(textFile, (thumb?.text ?? '').toUpperCase().slice(0, 28))
  const font = existsSync(FONT) ? `fontfile=${FONT}:` : ''
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', png, '-vf',
    `scale=1280:720,drawtext=${font}textfile=${textFile}:fontcolor=white:fontsize=110:borderw=12:bordercolor=black:x=(w-text_w)/2:y=h-text_h-60`, out])
  return out
}

const t0 = Date.now()
if (!(args.includes('--reuse') && existsSync(join(dir, 'short.json')))) await generate({ date, long: wantLong })
if (twoShorts && !(args.includes('--reuse') && existsSync(join(dir, 'short2.json')))) await generateExtraShort({ date })
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))
const hasLong = wantLong && existsSync(join(dir, 'long.json'))

let longFile = null
let thumbnail = null
let longTimeline = null
if (hasLong) {
  console.log('롱폼 음성·렌더')
  longTimeline = await buildTimeline(JSON.parse(readFileSync(join(dir, 'long.json'), 'utf8')))
  console.log(`  롱폼 길이 ${(longTimeline.total / 60).toFixed(1)}분`)
  longFile = await renderTimeline(longTimeline, { long: true, output: join(ROOT, 'out', `${date}-long.mp4`) })
  glitchCheck(longFile)
  thumbnail = await makeThumbnail(longTimeline, meta.long?.thumbnail)
}
console.log('쇼츠 음성·렌더')
const shortTimeline = await buildTimeline(JSON.parse(readFileSync(join(dir, 'short.json'), 'utf8')))
console.log(`  쇼츠 길이 ${shortTimeline.total.toFixed(1)}초`)
const shortFile = await renderTimeline(shortTimeline, { long: false, output: join(ROOT, 'out', `${date}-short.mp4`) })
glitchCheck(shortFile)

let short2File = null
let short2Timeline = null
if (twoShorts && existsSync(join(dir, 'short2.json'))) {
  console.log('두 번째 쇼츠 음성·렌더')
  short2Timeline = await buildTimeline(JSON.parse(readFileSync(join(dir, 'short2.json'), 'utf8')))
  console.log(`  두 번째 쇼츠 길이 ${short2Timeline.total.toFixed(1)}초`)
  short2File = await renderTimeline(short2Timeline, { long: false, output: join(ROOT, 'out', `${date}-short2.mp4`) })
  glitchCheck(short2File)
}

meta.render = { longSeconds: longTimeline?.total ?? null, shortSeconds: shortTimeline.total, short2Seconds: short2Timeline?.total ?? null }
if (upload) {
  const tags = meta.tags ?? []
  let longVideo = null
  if (longFile) {
    longVideo = await uploadVideo(longFile, {
      title: meta.long.title,
      description: `${meta.long.description}${FOOTER}\n\n${hashtags(tags)}`,
      tags,
      publishAt: nextUtc(process.env.LONG_PUBLISH_UTC || '22:00'),
    })
    if (thumbnail) await setThumbnail(longVideo.id, thumbnail)
  }
  const full = longVideo ? `\n\n▶ Full story: https://youtu.be/${longVideo.id}` : ''
  const shortVideo = await uploadVideo(shortFile, {
    title: meta.short.title,
    description: `${meta.short.description}${full}${FOOTER}\n\n#shorts ${hashtags(tags)}`,
    tags: [...tags, 'shorts'],
    publishAt: nextUtc(process.env.SHORT_PUBLISH_UTC || '23:00'),
    short: true,
  })
  let short2Video = null
  if (short2File && meta.short2) {
    const t2 = meta.short2.tags?.length ? meta.short2.tags : tags
    short2Video = await uploadVideo(short2File, {
      title: meta.short2.title,
      description: `${meta.short2.description}${FOOTER}\n\n#shorts ${hashtags(t2)}`,
      tags: [...t2, 'shorts'],
      publishAt: nextUtc(process.env.SHORT2_PUBLISH_UTC || '17:00'),
      short: true,
    })
  }
  meta.uploads = { long: longVideo?.id ?? null, short: shortVideo.id, short2: short2Video?.id ?? null, at: new Date().toISOString() }
  if (longVideo) console.log(`\n할 일(손으로 30초): YouTube Studio → 콘텐츠 → 쇼츠(https://youtu.be/${shortVideo.id}) → 관련 동영상 → 롱폼 선택 → 저장`)
}
writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
console.log(`끝 (${((Date.now() - t0) / 60000).toFixed(1)}분)`)
