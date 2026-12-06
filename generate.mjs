// Claude 로 이야기를 쓴다.
//   쇼츠:  generateShort({ date, slot: 'a', length: 'short' | 'mid' })  → stories/<날짜>/<slot>.json
//   롱폼:  generateLong({ date, source })  인기 쇼츠(source = history 한 줄)를 4~8분으로 확장 → stories/<날짜>/long.json
//   명령줄: node generate.mjs [--date 2026-12-07] [--slot a] [--length short|mid]   (쇼츠 한 편만 써 보기)
// 모든 결과는 stories/<날짜>/meta.json 에 제목·설명·태그를, ko.md 에 한국어 번역을, stories/history.json 에 한 줄을 남긴다.
// 모델: STORY_MODEL(기본 claude-opus-5-5), SMALL_MODEL(기본 claude-haiku-5-5)
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate, wordCount } from './validate.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const STORY_MODEL = process.env.STORY_MODEL || 'claude-opus-5-5'
const SMALL_MODEL = process.env.SMALL_MODEL || 'claude-haiku-5-5'
const VOICE = { google: process.env.TTS_VOICE || 'en-US-Chirp3-HD-Puck', rate: 1.0 }
const TOP = "Bix's Block Shop\nAnything you want... for one day"
const BIX = { name: 'Bix', skin: '#f6cfa6', shirt: '#12b886', pants: '#1c3d5a', hair: '#2b1d14', hairStyle: 'short', hoodie: true }

export function todayKST() {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
}

const usage = { input: 0, output: 0, calls: [] }

// Messages API 를 스트리밍으로 부른다(긴 답도 연결이 끊기지 않게). 429·5xx·overloaded 는 다시 시도
async function claude({ model, system, messages, maxTokens }) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('ANTHROPIC_API_KEY 가 없습니다')
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, system, messages, max_tokens: maxTokens, stream: true }),
    })
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300)
      if ((res.status === 429 || res.status >= 500) && attempt < 5) {
        await new Promise((r) => setTimeout(r, 5000 * attempt))
        continue
      }
      throw new Error(`Claude API HTTP ${res.status}: ${body}`)
    }
    let text = ''
    let stop = null
    let inTok = 0
    let outTok = 0
    let overloaded = false
    const decoder = new TextDecoder()
    let buf = ''
    for await (const chunk of res.body) {
      buf += decoder.decode(chunk, { stream: true })
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line.startsWith('data:')) continue
        const ev = JSON.parse(line.slice(5))
        if (ev.type === 'message_start') inTok = ev.message?.usage?.input_tokens ?? 0
        else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') text += ev.delta.text
        else if (ev.type === 'message_delta') {
          stop = ev.delta?.stop_reason ?? stop
          outTok = ev.usage?.output_tokens ?? outTok
        } else if (ev.type === 'error') {
          if (ev.error?.type === 'overloaded_error') overloaded = true
          else throw new Error(`Claude API 오류: ${ev.error?.type} ${ev.error?.message}`)
        }
      }
    }
    if (overloaded && attempt < 5) {
      await new Promise((r) => setTimeout(r, 10000 * attempt))
      continue
    }
    usage.input += inTok
    usage.output += outTok
    usage.calls.push({ model, input: inTok, output: outTok })
    if (stop === 'max_tokens') throw new Error(`답이 max_tokens(${maxTokens})에서 잘렸습니다`)
    return text
  }
}

// <tag>{...}</tag> 안의 JSON 을 꺼낸다
function extractJSON(text, tag) {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(text)
  const raw = (m ? m[1] : text).trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  return JSON.parse(raw)
}

// 쓰고 → 검사하고 → 틀린 곳을 알려 다시 쓰게 한다(최대 3번)
async function writeValid({ system, prompt, tag, mode, maxTokens, model = STORY_MODEL, fix }) {
  const messages = [{ role: 'user', content: prompt }]
  for (let round = 1; round <= 3; round++) {
    const text = await claude({ model, system, messages, maxTokens })
    let obj
    let errs
    try {
      obj = extractJSON(text, tag)
      fix?.(obj)
      errs = validate(obj.story ?? obj, mode)
    } catch (e) {
      errs = [`JSON 을 읽을 수 없음: ${e.message}`]
    }
    if (!errs.length) return obj
    console.log(`  ${mode} ${round}번째 답에 문제 ${errs.length}개, 다시 요청`)
    messages.push({ role: 'assistant', content: text })
    messages.push({
      role: 'user',
      content: `The JSON has these problems (Korean messages from our validator):\n- ${errs.slice(0, 40).join('\n- ')}\n\nReturn the COMPLETE corrected answer again in the same <${tag}> format.`,
    })
  }
  throw new Error(`${mode} 이야기를 3번 시도해도 검사를 통과하지 못했습니다`)
}

