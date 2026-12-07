import React, { useMemo } from 'react'
import { BoxGeometry, CanvasTexture, EdgesGeometry, SRGBColorSpace } from 'three'
import { faceTexture } from './pixel'
import { Item } from './items'
import { Block } from './Block'
import type { CastMember, Mood, Pose } from './story'
import { AGE_SIZE } from './story'
import { useLook } from './style'
import { hdFace } from './face'

const H = 1.1 // 머리 크기(몸보다 살짝 큰 귀여운 비율)

// 머리: 앞면에만 픽셀 얼굴 텍스처, 나머지 면은 피부색
// 앞면에 얼굴이 있는 상자(동물 머리). 플라스틱 화풍이면 둥근 상자 + 얼굴 스티커
const FaceBox: React.FC<{ size: [number, number, number]; color: string; face: Texture }> = ({ size, color, face }) => {
  const look = useLook()
  if (look === 'plastic')
    return (
      <group>
        <Block size={size} color={color} />
        <mesh position={[0, 0, size[2] / 2 + 0.005]}>
          <planeGeometry args={[size[0] * 0.86, size[1] * 0.86]} />
          <meshStandardMaterial map={face} transparent alphaTest={0.05} roughness={0.6} polygonOffset polygonOffsetFactor={-1} />
        </mesh>
      </group>
    )
  return (
    <mesh castShadow>
      <boxGeometry args={size} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <meshLambertMaterial key={i} attach={`material-${i}`} {...(i === 4 ? { map: face } : { color })} />
      ))}
    </mesh>
  )
}

const Head: React.FC<{ who: CastMember; mood: Mood; talking: boolean; t: number }> = ({ who, mood, talking, t }) => {
  const open = talking && Math.sin(t * 16) > 0
  const face = faceTexture(who.skin, mood, open, Math.floor((t * 6) % 5))
  const geo = useMemo(() => new BoxGeometry(H, H, H), [])
  const lines = useMemo(() => new EdgesGeometry(geo), [geo])
  const look = useLook()
  if (look === 'plastic')
    return (
      <group>
        <Block size={[H, H, H]} color={who.skin} />
        {/* 얼굴은 앞면에 붙인 스티커 */}
        <mesh position={[0, 0, H / 2 + 0.006]}>
          <planeGeometry args={[H * 0.86, H * 0.86]} />
          <meshStandardMaterial map={face} roughness={0.6} polygonOffset polygonOffsetFactor={-1} />
        </mesh>
      </group>
    )
  return (
    <group>
      <mesh geometry={geo} castShadow receiveShadow>
        {[0, 1, 2, 3, 4, 5].map((i) =>
          i === 4 ? (
            <meshLambertMaterial key={i} attach={`material-${i}`} map={face} />
          ) : (
            <meshLambertMaterial key={i} attach={`material-${i}`} color={who.skin} />
          ),
        )}
      </mesh>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color="#000000" transparent opacity={0.18} />
      </lineSegments>
    </group>
  )
}

// 머리 위 표시(노란 배지에 글자). 글자가 바뀔 때만 텍스처를 새로 그린다
const Label: React.FC<{ text: string }> = ({ text }) => {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = '#ffd43b'
    g.strokeStyle = '#111'
    g.lineWidth = 10
    g.beginPath()
    g.roundRect(8, 8, 240, 112, 40)
    g.fill()
    g.stroke()
    g.fillStyle = '#111'
    g.font = "900 72px 'Noto Sans CJK KR', sans-serif"
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 128, 70)
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return t
  }, [text])
  return (
    <sprite position={[0, 3.65, 0]} scale={[1.1, 0.55, 1]}>
      <spriteMaterial map={tex} depthTest={false} />
    </sprite>
  )
}

