// 이야기 JSON 검사: 렌더러가 그릴 수 있는 값만 들어 있는지, 길이가 맞는지.
//   node validate.mjs stories/2026-12-07/a.json short
//   node validate.mjs stories/2026-12-07/b.json mid
//   node validate.mjs stories/2026-12-07/long.json long
// generate.mjs 가 Claude 의 답을 받을 때마다 이 검사를 돌리고, 틀린 곳을 알려 다시 쓰게 한다.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ITEMS = ['ball', 'beanie', 'cap', 'crown', 'trophy', 'scarf', 'mittens', 'gift', 'cake', 'cookie', 'book', 'phone', 'robot', 'flower', 'backpack', 'note', 'bone', 'bowl', 'coin', 'key', 'star', 'heart', 'box', 'pile', 'xmastree', 'snowman', 'candycane', 'santahat', 'stocking', 'chair']
export const WEARABLE = ['beanie', 'cap', 'crown', 'scarf', 'backpack', 'santahat']

export const MUSIC = ['happy', 'tense', 'sad', 'magic']
export const SFX = ['pop', 'sparkle', 'boing', 'whoosh', 'thud', 'ding', 'fail', 'tada', 'vanish', 'midnight']
// 캐릭터 목소리(Google Chirp 3 HD 이름). 나레이터 Puck 은 뺀다
export const VOICES = {
  boy: ['Fenrir', 'Achird', 'Umbriel'],
  girl: ['Leda', 'Zephyr', 'Laomedeia', 'Aoede'],
  man: ['Charon', 'Orus', 'Algenib'],
  woman: ['Kore', 'Sulafat', 'Despina'],
  oldman: ['Schedar'],
  oldwoman: ['Gacrux'],
}
export const VOICE_NAMES = [...new Set(Object.values(VOICES).flat())]
export const SETS = ['shop', 'street', 'park', 'room', 'school', 'kitchen', 'city']
export const GESTURES = ['idle', 'walk', 'run', 'cry', 'sad', 'shock', 'point', 'wave', 'cheer', 'hug', 'vanish', 'angry', 'laugh', 'eat', 'sleep', 'fall']
export const MOODS = ['normal', 'happy', 'sad', 'shock', 'cry', 'angry', 'sleep']
export const AGES = ['kid', 'teen', 'adult', 'elder']
export const HAIR = ['short', 'long', 'bob', 'spiky', 'bun', 'curly', 'none']

// short = 45~58초 쇼츠, mid = 1분 반~2분 반 쇼츠, long = 4~8분 롱폼(인기 쇼츠를 확장)
export const LIMITS = {
  short: { shots: [11, 18], words: [100, 145] },
  mid: { shots: [20, 42], words: [220, 360] },
  long: { shots: [50, 120], words: [600, 1300] },
}

const HEX = /^#[0-9a-fA-F]{6}$/
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// 잘 알려진 게임 기본 아바타(노란 머리·파란 몸통·초록 다리)처럼 보이는 조합을 막는다
function looksLikeKnownAvatar(m) {
  const [r, g, b] = rgb(m.skin)
  const [sr, sg, sb] = rgb(m.shirt)
  const [pr, pg, pb] = rgb(m.pants)
  const yellowSkin = r > 200 && g > 170 && b < 110
  const blueShirt = sb > 150 && sb > sr + 40
  const greenPants = pg > 120 && pg > pr + 30 && pg > pb + 20
  return yellowSkin && (blueShirt || greenPants)
}

