// 하루치 전체: 쇼츠 3편(이야기 쓰기 → 음성 → 렌더 → 업로드) + 롱폼 요일이면 인기 쇼츠를 확장한 롱폼 1편
//   node daily.mjs                       오늘(한국 시간)
//   node daily.mjs --date 2026-12-07     날짜 지정
//   node daily.mjs --shorts 2            쇼츠 편수(기본 SHORTS_PER_DAY 또는 3)
//   node daily.mjs --slots c             그 칸(a|b|c)만 만든다. 공개 시각은 그 칸의 시각
//   node daily.mjs --long yes|no|auto    롱폼(기본 auto: LONG_DAYS 요일에만)
//   node daily.mjs --no-upload           렌더까지만(결과는 out/ 에)
//   node daily.mjs --publish-now         예약 없이 바로 공개(수동 시험용)
//   node daily.mjs --reuse               stories/<날짜>/ 에 이미 있는 대본은 다시 쓰지 않는다
// 쇼츠 칸: a = 45~58초, b·c = 1분 반~2분 반. 모두 서로 다른 독립된 이야기
// 공개 시각(UTC): a 15:00(미국 동부 오전 10시), b 19:00(오후 2시), 롱폼 22:00(오후 5시), c 00:00(오후 7시)
//   한국 시간으로는 a 자정, b 새벽 4시, 롱폼 오전 7시, c 오전 9시. 잘 되는 채널(Bloopo)처럼 매일 같은 시각에 예약
//   바꾸려면 PUBLISH_A / PUBLISH_B / PUBLISH_C / PUBLISH_LONG 환경변수
// 롱폼 요일: LONG_DAYS(기본 "1,3,5" = 한국 시간 월·수·금)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateLong, generateShort, loadHistory, saveHistory, todayKST, tokenUsage } from './generate.mjs'
import { buildTimeline, renderStills, renderTimeline } from './make.mjs'
import { setThumbnail, uploadVideo, videoStats } from './upload.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const date = opt('--date', todayKST())
const upload = !args.includes('--no-upload')
const reuse = args.includes('--reuse')
const publicNow = args.includes('--publish-now')
const privateOnly = args.includes('--private') // 예약 없이 비공개로만 올린다(사람이 보고 직접 공개)
const shortsWanted = Math.max(0, Math.min(3, Number(opt('--shorts', process.env.SHORTS_PER_DAY ?? 3))))
// true/false 도 받는다(예전 워크플로 선택지가 yes/no 대신 true/false 로 보였다)
const longMode = { true: 'yes', false: 'no' }[opt('--long', 'auto')] ?? opt('--long', 'auto')
const dir = join(ROOT, 'stories', date)
const FOOTER = "\n\nA new story every day at Bix's Block Shop. Subscribe and see who walks in tomorrow!\n\n※ Made with the help of AI tools."
const FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
// --slots c 처럼 특정 칸만 만들 수 있다(빠진 한 편만 채울 때)
const onlySlots = opt('--slots', '') ? opt('--slots', '').split(',').map((x) => x.trim()) : null
const SLOTS = [
  { slot: 'a', length: 'short', publish: process.env.PUBLISH_A || '15:00' },
  { slot: 'b', length: 'short', publish: process.env.PUBLISH_B || '19:00' },
  { slot: 'c', length: 'short', publish: process.env.PUBLISH_C || '00:00' },
].slice(0, shortsWanted).filter((x) => !onlySlots || onlySlots.includes(x.slot))

// 다음 HH:MM(UTC). 30분 안쪽이면 다음 날로
// 공개 시각: 이 날짜(한국 날짜 D)의 미국 시간대 슬롯. 12시 이후 UTC 는 D, 그 전(00:00 등)은 D+1 UTC.
// 실행이 늦어 슬롯이 지났으면 다음 날로 미루지 않고 지금부터 40분 + 편마다 90분 간격으로 당긴다
// (다음 날로 미루면 다음 날 편과 같은 시각에 겹친다)
function nextUtc(hhmm, k = 0) {
  const [h, m] = hhmm.split(':').map(Number)
  const t = new Date(`${date}T00:00:00Z`)
  t.setUTCHours(h, m, 0, 0)
  if (h < 12) t.setUTCDate(t.getUTCDate() + 1)
  const soon = Date.now() + (40 + k * 90) * 60_000
  const at = t.getTime() < Date.now() + 30 * 60_000 ? new Date(soon) : t
  return at.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

const hashtags = (tags) => tags.slice(0, 3).map((t) => `#${t.replace(/[^a-z0-9]/gi, '')}`).filter((t) => t.length > 1).join(' ')
const readMeta = () => (existsSync(join(dir, 'meta.json')) ? JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) : { date })
const writeMeta = (m) => writeFileSync(join(dir, 'meta.json'), JSON.stringify(m, null, 2))