// 강아지: 몸통이 앞(+z)으로 길고, 머리 앞면에 픽셀 얼굴 + 코. 걸을 때 다리를 엇갈려 흔든다
const Dog: React.FC<{ who: CastMember; pose: Pose; t: number }> = ({ who, pose, t }) => {
  const s = pose.legL // 사람 다리 흔들기 값을 그대로 쓴다(걷지 않으면 0)
  const wag = Math.sin(t * 14) * 0.5
  const fur = who.skin
  const dark = who.pants
  const look = useLook()
  const face = look === 'plastic' ? hdFace(pose.mood, pose.talking && Math.sin(t * 16) > 0, 0) : faceTexture(fur, pose.mood, pose.talking && Math.sin(t * 16) > 0, 0)
  const legs: [number, number, number][] = [[-0.22, 0, 0.42], [0.22, 0, 0.42], [-0.22, 0, -0.42], [0.22, 0, -0.42]]
  return (
    <group position={[0, pose.mood === 'happy' ? Math.abs(Math.sin(t * 8)) * 0.12 : 0, 0]}>
      {legs.map((l, i) => (
        <group key={i} position={[l[0], 0.5, l[2]]} rotation={[i % 3 === 0 ? s : -s, 0, 0]}>
          <Block size={[0.24, 0.5, 0.24]} color={fur} position={[0, -0.25, 0]} pixel="noise" />
        </group>
      ))}
      <Block size={[0.7, 0.55, 1.25]} color={fur} position={[0, 0.75, 0]} pixel="noise" />
      <Block size={[0.72, 0.2, 0.5]} color={dark} position={[0, 0.98, -0.2]} edges={false} pixel="noise" />
      <group position={[0, 0.95, -0.62]} rotation={[0.6, wag, 0]}>
        <Block size={[0.14, 0.14, 0.5]} color={fur} position={[0, 0, -0.25]} />
      </group>
      <group position={[0, 1.2, 0.72]}>
        <FaceBox size={[0.72, 0.72, 0.72]} color={fur} face={face} />
        <Block size={[0.3, 0.2, 0.2]} color={fur} position={[0, -0.16, 0.44]} />
        <Block size={[0.12, 0.08, 0.04]} color="#2b2440" position={[0, -0.1, 0.55]} edges={false} shadow={false} />
        {pose.hold ? (
          <group position={[0, -0.42, 0.5]}>
            <Item name={pose.hold.item} color={pose.hold.color} scale={0.9} />
          </group>
        ) : null}
        <Block size={[0.2, 0.32, 0.1]} color={dark} position={[-0.34, 0.3, -0.05]} edges={false} />
        <Block size={[0.2, 0.32, 0.1]} color={dark} position={[0.34, 0.3, -0.05]} edges={false} />
      </group>
    </group>
  )
}

