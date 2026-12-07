// 오늘(한국 날짜) 할 일이 남았는지 본다. 패키지 설치 없이 돈다(매시간 예약 실행의 첫 단계).
// 남았으면 "todo=yes", 다 했으면 "todo=no" 를 찍고, GITHUB_OUTPUT 이 있으면 거기에도 쓴다.
// 쓰는 법: node tools/todo.mjs
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const kst = new Date(Date.now() + 9 * 3600_000)
const date = kst.toISOString().slice(0, 10)
const weekday = kst.getUTCDay()
const shorts = Number(process.env.SHORTS_PER_DAY || 3)
const longDays = (process.env.LONG_DAYS || '1,3,5').split(',').map(Number)

const file = new URL(`../stories/${date}/meta.json`, import.meta.url)
const meta = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const left = ['a', 'b', 'c'].slice(0, shorts).filter((s) => !meta[s]?.videoId)
if (longDays.includes(weekday) && !meta.long?.videoId) left.push('long')

const todo = left.length ? 'yes' : 'no'
console.log(`${date}: 남은 것 ${left.length ? left.join(', ') : '없음'} → todo=${todo}`)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `todo=${todo}\n`)