const HISTORY = join(ROOT, 'stories', 'history.json')
export function loadHistory() {
  return existsSync(HISTORY) ? JSON.parse(readFileSync(HISTORY, 'utf8')) : []
}
export function saveHistory(h) {
  writeFileSync(HISTORY, JSON.stringify(h, null, 2))
}

function readMeta(dir) {
  const p = join(dir, 'meta.json')
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}
}
function writeMeta(dir, meta) {
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
}

// 캐스트에 Bix 를 고정값으로 넣고, 목소리·상단 문구를 채운다
function finish(story, title, hook) {
  story.cast = { ...story.cast, bix: BIX }
  story.title = title ?? story.title
  story.voice = VOICE
  story.top = typeof hook === 'string' && hook.trim() ? hook.trim().slice(0, 70) : TOP
  return story
}


const SCHEMA = (tag, extra = '') => `Return exactly this, nothing else:
<${tag}>
{
  "idea": { "type": "heartwarming|comedy|mystery|lesson|adventure", "customer": "...", "item": "what Bix builds", "twists": ["...", "..."] },
  "title": "max 60 chars, emotional or curiosity-driven (do not add #shorts)",
  "description": "1-3 sentences for YouTube, no links",
  "tags": ["8-12 lowercase tags, no brand names"],
  "hook": "on-screen top text for the whole video: 2 short lines split by \\n, max 32 chars per line, a curiosity gap that is NOT the title (e.g. \"He wished for 1,000,000 cookies\\nWait for the end...\")",
  "question": "one comment-bait question for viewers that is fun to answer (e.g. \"What would YOU ask Bix to build?\")",${extra}
  "story": { "title": "...", "cast": { ... }, "shots": [ ... ] }
}
</${tag}>`

function systemPrompt() {
  const bible = readFileSync(join(ROOT, 'prompts', 'bible.md'), 'utf8')
  const engine = readFileSync(join(ROOT, 'prompts', 'engine.md'), 'utf8')
  return `You write episodes for a YouTube channel of blocky 3D animated story videos.\n\n${bible}\n\n${engine}`
}

// 지난 회차 목록. 조회수를 받은 회차는 조회수를 붙이고, 잘된 회차를 따로 짚어 준다
export function pastList() {
  const history = loadHistory().filter((h) => !h.removed).slice(-80)
  if (!history.length) return '- (none yet)'
  const views = (h) => (typeof h.views === 'number' ? `; ${h.views} views after ${h.viewsAge ?? '?'} days` : '')
  const list = history.map((h) => `- ${h.date} [${h.length ?? 'short'}]: "${h.title}" (${h.type}; customer: ${h.customer}; item: ${h.item}${views(h)})`).join('\n')
  const recentItems = history.slice(-7).map((h) => h.item).filter(Boolean)
  const itemsLine = recentItems.length ? `\n\nRecent things Bix built (do NOT build the same kind of thing again): ${recentItems.join('; ')}.` : ''
  const ranked = history.filter((h) => typeof h.views === 'number' && (h.viewsAge ?? 0) >= 2 && h.length !== 'long').sort((a, b) => b.views - a.views)
  if (ranked.length < 4) return list + itemsLine
  const top = ranked.slice(0, 3).map((h) => `"${h.title}" (${h.views})`).join(', ')
  const low = ranked.slice(-2).map((h) => `"${h.title}" (${h.views})`).join(', ')
  return `${list}\n\nAudience signal: best so far ${top}; weakest ${low}. Lean toward what the best ones share (story type, kind of villain, kind of item, hook style) with a fresh customer and item, and move away from what the weakest share. Never copy a past plot.${itemsLine}`
}

// 한국어 번역표를 ko.md 에 덧붙인다. 실패해도 업로드는 계속한다
async function appendKorean(dir, heading, ep) {
  try {
    const lines = ep.story.shots.map((x, i) => `${i + 1}. ${x.say}`).join('\n')
    const md = await claude({
      model: SMALL_MODEL,
      maxTokens: 8000,
      system: 'You translate English narration into natural Korean for a Korean channel owner who checks each episode.',
      messages: [{ role: 'user', content: `Write Korean markdown: first a line "### <Korean translation of the title>", then a table | 컷 | 영어 | 한국어 | for every line. No other text.\n\nTitle: ${ep.title}\n${lines}` }],
    })
    appendFileSync(join(dir, 'ko.md'), `\n## ${heading}\n${md}\n`)
  } catch (e) {
    appendFileSync(join(dir, 'ko.md'), `\n## ${heading}\n번역표를 만들지 못했습니다: ${e.message}\n`)
  }
}