// 고양이: 강아지보다 작고 귀가 뾰족, 꼬리는 위로
const Cat: React.FC<{ who: CastMember; pose: Pose; t: number }> = ({ who, pose, t }) => {
  const s = pose.legL
  const fur = who.skin
  const dark = who.pants
  const look = useLook()
  const face = look === 'plastic' ? hdFace(pose.mood, pose.talking && Math.sin(t * 16) > 0, 0) : faceTexture(fur, pose.mood, pose.talking && Math.sin(t * 16) > 0, 0)
  const legs: [number, number][] = [[-0.17, 0.3], [0.17, 0.3], [-0.17, -0.3], [0.17, -0.3]]
  return (
    <group>
      {legs.map((l, i) => (
        <group key={i} position={[l[0], 0.4, l[1]]} rotation={[i % 3 === 0 ? s : -s, 0, 0]}>
          <Block size={[0.18, 0.4, 0.18]} color={fur} position={[0, -0.2, 0]} pixel="noise" />
        </group>
      ))}
      <Block size={[0.52, 0.42, 0.95]} color={fur} position={[0, 0.6, 0]} pixel="noise" />
      <Block size={[0.54, 0.12, 0.3]} color={dark} position={[0, 0.78, -0.1]} edges={false} />
      <group position={[0, 0.7, -0.48]} rotation={[-0.5 + Math.sin(t * 3) * 0.15, Math.sin(t * 2) * 0.3, 0]}>
        <Block size={[0.12, 0.12, 0.7]} color={fur} position={[0, 0, -0.35]} />
        <Block size={[0.13, 0.13, 0.2]} color={dark} position={[0, 0, -0.68]} edges={false} />
      </group>
      <group position={[0, 1.0, 0.52]}>
        <FaceBox size={[0.6, 0.55, 0.55]} color={fur} face={face} />
        <Block size={[0.16, 0.2, 0.1]} color={fur} position={[-0.2, 0.36, -0.05]} />
        <Block size={[0.16, 0.2, 0.1]} color={fur} position={[0.2, 0.36, -0.05]} />
        <Block size={[0.08, 0.1, 0.04]} color="#f783ac" position={[-0.2, 0.34, 0.01]} edges={false} shadow={false} />
        <Block size={[0.08, 0.1, 0.04]} color="#f783ac" position={[0.2, 0.34, 0.01]} edges={false} shadow={false} />
        {[-1, 1].map((k) => (
          <Block key={k} size={[0.22, 0.02, 0.02]} color="#343a40" position={[k * 0.38, -0.08, 0.28]} edges={false} shadow={false} />
        ))}
        {pose.hold ? (
          <group position={[0, -0.36, 0.38]}>
            <Item name={pose.hold.item} color={pose.hold.color} scale={0.75} />
          </group>
        ) : null}
      </group>
    </group>
  )
}

// 새: 평소엔 날갯짓하며 떠 있고, sit 이면 땅에 앉는다
const Bird: React.FC<{ who: CastMember; pose: Pose; t: number; sit: boolean }> = ({ who, pose, t, sit }) => {
  const flap = sit ? 0.15 : 0.25 + Math.sin(t * 22) * 0.6
  const look = useLook()
  const face = look === 'plastic' ? hdFace(pose.mood, pose.talking && Math.sin(t * 16) > 0, 0) : faceTexture(who.skin, pose.mood, pose.talking && Math.sin(t * 16) > 0, 0)
  const lift = sit ? 0 : 2.0 + Math.sin(t * 3) * 0.15
  return (
    <group position={[0, lift, 0]}>
      {sit
        ? [-0.1, 0.1].map((x) => <Block key={x} size={[0.05, 0.22, 0.05]} color="#fd7e14" position={[x, 0.11, 0]} edges={false} />)
        : null}
      <Block size={[0.42, 0.38, 0.55]} color={who.shirt} position={[0, 0.42, 0]} pixel="noise" />
      <Block size={[0.3, 0.06, 0.3]} color={who.pants} position={[0, 0.5, -0.4]} edges={false} />
      {[-1, 1].map((k) => (
        <group key={k} position={[k * 0.21, 0.5, 0]} rotation={[0, 0, k * flap]}>
          <Block size={[0.34, 0.06, 0.42]} color={who.pants} position={[k * 0.17, 0, -0.02]} edges={false} />
        </group>
      ))}
      <group position={[0, 0.78, 0.18]}>
        <FaceBox size={[0.36, 0.36, 0.36]} color={who.skin} face={face} />
        <Block size={[0.12, 0.08, 0.16]} color="#fd7e14" position={[0, -0.04, 0.24]} edges={false} />
        {pose.hold ? (
          <group position={[0, -0.22, 0.32]}>
            <Item name={pose.hold.item} color={pose.hold.color} scale={0.5} />
          </group>
        ) : null}
      </group>
    </group>
  )
}