export function validate(story, mode) {
  const errs = []
  const lim = LIMITS[mode]
  if (!story || typeof story !== 'object') return ['이야기가 객체가 아님']
  if (typeof story.title !== 'string' || !story.title.trim()) errs.push('title 이 비어 있음')
  const cast = story.cast ?? {}
  const ids = Object.keys(cast)
  if (!ids.length) errs.push('cast 가 비어 있음')
  if (ids.length > 6) errs.push(`cast 는 6명 이하(지금 ${ids.length})`)
  for (const [id, m] of Object.entries(cast)) {
    for (const k of ['skin', 'shirt', 'pants']) if (!HEX.test(m?.[k] ?? '')) errs.push(`cast.${id}.${k} 는 #rrggbb 색이어야 함`)
    if (m.hair !== undefined && !HEX.test(m.hair)) errs.push(`cast.${id}.hair 는 #rrggbb 색이어야 함`)
    if (m.hairStyle !== undefined && !HAIR.includes(m.hairStyle)) errs.push(`cast.${id}.hairStyle 은 ${HAIR.join('|')}`)
    if (m.kind !== undefined && !['person', 'dog', 'cat', 'bird'].includes(m.kind)) errs.push(`cast.${id}.kind 는 person|dog|cat|bird`)
    if (m.voice !== undefined && !VOICE_NAMES.includes(m.voice)) errs.push(`cast.${id}.voice 는 ${VOICE_NAMES.join('|')}`)
    if (m.age !== undefined && !AGES.includes(m.age)) errs.push(`cast.${id}.age 는 ${AGES.join('|')}`)
    if (m.size !== undefined && !(isNum(m.size) && m.size >= 0.5 && m.size <= 1.3)) errs.push(`cast.${id}.size 는 0.5~1.3`)
    if (m.kind !== 'dog' && HEX.test(m.skin ?? '') && HEX.test(m.shirt ?? '') && HEX.test(m.pants ?? '') && looksLikeKnownAvatar(m))
      errs.push(`cast.${id}: 노란 피부 + 파란 옷/초록 바지 조합은 쓰지 말 것(유명 게임 아바타와 닮음)`)
  }

  const shots = Array.isArray(story.shots) ? story.shots : []
  if (shots.length < lim.shots[0] || shots.length > lim.shots[1]) errs.push(`컷 수는 ${lim.shots[0]}~${lim.shots[1]}개(지금 ${shots.length})`)
  let words = 0
  shots.forEach((s, i) => {
    const at = `shots[${i}]`
    if (typeof s.say !== 'string' || !s.say.trim()) errs.push(`${at}.say 가 비어 있음`)
    else {
      const w = s.say.trim().split(/\s+/).length
      words += w
      if (w > 26) errs.push(`${at}.say 는 26단어 이하(지금 ${w})`)
    }
    if (!SETS.includes(s.set)) errs.push(`${at}.set 은 ${SETS.join('|')}`)
    if (s.time !== undefined && !['day', 'evening', 'night'].includes(s.time)) errs.push(`${at}.time 은 day|evening|night`)
    if (s.weather !== undefined && !['clear', 'snow'].includes(s.weather)) errs.push(`${at}.weather 는 clear|snow`)
    if (s.music !== undefined && ![...MUSIC, 'none'].includes(s.music)) errs.push(`${at}.music 은 ${MUSIC.join('|')}|none`)
    if (s.speaker !== undefined && !(s.actors ?? []).some((a) => a?.id === s.speaker)) errs.push(`${at}.speaker 는 그 컷의 배우여야 함`)
    if (s.punch !== undefined && typeof s.punch !== 'boolean') errs.push(`${at}.punch 는 true|false`)
    if (s.sfx !== undefined && !SFX.includes(s.sfx)) errs.push(`${at}.sfx 는 ${SFX.join('|')}`)
    const actors = Array.isArray(s.actors) ? s.actors : []
    if (!actors.length || actors.length > 5) errs.push(`${at}.actors 는 1~5명`)
    const here = new Set()
    for (const a of actors) {
      const aa = `${at}.actors.${a?.id}`
      if (!cast[a?.id]) errs.push(`${aa}: cast 에 없는 id`)
      if (here.has(a?.id)) errs.push(`${aa}: 같은 컷에 두 번 나옴`)
      here.add(a?.id)
      const okPos = (p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]) && Math.abs(p[0]) <= 9 && p[1] >= -4 && p[1] <= 8
      if (!okPos(a.at)) errs.push(`${aa}.at 은 [x(-9~9), z(-4~8)]`)
      if (a.to !== undefined && !okPos(a.to)) errs.push(`${aa}.to 는 [x(-9~9), z(-4~8)]`)
      if ((a.pose === 'walk' || a.pose === 'run') && a.to === undefined) errs.push(`${aa}: ${a.pose} 에는 to 가 필요함`)
      if (a.appear !== undefined && typeof a.appear !== 'boolean') errs.push(`${aa}.appear 는 true|false`)
      if (a.face !== undefined && !(isNum(a.face) && Math.abs(a.face) <= 180)) errs.push(`${aa}.face 는 -180~180`)
      if (a.pose !== undefined && !GESTURES.includes(a.pose)) errs.push(`${aa}.pose 는 ${GESTURES.join('|')}`)
      if (a.mood !== undefined && !MOODS.includes(a.mood)) errs.push(`${aa}.mood 는 ${MOODS.join('|')}`)
      if (a.sit !== undefined && typeof a.sit !== 'boolean') errs.push(`${aa}.sit 은 true|false`)
      if (a.labelTo !== undefined && !(isNum(a.labelTo) && isNum(a.label))) errs.push(`${aa}: labelTo 는 숫자 label 과 함께`)
      if (typeof a.label === 'string' && a.label.length > 5) errs.push(`${aa}.label 은 5글자 이하`)
      if (a.hold !== undefined && !ITEMS.includes(a.hold)) errs.push(`${aa}.hold 는 ${ITEMS.join('|')}`)
      if (a.wear !== undefined && !WEARABLE.includes(a.wear)) errs.push(`${aa}.wear 는 ${WEARABLE.join('|')}`)
      for (const k of ['holdColor', 'wearColor']) if (a[k] !== undefined && !HEX.test(a[k])) errs.push(`${aa}.${k} 는 #rrggbb`)
      if (s.set === 'shop' && okPos(a.at) && a.at[1] > -1.9 && a.at[1] < -0.5 && Math.abs(a.at[0]) < 2.6)
        errs.push(`${aa}: 가게에서 z -1.9~-0.5 는 계산대 자리(주인은 z≈-2.3, 손님은 z 0~0.6)`)
    }
    for (const [j, p] of (Array.isArray(s.props) ? s.props : []).entries()) {
      const pp = `${at}.props[${j}]`
      if (!ITEMS.includes(p?.item)) errs.push(`${pp}.item 은 ${ITEMS.join('|')}`)
      if (!(Array.isArray(p?.at) && p.at.length === 2 && isNum(p.at[0]) && isNum(p.at[1]))) errs.push(`${pp}.at 은 [x, z]`)
      if (p?.y !== undefined && !(isNum(p.y) && p.y >= 0 && p.y <= 3)) errs.push(`${pp}.y 는 0~3`)
      if (p?.size !== undefined && !(isNum(p.size) && p.size >= 0.5 && p.size <= 4)) errs.push(`${pp}.size 는 0.5~4`)
    }
    if (s.props !== undefined && (!Array.isArray(s.props) || s.props.length > 6)) errs.push(`${at}.props 는 6개 이하 배열`)
    const cam = s.cam ?? 'mid'
    const m = /^(close|face):(.+)$/.exec(cam)
    if (m) {
      if (!here.has(m[2])) errs.push(`${at}.cam ${cam}: 그 컷에 없는 배우`)
    } else if (!['wide', 'mid', 'high'].includes(cam)) errs.push(`${at}.cam 은 wide|mid|high|close:<id>|face:<id>`)
  })
  if (shots.length && (words < lim.words[0] || words > lim.words[1])) errs.push(`나레이션 전체 단어 수는 ${lim.words[0]}~${lim.words[1]}(지금 ${words})`)
  return errs
}

export function wordCount(story) {
  return (story.shots ?? []).reduce((n, s) => n + (s.say ?? '').trim().split(/\s+/).filter(Boolean).length, 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, mode = 'short'] = process.argv.slice(2)
  const story = JSON.parse(readFileSync(file, 'utf8'))
  const errs = validate(story, mode)
  console.log(errs.length ? errs.map((e) => `✗ ${e}`).join('\n') : `✓ 통과 (컷 ${story.shots.length}개, ${wordCount(story)}단어)`)
  process.exit(errs.length ? 1 : 0)
}
