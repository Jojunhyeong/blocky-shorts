import { Sparkles } from './Actor'
import React from 'react'
import { Block } from './Block'
import type { Vec3 } from './timeline'

// 블록 소품. 모두 바닥(y=0)에 놓인 크기 기준이고, 원점은 물건 바닥 가운데.
// 들 때(hold)·쓸 때(wear)는 Actor 가 위치만 옮겨 붙인다.
export const ITEMS = [
  'ball', 'beanie', 'cap', 'crown', 'trophy', 'scarf', 'mittens', 'gift', 'cake', 'cookie', 'book', 'phone',
  'robot', 'flower', 'backpack', 'note', 'bone', 'bowl', 'coin', 'key', 'star', 'heart', 'box', 'pile',
  'xmastree', 'snowman', 'candycane', 'santahat', 'stocking', 'chair',
] as const
export type ItemName = (typeof ITEMS)[number]
export const WEARABLE = ['beanie', 'cap', 'crown', 'scarf', 'backpack', 'santahat'] as const

const DEFAULT_COLOR: Record<string, string> = {
  ball: '#ff6b6b', beanie: '#2f9e44', cap: '#1c7ed6', crown: '#fcc419', trophy: '#fcc419', scarf: '#e64980',
  mittens: '#fd7e14', gift: '#cc5de8', cake: '#fff0f6', cookie: '#c78b4a', book: '#3b5bdb', phone: '#212529',
  robot: '#adb5bd', flower: '#f06595', backpack: '#e8590c', note: '#fff9db', bone: '#f8f9fa', bowl: '#fa5252',
  coin: '#fcc419', key: '#fab005', star: '#ffd43b', heart: '#ff4d6d', box: '#c8894a',
  xmastree: '#2b8a3e', snowman: '#ffffff', candycane: '#e03131', santahat: '#e03131', stocking: '#e03131', chair: '#c07a3d',
}

const B: React.FC<{ s: Vec3; c: string; p?: Vec3; e?: boolean; px?: boolean }> = ({ s, c, p, e = true, px }) => (
  <Block size={s} color={c} position={p} edges={e} pixel={px ? 'noise' : undefined} />
)