// 나타나기·사라지기 반짝이: 알록달록 작은 블록이 모여들거나(appear) 터져 나간다(vanish)
const SPARK = ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c', '#f783ac', '#ffffff']
export const Sparkles: React.FC<{ kind: 'appear' | 'vanish'; q: number; at: [number, number, number]; h?: number }> = ({ kind, q, at, h = 2.6 }) => {
  const n = 18
  const fade = kind === 'appear' ? Math.min(1, (1 - q) * 3) : Math.min(1, (1 - q) * 2.5)
  return (
    <group position={at}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + q * 2.5
        const y0 = ((i * 7) % n) / n
        const r = kind === 'appear' ? 1.9 * (1 - q) + 0.2 : 0.3 + q * 2.2
        const y = kind === 'appear' ? h * (0.15 + y0 * 0.8) : h * (0.3 + y0 * 0.6) + q * 1.4
        const s = 0.16 * (0.6 + 0.4 * Math.sin(q * 20 + i))
        return (
          <mesh key={i} position={[Math.cos(a) * r, y, Math.sin(a) * r]} rotation={[q * 6 + i, q * 4, 0]}>
            <boxGeometry args={[s, s, s]} />
            <meshBasicMaterial color={SPARK[i % SPARK.length]} transparent opacity={Math.max(0, fade)} toneMapped={false} />
          </mesh>
        )
      })}
    </group>
  )
}

export const Actor: React.FC<{ who: CastMember; pose: Pose; t: number }> = ({ who, pose, t }) => {
  const base = who.size ?? (who.kind === 'dog' ? 1 : who.kind === 'cat' ? 0.85 : who.kind === 'bird' ? 0.9 : AGE_SIZE[who.age ?? ''] ?? 1)
  const k = base * pose.scale
  const fx = pose.fx ? <Sparkles kind={pose.fx.kind} q={pose.fx.q} at={[pose.pos[0], 0, pose.pos[2]]} h={(who.kind === 'dog' ? 1.3 : 3.2) * base} /> : null
  if (k <= 0.001) return fx
  const w = who.age === 'elder' && !who.hair ? { ...who, hair: '#d9d9d9', hairStyle: who.hairStyle ?? 'short' } : who
  if (who.kind === 'dog' || who.kind === 'cat' || who.kind === 'bird')
    return (
      <>
        <group position={[pose.pos[0], Math.max(0, pose.pos[1]), pose.pos[2]]} rotation={[0, pose.yaw, 0]} scale={k}>
          <group rotation={[pose.tilt, 0, 0]}>
            {who.kind === 'dog' ? <Dog who={who} pose={pose} t={t} /> : who.kind === 'cat' ? <Cat who={who} pose={pose} t={t} /> : <Bird who={who} pose={pose} t={t} sit={pose.pos[1] < -0.2} />}
          </group>
        </group>
        {pose.label !== undefined ? (
          <group position={[pose.pos[0], (who.kind === 'bird' && pose.pos[1] >= -0.2 ? 2.0 : 0) + (who.kind === 'dog' ? -1.6 : who.kind === 'cat' ? -2.0 : -2.4) * 1, pose.pos[2]]} scale={k}>
            <Label text={pose.label} />
          </group>
        ) : null}
        {fx}
      </>
    )
  const look = useLook()
  const Body = look === 'plastic' ? ToyPerson : Person
  return (
    <>
      <Body who={w} pose={pose} t={t} k={k} />
      {fx}
    </>
  )
}

