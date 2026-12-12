import React from 'react'
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { LookCtx } from './style'
import { Actor } from './Actor'
import { SetScene } from './sets'
import { FloorProp } from './items'
import { CameraRig } from './camera'
import { cameraFor, poseAt, shotAt, type Timeline } from './story'

const FONT = "'Noto Sans CJK KR', 'Noto Color Emoji', sans-serif"

// 화면 가운데 큰 자막(눕스토리식: 흰 글씨 + 굵은 검은 테두리, 두세 어절씩)
const Caption: React.FC<{ text: string; s: number; age: number }> = ({ text, s, age }) => (
  <div
    style={{
      position: 'absolute',
      top: '58%',
      left: 0,
      right: 0,
      textAlign: 'center',
      fontFamily: FONT,
      fontWeight: 900,
      fontSize: 104 * s,
      color: '#ffffff',
      WebkitTextStroke: `${16 * s}px #000`,
      paintOrder: 'stroke fill',
      letterSpacing: -2 * s,
      transform: `scale(${age < 3 ? 0.9 + age * 0.035 : 1})`,
      padding: `0 ${40 * s}px`,
      wordBreak: 'keep-all',
      lineHeight: 1.15,
    }}
  >
    {text}
  </div>
)

// 맨 위 작은 설명 글
// 상단 배너: 검은 띠 위에 이번 회 마법의 규칙(1줄 흰색, 2줄 노란색). 이 장르 상위 채널의 형식
const TopText: React.FC<{ text: string; s: number }> = ({ text, s }) => {
  const [first, ...rest] = text.split('\n')
  const line = (t: string, color: string) => (
    <div style={{ color, fontSize: 60 * s, lineHeight: 1.18, WebkitTextStroke: `${3 * s}px #000`, paintOrder: 'stroke fill' }}>{t}</div>
  )
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 120 * s, paddingBottom: 26 * s, background: '#000', textAlign: 'center', fontFamily: FONT, fontWeight: 900 }}>
      {line(first, '#ffffff')}
      {rest.length ? line(rest.join(' '), '#ffd43b') : null}
    </div>
  )
}

// 반전 컷 첫 0.7초: 가장자리에서 가운데로 몰리는 만화 집중선
const SpeedLines: React.FC<{ w: number; h: number; q: number }> = ({ w, h, q }) => {
  const n = 46
  const cx = w / 2, cy = h * 0.42
  const R = Math.hypot(w, h)
  const lines = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + ((i * 37) % 7) * 0.02
    const inner = R * (0.28 + ((i * 13) % 5) * 0.03)
    const wd = 6 + ((i * 7) % 4) * 5
    const x0 = cx + Math.cos(a) * inner, y0 = cy + Math.sin(a) * inner
    const x1 = cx + Math.cos(a - 0.012 * wd / 6) * R, y1 = cy + Math.sin(a - 0.012 * wd / 6) * R
    const x2 = cx + Math.cos(a + 0.012 * wd / 6) * R, y2 = cy + Math.sin(a + 0.012 * wd / 6) * R
    return `M${x0},${y0} L${x1},${y1} L${x2},${y2} Z`
  })
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, opacity: 0.85 * (1 - q) }}>
      <path d={lines.join(' ')} fill="#ffffff" />
    </svg>
  )
}

// 끝부분 구독 버튼 스티커(소리 없음): 쇼츠는 마지막 1.8초, 롱폼은 마지막 4초.
// 톡 튀어나와(살짝 넘쳤다가) 제자리, 종이 흔들린다
const SubscribeSticker: React.FC<{ s: number; q: number; vertical: boolean }> = ({ s, q, vertical }) => {
  const pop = q < 0.18 ? Math.sin((q / 0.18) * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) * (1 + 0.18 * Math.sin((q / 0.18) * Math.PI)) : 1
  const ring = Math.sin(q * 40) * 14 * Math.max(0, 1 - q * 1.5)
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: vertical ? '74%' : '70%', display: 'flex', justifyContent: 'center' }}>
      <div style={{ transform: `scale(${pop})`, display: 'flex', alignItems: 'center', gap: 18 * s, background: '#ff2d2d', color: '#fff', fontFamily: FONT, fontWeight: 900, fontSize: 54 * s, padding: `${18 * s}px ${40 * s}px`, borderRadius: 22 * s, boxShadow: `0 ${10 * s}px 0 #a3121b, 0 ${18 * s}px ${30 * s}px rgba(0,0,0,0.35)`, border: `${6 * s}px solid #fff`, letterSpacing: 1 }}>
        <span>SUBSCRIBE</span>
        <span style={{ display: 'inline-block', transform: `rotate(${ring}deg)` }}>🔔</span>
      </div>
    </div>
  )
}

