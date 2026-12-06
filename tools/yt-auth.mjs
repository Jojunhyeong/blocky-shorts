// 유튜브 업로드용 refresh token 을 한 번 발급받는 스크립트(내 컴퓨터에서 실행).
//   node yt-auth.mjs
// 1) 클라이언트 ID·보안 비밀번호를 물어본다(화면에 남기지 않으려고 직접 입력받는다)
// 2) 브라우저가 열리면 유튜브 채널 계정으로 로그인 → 허용
//    "확인되지 않은 앱" 경고가 나오면 고급 → (앱 이름)(으)로 이동
// 3) 연결된 채널 이름을 보여 주고, refresh token 을 같은 폴더의 yt-refresh-token.txt 에 저장한다
//    그 값을 GitHub 저장소 Settings → Secrets 의 YT_REFRESH_TOKEN 에 넣고 파일은 지운다
// Node 18 이상이 필요합니다. 추가 설치는 없습니다.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { exec } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'

const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly']

const rl = createInterface({ input: process.stdin, output: process.stdout })
const clientId = (await rl.question('클라이언트 ID: ')).trim()
const clientSecret = (await rl.question('클라이언트 보안 비밀번호: ')).trim()
rl.close()
if (!clientId || !clientSecret) {
  console.error('클라이언트 ID와 보안 비밀번호가 둘 다 필요합니다.')
  process.exit(1)
}

const verifier = randomBytes(32).toString('base64url')
const challenge = createHash('sha256').update(verifier).digest('base64url')
const state = randomBytes(16).toString('hex')

const server = createServer()
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const redirectUri = `http://127.0.0.1:${server.address().port}`

const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  })

const code = await new Promise((resolve, reject) => {
  server.on('request', (req, res) => {
    const u = new URL(req.url, redirectUri)
    if (u.pathname !== '/') return res.end()
    const err = u.searchParams.get('error')
    const got = u.searchParams.get('code')
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    if (err || !got || u.searchParams.get('state') !== state) {
      res.end('<h2>로그인이 완료되지 않았습니다. 터미널을 확인하세요.</h2>')
      reject(new Error(`로그인 실패: ${err ?? '응답이 올바르지 않음'}`))
    } else {
      res.end('<h2>완료됐습니다. 이 창을 닫고 터미널로 돌아가세요.</h2>')
      resolve(got)
    }
  })
  console.log('\n브라우저에서 로그인하세요. 창이 안 열리면 아래 주소를 직접 여세요:\n' + authUrl + '\n')
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open'
  exec(`${opener} "${authUrl}"`)
})
server.close()

const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  }),
})
const tok = await tokenRes.json()
if (!tokenRes.ok || !tok.refresh_token) {
  console.error('토큰 교환 실패:', tok.error ?? tokenRes.status, tok.error_description ?? '')
  process.exit(1)
}

const ch = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
  headers: { authorization: `Bearer ${tok.access_token}` },
}).then((r) => r.json())
const name = ch.items?.[0]?.snippet?.title
console.log(name ? `연결된 채널: ${name}` : '주의: 이 계정에 유튜브 채널이 없습니다. 채널을 가진 계정으로 다시 실행하세요.')

writeFileSync('yt-refresh-token.txt', tok.refresh_token + '\n', { mode: 0o600 })
console.log('refresh token 을 yt-refresh-token.txt 에 저장했습니다.')
console.log('GitHub Secrets 의 YT_REFRESH_TOKEN 에 넣은 뒤 이 파일은 지우세요.')