const Person: React.FC<{ who: CastMember; pose: Pose; t: number; k: number }> = ({ who, pose, t, k }) => (
  <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
   <group rotation={[pose.tilt, 0, 0]}>
    <group position={[-0.25, 1, 0]} rotation={[pose.legL, 0, 0]}>
      <Block size={[0.48, 1, 0.5]} color={who.pants} position={[0, -0.5, 0]} />
    </group>
    <group position={[0.25, 1, 0]} rotation={[pose.legR, 0, 0]}>
      <Block size={[0.48, 1, 0.5]} color={who.pants} position={[0, -0.5, 0]} />
    </group>

    {/* 윗몸은 엉덩이(높이 1)를 축으로 기운다 */}
    <group position={[0, 1, 0]} rotation={[pose.lean, 0, 0]}>
      <Block size={[1, 1, 0.5]} color={who.shirt} position={[0, 0.5, 0]} />
      {who.hoodie ? <Block size={[0.8, 0.35, 0.3]} color={who.shirt} position={[0, 0.95, -0.36]} /> : null}
      <group position={[-0.75, 1, 0]} rotation={[pose.armLX, 0, pose.armLZ]}>
        <Block size={[0.48, 1, 0.48]} color={who.hoodie ? who.shirt : who.skin} position={[0, -0.5, 0]} />
        {who.hoodie ? <Block size={[0.46, 0.2, 0.46]} color={who.skin} position={[0, -1.08, 0]} edges={false} /> : null}
      </group>
      <group position={[0.75, 1, 0]} rotation={[pose.armRX, 0, pose.armRZ]}>
        <Block size={[0.48, 1, 0.48]} color={who.hoodie ? who.shirt : who.skin} position={[0, -0.5, 0]} />
        {who.hoodie ? <Block size={[0.46, 0.2, 0.46]} color={who.skin} position={[0, -1.08, 0]} edges={false} /> : null}
        {pose.hold ? (
          <group position={[0, -1.1, 0.18]} rotation={[Math.PI / 2 - 0.45, 0, 0]}>
            <Item name={pose.hold.item} color={pose.hold.color} scale={1.2} />
          </group>
        ) : null}
      </group>
      {pose.wear?.item === 'scarf' ? (
        <group position={[0, 0.86, 0]}>
          <Item name="scarf" color={pose.wear.color} scale={1.55} />
        </group>
      ) : null}
      {pose.wear?.item === 'backpack' ? (
        <group position={[0, 0.1, -0.62]}>
          <Item name="backpack" color={pose.wear.color} scale={1.25} />
        </group>
      ) : null}

      <group position={[0, 1.55, 0]} rotation={[pose.headX, 0, pose.headZ]}>
        <Head who={who} mood={pose.mood} talking={pose.talking} t={t} />
        {pose.wear && ['beanie', 'cap', 'crown', 'santahat'].includes(pose.wear.item) ? (
          <group position={[0, pose.wear.item === 'crown' ? 0.5 : 0.28, 0]}>
            <Item name={pose.wear.item} color={pose.wear.color} scale={2.25} />
          </group>
        ) : null}
        {who.hair && who.hairStyle !== 'none' ? (
          <>
            <Block size={[H + 0.08, 0.26, H + 0.08]} color={who.hair} position={[0, 0.52, 0]} edges={false} pixel="noise" />
            <Block size={[H + 0.08, who.hairStyle === 'long' ? 1.45 : 0.85, 0.22]} color={who.hair} position={[0, who.hairStyle === 'long' ? -0.1 : 0.12, -0.52]} edges={false} pixel="noise" />
            {who.hairStyle === 'long' ? (
              <>
                <Block size={[0.16, 1.15, 0.9]} color={who.hair} position={[-0.58, 0, -0.08]} edges={false} pixel="noise" />
                <Block size={[0.16, 1.15, 0.9]} color={who.hair} position={[0.58, 0, -0.08]} edges={false} pixel="noise" />
              </>
            ) : (
              <Block size={[H + 0.08, 0.16, 0.22]} color={who.hair} position={[0, 0.42, 0.52]} edges={false} pixel="noise" />
            )}
          </>
        ) : null}
      </group>
    </group>

    {pose.label !== undefined ? <Label text={pose.label} /> : null}
   </group>
  </group>
)

// ── 플라스틱 화풍의 사람: 무릎·팔꿈치가 굽고 손·신발이 있는 장난감 비율, 덩어리 머리카락, 매끈한 얼굴 ──
const HS = 1.0 // 머리 크기
const Rot: React.FC<{ p: [number, number, number]; r?: [number, number, number]; children: React.ReactNode }> = ({ p, r = [0, 0, 0], children }) => (
  <group position={p} rotation={r}>
    {children}
  </group>
)

