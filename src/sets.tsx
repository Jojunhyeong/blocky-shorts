import React, { createContext, useContext, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, InstancedMesh, MeshBasicMaterial, Object3D, RepeatWrapping, SRGBColorSpace } from 'three'
import { Block } from './Block'
import { blockTexture, smoothTexture, type PixelKind } from './pixel'
import { useLook } from './style'
import type { SetName } from './story'
import type { Vec3 } from './timeline'

// 컷마다 바뀌는 환경: 시간대(낮·저녁·밤)와 눈
export type TimeOfDay = 'day' | 'evening' | 'night'
interface Env {
  time: TimeOfDay
  snow: boolean
  t: number
}
const EnvCtx = createContext<Env>({ time: 'day', snow: false, t: 0 })
const useEnv = () => useContext(EnvCtx)

const Floor: React.FC<{ color: string; kind?: PixelKind; size?: number; y?: number; outdoor?: boolean }> = ({ color, kind = 'grass', size = 60, y = 0, outdoor }) => {
  const { snow } = useEnv()
  const look = useLook()
  const c = outdoor && snow ? '#eef3f8' : color
  const k = outdoor && snow ? 'noise' : kind
  return (
    <mesh position={[0, y - 0.5, 0]} receiveShadow>
      <boxGeometry args={[size, 1, size]} />
      {look === 'plastic' ? <meshStandardMaterial map={smoothTexture(k, c, size / 2, size / 2)} roughness={0.85} /> : <meshLambertMaterial map={blockTexture(k, c, size, size)} />}
    </mesh>
  )
}

const SKY: Record<TimeOfDay, (day: string) => string> = { day: (d) => d, evening: () => '#ff9a62', night: () => '#0d1b3d' }

// 조명: 낮은 밝게, 저녁은 주황빛 낮은 해, 밤은 푸른 달빛(+실내는 따뜻한 전등)
const Lights: React.FC<{ sky: string; fog?: boolean; indoor?: boolean }> = ({ sky, fog = true, indoor }) => {
  const { time, snow } = useEnv()
  const bg = indoor ? sky : snow && time === 'day' ? '#c9d6e3' : SKY[time](sky)
  const hemi = time === 'night' ? ['#c3d0ff', '#4a5a7a', indoor ? 0.85 : 1.15] : time === 'evening' ? ['#ffd8b0', '#7a5a4a', 1.15] : ['#ffffff', '#b7d9a8', 1.45]
  const sun = time === 'night' ? { pos: [-8, 12, 6], color: '#c8d4ff', i: 0.75 } : time === 'evening' ? { pos: [-12, 5, 8], color: '#ffb36b', i: 1.0 } : { pos: [8, 14, 10], color: '#ffffff', i: 1.2 }
  return (
    <>
      <color attach="background" args={[bg]} />
      {fog ? <fog attach="fog" args={[bg, 24, 55]} /> : null}
      <hemisphereLight args={hemi as [string, string, number]} />
      <directionalLight
        position={sun.pos as Vec3}
        color={sun.color}
        intensity={sun.i}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      {/* 밤엔 얼굴이 어둡게 묻히지 않도록 카메라 쪽에서 약한 보조광 */}
      {time === 'night' ? <directionalLight position={[0, 5, 14]} color="#e6ecff" intensity={0.9} /> : null}
      {indoor && time === 'night' ? <pointLight position={[0, 6, 2]} color="#ffd59a" intensity={30} distance={22} decay={1.6} /> : null}
    </>
  )
}

// 밤하늘: 달과 별(위치는 고정 씨앗으로 매번 같다)
const NightSky: React.FC = () => {
  const { time } = useEnv()
  const stars = useMemo(() => {
    let s = 7
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    return Array.from({ length: 60 }, () => [(r() - 0.5) * 80, 10 + r() * 22, -30 - r() * 8] as Vec3)
  }, [])
  if (time !== 'night') return null
  return (
    <>
      <mesh position={[-14, 20, -34]}>
        <boxGeometry args={[3.2, 3.2, 0.5]} />
        <meshBasicMaterial color="#fff6d5" fog={false} />
      </mesh>
      {stars.map((p, i) => (
        <mesh key={i} position={p}>
          <boxGeometry args={[0.22, 0.22, 0.05]} />
          <meshBasicMaterial color="#ffffff" fog={false} />
        </mesh>
      ))}
    </>
  )
}

