import React, { useMemo } from 'react'
import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from 'three'
import { Block } from './Block'
import { blockTexture, type PixelKind } from './pixel'
import type { SetName } from './story'
import type { Vec3 } from './timeline'

// 체크무늬 바닥 텍스처
function useChecker(a: string, b: string, repeat: number, line = 'rgba(0,0,0,0.12)') {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? a : b
        g.fillRect(x * 32, y * 32, 32, 32)
        g.strokeStyle = line
        g.lineWidth = 2
        g.strokeRect(x * 32 + 1, y * 32 + 1, 30, 30)
      }
    const t = new CanvasTexture(c)
    t.magFilter = NearestFilter
    t.wrapS = t.wrapT = RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.colorSpace = SRGBColorSpace
    return t
  }, [a, b, repeat, line])
}

const Floor: React.FC<{ color: string; kind?: PixelKind; size?: number; y?: number }> = ({ color, kind = 'grass', size = 60, y = 0 }) => (
  <mesh position={[0, y - 0.5, 0]} receiveShadow>
    <boxGeometry args={[size, 1, size]} />
    <meshLambertMaterial map={blockTexture(kind, color, size, size)} />
  </mesh>
)

const Lights: React.FC<{ sky: string; fog?: boolean }> = ({ sky, fog = true }) => (
  <>
    <color attach="background" args={[sky]} />
    {fog ? <fog attach="fog" args={[sky, 24, 55]} /> : null}
    <hemisphereLight args={['#ffffff', '#b7d9a8', 1.45]} />
    <directionalLight
      position={[8, 14, 10]}
      intensity={1.2}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-16}
      shadow-camera-right={16}
      shadow-camera-top={16}
      shadow-camera-bottom={-16}
    />
  </>
)

const Tree: React.FC<{ at: Vec3; s?: number }> = ({ at, s = 1 }) => (
  <group position={at} scale={s}>
    <Block size={[1, 3, 1]} color="#9a6a3b" position={[0, 1.5, 0]} pixel="log" />
    <Block size={[3, 2.4, 3]} color="#40c057" position={[0, 4, 0]} pixel="leaves" />
    <Block size={[1.8, 1, 1.8]} color="#51cf66" position={[0, 5.7, 0]} pixel="leaves" />
  </group>
)

// 거리의 집 한 채: 몸통 + 지붕 + 문 + 창문
const House: React.FC<{ x: number; wall: string; roof: string; w?: number }> = ({ x, wall, roof, w = 6 }) => (
  <group position={[x, 0, -7]}>
    <Block size={[w, 5, 4]} color={wall} position={[0, 2.5, 0]} pixel="planks" />
    <Block size={[w + 0.6, 0.8, 4.6]} color={roof} position={[0, 5.4, 0]} pixel="brick" />
    <Block size={[1.3, 2.4, 0.2]} color="#8b5a2b" position={[-w / 4, 1.2, 2.05]} pixel="planks" />
    <Block size={[1.6, 1.3, 0.2]} color="#a5d8ff" position={[w / 4, 2.8, 2.05]} />
    <Block size={[1.6, 1.0, 0.2]} color="#a5d8ff" position={[-w / 4, 3.9, 2.05]} edges />
  </group>
)

const Lamp: React.FC<{ x: number; z: number }> = ({ x, z }) => (
  <group position={[x, 0, z]}>
    <Block size={[0.25, 4, 0.25]} color="#495057" position={[0, 2, 0]} />
    <Block size={[0.7, 0.4, 0.7]} color="#fff3bf" position={[0, 4.1, 0]} />
  </group>
)