function glitchCheck(mp4) {
  try {
    console.log('  ' + execFileSync('python3', ['-B', join(ROOT, 'tools', 'find-glitches.py'), mp4]).toString().trim())
  } catch (e) {
    console.log(`  깨진 프레임 검사를 건너뜀: ${e.message.split('\n')[0]}`)
  }
}

function recordVideo(file, videoId) {
  const hist = loadHistory()
  const h = hist.find((x) => x.file === file)
  if (h) {
    h.videoId = videoId
    saveHistory(hist)
  }
}

// 롱폼 썸네일: 가장 감정적인 컷 한 장(자막 없이) + 굵은 글씨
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

// 롱폼으로 키울 쇼츠: 최근 21일, 아직 확장하지 않은 쇼츠 중 조회수가 가장 높은 것(조회수를 못 받으면 가장 최근 것)
async function pickSource() {
  const since = new Date(Date.now() - 21 * 86400_000).toISOString().slice(0, 10)
  const cands = loadHistory().filter((h) => h.length !== 'long' && !h.expanded && !h.removed && h.date >= since && h.date < date && existsSync(join(ROOT, h.file)))
  if (!cands.length) return null
  const ids = cands.map((c) => c.videoId).filter(Boolean)
  let views = {}
  if (ids.length && upload) {
    try {
      views = await videoStats(ids)
    } catch (e) {
      console.log(`  조회수를 못 받아 가장 최근 쇼츠로 정함: ${e.message}`)
    }
  }
  cands.sort((x, y) => (views[y.videoId] ?? -1) - (views[x.videoId] ?? -1) || y.date.localeCompare(x.date))
  const best = cands[0]
  console.log(`  롱폼 원작: "${best.title}" (${best.date}${views[best.videoId] !== undefined ? `, 조회수 ${views[best.videoId]}` : ''})`)
  return best
}

const ask = (m) => (m.question ? `\n\n💬 ${m.question}` : '')

// 조회수 학습: 최근 45일 영상의 조회수를 history 에 적어 두면 다음 대본이 참고한다
async function refreshViews() {
  const h = loadHistory()
  const since = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)
  const recent = h.filter((x) => x.videoId && !x.removed && x.date >= since)
  if (!recent.length) return
  try {
    const views = await videoStats(recent.map((x) => x.videoId))
    for (const x of recent) {
      if (views[x.videoId] === undefined) continue
      x.views = views[x.videoId]
      x.viewsAge = Math.max(0, Math.round((Date.now() - Date.parse(`${x.date}T00:00:00+09:00`)) / 86400_000))
    }
    saveHistory(h)
    console.log(`조회수 갱신 ${recent.length}편`)
  } catch (e) {
    console.log(`조회수를 못 받음(대본은 조회수 없이 씀): ${e.message}`)
  }
}
if (upload) await refreshViews()

const kstWeekday = new Date(Date.now() + 9 * 3600_000).getUTCDay()
const longDays = (process.env.LONG_DAYS ?? '1,3,5').split(',').map(Number)
const wantLong = longMode === 'yes' || (longMode === 'auto' && longDays.includes(kstWeekday))
const t0 = Date.now()
const done = []