const ToyHair: React.FC<{ color: string; style: string }> = ({ color, style }) => {
  const c = color
  const top = HS / 2
  const cap = <Block size={[HS + 0.1, 0.32, HS + 0.1]} color={c} position={[0, top + 0.04, 0]} />
  const back = (h: number) => <Block size={[HS + 0.1, h, 0.26]} color={c} position={[0, top - h / 2 + 0.12, -HS / 2 - 0.02]} />
  const fringe = (
    <>
      {[-0.32, 0, 0.32].map((x, i) => (
        <Rot key={x} p={[x, top - 0.06, HS / 2 + 0.02]} r={[0.25, 0, (i - 1) * -0.25]}>
          <Block size={[0.4, 0.3, 0.16]} color={c} />
        </Rot>
      ))}
    </>
  )
  const sides = (h: number) => (
    <>
      <Block size={[0.18, h, HS * 0.8]} color={c} position={[-HS / 2 - 0.04, top - h / 2 + 0.1, -0.06]} />
      <Block size={[0.18, h, HS * 0.8]} color={c} position={[HS / 2 + 0.04, top - h / 2 + 0.1, -0.06]} />
    </>
  )
  switch (style) {
    case 'long':
      return <>{cap}{back(1.5)}{sides(1.1)}{fringe}</>
    case 'bob':
      return <>{cap}{back(0.95)}{sides(0.85)}<Block size={[HS + 0.06, 0.2, 0.16]} color={c} position={[0, top - 0.06, HS / 2 + 0.02]} /></>
    case 'spiky':
      return (
        <>
          {cap}
          {back(0.6)}
          {[[-0.32, 0.4], [0, 0.0], [0.32, -0.4], [-0.16, 0.2], [0.16, -0.2]].map(([x, z], i) => (
            <Rot key={i} p={[x, top + 0.22, (i % 2 ? 0.15 : -0.1)]} r={[i % 2 ? 0.45 : -0.3, 0, z]}>
              <Block size={[0.26, 0.5, 0.26]} color={c} position={[0, 0.2, 0]} />
            </Rot>
          ))}
          {fringe}
        </>
      )
    case 'bun':
      return <>{cap}{back(0.7)}{fringe}<Block size={[0.5, 0.45, 0.5]} color={c} position={[0, top + 0.38, -0.2]} /></>
    case 'curly':
      return (
        <>
          {cap}
          {[[-0.45, 0.25, 0.3], [0.45, 0.25, 0.3], [-0.5, 0.1, -0.2], [0.5, 0.1, -0.2], [0, 0.3, -0.5], [-0.3, 0.4, 0.4], [0.3, 0.4, 0.4], [0, 0.48, 0.1], [-0.3, 0.1, -0.5], [0.3, 0.1, -0.5]].map(([x, y, z], i) => (
            <Block key={i} size={[0.38, 0.38, 0.38]} color={c} position={[x, top + y - 0.1, z]} />
          ))}
        </>
      )
    default:
      return <>{cap}{back(0.7)}{fringe}</>
  }
}

