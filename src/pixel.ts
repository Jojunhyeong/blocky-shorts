// 픽셀 아트 텍스처: 블록 질감(잔디·판자·돌·나뭇잎·벽돌)과 캐릭터 얼굴(16×16).
// 마인크래프트 "느낌"의 일반적인 픽셀 질감이다. 특정 게임의 텍스처를 옮긴 것이 아니다.
import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import type { Mood } from './story'

export type PixelKind = 'noise' | 'grass' | 'planks' | 'stone' | 'leaves' | 'brick' | 'log'

// 같은 그림이 프레임마다 똑같이 나오도록 고정 씨앗 난수
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
function shade(hex: string, k: number) {
  const [r, g, b] = hexToRgb(hex)
  return `rgb(${clamp(r * k)},${clamp(g * k)},${clamp(b * k)})`
}

function toTexture(c: HTMLCanvasElement, rx = 1, ry = 1): Texture {
  const t = new CanvasTexture(c)
  t.magFilter = NearestFilter
  t.minFilter = NearestFilter
  t.generateMipmaps = false
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(rx, ry)
  t.colorSpace = SRGBColorSpace
  return t
}

const cache = new Map<string, Texture>()

export function blockTexture(kind: PixelKind, color: string, rx = 1, ry = 1): Texture {
  const key = `${kind}|${color}|${rx.toFixed(2)}|${ry.toFixed(2)}`
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 16
  const g = c.getContext('2d')!
  const r = rng(kind.length * 977 + parseInt(color.slice(1), 16))
  const px = (x: number, y: number, col: string) => {
    g.fillStyle = col
    g.fillRect(x, y, 1, 1)
  }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let k = 0.92 + r() * 0.16
      if (kind === 'planks') {
        if (y % 4 === 3) k = 0.72 // 판자 사이 홈
        else if ((x + (Math.floor(y / 4) % 2) * 8) % 16 === 0) k = 0.8
      } else if (kind === 'brick') {
        const row = Math.floor(y / 4)
        if (y % 4 === 3 || (x + (row % 2) * 4) % 8 === 0) k = 1.25 // 줄눈은 밝게
      } else if (kind === 'stone') {
        k = 0.85 + r() * 0.25
        if (r() < 0.06) k = 0.7
      } else if (kind === 'leaves') {
        k = r() < 0.25 ? 0.7 : 0.95 + r() * 0.15
      } else if (kind === 'grass') {
        k = 0.9 + r() * 0.2
        if (r() < 0.08) k = 1.15
      } else if (kind === 'log') {
        k = x % 4 === 0 ? 0.78 : 0.95 + r() * 0.1
      }
      px(x, y, shade(color, k))
    }
  const t = toTexture(c, rx, ry)
  cache.set(key, t)
  return t
}

// ---------- 얼굴 ----------
const INK = '#2b2440'
const WHITE = '#ffffff'
const BLUSH = 'rgba(255,120,140,0.55)'
const TEAR = '#5ec8ff'
const MOUTH = '#7a2e3a'
const TONGUE = '#ff8fa3'