const Street: React.FC = () => {
  const houses = [
    { wall: '#e8590c', roof: '#5c3b28' },
    { wall: '#f1f3f5', roof: '#364fc7' },
    { wall: '#c2a07a', roof: '#7f3b2c' },
    { wall: '#74c0fc', roof: '#343a40' },
    { wall: '#ffd8a8', roof: '#2b8a3e' },
    { wall: '#b197fc', roof: '#495057' },
  ]
  return (
    <>
      <Lights sky="#8fd3ff" />
      <Floor color="#6fcf5a" />
      {/* 인도와 차도 */}
      <Block size={[80, 0.1, 4.5]} color="#ced4da" position={[0, 0.05, -1.5]} edges={false} shadow={false} pixel="stone" />
      <Block size={[80, 0.1, 6]} color="#5c636a" position={[0, 0.04, 4.5]} edges={false} shadow={false} pixel="noise" />
      {[-30, -22, -14, -6, 2, 10, 18, 26].map((x) => (
        <Block key={x} size={[3, 0.11, 0.3]} color="#f8f9fa" position={[x, 0.06, 4.5]} edges={false} shadow={false} />
      ))}
      {houses.map((h, i) => (
        <House key={i} x={(i - 2.5) * 7.2} wall={h.wall} roof={h.roof} />
      ))}
      <Lamp x={-5} z={-3.4} />
      <Lamp x={6} z={-3.4} />
      <Tree at={[-12, 0, -3.6]} s={0.8} />
      <Tree at={[13, 0, -3.6]} s={0.8} />
    </>
  )
}

// 벤치: 앉는 자리는 x 중심 0, z = -0.25, 높이 SEAT
export const Bench: React.FC<{ x: number; w?: number }> = ({ x, w = 4.5 }) => (
  <group position={[x, 0, 0]}>
    <Block size={[w, 0.18, 1]} color="#c07a3d" position={[0, 0.46, -0.2]} pixel="planks" />
    <Block size={[w, 0.9, 0.18]} color="#c07a3d" position={[0, 1.1, -0.75]} pixel="planks" />
    {[-1, 1].map((s) => (
      <Block key={s} size={[0.2, 0.46, 0.9]} color="#343a40" position={[s * (w / 2 - 0.3), 0.23, -0.2]} />
    ))}
  </group>
)

const Park: React.FC = () => (
  <>
    <Lights sky="#9fdcff" />
    <Floor color="#7bd365" />
    <Block size={[3.4, 0.08, 60]} color="#e9c46a" position={[7.5, 0.04, 0]} edges={false} shadow={false} pixel="stone" />
    <Bench x={0} />
    <Tree at={[-6, 0, -4]} />
    <Tree at={[5.5, 0, -6]} />
    <Tree at={[-12, 0, -9]} s={1.2} />
    <Tree at={[13, 0, -10]} s={1.1} />
    <Tree at={[-2, 0, -12]} s={0.9} />
  </>
)

// 방: 뒷벽·옆벽, 창문, 침대(왼쪽, 걸터앉는 높이 SEAT), 책상(오른쪽)
const Room: React.FC = () => (
  <>
    <Lights sky="#2b2d42" fog={false} />
    <Floor color="#d4a26a" kind="planks" size={40} />
    <Block size={[30, 9, 0.5]} color="#f6e7cb" position={[0, 4.5, -4]} edges={false} pixel="planks" />
    <Block size={[0.5, 9, 20]} color="#e9d8b4" position={[-9, 4.5, 4]} edges={false} />
    <Block size={[0.5, 9, 20]} color="#e9d8b4" position={[9, 4.5, 4]} edges={false} />
    <Block size={[3.6, 2.4, 0.2]} color="#a5d8ff" position={[0, 4.4, -3.7]} />
    <Block size={[3.9, 0.25, 0.3]} color="#ffffff" position={[0, 3.1, -3.6]} />
    {/* 침대 */}
    <Block size={[3.2, 0.45, 5]} color="#7f5539" position={[-5.6, 0.22, -1.4]} />
    <Block size={[3.0, 0.2, 4.8]} color="#f8f9fa" position={[-5.6, 0.5, -1.4]} />
    <Block size={[1.4, 0.3, 0.9]} color="#ffffff" position={[-5.6, 0.75, -3.3]} />
    <Block size={[3.05, 0.22, 3]} color="#4dabf7" position={[-5.6, 0.62, -0.4]} />
    {/* 책상과 의자 */}
    <Block size={[3, 0.2, 1.6]} color="#9c6644" position={[5.5, 1.6, -3]} />
    {[-1, 1].map((s) => (
      <Block key={s} size={[0.2, 1.5, 1.4]} color="#7f5539" position={[5.5 + s * 1.3, 0.75, -3]} />
    ))}
    <Block size={[1.2, 0.8, 0.1]} color="#212529" position={[5.5, 2.2, -3.5]} />
    <Block size={[3.5, 0.05, 2.6]} color="#e03131" position={[0, 0.03, 0.6]} edges={false} shadow={false} />
  </>
)