export const Item: React.FC<{ name: string; color?: string; scale?: number }> = ({ name, color, scale = 1 }) => {
  const c = color ?? DEFAULT_COLOR[name] ?? '#ced4da'
  let body: React.ReactNode
  switch (name) {
    case 'ball':
      body = (
        <>
          <B s={[0.4, 0.4, 0.4]} c={c} p={[0, 0.2, 0]} px />
          <B s={[0.42, 0.08, 0.42]} c="#ffffff" p={[0, 0.2, 0]} e={false} />
        </>
      )
      break
    case 'beanie':
      body = (
        <>
          <B s={[0.5, 0.25, 0.5]} c={c} p={[0, 0.125, 0]} px />
          <B s={[0.54, 0.08, 0.54]} c="#ffffff" p={[0, 0.04, 0]} e={false} />
          <B s={[0.14, 0.14, 0.14]} c="#ffffff" p={[0, 0.32, 0]} e={false} />
        </>
      )
      break
    case 'cap':
      body = (
        <>
          <B s={[0.5, 0.2, 0.5]} c={c} p={[0, 0.1, 0]} px />
          <B s={[0.5, 0.05, 0.3]} c={c} p={[0, 0.03, 0.38]} />
        </>
      )
      break
    case 'crown':
      body = (
        <>
          <B s={[0.5, 0.16, 0.5]} c={c} p={[0, 0.08, 0]} />
          {[-0.18, 0, 0.18].map((x) => (
            <B key={x} s={[0.1, 0.16, 0.1]} c={c} p={[x, 0.24, 0.2]} e={false} />
          ))}
          <B s={[0.1, 0.1, 0.04]} c="#e03131" p={[0, 0.1, 0.26]} e={false} />
        </>
      )
      break
    case 'trophy':
      body = (
        <>
          <B s={[0.3, 0.08, 0.3]} c="#495057" p={[0, 0.04, 0]} />
          <B s={[0.08, 0.2, 0.08]} c={c} p={[0, 0.18, 0]} e={false} />
          <B s={[0.32, 0.28, 0.32]} c={c} p={[0, 0.42, 0]} />
          <B s={[0.08, 0.16, 0.08]} c={c} p={[-0.2, 0.44, 0]} e={false} />
          <B s={[0.08, 0.16, 0.08]} c={c} p={[0.2, 0.44, 0]} e={false} />
        </>
      )
      break
    case 'scarf':
      body = (
        <>
          <B s={[0.7, 0.14, 0.6]} c={c} p={[0, 0.07, 0]} px />
          <B s={[0.16, 0.45, 0.08]} c={c} p={[0.18, -0.15, 0.3]} px />
        </>
      )
      break
    case 'mittens':
      body = (
        <>
          <B s={[0.18, 0.24, 0.12]} c={c} p={[-0.12, 0.12, 0]} px />
          <B s={[0.18, 0.24, 0.12]} c={c} p={[0.12, 0.12, 0]} px />
        </>
      )
      break
    case 'gift':
    case 'box':
      body = (
        <>
          <B s={[0.5, 0.45, 0.5]} c={c} p={[0, 0.225, 0]} px={name === 'box'} />
          {name === 'gift' ? (
            <>
              <B s={[0.52, 0.47, 0.1]} c="#ffd43b" p={[0, 0.225, 0]} e={false} />
              <B s={[0.1, 0.47, 0.52]} c="#ffd43b" p={[0, 0.225, 0]} e={false} />
              <B s={[0.2, 0.12, 0.2]} c="#ffd43b" p={[0, 0.5, 0]} e={false} />
            </>
          ) : null}
        </>
      )
      break
    case 'cake':
      body = (
        <>
          <B s={[0.6, 0.25, 0.6]} c={c} p={[0, 0.125, 0]} />
          <B s={[0.62, 0.06, 0.62]} c="#f783ac" p={[0, 0.26, 0]} e={false} />
          <B s={[0.4, 0.2, 0.4]} c={c} p={[0, 0.39, 0]} />
          <B s={[0.05, 0.14, 0.05]} c="#4dabf7" p={[0, 0.56, 0]} e={false} />
          <B s={[0.06, 0.08, 0.06]} c="#ffd43b" p={[0, 0.66, 0]} e={false} />
        </>
      )
      break
    case 'cookie':
      body = (
        <>
          <B s={[0.32, 0.06, 0.32]} c={c} p={[0, 0.03, 0]} px />
          <B s={[0.06, 0.02, 0.06]} c="#4a2c14" p={[0.06, 0.07, 0.05]} e={false} />
          <B s={[0.06, 0.02, 0.06]} c="#4a2c14" p={[-0.08, 0.07, -0.04]} e={false} />
        </>
      )
      break
    case 'book':
      body = (
        <>
          <B s={[0.36, 0.1, 0.46]} c={c} p={[0, 0.05, 0]} />
          <B s={[0.34, 0.08, 0.02]} c="#ffffff" p={[0, 0.05, 0.23]} e={false} />
        </>
      )
      break
    case 'phone':
      body = (
        <>
          <B s={[0.2, 0.36, 0.05]} c={c} p={[0, 0.18, 0]} />
          <B s={[0.16, 0.28, 0.01]} c="#74c0fc" p={[0, 0.19, 0.03]} e={false} />
        </>
      )
      break
    case 'robot':
      body = (
        <>
          <B s={[0.12, 0.2, 0.14]} c="#495057" p={[-0.1, 0.1, 0]} />
          <B s={[0.12, 0.2, 0.14]} c="#495057" p={[0.1, 0.1, 0]} />
          <B s={[0.4, 0.3, 0.26]} c={c} p={[0, 0.35, 0]} px />
          <B s={[0.32, 0.26, 0.26]} c={c} p={[0, 0.63, 0]} px />
          <B s={[0.06, 0.06, 0.02]} c="#22b8cf" p={[-0.07, 0.65, 0.14]} e={false} />
          <B s={[0.06, 0.06, 0.02]} c="#22b8cf" p={[0.07, 0.65, 0.14]} e={false} />
          <B s={[0.03, 0.12, 0.03]} c="#495057" p={[0, 0.82, 0]} e={false} />
          <B s={[0.06, 0.06, 0.06]} c="#fa5252" p={[0, 0.9, 0]} e={false} />
        </>
      )
      break
    case 'flower':
      body = (
        <>
          <B s={[0.05, 0.4, 0.05]} c="#2f9e44" p={[0, 0.2, 0]} e={false} />
          <B s={[0.26, 0.26, 0.08]} c={c} p={[0, 0.46, 0]} />
          <B s={[0.1, 0.1, 0.1]} c="#ffd43b" p={[0, 0.46, 0.02]} e={false} />
        </>
      )
      break
    case 'backpack':
      body = (
        <>
          <B s={[0.6, 0.7, 0.3]} c={c} p={[0, 0.35, 0]} px />
          <B s={[0.44, 0.24, 0.06]} c="#ffd8a8" p={[0, 0.22, 0.16]} e={false} />
        </>
      )
      break
    case 'note':
      body = <B s={[0.36, 0.02, 0.46]} c={c} p={[0, 0.01, 0]} />
      break
    case 'bone':
      body = (
        <>
          <B s={[0.4, 0.08, 0.1]} c={c} p={[0, 0.05, 0]} />
          {[-0.2, 0.2].map((x) => (
            <B key={x} s={[0.1, 0.1, 0.2]} c={c} p={[x, 0.05, 0]} e={false} />
          ))}
        </>
      )
      break
    case 'bowl':
      body = (
        <>
          <B s={[0.44, 0.14, 0.44]} c={c} p={[0, 0.07, 0]} />
          <B s={[0.34, 0.02, 0.34]} c="#8b5a2b" p={[0, 0.14, 0]} e={false} />
        </>
      )
      break
    case 'coin':
      body = <B s={[0.24, 0.24, 0.05]} c={c} p={[0, 0.12, 0]} />
      break
    case 'key':
      body = (
        <>
          <B s={[0.14, 0.14, 0.04]} c={c} p={[0, 0.3, 0]} />
          <B s={[0.05, 0.22, 0.04]} c={c} p={[0, 0.12, 0]} e={false} />
          <B s={[0.08, 0.04, 0.04]} c={c} p={[0.05, 0.04, 0]} e={false} />
        </>
      )
      break
    case 'star':
      body = (
        <>
          <B s={[0.36, 0.12, 0.06]} c={c} p={[0, 0.2, 0]} e={false} />
          <B s={[0.12, 0.36, 0.06]} c={c} p={[0, 0.2, 0]} e={false} />
          <B s={[0.24, 0.24, 0.06]} c={c} p={[0, 0.2, 0]} />
        </>
      )
      break
    case 'heart':
      body = (
        <>
          <B s={[0.16, 0.16, 0.08]} c={c} p={[-0.08, 0.3, 0]} e={false} />
          <B s={[0.16, 0.16, 0.08]} c={c} p={[0.08, 0.3, 0]} e={false} />
          <B s={[0.24, 0.2, 0.08]} c={c} p={[0, 0.16, 0]} />
        </>
      )
      break
    case 'xmastree': {
      // 크리스마스트리(크다: size 1 이면 높이 약 2.2)
      const orn = ['#ff6b6b', '#ffd43b', '#4dabf7', '#f783ac']
      body = (
        <>
          <B s={[0.3, 0.4, 0.3]} c="#8b5a2b" p={[0, 0.2, 0]} />
          <B s={[1.4, 0.6, 1.4]} c={c} p={[0, 0.7, 0]} px />
          <B s={[1.0, 0.55, 1.0]} c={c} p={[0, 1.25, 0]} px />
          <B s={[0.6, 0.5, 0.6]} c={c} p={[0, 1.75, 0]} px />
          {[[-0.55, 0.7, 0.71], [0.4, 0.85, 0.71], [-0.3, 1.3, 0.51], [0.25, 1.15, 0.51], [0, 1.8, 0.31]].map(([x, y, z], i) => (
            <B key={i} s={[0.12, 0.12, 0.06]} c={orn[i % orn.length]} p={[x, y, z]} e={false} />
          ))}
          <B s={[0.24, 0.24, 0.08]} c="#ffd43b" p={[0, 2.12, 0]} e={false} />
        </>
      )
      break
    }
    case 'snowman':
      body = (
        <>
          <B s={[0.8, 0.7, 0.8]} c={c} p={[0, 0.35, 0]} px />
          <B s={[0.6, 0.55, 0.6]} c={c} p={[0, 0.98, 0]} px />
          <B s={[0.45, 0.42, 0.45]} c={c} p={[0, 1.46, 0]} px />
          <B s={[0.06, 0.06, 0.02]} c="#212529" p={[-0.1, 1.52, 0.23]} e={false} />
          <B s={[0.06, 0.06, 0.02]} c="#212529" p={[0.1, 1.52, 0.23]} e={false} />
          <B s={[0.06, 0.06, 0.2]} c="#fd7e14" p={[0, 1.44, 0.32]} e={false} />
          <B s={[0.62, 0.1, 0.62]} c="#e03131" p={[0, 1.24, 0]} e={false} />
          <B s={[0.5, 0.06, 0.5]} c="#212529" p={[0, 1.7, 0]} e={false} />
          <B s={[0.32, 0.3, 0.32]} c="#212529" p={[0, 1.86, 0]} e={false} />
        </>
      )
      break
    case 'candycane':
      body = (
        <>
          {[0.05, 0.17, 0.29, 0.41].map((y, i) => (
            <B key={y} s={[0.08, 0.12, 0.08]} c={i % 2 ? '#ffffff' : c} p={[0, y, 0]} e={false} />
          ))}
          <B s={[0.24, 0.08, 0.08]} c={c} p={[0.08, 0.5, 0]} e={false} />
          <B s={[0.08, 0.12, 0.08]} c="#ffffff" p={[0.18, 0.43, 0]} e={false} />
        </>
      )
      break
    case 'santahat':
      body = (
        <>
          <B s={[0.56, 0.1, 0.56]} c="#ffffff" p={[0, 0.05, 0]} e={false} />
          <B s={[0.48, 0.22, 0.48]} c={c} p={[0, 0.2, 0]} px />
          <B s={[0.3, 0.2, 0.3]} c={c} p={[0.05, 0.4, -0.05]} px />
          <B s={[0.14, 0.14, 0.14]} c="#ffffff" p={[0.18, 0.48, -0.12]} e={false} />
        </>
      )
      break
    case 'stocking':
      body = (
        <>
          <B s={[0.22, 0.4, 0.12]} c={c} p={[0, 0.3, 0]} px />
          <B s={[0.3, 0.14, 0.12]} c={c} p={[0.06, 0.07, 0]} px />
          <B s={[0.26, 0.1, 0.14]} c="#ffffff" p={[0, 0.52, 0]} e={false} />
        </>
      )
      break
    case 'chair':
      body = (
        <>
          <B s={[0.5, 0.06, 0.5]} c={c} p={[0, 0.3, 0]} px />
          <B s={[0.5, 0.45, 0.06]} c={c} p={[0, 0.55, -0.22]} px />
          {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z], i) => (
            <B key={i} s={[0.05, 0.3, 0.05]} c="#5c3b28" p={[x, 0.15, z]} e={false} />
          ))}
        </>
      )
      break
    case 'pile': {
      // 여러 물건이 쌓인 더미(훔친 물건, 선물 더미 등)
      const parts: [string, Vec3][] = [
        ['box', [0, 0, 0]], ['ball', [0.5, 0, 0.1]], ['gift', [-0.5, 0, 0.05]], ['scarf', [0.05, 0.47, 0]],
        ['trophy', [0.45, 0.4, -0.05]], ['mittens', [-0.45, 0.47, 0.1]], ['book', [0.2, 0, 0.45]], ['cookie', [-0.25, 0, 0.45]],
      ]
      body = parts.map(([n, p], i) => (
        <group key={i} position={p}>
          <Item name={n} />
        </group>
      ))
      break
    }
    default:
      body = <B s={[0.4, 0.4, 0.4]} c={c} p={[0, 0.2, 0]} px />
  }
  return <group scale={scale}>{body}</group>
}

