// 8비트 배경음악과 효과음을 코드로 합성해 public/audio/ 에 WAV 로 쓴다(저작권 걱정 없음).
// 쓰는 법: node tools/chiptune.mjs
// 음악은 끊김 없이 반복되도록 마디 단위 길이로 만든다.
import { mkdirSync, writeFileSync } from 'node:fs'

const SR = 44100
const OUT = new URL('../public/audio/', import.meta.url)
mkdirSync(OUT, { recursive: true })

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8)
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36); buf.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.max(-1, Math.min(1, samples[i])) * 32767 | 0, 44 + i * 2)
  return buf
}

const midi = (n) => 440 * 2 ** ((n - 69) / 12)
// 음색: 사각파(펄스), 삼각파, 잡음
const osc = {
  square: (ph, duty = 0.5) => ((ph % 1) < duty ? 1 : -1),
  tri: (ph) => 4 * Math.abs((ph % 1) - 0.5) - 1,
}
let seed = 1
const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2147483648 - 1)

// 음표 하나를 버퍼에 더한다
function note(buf, t0, dur, n, { wave = 'square', vol = 0.15, duty = 0.5, slide = 0, decay = 0 } = {}) {
  const s0 = Math.round(t0 * SR), len = Math.round(dur * SR)
  let ph = 0
  for (let i = 0; i < len && s0 + i < buf.length; i++) {
    const t = i / SR
    const f = midi(n + slide * (i / len))
    ph += f / SR
    const env = Math.min(1, i / 120) * Math.min(1, (len - i) / 300) * (decay ? Math.exp(-t * decay) : 1)
    buf[s0 + i] += (wave === 'tri' ? osc.tri(ph) : osc.square(ph, duty)) * vol * env
  }
}
function hit(buf, t0, dur, vol, decay = 30) {
  const s0 = Math.round(t0 * SR), len = Math.round(dur * SR)
  for (let i = 0; i < len && s0 + i < buf.length; i++) buf[s0 + i] += noise() * vol * Math.exp((-i / SR) * decay)
}

// 곡: 코드 진행(근음), 멜로디 음계, 빠르기
const SONGS = {
  happy: { bpm: 132, prog: [60, 67, 69, 65], scale: [0, 2, 4, 7, 9, 12], minor: false, drums: true },
  tense: { bpm: 140, prog: [57, 57, 53, 55], scale: [0, 2, 3, 7, 8, 12], minor: true, drums: true },
  sad: { bpm: 84, prog: [57, 53, 60, 55], scale: [0, 3, 5, 7, 10, 12], minor: true, drums: false },
  magic: { bpm: 108, prog: [62, 65, 67, 64], scale: [0, 2, 4, 6, 7, 11, 12], minor: false, drums: false },
}

function song(name, { bpm, prog, scale, minor, drums }) {
  const beat = 60 / bpm, bars = 8, len = bars * 4 * beat
  const buf = new Float32Array(Math.round(len * SR))
  let r = name.length * 97
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296)
  // 멜로디 4마디를 만들어 두 번 쓴다(반복감)
  const motif = Array.from({ length: 16 }, () => (rnd() < 0.2 ? null : scale[Math.floor(rnd() * scale.length)]))
  for (let bar = 0; bar < bars; bar++) {
    const root = prog[bar % prog.length]
    const third = root + (minor && bar % 2 === 0 ? 3 : 4)
    const t = bar * 4 * beat
    // 베이스(삼각파) 8분음표
    for (let k = 0; k < 8; k++) note(buf, t + k * beat * 0.5, beat * 0.45, root - 24 + (k % 2 ? 12 : 0), { wave: 'tri', vol: 0.22 })
    // 화음 아르페지오(가는 펄스) 16분음표
    const arp = [root, third, root + 7, third + 12 - 12]
    for (let k = 0; k < 16; k++) note(buf, t + k * beat * 0.25, beat * 0.2, arp[k % 4], { duty: 0.125, vol: 0.05 })
    // 멜로디(사각파) 4분음표, 마디마다 motif 4개
    for (let k = 0; k < 4; k++) {
      const m = motif[(bar % 4) * 4 + k]
      if (m != null) note(buf, t + k * beat, beat * 0.85, root + 12 + m - (root - prog[0]), { duty: 0.25, vol: 0.075, decay: name === 'sad' ? 1.5 : 0 })
    }
    if (drums) for (let k = 0; k < 8; k++) {
      if (k % 4 === 0) note(buf, t + k * beat * 0.5, 0.12, 40, { wave: 'tri', vol: 0.35, slide: -14 })
      if (k % 4 === 2) hit(buf, t + k * beat * 0.5, 0.15, 0.18, 22)
      hit(buf, t + k * beat * 0.5, 0.04, 0.05, 80)
    }
  }
  return buf
}

// 효과음
const SFX = {
  pop: (b) => note(b, 0, 0.12, 72, { duty: 0.5, vol: 0.4, slide: 12 }),
  sparkle: (b) => [84, 88, 91, 96, 91, 96, 100].forEach((n, i) => note(b, i * 0.06, 0.12, n, { duty: 0.125, vol: 0.18, decay: 10 })),
  boing: (b) => note(b, 0, 0.45, 55, { wave: 'tri', vol: 0.5, slide: 19, decay: 4 }),
  whoosh: (b) => { for (let i = 0; i < b.length; i++) { const x = i / b.length; b[i] += noise() * 0.25 * Math.sin(Math.PI * x) } },
  thud: (b) => { note(b, 0, 0.2, 40, { wave: 'tri', vol: 0.7, slide: -16 }); hit(b, 0, 0.2, 0.3, 25) },
  ding: (b) => { note(b, 0, 0.6, 88, { duty: 0.5, vol: 0.22, decay: 5 }); note(b, 0, 0.6, 95, { duty: 0.25, vol: 0.1, decay: 6 }) },
  fail: (b) => [67, 66, 65, 61].forEach((n, i) => note(b, i * 0.2, i === 3 ? 0.5 : 0.18, n, { duty: 0.5, vol: 0.25 })),
  tada: (b) => [72, 76, 79, 84].forEach((n, i) => note(b, i * 0.08, i === 3 ? 0.5 : 0.1, n, { duty: 0.25, vol: 0.25 })),
  vanish: (b) => note(b, 0, 0.7, 96, { duty: 0.125, vol: 0.25, slide: -36, decay: 3 }),
  // 자정 종: 낮은 종이 빠르게 여섯 번(시그니처)
  midnight: (b) => [0, 0.32, 0.64, 0.96, 1.28, 1.6].forEach((t, i) => { note(b, t, 0.9, 57, { wave: 'tri', vol: 0.45, decay: 3.5 }); note(b, t, 0.9, 69 + (i === 5 ? 7 : 0), { duty: 0.5, vol: 0.08, decay: 4 }) }),
}
const SFX_LEN = { midnight: 2.6, whoosh: 0.5, fail: 1.1, tada: 0.9, vanish: 0.8, ding: 0.7, boing: 0.5, sparkle: 0.6 }

for (const [name, s] of Object.entries(SONGS)) {
  writeFileSync(new URL(`music-${name}.wav`, OUT), wav(song(name, s)))
  console.log('music', name)
}
for (const [name, fn] of Object.entries(SFX)) {
  const b = new Float32Array(Math.round((SFX_LEN[name] ?? 0.4) * SR))
  fn(b)
  writeFileSync(new URL(`sfx-${name}.wav`, OUT), wav(b))
  console.log('sfx', name)
}
