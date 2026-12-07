import { CanvasTexture, SRGBColorSpace, type Texture } from 'three'
import type { Mood } from './story'

// 매끈한 만화 얼굴(플라스틱 화풍). 투명 배경 스티커라 머리 색이 그대로 비친다.
// 큰 눈·하이라이트·볼터치·과장된 입. 표정마다 모양이 확 달라야 작은 화면에서도 읽힌다.
const cache = new Map<string, Texture>()
const INK = '#1d1b26'

export function hdFace(mood: Mood, talkOpen: boolean, tearStep: number, eyeColor = '#2b2340'): Texture {
  const key = `${mood}|${talkOpen ? 1 : 0}|${mood === 'cry' ? tearStep : 0}|${eyeColor}`
  const hit = cache.get(key)
  if (hit) return hit
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.lineCap = 'round'
  g.lineJoin = 'round'

  const L = 82, R = 174, EY = 112 // 두 눈의 x, 눈 높이
  const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, rot = 0) => {
    g.beginPath()
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
    g.fillStyle = fill
    g.fill()
  }
  const stroke = (w: number, color = INK) => {
    g.lineWidth = w
    g.strokeStyle = color
    g.stroke()
  }
  const brow = (x: number, dy: number, tilt: number) => {
    g.beginPath()
    g.moveTo(x - 24, EY - 42 + dy - tilt)
    g.lineTo(x + 24, EY - 42 + dy + tilt)
    stroke(9)
  }
  // 반짝이는 큰 눈
  const bigEye = (x: number, ry = 30, look = 0) => {
    ellipse(x, EY, 22, ry, eyeColor)
    ellipse(x - 7 + look, EY - ry * 0.4, 8, 10, '#ffffff')
    ellipse(x + 8 + look, EY + ry * 0.35, 4, 4, '#ffffff')
  }
  const blush = () => {
    ellipse(L - 18, EY + 46, 22, 11, 'rgba(255,120,140,0.45)')
    ellipse(R + 18, EY + 46, 22, 11, 'rgba(255,120,140,0.45)')
  }

  // 눈과 눈썹
  switch (mood) {
    case 'happy':
      for (const x of [L, R]) {
        g.beginPath()
        g.arc(x, EY + 10, 22, Math.PI * 1.1, Math.PI * 1.9)
        stroke(11)
      }
      blush()
      break
    case 'sad':
      bigEye(L, 26, 0)
      bigEye(R, 26, 0)
      brow(L, -4, 10)
      brow(R, -4, -10)
      break
    case 'cry':
      for (const x of [L, R]) {
        // 꽉 감은 눈 > <
        g.beginPath()
        g.moveTo(x - 20, EY - 14)
        g.lineTo(x + (x === L ? 14 : -14), EY)
        g.lineTo(x - 20 + (x === L ? 0 : 40), EY + 14)
        stroke(10)
      }
      brow(L, -6, 10)
      brow(R, -6, -10)
      // 눈물 줄기(흐르며 굵어짐)
      for (const x of [L, R]) {
        const len = 60 + (tearStep % 5) * 14
        g.beginPath()
        g.moveTo(x, EY + 12)
        g.quadraticCurveTo(x + (x === L ? -14 : 14), EY + 12 + len * 0.6, x + (x === L ? -6 : 6), EY + 12 + len)
        stroke(16, 'rgba(90,190,255,0.92)')
      }
      break
    case 'shock':
      for (const x of [L, R]) {
        ellipse(x, EY, 30, 34, '#ffffff')
        g.beginPath()
        g.ellipse(x, EY, 30, 34, 0, 0, Math.PI * 2)
        stroke(6)
        ellipse(x, EY + 2, 9, 10, INK)
      }
      brow(L, -12, 0)
      brow(R, -12, 0)
      break
    case 'angry':
      bigEye(L, 22, 4)
      bigEye(R, 22, -4)
      brow(L, 8, 14)
      brow(R, 8, -14)
      break
    case 'sleep':
      for (const x of [L, R]) {
        g.beginPath()
        g.arc(x, EY - 4, 20, Math.PI * 0.1, Math.PI * 0.9)
        stroke(9)
      }
      blush()
      break
    default:
      bigEye(L)
      bigEye(R)
  }

  // 입
  const MY = 196
  g.beginPath()
  if (mood === 'shock') {
    g.ellipse(128, MY, 22, 28, 0, 0, Math.PI * 2)
    g.fillStyle = '#5a1a24'
    g.fill()
    stroke(6)
  } else if (talkOpen || mood === 'happy' || mood === 'cry') {
    // 크게 벌린 D 모양 + 혀
    const w = mood === 'cry' ? 40 : 34
    const h = talkOpen ? 34 : 24
    g.moveTo(128 - w, MY - 10)
    g.quadraticCurveTo(128, MY - 16, 128 + w, MY - 10)
    g.quadraticCurveTo(128 + w * 0.9, MY - 10 + h * 1.6, 128, MY - 10 + h * 1.6)
    g.quadraticCurveTo(128 - w * 0.9, MY - 10 + h * 1.6, 128 - w, MY - 10)
    g.fillStyle = '#5a1a24'
    g.fill()
    stroke(6)
    g.save()
    g.clip()
    ellipse(128, MY - 10 + h * 1.5, w * 0.6, h * 0.5, '#ff7b8f')
    g.restore()
  } else if (mood === 'sad' || mood === 'angry') {
    g.arc(128, MY + 22, 26, Math.PI * 1.2, Math.PI * 1.8)
    stroke(9)
  } else if (mood === 'sleep') {
    ellipse(128, MY, 9, 7, '#5a1a24')
  } else {
    g.arc(128, MY - 22, 30, Math.PI * 0.2, Math.PI * 0.8)
    stroke(9)
  }

  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}
