// 두 history.json 을 합친다: 저장소(base)에 있는 것에, 이번 실행(ours)이 새로 만들었거나 바꾼 항목을 얹는다.
// 같은 회차는 file 로 알아보고, 같은 file 이면 ours 쪽 값을 덮어쓴다(videoId·views 등).
// 쓰는 법: node tools/merge-history.mjs <ours.json> <base.json> > 합친.json
import { readFileSync } from 'node:fs'

const [oursPath, basePath] = process.argv.slice(2)
const ours = JSON.parse(readFileSync(oursPath, 'utf8'))
const base = JSON.parse(readFileSync(basePath, 'utf8'))
const key = (h) => h.file ?? `${h.date}|${h.title}`
const out = base.map((h) => ({ ...h }))
const at = new Map(out.map((h, i) => [key(h), i]))
for (const h of ours) {
  const k = key(h)
  // 저장소에서 다른 이름으로 옮겨진 회차(file 이 바뀜)는 videoId 로 찾는다
  const moved = h.videoId ? out.findIndex((x) => x.videoId === h.videoId) : -1
  if (at.has(k)) out[at.get(k)] = { ...out[at.get(k)], ...h }
  else if (moved >= 0) out[moved] = { ...h, ...out[moved], views: h.views ?? out[moved].views, viewsAge: h.viewsAge ?? out[moved].viewsAge }
  else out.push(h)
}
process.stdout.write(JSON.stringify(out, null, 2) + '\n')
