// 나레이션 모드의 자료 모양과, 컷 안 시각 → 배우 자세·카메라를 계산하는 함수들.
// 렌더러는 프레임마다 이 함수들만 부른다(같은 프레임이면 언제나 같은 그림).
import type { Vec3 } from './timeline'

export type SetName = 'street' | 'room' | 'park' | 'shop' | 'school' | 'kitchen'
export type Gesture = 'idle' | 'walk' | 'cry' | 'shock' | 'point' | 'wave' | 'cheer' | 'sad' | 'hug' | 'vanish'
export type Mood = 'normal' | 'happy' | 'sad' | 'shock' | 'cry'

export interface CastMember {
  name: string
  skin: string
  shirt: string
  pants: string
  hair?: string
  hairStyle?: 'short' | 'long' | 'none'
  hoodie?: boolean
  kind?: 'person' | 'dog' // 기본 person
  size?: number // 크기 배율(강아지 새끼 0.7 등)
}

export interface ShotActor {
  id: string
  at: [number, number] // 바닥 위치 [x, z]. 화면 오른쪽이 +x, 카메라 쪽이 +z
  to?: [number, number] // 있으면 컷 동안 걸어간다
  face?: number // 바라보는 방향(도). 0 = 카메라, 90 = 화면 오른쪽, -90 = 왼쪽
  pose?: Gesture
  sit?: boolean
  mood?: Mood
  talk?: boolean
  label?: string | number // 머리 위 표시
  labelTo?: number // 있으면 컷 동안 label 에서 이 숫자까지 올라간다
  hold?: string // 손(강아지는 입)에 든 소품(items.tsx 의 ITEMS)
  holdColor?: string
  wear?: string // 쓰거나 두른 소품: beanie, cap, crown, scarf, backpack
  wearColor?: string
}

export interface ShotPropSpec {
  item: string
  at: [number, number]
  y?: number
  color?: string
  size?: number
  spin?: boolean
}

export interface Shot {
  say: string // 나레이션 한 줄
  set: SetName
  cam?: string // wide | mid | close:<id> | high
  actors: ShotActor[]
  props?: ShotPropSpec[] // 바닥·가구 위에 놓인 소품
  time?: 'day' | 'evening' | 'night'
  weather?: 'clear' | 'snow'
  music?: string // 배경음악 분위기(happy|tense|sad|magic|none). 바뀔 때까지 이어진다
  sfx?: string // 컷이 시작할 때 효과음
}

export interface Story {
  title: string
  top?: string
  voice?: { google?: string; rate?: number }
  cast: Record<string, CastMember>
  shots: Shot[]
}

export interface Chunk {
  text: string
  start: number
  end: number
}

// make.mjs 가 TTS 뒤에 채워 넣는 시간 정보
export interface TimedShot extends Shot {
  start: number
  dur: number
  audio: string
  chunks: Chunk[]
}

export interface Timeline extends Omit<Story, 'shots'> {
  clean?: boolean // 썸네일용: 자막·상단 문구 없이
  fps: number
  total: number
  shots: TimedShot[]
  music?: { mood: string; start: number; end: number }[]
}

export interface Pose {
  pos: Vec3
  yaw: number
  legL: number
  legR: number
  armLX: number
  armRX: number
  armLZ: number
  armRZ: number
  lean: number
  headX: number
  headZ: number
  mood: Mood
  talking: boolean
  label?: string
  scale: number
  hold?: { item: string; color?: string }
  wear?: { item: string; color?: string }
}

const rad = (d: number) => (d * Math.PI) / 180
export const SEAT = 0.55 // 의자·벤치 높이

