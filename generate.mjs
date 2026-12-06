// Claude 로 하루치 이야기를 쓴다: 롱폼(8~10분) → 같은 이야기의 쇼츠(45~58초) → 한국어 번역표.
//   ANTHROPIC_API_KEY=... node generate.mjs                    오늘 날짜(한국 시간) 폴더에 쓴다
//   ANTHROPIC_API_KEY=... node generate.mjs --date 2026-12-07
//   ... --no-long                                               쇼츠만(롱폼 없이 쇼츠를 바로 쓴다)
//   ... --one-short                                             두 번째 쇼츠(short2.json)는 쓰지 않는다
// 결과: stories/<날짜>/long.json, short.json, short2.json, meta.json, ko.md  그리고 stories/history.json 에 한 줄 추가
// 모델: STORY_MODEL(기본 claude-opus-5-5), SMALL_MODEL(기본 claude-haiku-5-5)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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

function loadHistory() {
  const p = join(ROOT, 'stories', 'history.json')
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : []
}

// 캐스트에 Bix 를 고정값으로 넣고, 목소리·상단 문구를 채운다
function finish(story, title) {
  story.cast = { ...story.cast, bix: BIX }
  story.title = title ?? story.title
  story.voice = VOICE
  story.top = TOP
  return story
}

const SCHEMA_LONG = `Return exactly this, nothing else:
<episode>
{
  "idea": { "type": "heartwarming|comedy|mystery|lesson|adventure", "customer": "...", "item": "what Bix builds", "twists": ["...", "...", "..."] },
  "title": "long video title, max 60 chars",
  "description": "2-3 sentence YouTube description for the long video, no links",
  "tags": ["8-12 lowercase tags, no brand names"],
  "thumbnail": { "shot": <1-based index of the most emotional shot>, "text": "max 4 words, ALL CAPS" },
  "story": { "title": "...", "cast": { ... }, "shots": [ ... ] }
}
</episode>`

const SCHEMA_SHORT = `Return exactly this, nothing else:
<short>
{
  "title": "short title, max 60 chars (do not add #shorts)",
  "description": "1-2 sentences for the Short's description, no links",
  "story": { "title": "...", "cast": { ... }, "shots": [ ... ] }
}
</short>`

function systemPrompt() {
  const bible = readFileSync(join(ROOT, 'prompts', 'bible.md'), 'utf8')
  const engine = readFileSync(join(ROOT, 'prompts', 'engine.md'), 'utf8')
  return `You write daily episodes for a YouTube channel of blocky 3D animated story videos.\n\n${bible}\n\n${engine}`
}

function pastList() {
  const history = loadHistory().slice(-60)
  return history.length
    ? history.map((h) => `- ${h.date}: "${h.title}" (${h.type}; customer: ${h.customer}; item: ${h.item})`).join('\n')
    : '- (none yet)'
}

const SCHEMA_STANDALONE = SCHEMA_SHORT.replace('"title": "short title', '"idea": { "type": "...", "customer": "...", "item": "..." },\n  "tags": ["8-12 lowercase tags"],\n  "title": "short title')

// 하루 두 번째 쇼츠: 롱폼과 다른 손님·물건의 독립된 이야기 → stories/<날짜>/short2.json, meta.short2
export async function generateExtraShort({ date = todayKST() } = {}) {
  const dir = join(ROOT, 'stories', date)
  mkdirSync(dir, { recursive: true })
  console.log(`두 번째 쇼츠 대본 쓰는 중 (${STORY_MODEL})`)
  const ep = await writeValid({
    system: systemPrompt(),
    tag: 'short',
    mode: 'short',
    maxTokens: 12000,
    prompt: `Write a SECOND, standalone short episode for ${date}: 45-58 seconds, 12-16 shots, 120-155 words. Pick a different story type, customer and item from everything below, including today's. It must be complete on its own (hook first, two twists, cozy sign-off naming Bix's Block Shop).\n\nEpisodes already made:\n${pastList()}\n\n${SCHEMA_STANDALONE}`,
    fix: (o) => o.story && finish(o.story, o.title),
  })
  writeFileSync(join(dir, 'short2.json'), JSON.stringify(ep.story, null, 2))
  console.log(`  두 번째 쇼츠: "${ep.title}" 컷 ${ep.story.shots.length}개, ${wordCount(ep.story)}단어`)
  const metaPath = join(dir, 'meta.json')
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : { date }
  meta.short2 = { title: ep.title, description: ep.description, tags: ep.tags ?? [], idea: ep.idea ?? {} }
  meta.usage = usage
  writeFileSync(metaPath, JSON.stringify(meta, null, 2))
  const hist = loadHistory()
  hist.push({ date, title: ep.title, type: ep.idea?.type ?? '', customer: ep.idea?.customer ?? '', item: ep.idea?.item ?? '', slot: 'short2' })
  writeFileSync(join(ROOT, 'stories', 'history.json'), JSON.stringify(hist, null, 2))
  return meta.short2
}

