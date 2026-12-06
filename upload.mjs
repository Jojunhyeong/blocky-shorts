// 유튜브 업로드(YouTube Data API v3, 이어 올리기). 필요 환경변수: YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN
//   node upload.mjs out/short.mp4 --title "..." --description "..." [--publish-at 2026-12-07T23:00:00Z] [--thumbnail t.png]
// 항상 비공개(private)로 올리고, publishAt 이 있으면 그 시각에 유튜브가 공개로 바꾼다.
// 주의: API 심사를 받지 않은 프로젝트로 올린 영상은 공개 시각이 와도 비공개로 묶일 수 있다(YouTube 정책).
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

let token = null
export async function accessToken() {
  if (token && token.exp > Date.now() + 60_000) return token.value
  for (const k of ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN']) if (!process.env[k]) throw new Error(`${k} 가 없습니다`)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.YT_CLIENT_ID,
      client_secret: process.env.YT_CLIENT_SECRET,
      refresh_token: process.env.YT_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  })
  const j = await res.json()
  if (!res.ok) throw new Error(`유튜브 토큰 발급 실패: ${j.error} ${j.error_description ?? ''} (refresh token 이 만료됐으면 tools/yt-auth.mjs 로 다시 발급)`)
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return token.value
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function uploadVideo(file, { title, description, tags = [], publishAt, short = false, publicNow = false }) {
  const size = statSync(file).size
  const snippet = {
    title: title.slice(0, 100),
    description: description.slice(0, 4900),
    tags: tags.slice(0, 15),
    categoryId: '1', // Film & Animation
    defaultLanguage: 'en',
    defaultAudioLanguage: 'en',
  }
  const status = {
    privacyStatus: publicNow ? 'public' : 'private',
    selfDeclaredMadeForKids: false, // 전 연령 대상(아동 전용 아님)
    containsSyntheticMedia: true, // AI 도구로 만든 영상임을 밝힌다
    embeddable: true,
  }
  if (publishAt && !publicNow) status.publishAt = publishAt
  for (let attempt = 1; ; attempt++) {
    try {
      const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await accessToken()}`,
          'content-type': 'application/json; charset=utf-8',
          'x-upload-content-length': String(size),
          'x-upload-content-type': 'video/mp4',
        },
        body: JSON.stringify({ snippet, status }),
      })
      if (!init.ok) throw Object.assign(new Error(`업로드 시작 실패 HTTP ${init.status}: ${(await init.text()).slice(0, 400)}`), { status: init.status })
      const put = await fetch(init.headers.get('location'), {
        method: 'PUT',
        headers: { 'content-type': 'video/mp4', 'content-length': String(size) },
        body: readFileSync(file),
      })
      const body = await put.text()
      if (!put.ok) throw Object.assign(new Error(`업로드 실패 HTTP ${put.status}: ${body.slice(0, 400)}`), { status: put.status })
      const video = JSON.parse(body)
      console.log(`업로드 완료${short ? '(쇼츠)' : ''}: https://youtu.be/${video.id} (${video.status?.privacyStatus}${publishAt && !publicNow ? `, 공개 예약 ${publishAt}` : ''})`)
      return video
    } catch (e) {
      const retry = !e.status || e.status >= 500 || e.status === 429
      if (!retry || attempt >= 4) throw e
      console.log(`  업로드 다시 시도(${attempt}): ${e.message}`)
      await sleep(10_000 * attempt)
    }
  }
}

// 썸네일(롱폼). 채널 전화번호 인증 전에는 거절될 수 있어서 실패해도 경고만 한다
export async function setThumbnail(videoId, png) {
  const res = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'image/png' },
    body: readFileSync(png),
  })
  if (!res.ok) {
    console.log(`  경고: 썸네일 설정 실패 HTTP ${res.status} ${(await res.text()).slice(0, 200)} (채널 인증 전이면 Studio 에서 직접 올리세요)`)
    return false
  }
  console.log('  썸네일 설정 완료')
  return true
}

// 영상별 조회수(내 채널 영상, youtube.readonly 권한). 실패하면 빈 객체
export async function videoStats(ids) {
  const out = {}
  for (let i = 0; i < ids.length; i += 50) {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.slice(i, i + 50).join(',')}`, {
      headers: { authorization: `Bearer ${await accessToken()}` },
    })
    if (!res.ok) {
      console.log(`  경고: 조회수 조회 실패 HTTP ${res.status}`)
      return out
    }
    for (const v of (await res.json()).items ?? []) out[v.id] = Number(v.statistics?.viewCount ?? 0)
  }
  return out
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined)
  const file = args[0]
  const v = await uploadVideo(file, { title: opt('--title') ?? 'Untitled', description: opt('--description') ?? '', publishAt: opt('--publish-at') })
  if (opt('--thumbnail')) await setThumbnail(v.id, opt('--thumbnail'))
}