// 글자 간판(캔버스 텍스처를 판에 붙임)
const Sign: React.FC<{ text: string; position: Vec3; w: number; h: number; bg: string; fg: string }> = ({ text, position, w, h, bg, fg }) => {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = Math.round((1024 * h) / w)
    const g = c.getContext('2d')!
    g.fillStyle = bg
    g.fillRect(0, 0, c.width, c.height)
    g.strokeStyle = 'rgba(0,0,0,0.35)'
    g.lineWidth = 16
    g.strokeRect(8, 8, c.width - 16, c.height - 16)
    g.fillStyle = fg
    g.font = `900 ${Math.round(c.height * 0.5)}px 'Noto Sans CJK KR', sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, c.width / 2, c.height / 2 + 4)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return t
  }, [text, w, h, bg, fg])
  return (
    <mesh position={position}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  )
}

const TOY = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc', '#ffa94d', '#f783ac']

// 블록 가게: 뒷벽 선반에 알록달록 블록, 앞에 계산대. 주인은 계산대 뒤(z≈-2.3), 손님은 앞(z≈0.3)
const Shop: React.FC = () => {
  const shelfBlocks: { p: Vec3; c: string; s: number }[] = []
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 9; i++) {
      const x = -6 + i * 1.5 + (row % 2) * 0.4
      if (Math.abs(x) < 2.2 && row === 2) continue
      shelfBlocks.push({ p: [x, 1.6 + row * 1.5, -4.1], c: TOY[(i + row * 3) % TOY.length], s: 0.5 + ((i * 7 + row) % 3) * 0.15 })
    }
  return (
    <>
      <Lights sky="#ffe8cc" fog={false} />
      <Floor color="#d9a066" kind="planks" size={40} />
      <Block size={[30, 10, 0.5]} color="#f4d9a8" position={[0, 5, -4.75]} edges={false} pixel="planks" />
      <Block size={[0.5, 10, 20]} color="#eac58f" position={[-8.5, 5, 4]} edges={false} pixel="planks" />
      <Block size={[0.5, 10, 20]} color="#eac58f" position={[8.5, 5, 4]} edges={false} pixel="planks" />
      {[0, 1, 2].map((row) => (
        <Block key={row} size={[14, 0.18, 1]} color="#a0622d" position={[0, 1.2 + row * 1.5, -4.1]} pixel="planks" />
      ))}
      {shelfBlocks.map((b, i) => (
        <Block key={i} size={[b.s, b.s, b.s]} color={b.c} position={[b.p[0], b.p[1] + b.s / 2, b.p[2]]} pixel="noise" />
      ))}
      <Sign text="BIX'S BLOCK SHOP" position={[0, 5.95, -4.45]} w={7.5} h={1.2} bg="#ff6b6b" fg="#ffffff" />
      <Sign text="OPEN" position={[-6, 5.95, -4.45]} w={2} h={0.8} bg="#69db7c" fg="#1b4332" />
      {/* 계산대 */}
      <Block size={[5, 1.1, 1]} color="#c07a3d" position={[0, 0.55, -1.2]} pixel="planks" />
      <Block size={[5.2, 0.15, 1.2]} color="#8b5a2b" position={[0, 1.17, -1.2]} pixel="planks" />
      {[[-1.8, '#ffd43b'], [-1.35, '#4dabf7'], [-1.58, '#ff6b6b']].map(([x, c], i) => (
        <Block key={i} size={[0.4, 0.4, 0.4]} color={c as string} position={[x as number, 1.45 + (i === 2 ? 0.4 : 0), -1.2]} pixel="noise" />
      ))}
    </>
  )
}

export const SetScene: React.FC<{ set: SetName }> = ({ set }) =>
  set === 'room' ? <Room /> : set === 'park' ? <Park /> : set === 'shop' ? <Shop /> : <Street />