export const StoryVideo: React.FC<{ timeline: Timeline }> = ({ timeline }) => {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const s = Math.min(width, height) / 1080
  const { shot, lt } = shotAt(timeline, t)
  const cam = cameraFor(shot, lt, shot.dur, timeline.cast)
  const chunk = shot.chunks.find((c) => lt >= c.start && lt < c.end)

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <ThreeCanvas width={width} height={height} shadows="soft" camera={{ fov: height > width ? (timeline.look === 'plastic' ? 54 : 50) : 38, near: 0.1, far: 120 }}>
       <LookCtx.Provider value={timeline.look === 'plastic' ? 'plastic' : 'pixel'}>
        <CameraRig pos={cam.pos} look={cam.look} />
        <SetScene set={shot.set} time={shot.time} snow={shot.weather === 'snow'} t={t} />
        {(shot.props ?? []).map((p, i) => (
          <FloorProp key={i} prop={p} t={t} p={lt / Math.max(0.01, shot.dur)} />
        ))}
        {shot.actors.map((a) => {
          const who = timeline.cast[a.id]
          if (!who) return null
          const pose = poseAt(a, lt, shot.dur)
          // 목소리가 나뉜 컷: 말하는 배우는 자기 대사 구간에만 입을 움직인다
          if (shot.talkSpans && a.id === shot.speaker) pose.talking = shot.talkSpans.some(([s0, s1]) => lt >= s0 && lt < s1)
          return <Actor key={a.id} who={who} pose={pose} t={t} />
        })}
       </LookCtx.Provider>
      </ThreeCanvas>
      {timeline.look === 'plastic' ? <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.28) 100%)' }} /> : null}
      {shot.punch && lt < 0.7 ? <SpeedLines w={width} h={height} q={lt / 0.7} /> : null}
      {(() => {
        const tail = height > width ? 1.8 : 4
        const q = (t - (timeline.total - tail)) / tail
        return !timeline.clean && q >= 0 ? <SubscribeSticker s={s} q={q} vertical={height > width} /> : null
      })()}
      {timeline.top && !timeline.clean ? <TopText text={timeline.top} s={s} /> : null}
      {chunk && !timeline.clean ? <Caption key={chunk.start} text={chunk.text} s={s} age={Math.round((lt - chunk.start) * fps)} /> : null}
      {(timeline.music ?? []).map((m, i) => {
        const from = Math.round(m.start * fps)
        const dur = Math.max(1, Math.round((m.end - m.start) * fps))
        const fade = Math.min(12, dur / 3)
        return (
          <Sequence key={`m${i}`} from={from} durationInFrames={dur} layout="none">
            <Audio src={staticFile(`audio/music-${m.mood}.wav`)} loop volume={(f) => 0.13 * Math.min(1, f / fade, (dur - f) / fade)} />
          </Sequence>
        )
      })}
      {timeline.shots.map((sh, i) => sh.sfx ? (
        <Sequence key={`s${i}`} from={Math.round(sh.start * fps)} durationInFrames={Math.round(3 * fps)} layout="none">
          <Audio src={staticFile(`audio/sfx-${sh.sfx}.wav`)} volume={0.55} />
        </Sequence>
      ) : null)}
      {timeline.shots.map((sh, i) => sh.audio ? (
        <Sequence key={i} from={Math.round(sh.start * fps)} durationInFrames={Math.max(1, Math.round(sh.dur * fps))} layout="none">
          <Audio src={staticFile(sh.audio)} />
        </Sequence>
      ) : null)}
    </AbsoluteFill>
  )
}