export function poseAt(a: ShotActor, lt: number, dur: number): Pose {
  const p = Math.min(1, lt / Math.max(0.01, dur))
  const walking = !!a.to && (a.pose === 'walk' || a.pose === undefined)
  const [x0, z0] = a.at
  const [x1, z1] = a.to ?? a.at
  const x = x0 + (x1 - x0) * p
  const z = z0 + (z1 - z0) * p
  let yaw = rad(a.face ?? 0)
  if (a.to && walking) yaw = Math.atan2(x1 - x0, z1 - z0)

  const pose: Pose = {
    pos: [x, 0, z],
    yaw,
    legL: 0,
    legR: 0,
    armLX: 0,
    armRX: 0,
    armLZ: 0,
    armRZ: 0,
    lean: 0,
    headX: 0,
    headZ: 0,
    mood: a.mood ?? 'normal',
    talking: !!a.talk,
    scale: 1,
    hold: a.hold ? { item: a.hold, color: a.holdColor } : undefined,
    wear: a.wear ? { item: a.wear, color: a.wearColor } : undefined,
  }
  const breathe = Math.sin(lt * 2.2) * 0.03

  if (walking && a.to) {
    const s = Math.sin(lt * 9) * 0.7
    pose.legL = s
    pose.legR = -s
    pose.armLX = -s
    pose.armRX = s
  } else {
    pose.pos[1] += breathe
  }

  if (a.sit) {
    pose.pos[1] = SEAT - 1
    pose.legL = pose.legR = -Math.PI / 2
    pose.armLX = pose.armRX = -0.5
  }

  switch (a.pose) {
    case 'cry':
      pose.headX = 0.35
      pose.armLX = pose.armRX = -2.3
      pose.armLZ = 0.35
      pose.armRZ = -0.35
      pose.pos[1] += Math.sin(lt * 22) * 0.025
      pose.mood = a.mood ?? 'cry'
      break
    case 'sad':
      pose.headX = 0.3
      pose.mood = a.mood ?? 'sad'
      break
    case 'shock':
      pose.armLZ = -0.8
      pose.armRZ = 0.8
      pose.lean = -0.12
      pose.mood = a.mood ?? 'shock'
      break
    case 'point':
      pose.armRX = -1.55
      break
    case 'wave':
      pose.armRZ = 2.6 + Math.sin(lt * 12) * 0.35
      pose.mood = a.mood ?? 'happy'
      break
    case 'hug':
      pose.armLX = pose.armRX = -1.45
      pose.armLZ = 0.45
      pose.armRZ = -0.45
      pose.mood = a.mood ?? 'happy'
      break
    case 'vanish': {
      // 컷의 35%~80% 동안 작아지며 사라진다
      const q = Math.max(0, Math.min(1, (p - 0.35) / 0.45))
      pose.scale = 1 - q * q
      break
    }
    case 'cheer':
      if (!a.sit) pose.pos[1] += Math.abs(Math.sin(lt * 7)) * 0.6
      pose.armLZ = -2.6
      pose.armRZ = 2.6
      pose.mood = a.mood ?? 'happy'
      break
  }

  // 물건을 들고 있으면(오른팔을 따로 쓰는 동작이 아닐 때) 오른팔을 앞으로 든다
  if (a.hold && !['wave', 'cheer', 'point', 'cry', 'hug', 'shock'].includes(a.pose ?? '')) pose.armRX = Math.min(pose.armRX, -0.45)

  if (a.label !== undefined) {
    if (a.labelTo !== undefined && typeof a.label === 'number') {
      // 컷의 30%~70% 동안 숫자가 올라간다
      const q = Math.max(0, Math.min(1, (p - 0.3) / 0.4))
      pose.label = String(Math.round(a.label + (a.labelTo - a.label) * q))
    } else pose.label = String(a.label)
  }
  return pose
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p

// 카메라 미리 정한 구도 + 컷 동안 천천히 다가가기
export function cameraFor(shot: Shot, lt: number, dur: number): { pos: Vec3; look: Vec3 } {
  const p = Math.min(1, lt / Math.max(0.01, dur))
  const push = lerp(1.06, 0.95, p)
  const poses = shot.actors.map((a) => ({ a, s: poseAt(a, lt, dur) }))
  const cx = poses.length ? poses.reduce((n, q) => n + q.s.pos[0], 0) / poses.length : 0
  const cz = poses.length ? poses.reduce((n, q) => n + q.s.pos[2], 0) / poses.length : 0
  const cam = shot.cam ?? 'mid'

  if (cam.startsWith('face:')) {
    // 얼굴만 크게(프로필 사진·썸네일용). 살짝 올려다봐서 뒤가 하늘이 된다
    const t = poses.find((q) => q.a.id === cam.slice(5)) ?? poses[0]
    const headY = t.s.pos[1] + 2.55
    const d = 3.4
    return {
      pos: [t.s.pos[0] + Math.sin(t.s.yaw) * d, headY - 0.5, t.s.pos[2] + Math.cos(t.s.yaw) * d],
      look: [t.s.pos[0], headY + 0.15, t.s.pos[2]],
    }
  }
  if (cam.startsWith('close:')) {
    const t = poses.find((q) => q.a.id === cam.slice(6)) ?? poses[0]
    const yaw = t.s.yaw * 0.55 // 얼굴이 보이도록 바라보는 쪽으로 반쯤 돈다
    const headY = t.s.pos[1] + 2.55
    const d = 6.4 * push
    return {
      pos: [t.s.pos[0] + Math.sin(yaw) * d, headY + 0.6, t.s.pos[2] + Math.cos(yaw) * d],
      look: [t.s.pos[0], headY - 0.55, t.s.pos[2]],
    }
  }
  if (cam === 'wide') return { pos: [cx, 4.8, cz + 15 * push], look: [cx, 1.3, cz] }
  if (cam === 'high') return { pos: [cx, 6.5 * push, cz + 8 * push], look: [cx, 1.2, cz] }
  return { pos: [cx, 3.3, cz + 9.5 * push], look: [cx, 1.5, cz] }
}

export function shotAt(tl: Timeline, t: number) {
  let i = tl.shots.findIndex((s) => t >= s.start && t < s.start + s.dur)
  if (i < 0) i = tl.shots.length - 1
  return { shot: tl.shots[i], index: i, lt: t - tl.shots[i].start }
}
