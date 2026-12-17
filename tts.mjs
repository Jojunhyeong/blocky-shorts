// 나레이션 한 줄 → 음성 파일(wav). 같은 문장·목소리는 캐시에서 다시 쓴다(다시 렌더해도 돈이 다시 들지 않게).
//
// 엔진 고르기(TTS 환경변수):
//   TTS=google  Google Cloud Text-to-Speech. 인증은 둘 중 하나
//               GOOGLE_TTS_API_KEY=<API 키>                       (가장 간단)
//               GOOGLE_APPLICATION_CREDENTIALS=<서비스 계정 키 json 경로>
//   TTS=espeak  오프라인 임시 음성(무료, 기계음). 확인용
//   지정하지 않으면: Google 인증이 있으면 google, 없으면 espeak
import { createHash, createSign } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DEFAULT_VOICE = 'ko-KR-Chirp3-HD-Charon'

export function ttsEngine() {
  if (process.env.TTS) return process.env.TTS
  return process.env.GOOGLE_TTS_API_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS ? 'google' : 'espeak'
}

let cachedToken = null
async function serviceAccountToken() {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value
  const sa = JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'))
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  })
  if (!res.ok) throw new Error(`서비스 계정 토큰 발급 실패: HTTP ${res.status}`)
  const j = await res.json()
  cachedToken = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return cachedToken.value
}

async function google(text, voice, rate, out) {
  const key = process.env.GOOGLE_TTS_API_KEY
  // 키는 주소(?key=)가 아니라 머리글로 보낸다: 오류·프록시 기록에 주소가 남아도 키는 안 남게
  const url = 'https://texttospeech.googleapis.com/v1/text:synthesize'
  const headers = { 'content-type': 'application/json; charset=utf-8' }
  if (key) headers['x-goog-api-key'] = key
  else headers.authorization = `Bearer ${await serviceAccountToken()}`
  const audioConfig = { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 }
  if (rate && rate !== 1) audioConfig.speakingRate = rate
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ input: { text }, voice: { languageCode: voice.slice(0, 5), name: voice }, audioConfig }),
    })
    if (res.ok) {
      writeFileSync(out, Buffer.from((await res.json()).audioContent, 'base64'))
      return
    }
    const body = (await res.text()).slice(0, 300)
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
      continue
    }
    throw new Error(`Google TTS 실패: HTTP ${res.status} ${body}`)
  }
}

function espeak(text, voice, rate, out) {
  const lang = voice.toLowerCase().startsWith('ko') ? 'ko' : 'en-us'
  execFileSync('espeak-ng', ['-v', lang, '-s', String(Math.round(165 * (rate ?? 1))), '-w', out, text])
}

export function durationOf(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim())
}

// 반환: { file: 캐시 폴더 안의 파일 이름, seconds }
export async function speak(text, { voice = DEFAULT_VOICE, rate = 1, dir }) {
  const engine = ttsEngine()
  mkdirSync(dir, { recursive: true })
  const id = createHash('sha1').update(`${engine}|${voice}|${rate}|${text}`).digest('hex').slice(0, 16)
  const file = `${engine}-${id}.wav`
  const out = join(dir, file)
  if (!existsSync(out)) {
    if (engine === 'google') await google(text, voice, rate, out)
    else if (engine === 'espeak') espeak(text, voice, rate, out)
    else throw new Error(`알 수 없는 TTS 엔진: ${engine}`)
  }
  return { file, seconds: durationOf(out) }
}
