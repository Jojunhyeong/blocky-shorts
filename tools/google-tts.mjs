// Google Cloud TTS 를 내 컴퓨터에서 부르는 도구(Node 18 이상, 추가 설치 없음).
//
//   node google-tts.mjs samples              영어 목소리 샘플 8개 → ./blocky-tts/samples/*.mp3
//   node google-tts.mjs story <이야기.json>   그 이야기의 나레이션 전부 → ./blocky-tts/*.wav
//
// API 키는 실행할 때 물어본다(GOOGLE_TTS_API_KEY 환경변수가 있으면 그걸 쓴다).
// story 모드의 파일 이름은 make.mjs 캐시와 같은 규칙이라, 그대로 public/tts 에 넣으면 렌더러가 다시 부르지 않는다.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'

const DEFAULT_VOICE = 'ko-KR-Chirp3-HD-Charon' // tts.mjs 와 같아야 캐시 이름이 맞는다
const SAMPLE_TEXT =
  "Bix's Block Shop can build anything you want, out of blocks. But there's one rule. Everything disappears at midnight."
const SAMPLE_VOICES = ['Puck', 'Charon', 'Fenrir', 'Orus', 'Kore', 'Aoede', 'Leda', 'Zephyr']

const [mode, storyPath] = process.argv.slice(2)
if (mode !== 'samples' && mode !== 'story') {
  console.log('쓰는 법: node google-tts.mjs samples  또는  node google-tts.mjs story <이야기.json>')
  process.exit(1)
}

let key = process.env.GOOGLE_TTS_API_KEY
if (!key) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  key = (await rl.question('Google TTS API 키: ')).trim()
  rl.close()
}

async function synth(text, voice, rate, encoding) {
  const audioConfig = encoding === 'MP3' ? { audioEncoding: 'MP3' } : { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 }
  if (rate && rate !== 1) audioConfig.speakingRate = rate
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ input: { text }, voice: { languageCode: voice.slice(0, 5), name: voice }, audioConfig }),
    })
    if (res.ok) return Buffer.from((await res.json()).audioContent, 'base64')
    const body = (await res.text()).slice(0, 400)
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
      continue
    }
    throw new Error(`HTTP ${res.status} ${body}`)
  }
}

if (mode === 'samples') {
  const dir = join('blocky-tts', 'samples')
  mkdirSync(dir, { recursive: true })
  for (const v of SAMPLE_VOICES) {
    const voice = `en-US-Chirp3-HD-${v}`
    try {
      writeFileSync(join(dir, `${v}.mp3`), await synth(SAMPLE_TEXT, voice, 1, 'MP3'))
      console.log(`✓ ${v}`)
    } catch (e) {
      console.log(`✗ ${v}: ${e.message}`)
    }
  }
  console.log(`\n${dir} 폴더의 mp3 를 들어 보고 마음에 드는 이름을 알려 주세요.`)
} else {
  const story = JSON.parse(readFileSync(storyPath, 'utf8'))
  const voice = story.voice?.google ?? DEFAULT_VOICE
  const rate = story.voice?.rate ?? 1
  const dir = 'blocky-tts'
  mkdirSync(dir, { recursive: true })
  let chars = 0
  for (const [i, shot] of story.shots.entries()) {
    const id = createHash('sha1').update(`google|${voice}|${rate}|${shot.say}`).digest('hex').slice(0, 16)
    const out = join(dir, `google-${id}.wav`)
    if (!existsSync(out)) {
      writeFileSync(out, await synth(shot.say, voice, rate, 'LINEAR16'))
      chars += shot.say.length
    }
    console.log(`컷 ${i + 1}/${story.shots.length} ✓`)
  }
  console.log(`\n완료: ${dir} 폴더(이번에 쓴 글자 수 ${chars}자, 목소리 ${voice})`)
}
