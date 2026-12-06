// 소리 없는 한 장짜리 그림(프로필 사진, 썸네일 시안). 컷 하나를 Square(800×800)·Story·StoryLong 구도로 찍는다
//   node still.mjs art/profile.json
// JSON 모양: { "comp": "Square", "out": "out/profile-a.png", "cast": {...}, "shots": [ { "set", "cam", "actors" } ] }
// shots 가 여러 개면 컷마다 한 장씩 out 이름 뒤에 -1, -2 를 붙여 찍는다
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'))
// 크롬은 headless 셸이어야 한다. 일반 크롬(google-chrome)은 프레임 일부가 깨져 영상이 깜빡였다.
// CHROME 을 비우면 Remotion 이 자기 headless 셸을 내려받아 쓴다(GitHub Actions 등)
const browserExecutable = process.env.CHROME || null
const chromiumOptions = { gl: process.env.GL ?? 'swangle' }
const serveUrl = await bundle({ entryPoint: resolve('src/index.ts'), publicDir: resolve('public') })

for (const [i, shot] of spec.shots.entries()) {
  const timeline = {
    title: '', cast: spec.cast, fps: 30, total: 1,
    shots: [{ say: '', ...shot, start: 0, dur: 1, audio: '', chunks: [] }],
  }
  const inputProps = { timeline }
  const composition = await selectComposition({ serveUrl, id: spec.comp ?? 'Square', inputProps, browserExecutable, chromiumOptions })
  const output = spec.shots.length > 1 ? spec.out.replace(/\.png$/, `-${i + 1}.png`) : spec.out
  await renderStill({ composition, serveUrl, output, frame: 15, inputProps, browserExecutable, chromiumOptions })
  console.log(output)
}
