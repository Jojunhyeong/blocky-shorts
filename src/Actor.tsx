import React, { useMemo } from 'react'
import { BoxGeometry, CanvasTexture, EdgesGeometry, SRGBColorSpace } from 'three'
import { faceTexture } from './pixel'
import { Item } from './items'
import { Block } from './Block'
import type { CastMember, Mood, Pose } from './story'

const H = 1.1 // 머리 크기(몸보다 살짝 큰 귀여운 비율)

// 머리: 앞면에만 픽셀 얼굴 텍스처, 나머지 면은 피부색
const Head: React.FC<{ who: CastMember; mood: Mood; talking: boolean; t: number }> = ({ who, mood, talking, t }) => {
  const open = talking && Math.sin(t * 16) > 0
  const face = faceTexture(who.skin, mood, open, Math.floor((t * 6) % 5))
  const geo = useMemo(() => new BoxGeometry(H, H, H), [])
  const lines = useMemo(() => new EdgesGeometry(geo), [geo])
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
  const face = faceTexture(fur, pose.mood, pose.talking && Math.sin(t * 16) > 0, 0)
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
        <mesh castShadow>
          <boxGeometry args={[0.72, 0.72, 0.72]} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <meshLambertMaterial key={i} attach={`material-${i}`} {...(i === 4 ? { map: face } : { color: fur })} />
          ))}
        </mesh>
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

export const Actor: React.FC<{ who: CastMember; pose: Pose; t: number }> = ({ who, pose, t }) => {
  const k = (who.size ?? 1) * pose.scale
  if (k <= 0.001) return null
  if (who.kind === 'dog')
    return (
      <group position={[pose.pos[0], Math.max(0, pose.pos[1]), pose.pos[2]]} rotation={[0, pose.yaw, 0]} scale={k}>
        <Dog who={who} pose={pose} t={t} />
      </group>
    )
  return <Person who={who} pose={pose} t={t} k={k} />
}

const Person: React.FC<{ who: CastMember; pose: Pose; t: number; k: number }> = ({ who, pose, t, k }) => (
  <group position={pose.pos} rotation={[0, pose.yaw, 0]} scale={k}>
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
)