// 16×16 얼굴. talkOpen 은 말하는 중 입을 연 순간
export function faceTexture(skin: string, mood: Mood, talkOpen: boolean, tearStep = 0): Texture {
  const key = `face|${skin}|${mood}|${talkOpen}|${tearStep}`
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 16
  const g = c.getContext('2d')!
  const r = rng(parseInt(skin.slice(1), 16))
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      g.fillStyle = shade(skin, 0.97 + r() * 0.06)
      g.fillRect(x, y, 1, 1)
    }
  const rect = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col
    g.fillRect(x, y, w, h)
  }
  const sad = mood === 'sad' || mood === 'cry'

  // 눈
  if (mood === 'happy') {
    // 웃는 눈 ^ ^
    for (const ex of [3, 10]) {
      rect(ex, 8, 1, 1, INK)
      rect(ex + 1, 7, 1, 1, INK)
      rect(ex + 2, 8, 1, 1, INK)
    }
  } else if (mood === 'shock') {
    for (const ex of [3, 10]) {
      rect(ex, 6, 3, 4, INK)
      rect(ex, 6, 1, 1, WHITE)
      rect(ex + 1, 7, 1, 1, WHITE)
    }
  } else if (mood === 'sleep') {
    for (const ex of [3, 10]) rect(ex, 8, 3, 1, INK)
  } else if (mood === 'angry') {
    for (const ex of [4, 10]) rect(ex, 8, 2, 2, INK)
    // 안쪽으로 내려온 굵은 눈썹(눈과 한 칸 띄운다)
    rect(3, 5, 2, 1, INK)
    rect(5, 6, 2, 1, INK)
    rect(11, 5, 2, 1, INK)
    rect(9, 6, 2, 1, INK)
  } else {
    const ey = sad ? 8 : 7
    for (const ex of [4, 10]) {
      rect(ex, ey, 2, 3, INK)
      rect(ex, ey, 1, 1, WHITE) // 반짝이
    }
    if (sad) {
      // 처진 눈썹
      rect(3, 6, 1, 1, INK)
      rect(4, 5, 2, 1, INK)
      rect(10, 5, 2, 1, INK)
      rect(12, 6, 1, 1, INK)
    }
  }

  // 볼터치
  if (mood === 'angry') {
    rect(2, 10, 2, 1, '#e8590c')
    rect(12, 10, 2, 1, '#e8590c')
  } else if (mood !== 'shock') {
    rect(2, 10, 2, 1, BLUSH)
    rect(12, 10, 2, 1, BLUSH)
  }

  // 입
  if (talkOpen || mood === 'happy') {
    rect(6, 11, 4, 2, MOUTH)
    rect(7, 12, 2, 1, TONGUE)
  } else if (mood === 'shock') {
    rect(7, 11, 2, 2, MOUTH)
  } else if (mood === 'sleep') {
    rect(7, 12, 2, 1, INK)
  } else if (sad || mood === 'angry') {
    rect(7, 11, 2, 1, INK)
    rect(6, 12, 1, 1, INK)
    rect(9, 12, 1, 1, INK)
  } else {
    // 살짝 웃는 입
    rect(6, 11, 1, 1, INK)
    rect(7, 12, 2, 1, INK)
    rect(9, 11, 1, 1, INK)
  }

  // 눈물(아래로 흐르는 길이 tearStep 0~4)
  if (mood === 'cry') {
    for (const tx of [4, 11]) rect(tx, 11, 1, 1 + tearStep, TEAR)
  }

  const t = toTexture(c)
  t.wrapS = t.wrapT = 1001 // ClampToEdge
  cache.set(key, t)
  return t
}

// 플라스틱 화풍용 매끈한 질감: 칸 하나에 128픽셀, 부드러운 필터. 대비는 낮게, 줄눈만 또렷하게
const smoothCache = new Map<string, Texture>()
export function smoothTexture(kind: PixelKind, color: string, rx = 1, ry = 1): Texture {
  const key = `${kind}|${color}|${rx.toFixed(2)}|${ry.toFixed(2)}`
  const hit = smoothCache.get(key)
  if (hit) return hit
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const r = rng(kind.length * 131 + parseInt(color.slice(1), 16))
  g.fillStyle = color
  g.fillRect(0, 0, S, S)
  const line = (x0: number, y0: number, x1: number, y1: number, col: string, w = 2) => {
    g.strokeStyle = col
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  if (kind === 'planks') {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = shade(color, 0.94 + r() * 0.12)
      g.fillRect(0, i * 32, S, 32)
      line(0, i * 32 + 1, S, i * 32 + 1, shade(color, 0.7), 2)
      const x = ((i * 53) % S) + 20
      line(x, i * 32, x, i * 32 + 32, shade(color, 0.78), 2)
    }
  } else if (kind === 'brick') {
    for (let row = 0; row < 4; row++) {
      for (let k = -1; k < 3; k++) {
        g.fillStyle = shade(color, 0.92 + r() * 0.14)
        g.fillRect(k * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28)
      }
    }
    g.globalCompositeOperation = 'destination-over'
    g.fillStyle = shade(color, 1.35)
    g.fillRect(0, 0, S, S)
    g.globalCompositeOperation = 'source-over'
  } else if (kind === 'stone') {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = shade(color, 0.95 + r() * 0.1)
        g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62)
      }
    line(0, 0, S, 0, shade(color, 0.8), 2)
    line(0, 64, S, 64, shade(color, 0.8), 2)
    line(0, 0, 0, S, shade(color, 0.8), 2)
    line(64, 0, 64, S, shade(color, 0.8), 2)
  } else if (kind === 'grass') {
    for (let i = 0; i < 18; i++) {
      g.fillStyle = shade(color, 0.94 + r() * 0.1)
      g.globalAlpha = 0.5
      g.beginPath()
      g.arc(r() * S, r() * S, 10 + r() * 22, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  } else if (kind === 'log') {
    for (let x = 0; x < S; x += 16) line(x, 0, x, S, shade(color, 0.85), 3)
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(rx, ry)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  smoothCache.set(key, t)
  return t
}