const LENGTHS = {
  short: '45-58 seconds, 12-16 shots, 110-140 words of narration in total ("Short" formula; the narrator reads about 2.4 words per second, so stay under 140 words)',
  mid: '1.5-2.5 minutes, 24-38 shots, 230-350 words of narration in total ("Story short" formula)',
}

// 독립된 쇼츠 한 편
export async function generateShort({ date = todayKST(), slot = 'a', length = 'short' } = {}) {
  const dir = join(ROOT, 'stories', date)
  mkdirSync(dir, { recursive: true })
  console.log(`쇼츠 ${slot}(${length}) 대본 쓰는 중 (${STORY_MODEL})`)
  const ep = await writeValid({
    system: systemPrompt(),
    tag: 'short',
    mode: length,
    maxTokens: length === 'mid' ? 20000 : 12000,
    prompt: `Write a new standalone vertical episode for ${date}: ${LENGTHS[length]}. It must be complete on its own: hook in line 1, twists at the end, cozy sign-off naming Bix's Block Shop.\n\nEpisodes already made (pick a different customer, item and twist; vary the story type, especially versus today's):\n${pastList()}\n\n${SCHEMA('short')}`,
    fix: (o) => o.story && finish(o.story, o.title, o.hook),
  })
  const file = join(dir, `${slot}.json`)
  writeFileSync(file, JSON.stringify(ep.story, null, 2))
  console.log(`  "${ep.title}" 컷 ${ep.story.shots.length}개, ${wordCount(ep.story)}단어`)
  const meta = readMeta(dir)
  meta.date = date
  meta[slot] = { title: ep.title, description: ep.description, tags: ep.tags ?? [], idea: ep.idea ?? {}, length, hook: ep.hook ?? null, question: ep.question ?? null }
  await appendKorean(dir, `쇼츠 ${slot} (${length === 'mid' ? '1분 반~2분 반' : '1분 이내'})`, ep)
  meta.usage = usage
  writeMeta(dir, meta)
  const hist = loadHistory()
  hist.push({ date, slot, length, title: ep.title, type: ep.idea?.type ?? '', customer: ep.idea?.customer ?? '', item: ep.idea?.item ?? '', file: `stories/${date}/${slot}.json` })
  saveHistory(hist)
  return meta[slot]
}

// 인기 쇼츠를 4~8분 롱폼으로 확장
export async function generateLong({ date = todayKST(), source }) {
  const dir = join(ROOT, 'stories', date)
  mkdirSync(dir, { recursive: true })
  const srcStory = JSON.parse(readFileSync(join(ROOT, source.file), 'utf8'))
  console.log(`롱폼 대본 쓰는 중: "${source.title}" 확장 (${STORY_MODEL})`)
  const ep = await writeValid({
    system: systemPrompt(),
    tag: 'episode',
    mode: 'long',
    maxTokens: 40000,
    prompt: `This short did well with viewers:\n<short>${JSON.stringify({ title: source.title, story: srcStory })}</short>\n\nExpand it into a LONG horizontal video (the "Long" formula): 4-8 minutes, 60-110 shots, 700-1200 words of narration in total. Keep the same customer, item, cast ids/colors and twists, and add backstory, a new problem with a choice, a midpoint countdown crisis, foreshadowing and one new bonus twist. The title should feel like the full story (e.g. "... (Full Story)").\n\n${SCHEMA('episode', '\n  "thumbnail": { "shot": <1-based index of the most emotional shot>, "text": "max 4 words, ALL CAPS" },')}`,
    fix: (o) => o.story && finish(o.story, o.title, o.hook),
  })
  writeFileSync(join(dir, 'long.json'), JSON.stringify(ep.story, null, 2))
  console.log(`  롱폼: "${ep.title}" 컷 ${ep.story.shots.length}개, ${wordCount(ep.story)}단어`)
  const meta = readMeta(dir)
  meta.date = date
  meta.long = { title: ep.title, description: ep.description, tags: ep.tags ?? [], thumbnail: ep.thumbnail, hook: ep.hook ?? null, question: ep.question ?? null, source: { date: source.date, slot: source.slot, videoId: source.videoId ?? null } }
  await appendKorean(dir, '롱폼', ep)
  meta.usage = usage
  writeMeta(dir, meta)
  const hist = loadHistory()
  for (const h of hist) if (h.file === source.file) h.expanded = date
  hist.push({ date, slot: 'long', length: 'long', title: ep.title, type: source.type ?? '', customer: source.customer ?? '', item: source.item ?? '', file: `stories/${date}/long.json`, from: source.file })
  saveHistory(hist)
  return meta.long
}

export function tokenUsage() {
  return usage
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
  await generateShort({ date: opt('--date', todayKST()), slot: opt('--slot', 'a'), length: opt('--length', 'short') })
  console.log(`토큰: 입력 ${usage.input}, 출력 ${usage.output}`)
}