export async function generate({ date = todayKST(), long = true } = {}) {
  const system = systemPrompt()
  const past = pastList()
  const dir = join(ROOT, 'stories', date)
  mkdirSync(dir, { recursive: true })

  let longEp = null
  if (long) {
    console.log(`롱폼 대본 쓰는 중 (${STORY_MODEL})`)
    longEp = await writeValid({
      system,
      tag: 'episode',
      mode: 'long',
      maxTokens: 48000,
      prompt: `Write today's episode (${date}) as a LONG video: 8-10 minutes, 95-130 shots, 1150-1500 words of narration in total.\n\nEpisodes already made (do NOT repeat their customer, item or twist; vary the story type):\n${past}\n\n${SCHEMA_LONG}`,
      fix: (o) => o.story && finish(o.story, o.title),
    })
    writeFileSync(join(dir, 'long.json'), JSON.stringify(longEp.story, null, 2))
    console.log(`  롱폼: "${longEp.title}" 컷 ${longEp.story.shots.length}개, ${wordCount(longEp.story)}단어`)
  }

  console.log(`쇼츠 대본 쓰는 중 (${STORY_MODEL})`)
  const shortPrompt = longEp
    ? `Here is today's long episode:\n<episode>${JSON.stringify(longEp)}</episode>\n\nNow write the SHORT version of the same story: 45-58 seconds, 12-16 shots, 120-155 words. It must be complete and satisfying on its own (hook first, two twists, cozy sign-off) but leave out the extra scenes the long video has, so viewers still want the full story. Reuse the same cast ids and colors. End the last line with an invitation like "The full story is on our channel."\n\n${SCHEMA_SHORT}`
    : `Write today's episode (${date}) as a SHORT video: 45-58 seconds, 12-16 shots, 120-155 words.\n\nEpisodes already made (do NOT repeat their customer, item or twist):\n${past}\n\n${SCHEMA_STANDALONE}`
  const shortEp = await writeValid({
    system,
    tag: 'short',
    mode: 'short',
    maxTokens: 12000,
    prompt: shortPrompt,
    fix: (o) => o.story && finish(o.story, o.title),
  })
  writeFileSync(join(dir, 'short.json'), JSON.stringify(shortEp.story, null, 2))
  console.log(`  쇼츠: "${shortEp.title}" 컷 ${shortEp.story.shots.length}개, ${wordCount(shortEp.story)}단어`)

  // 한국어 번역표(사람이 내용을 확인하는 용도). 실패해도 업로드는 계속한다
  let ko = ''
  try {
    console.log(`한국어 번역표 만드는 중 (${SMALL_MODEL})`)
    const lines = (s) => s.shots.map((x, i) => `${i + 1}. ${x.say}`).join('\n')
    ko = await claude({
      model: SMALL_MODEL,
      maxTokens: 8000,
      system: 'You translate English narration into natural Korean for a Korean channel owner who checks each episode.',
      messages: [{
        role: 'user',
        content: `Write a Korean markdown report.\n\n# 제목 (Korean translation of the title)\n## 쇼츠 나레이션\nA table: | 컷 | 영어 | 한국어 | for every line below.\n${longEp ? '## 롱폼 줄거리\nA Korean summary of the long episode in 3 acts (one short paragraph each) and list the twists.\n' : ''}\nShort title: ${shortEp.title}\nShort lines:\n${lines(shortEp.story)}\n${longEp ? `\nLong title: ${longEp.title}\nLong lines:\n${lines(longEp.story)}` : ''}`,
      }],
    })
  } catch (e) {
    ko = `번역표를 만들지 못했습니다: ${e.message}`
  }
  writeFileSync(join(dir, 'ko.md'), ko)

  const idea = longEp?.idea ?? shortEp.idea ?? {}
  const meta = {
    date,
    idea,
    short: { title: shortEp.title, description: shortEp.description },
    long: longEp ? { title: longEp.title, description: longEp.description, thumbnail: longEp.thumbnail } : null,
    tags: longEp?.tags ?? shortEp.tags ?? [],
    usage,
  }
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
  const hist = loadHistory()
  hist.push({ date, title: longEp?.title ?? shortEp.title, type: idea.type ?? '', customer: idea.customer ?? '', item: idea.item ?? '' })
  writeFileSync(join(ROOT, 'stories', 'history.json'), JSON.stringify(hist, null, 2))
  console.log(`토큰: 입력 ${usage.input}, 출력 ${usage.output}`)
  return { dir, meta }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const date = args.includes('--date') ? args[args.indexOf('--date') + 1] : todayKST()
  await generate({ date, long: !args.includes('--no-long') })
  if (!args.includes('--one-short')) await generateExtraShort({ date })
}