// 내리는 눈: 블록 조각 수백 개를 인스턴스 하나로
const Snowfall: React.FC = () => {
  const { snow, t } = useEnv()
  const ref = useRef<InstancedMesh>(null)
  const N = 320
  const seeds = useMemo(() => {
    let s = 11
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    return Array.from({ length: N }, () => ({ x: (r() - 0.5) * 34, z: -8 + r() * 20, y: r() * 14, v: 0.8 + r() * 0.8, w: r() * 6 }))
  }, [])
  const geo = useMemo(() => new BoxGeometry(0.11, 0.11, 0.11), [])
  const mat = useMemo(() => new MeshBasicMaterial({ color: '#ffffff' }), [])
  useLayoutEffect(() => {
    if (!ref.current) return
    const o = new Object3D()
    seeds.forEach((d, i) => {
      const y = (((d.y - t * d.v) % 14) + 14) % 14
      o.position.set(d.x + Math.sin(t * 0.8 + d.w) * 0.4, y, d.z)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [t, seeds])
  if (!snow) return null
  return <instancedMesh ref={ref} args={[geo, mat, N]} />
}

const Tree: React.FC<{ at: Vec3; s?: number }> = ({ at, s = 1 }) => {
  const { snow } = useEnv()
  return (
    <group position={at} scale={s}>
      <Block size={[1, 3, 1]} color="#9a6a3b" position={[0, 1.5, 0]} pixel="log" />
      <Block size={[3, 2.4, 3]} color="#40c057" position={[0, 4, 0]} pixel="leaves" />
      <Block size={[1.8, 1, 1.8]} color={snow ? '#f1f3f5' : '#51cf66'} position={[0, 5.7, 0]} pixel={snow ? 'noise' : 'leaves'} />
      {snow ? <Block size={[3.05, 0.25, 3.05]} color="#f1f3f5" position={[0, 5.25, 0]} edges={false} /> : null}
    </group>
  )
}

// 거리의 집 한 채: 몸통 + 지붕 + 문 + 창문(밤엔 노랗게 켜진다)
const House: React.FC<{ x: number; wall: string; roof: string; w?: number }> = ({ x, wall, roof, w = 6 }) => {
  const { time, snow } = useEnv()
  const lit = time === 'night'
  const win = lit ? '#ffd76a' : '#a5d8ff'
  const glow = lit ? '#b8860b' : undefined
  return (
    <group position={[x, 0, -7]}>
      <Block size={[w, 5, 4]} color={wall} position={[0, 2.5, 0]} pixel="planks" />
      <Block size={[w + 0.6, 0.8, 4.6]} color={snow ? '#f1f3f5' : roof} position={[0, 5.4, 0]} pixel={snow ? 'noise' : 'brick'} />
      <Block size={[1.3, 2.4, 0.2]} color="#8b5a2b" position={[-w / 4, 1.2, 2.05]} pixel="planks" />
      <Block size={[1.6, 1.3, 0.2]} color={win} position={[w / 4, 2.8, 2.05]} emissive={glow} />
      <Block size={[1.6, 1.0, 0.2]} color={win} position={[-w / 4, 3.9, 2.05]} emissive={glow} />
    </group>
  )
}

const Lamp: React.FC<{ x: number; z: number }> = ({ x, z }) => {
  const { time } = useEnv()
  const on = time !== 'day'
  return (
    <group position={[x, 0, z]}>
      <Block size={[0.25, 4, 0.25]} color="#495057" position={[0, 2, 0]} />
      <Block size={[0.7, 0.4, 0.7]} color="#fff3bf" position={[0, 4.1, 0]} emissive={on ? '#ffd43b' : undefined} />
      {on ? <pointLight position={[0, 3.8, 0.6]} color="#ffd59a" intensity={18} distance={10} decay={1.5} /> : null}
    </group>
  )
}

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
      <NightSky />
      <Clouds />
      <Floor color="#6fcf5a" outdoor />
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
    <NightSky />
    <Clouds />
    <Floor color="#7bd365" outdoor />
    <Block size={[3.4, 0.08, 60]} color="#e9c46a" position={[7.5, 0.04, 0]} edges={false} shadow={false} pixel="stone" />
    <Bench x={0} />
    <Lamp x={-3.2} z={-1.2} />
    <Tree at={[-6, 0, -4]} />
    <Tree at={[5.5, 0, -6]} />
    <Tree at={[-12, 0, -9]} s={1.2} />
    <Tree at={[13, 0, -10]} s={1.1} />
    <Tree at={[-2, 0, -12]} s={0.9} />
  </>
)

// 실내 창문: 낮엔 하늘색, 저녁엔 주황, 밤엔 남색
const Window: React.FC<{ position: Vec3; w?: number; h?: number }> = ({ position, w = 3.6, h = 2.4 }) => {
  const { time } = useEnv()
  const c = time === 'night' ? '#1b2f5e' : time === 'evening' ? '#ffb27a' : '#a5d8ff'
  return (
    <>
      <Block size={[w, h, 0.2]} color={c} position={position} emissive={time === 'night' ? '#0b1530' : undefined} />
      <Block size={[w + 0.3, 0.25, 0.3]} color="#ffffff" position={[position[0], position[1] - h / 2 - 0.1, position[2] + 0.1]} />
    </>
  )
}

// 방: 뒷벽·옆벽, 창문, 침대(왼쪽, 걸터앉는 높이 SEAT), 책상(오른쪽)
const Room: React.FC = () => (
  <>
    <Lights sky="#2b2d42" fog={false} indoor />
    <Floor color="#d4a26a" kind="planks" size={40} />
    <Block size={[30, 9, 0.5]} color="#f6e7cb" position={[0, 4.5, -4]} edges={false} pixel="planks" />
    <Block size={[0.5, 9, 20]} color="#e9d8b4" position={[-9, 4.5, 4]} edges={false} />
    <Block size={[0.5, 9, 20]} color="#e9d8b4" position={[9, 4.5, 4]} edges={false} />
    <Window position={[0, 4.4, -3.7]} />
    <Block size={[3.2, 0.45, 5]} color="#7f5539" position={[-5.6, 0.22, -1.4]} />
    <Block size={[3.0, 0.2, 4.8]} color="#f8f9fa" position={[-5.6, 0.5, -1.4]} />
    <Block size={[1.4, 0.3, 0.9]} color="#ffffff" position={[-5.6, 0.75, -3.3]} />
    <Block size={[3.05, 0.22, 3]} color="#4dabf7" position={[-5.6, 0.62, -0.4]} />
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
      <Lights sky="#ffe8cc" fog={false} indoor />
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
      <Block size={[5, 1.1, 1]} color="#c07a3d" position={[0, 0.55, -1.2]} pixel="planks" />
      <Block size={[5.2, 0.15, 1.2]} color="#8b5a2b" position={[0, 1.17, -1.2]} pixel="planks" />
      {[[-1.8, '#ffd43b'], [-1.35, '#4dabf7'], [-1.58, '#ff6b6b']].map(([x, c], i) => (
        <Block key={i} size={[0.4, 0.4, 0.4]} color={c as string} position={[x as number, 1.45 + (i === 2 ? 0.4 : 0), -1.2]} pixel="noise" />
      ))}
    </>
  )
}

// 교실: 뒷벽 칠판, 선생님 책상(오른쪽 뒤), 학생 책상 4개(앉는 자리 x -4.5/-1.5/1.5/4.5, z -0.6, 카메라 쪽을 봄)
const School: React.FC = () => (
  <>
    <Lights sky="#fff4e0" fog={false} indoor />
    <Floor color="#e0b884" kind="planks" size={40} />
    <Block size={[30, 10, 0.5]} color="#cfe8d5" position={[0, 5, -4.75]} edges={false} />
    <Block size={[0.5, 10, 20]} color="#bfe0c8" position={[-9, 5, 4]} edges={false} />
    <Block size={[0.5, 10, 20]} color="#bfe0c8" position={[9, 5, 4]} edges={false} />
    <Block size={[8, 2.8, 0.2]} color="#2f4f3a" position={[-1, 3.4, -4.45]} />
    <Block size={[8.4, 0.25, 0.4]} color="#9c6644" position={[-1, 1.9, -4.35]} />
    {[[-3.5, 3.9], [-2.6, 3.2], [0.4, 3.7], [1.6, 3.0]].map(([x, y], i) => (
      <Block key={i} size={[1.6 - i * 0.2, 0.08, 0.05]} color="#f8f9fa" position={[x, y, -4.32]} edges={false} />
    ))}
    <Window position={[6.5, 4.2, -4.4]} w={2.6} h={2.2} />
    <Block size={[2.6, 1.1, 1.2]} color="#9c6644" position={[5.2, 0.55, -2.8]} pixel="planks" />
    {[-4.5, -1.5, 1.5, 4.5].map((x) => (
      <group key={x}>
        <Block size={[0.9, 0.12, 0.9]} color="#e8590c" position={[x, 0.5, -0.65]} />
        <Block size={[0.9, 0.9, 0.12]} color="#e8590c" position={[x, 1.0, -1.08]} />
        <Block size={[1.6, 0.12, 0.9]} color="#d9a066" position={[x, 1.25, 0.25]} pixel="planks" />
        <Block size={[1.5, 1.2, 0.1]} color="#c07a3d" position={[x, 0.62, 0.68]} pixel="planks" />
      </group>
    ))}
  </>
)

// 부엌: 뒷벽 조리대·오븐·냉장고, 가운데 식탁(앉는 자리 [-2.2, 0.5] face 90 / [2.2, 0.5] face -90)
const Kitchen: React.FC = () => (
  <>
    <Lights sky="#fff4e0" fog={false} indoor />
    <Floor color="#d8dde3" kind="stone" size={40} />
    <Block size={[30, 10, 0.5]} color="#fff3e0" position={[0, 5, -4.75]} edges={false} pixel="brick" />
    <Block size={[0.5, 10, 20]} color="#ffe8cc" position={[-9, 5, 4]} edges={false} />
    <Block size={[0.5, 10, 20]} color="#ffe8cc" position={[9, 5, 4]} edges={false} />
    <Block size={[11, 1.3, 1.2]} color="#f1f3f5" position={[-1.5, 0.65, -3.9]} />
    <Block size={[11.2, 0.15, 1.4]} color="#868e96" position={[-1.5, 1.37, -3.9]} pixel="stone" />
    <Block size={[1.8, 1.3, 0.1]} color="#343a40" position={[1.5, 0.7, -3.28]} />
    <Block size={[1.2, 0.6, 0.05]} color="#ff922b" position={[1.5, 0.7, -3.22]} emissive="#7a3a00" />
    <Block size={[2, 4.2, 1.6]} color="#f8f9fa" position={[6.2, 2.1, -3.7]} />
    <Block size={[0.12, 1.2, 0.1]} color="#adb5bd" position={[5.4, 2.6, -2.85]} />
    <Window position={[-3.5, 4.2, -4.4]} w={3} h={2} />
    <Block size={[3.2, 0.18, 1.8]} color="#c07a3d" position={[0, 1.15, 0.5]} pixel="planks" />
    {[[-1.4, -0.2], [1.4, -0.2], [-1.4, 1.2], [1.4, 1.2]].map(([x, z], i) => (
      <Block key={i} size={[0.18, 1.1, 0.18]} color="#8b5a2b" position={[x, 0.55, z]} />
    ))}
    {[-1, 1].map((s) => (
      <group key={s}>
        <Block size={[0.9, 0.12, 0.9]} color="#4dabf7" position={[s * 2.2, 0.5, 0.5]} />
        <Block size={[0.12, 0.9, 0.9]} color="#4dabf7" position={[s * 2.62, 1.0, 0.5]} />
      </group>
    ))}
  </>
)

// 하늘의 구름(플라스틱 화풍, 낮·저녁만). 둥근 덩어리 몇 개를 멀리 띄운다
const Clouds: React.FC = () => {
  const look = useLook()
  const { time } = useEnv()
  if (look !== 'plastic' || time === 'night') return null
  const puffs: [number, number, number, number][] = [[-18, 17, -34, 1.2], [-4, 20, -38, 1], [12, 16, -33, 1.4], [24, 19, -36, 0.9], [-28, 14, -30, 0.8]]
  return (
    <>
      {puffs.map(([x, y, z, k], i) => (
        <group key={i} position={[x, y, z]} scale={k}>
          <Block size={[5, 1.6, 2]} color="#ffffff" shadow={false} />
          <Block size={[2.6, 1.8, 2]} color="#ffffff" position={[-0.8, 0.9, 0]} shadow={false} />
          <Block size={[2, 1.4, 2]} color="#ffffff" position={[1.3, 0.7, 0]} shadow={false} />
        </group>
      ))}
    </>
  )
}

// 유리창 격자 질감(빌딩)
const windowTex = new Map<string, CanvasTexture>()
function windows(color: string, lit: boolean, rx: number, ry: number) {
  const key = `${color}|${lit}|${rx}|${ry}`
  const hit = windowTex.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = color
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = lit ? '#ffe08a' : '#9fd3ff'
  g.fillRect(8, 10, 48, 40)
  g.fillStyle = lit ? '#fff3c4' : '#d6eeff'
  g.fillRect(10, 12, 14, 36)
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(rx, ry)
  t.colorSpace = SRGBColorSpace
  windowTex.set(key, t)
  return t
}

const Tower: React.FC<{ x: number; z: number; w: number; h: number; color: string }> = ({ x, z, w, h, color }) => {
  const { time } = useEnv()
  const lit = time === 'night'
  const tex = windows(color, lit, Math.round(w / 1.6), Math.round(h / 1.8))
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, w * 0.8]} />
        <meshStandardMaterial map={tex} roughness={0.35} metalness={0.1} emissive={lit ? '#ffd76a' : '#000000'} emissiveMap={lit ? tex : null} emissiveIntensity={lit ? 0.6 : 0} />
      </mesh>
      <Block size={[w + 0.3, 0.4, w * 0.8 + 0.3]} color="#dee2e6" position={[0, h + 0.2, 0]} />
    </group>
  )
}