const ToyPerson: React.FC<{ who: CastMember; pose: Pose; t: number; k: number }> = ({ who, pose, t, k }) => {
  const knee = (leg: number) => (leg < -1.2 ? -leg : Math.abs(leg) * 0.6)
  const sleeve = who.hoodie ? who.shirt : who.shirt
  const fore = who.hoodie ? who.shirt : who.skin
  const shoe = '#2b2b33'
  const open = pose.talking && Math.sin(t * 16) > 0
  const face = hdFace(pose.mood, open, Math.floor((t * 6) % 5))
  const Leg = ({ x, rot }: { x: number; rot: number }) => (
    <group position={[x, 1, 0]} rotation={[rot, 0, 0]}>
      <Block size={[0.46, 0.52, 0.48]} color={who.pants} position={[0, -0.26, 0]} />
      <group position={[0, -0.5, 0]} rotation={[knee(rot), 0, 0]}>
        <Block size={[0.42, 0.36, 0.44]} color={who.pants} position={[0, -0.16, 0]} />
        <Block size={[0.46, 0.16, 0.56]} color={shoe} position={[0, -0.42, 0.05]} />
      </group>
    </group>
  )
  const Arm = ({ x, rx, rz, hold }: { x: number; rx: number; rz: number; hold?: boolean }) => (
    <group position={[x, 0.95, 0]} rotation={[rx, 0, rz]}>
      <Block size={[0.42, 0.5, 0.42]} color={sleeve} position={[0, -0.22, 0]} />
      <group position={[0, -0.46, 0]} rotation={[rx < -1.2 ? -0.1 : -0.25, 0, 0]}>
        <Block size={[0.36, 0.36, 0.36]} color={fore} position={[0, -0.18, 0]} />
        <Block size={[0.36, 0.3, 0.36]} color={who.skin} position={[0, -0.48, 0]} />
        {hold && pose.hold ? (
          <group position={[0, -0.62, 0.18]} rotation={[Math.PI / 2 - 0.45, 0, 0]}>
            <Item name={pose.hold.item} color={pose.hold.color} scale={1.2} />
          </group>
        ) : null}
      </group>
    </group>
  )
  return (
    <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
      <group rotation={[pose.tilt, 0, 0]}>
        <Leg x={-0.25} rot={pose.legL} />
        <Leg x={0.25} rot={pose.legR} />
        <group position={[0, 1, 0]} rotation={[pose.lean, 0, 0]}>
          {/* 허리(바지색 띠) + 넓은 가슴 */}
          <Block size={[0.96, 0.22, 0.5]} color={who.pants} position={[0, 0.1, 0]} />
          <Block size={[0.96, 0.32, 0.5]} color={who.shirt} position={[0, 0.36, 0]} />
          <Block size={[1.06, 0.48, 0.54]} color={who.shirt} position={[0, 0.74, 0]} />
          {who.hoodie ? (
            <>
              <Block size={[0.86, 0.42, 0.3]} color={who.shirt} position={[0, 1.0, -0.38]} />
              <Block size={[0.5, 0.2, 0.04]} color={who.pants} position={[0, 0.34, 0.27]} />
            </>
          ) : (
            <Block size={[0.4, 0.1, 0.05]} color={who.skin} position={[0, 0.95, 0.27]} />
          )}
          <Arm x={-0.74} rx={pose.armLX} rz={pose.armLZ} />
          <Arm x={0.74} rx={pose.armRX} rz={pose.armRZ} hold />
          {pose.wear?.item === 'scarf' ? (
            <group position={[0, 0.86, 0]}>
              <Item name="scarf" color={pose.wear.color} scale={1.55} />
            </group>
          ) : null}
          {pose.wear?.item === 'backpack' ? (
            <group position={[0, 0.2, -0.62]}>
              <Item name="backpack" color={pose.wear.color} scale={1.25} />
            </group>
          ) : null}
          <group position={[0, 1.54, 0]} rotation={[pose.headX, 0, pose.headZ]}>
            <Block size={[HS, HS, HS]} color={who.skin} />
            <mesh position={[0, -0.02, HS / 2 + 0.006]}>
              <planeGeometry args={[HS * 0.92, HS * 0.92]} />
              <meshStandardMaterial map={face} transparent alphaTest={0.05} roughness={0.6} polygonOffset polygonOffsetFactor={-1} />
            </mesh>
            {who.hair && who.hairStyle !== 'none' ? <ToyHair color={who.hair} style={who.hairStyle ?? 'short'} /> : null}
            {pose.wear && ['beanie', 'cap', 'crown', 'santahat'].includes(pose.wear.item) ? (
              <group position={[0, pose.wear.item === 'crown' ? 0.5 : 0.3, 0]}>
                <Item name={pose.wear.item} color={pose.wear.color} scale={2.1} />
              </group>
            ) : null}
          </group>
        </group>
        {pose.label !== undefined ? <Label text={pose.label} /> : null}
      </group>
    </group>
  )
}
