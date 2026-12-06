import React from 'react'
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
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
const TopText: React.FC<{ text: string; s: number }> = ({ text, s }) => (
  <div style={{ position: 'absolute', top: 120 * s, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
    <div
      style={{
        maxWidth: 820 * s,
        background: 'rgba(0,0,0,0.55)',
        color: '#fff',
        fontFamily: FONT,
        fontWeight: 700,
        fontSize: 38 * s,
        lineHeight: 1.35,
        padding: `${14 * s}px ${26 * s}px`,
        borderRadius: 14 * s,
        textAlign: 'center',
        whiteSpace: 'pre-line',
      }}
    >
      {text}
    </div>
  </div>
)

export const StoryVideo: React.FC<{ timeline: Timeline }> = ({ timeline }) => {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = frame / fps
  const s = Math.min(width, height) / 1080
  const { shot, lt } = shotAt(timeline, t)
  const cam = cameraFor(shot, lt, shot.dur)
  const chunk = shot.chunks.find((c) => lt >= c.start && lt < c.end)

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <ThreeCanvas width={width} height={height} shadows="soft" camera={{ fov: height > width ? 50 : 38, near: 0.1, far: 120 }}>
        <CameraRig pos={cam.pos} look={cam.look} />
        <SetScene set={shot.set} />
        {(shot.props ?? []).map((p, i) => (
          <FloorProp key={i} prop={p} t={t} />
        ))}
        {shot.actors.map((a) => {
          const who = timeline.cast[a.id]
          return who ? <Actor key={a.id} who={who} pose={poseAt(a, lt, shot.dur)} t={t} /> : null
        })}
      </ThreeCanvas>
      {timeline.top && !timeline.clean ? <TopText text={timeline.top} s={s} /> : null}
      {chunk && !timeline.clean ? <Caption key={chunk.start} text={chunk.text} s={s} age={Math.round((lt - chunk.start) * fps)} /> : null}
      {timeline.shots.map((sh, i) => sh.audio ? (
        <Sequence key={i} from={Math.round(sh.start * fps)} durationInFrames={Math.max(1, Math.round(sh.dur * fps))} layout="none">
          <Audio src={staticFile(sh.audio)} />
        </Sequence>
      ) : null)}
    </AbsoluteFill>
  )
}