// 블록 자동차(둥근 차체, 창문, 바퀴)
export const Car: React.FC<{ x: number; z: number; color: string; flip?: boolean }> = ({ x, z, color, flip }) => (
  <group position={[x, 0, z]} rotation={[0, flip ? Math.PI : 0, 0]}>
    <Block size={[3.6, 0.9, 1.7]} color={color} position={[0, 0.75, 0]} />
    <Block size={[2, 0.8, 1.55]} color={color} position={[-0.2, 1.55, 0]} />
    <Block size={[1.9, 0.6, 1.6]} color="#a5d8ff" position={[-0.2, 1.55, 0]} />
    {[[-1.15, 0.85], [1.15, 0.85], [-1.15, -0.85], [1.15, -0.85]].map(([wx, wz], i) => (
      <Block key={i} size={[0.7, 0.7, 0.3]} color="#212529" position={[wx, 0.35, wz]} />
    ))}
    <Block size={[0.12, 0.25, 0.5]} color="#fff3bf" position={[1.82, 0.85, 0.5]} edges={false} />
    <Block size={[0.12, 0.25, 0.5]} color="#fff3bf" position={[1.82, 0.85, -0.5]} edges={false} />
  </group>
)

// 도심 거리: 뒤로 고층 빌딩, 보도(z -3.7~0.6), 노란 중앙선 도로(z 1.5~7.5), 길가에 차
const City: React.FC = () => {
  const towers = [
    { w: 6, h: 18, c: '#5c7cfa' }, { w: 5, h: 12, c: '#ced4da' }, { w: 7, h: 24, c: '#4c6ef5' },
    { w: 5, h: 14, c: '#f1f3f5' }, { w: 6, h: 20, c: '#748ffc' }, { w: 5, h: 11, c: '#e9ecef' }, { w: 6, h: 16, c: '#91a7ff' },
  ]
  let x = -24
  return (
    <>
      <Lights sky="#8ecbff" />
      <NightSky />
      <Clouds />
      <Floor color="#7bd365" outdoor />
      <Block size={[80, 0.12, 4.3]} color="#dee2e6" position={[0, 0.06, -1.55]} edges={false} shadow={false} pixel="stone" />
      <Block size={[80, 0.2, 0.25]} color="#adb5bd" position={[0, 0.1, 0.62]} edges={false} shadow={false} />
      <Block size={[80, 0.1, 6.8]} color="#495057" position={[0, 0.05, 4.5]} edges={false} shadow={false} />
      <Block size={[80, 0.11, 0.12]} color="#fcc419" position={[0, 0.06, 4.38]} edges={false} shadow={false} />
      <Block size={[80, 0.11, 0.12]} color="#fcc419" position={[0, 0.06, 4.62]} edges={false} shadow={false} />
      {[-30, -20, -10, 0, 10, 20, 30].map((lx) => (
        <Block key={lx} size={[3, 0.11, 0.15]} color="#f8f9fa" position={[lx, 0.06, 2.6]} edges={false} shadow={false} />
      ))}
      {towers.map((t, i) => {
        const tx = x + t.w / 2
        x += t.w + 1.2
        return <Tower key={i} x={tx} z={-9 - (i % 2) * 2} w={t.w} h={t.h} color={t.c} />
      })}
      <Lamp x={-6} z={-3.4} />
      <Lamp x={7} z={-3.4} />
      <Tree at={[-13, 0, -3.6]} s={0.7} />
      <Tree at={[14, 0, -3.6]} s={0.7} />
      <Car x={-9} z={2.0} color="#e03131" />
      <Car x={10} z={2.0} color="#1c7ed6" flip />
      <Car x={3} z={6.6} color="#fab005" flip />
    </>
  )
}

export const SetScene: React.FC<{ set: SetName; time?: TimeOfDay; snow?: boolean; t: number }> = ({ set, time = 'day', snow = false, t }) => {
  const indoor = set === 'room' || set === 'shop' || set === 'school' || set === 'kitchen'
  return (
    <EnvCtx.Provider value={{ time, snow: snow && !indoor, t }}>
      {set === 'room' ? <Room /> : set === 'park' ? <Park /> : set === 'city' ? <City /> : set === 'shop' ? <Shop /> : set === 'school' ? <School /> : set === 'kitchen' ? <Kitchen /> : <Street />}
      <Snowfall />
    </EnvCtx.Provider>
  )
}