// 바닥이나 가구 위에 놓인 소품
export interface ShotProp {
  item: string
  at: [number, number]
  y?: number // 높이(가게 계산대 위 1.25, 침대 위 0.62, 바닥 0)
  color?: string
  size?: number
  spin?: boolean // 빙글빙글(반짝 강조)
  appear?: boolean // 컷 처음에 반짝이며 나타난다
}

// p: 컷 진행(0~1). appear 면 컷의 0~30% 동안 커지며 나타나고 반짝이가 모여든다
export const FloorProp: React.FC<{ prop: ShotProp; t: number; p?: number }> = ({ prop, t, p = 1 }) => {
  const q = prop.appear ? Math.max(0, Math.min(1, p / 0.3)) : 1
  const k = q < 1 ? Math.sin(q * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1
  const size = prop.size ?? 1.6
  return (
    <>
      {k > 0.001 ? (
        <group position={[prop.at[0], (prop.y ?? 0) + (prop.spin ? 0.15 + Math.sin(t * 3) * 0.08 : 0), prop.at[1]]} rotation={[0, prop.spin ? t * 2 : prop.appear && q < 1 ? (1 - q) * 4 : 0, 0]} scale={k}>
          <Item name={prop.item} color={prop.color} scale={size} />
        </group>
      ) : null}
      {prop.appear && p < 0.55 ? <Sparkles kind="appear" q={p / 0.55} at={[prop.at[0], prop.y ?? 0, prop.at[1]]} h={size * 0.9} /> : null}
    </>
  )
}