// 1) 쇼츠
// 같은 날을 다시 돌려도 안전하게: 이미 올린 편은 건너뛰고, 대본이 있으면 다시 쓰지 않는다(Claude 비용·중복 방지).
// 한 편이 실패해도 다음 편은 계속 만들고, 끝에 실패로 끝낸다.
const failures = []
for (const { slot, length, publish } of SLOTS) {
  const file = `stories/${date}/${slot}.json`
  if (upload && readMeta()[slot]?.videoId) {
    console.log(`쇼츠 ${slot}: 이미 올림(https://youtu.be/${readMeta()[slot].videoId}), 건너뜀`)
    continue
  }
  try {
  if (!(existsSync(join(ROOT, file)) && (reuse || readMeta()[slot]))) await generateShort({ date, slot, length })
  const meta = readMeta()
  console.log(`쇼츠 ${slot} 음성·렌더`)
  const tl = await buildTimeline(JSON.parse(readFileSync(join(ROOT, file), 'utf8')))
  console.log(`  길이 ${tl.total.toFixed(1)}초`)
  const mp4 = await renderTimeline(tl, { long: false, output: join(ROOT, 'out', `${date}-${slot}.mp4`) })
  glitchCheck(mp4)
  meta[slot].seconds = tl.total
  if (upload) {
    const m = meta[slot]
    const v = await uploadVideo(mp4, {
      title: m.title,
      description: `${m.description}${ask(m)}${FOOTER}\n\n#shorts ${hashtags(m.tags ?? [])}`,
      tags: [...(m.tags ?? []), 'shorts'],
      publishAt: privateOnly ? undefined : nextUtc(publish, SLOTS.findIndex((x) => x.slot === slot)),
      short: true,
      publicNow,
    })
    m.videoId = v.id
    recordVideo(file, v.id)
    done.push(`쇼츠 ${slot}: https://youtu.be/${v.id}`)
  }
  writeMeta(meta)
  } catch (e) {
    console.log(`쇼츠 ${slot} 실패: ${e.stack ?? e}`)
    failures.push(`쇼츠 ${slot}`)
  }
}

// 2) 롱폼(요일에 따라)
if (wantLong && upload && readMeta().long?.videoId) console.log(`롱폼: 이미 올림, 건너뜀`)
else if (wantLong) try {
  const source = existsSync(join(dir, 'long.json')) && (reuse || readMeta().long) ? 'reuse' : await pickSource()
  if (!source) console.log('롱폼: 키울 쇼츠가 아직 없어 건너뜀')
  else {
    if (source !== 'reuse') await generateLong({ date, source })
    const meta = readMeta()
    console.log('롱폼 음성·렌더')
    const tl = await buildTimeline(JSON.parse(readFileSync(join(dir, 'long.json'), 'utf8')))
    console.log(`  길이 ${(tl.total / 60).toFixed(1)}분`)
    const mp4 = await renderTimeline(tl, { long: true, output: join(ROOT, 'out', `${date}-long.mp4`) })
    glitchCheck(mp4)
    const thumb = await makeThumbnail(tl, meta.long?.thumbnail)
    meta.long.seconds = tl.total
    if (upload) {
      const m = meta.long
      const v = await uploadVideo(mp4, {
        title: m.title,
        description: `${m.description}${ask(m)}${FOOTER}\n\n${hashtags(m.tags ?? [])}`,
        tags: m.tags ?? [],
        publishAt: privateOnly ? undefined : nextUtc(process.env.PUBLISH_LONG || '22:00', 3),
        publicNow,
      })
      await setThumbnail(v.id, thumb)
      m.videoId = v.id
      recordVideo(`stories/${date}/long.json`, v.id)
      done.push(`롱폼: https://youtu.be/${v.id}`)
      if (m.source?.videoId) done.push(`할 일(30초): Studio → 콘텐츠 → 쇼츠 https://youtu.be/${m.source.videoId} → 관련 동영상 → 이 롱폼 → 저장`)
    }
    writeMeta(meta)
  }
} catch (e) {
  console.log(`롱폼 실패: ${e.stack ?? e}`)
  failures.push('롱폼')
}

const meta = readMeta()
meta.usage = tokenUsage()
writeMeta(meta)
console.log(`\n${done.join('\n')}\n토큰: 입력 ${meta.usage.input}, 출력 ${meta.usage.output}\n끝 (${((Date.now() - t0) / 60000).toFixed(1)}분)`)
if (failures.length) {
  console.log(`실패: ${failures.join(', ')} — 같은 날짜로 다시 돌리면 올린 편은 건너뛰고 나머지만 만든다`)
  process.exit(1)
}
