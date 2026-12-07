import React, { useMemo } from 'react'
import { BoxGeometry, EdgesGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useLook } from './style'
import type { Vec3 } from './timeline'
import { blockTexture, smoothTexture, type PixelKind } from './pixel'

// 네모 하나: 단색 또는 픽셀 질감 + 옅은 테두리 선(블록 느낌)
// pixel 을 주면 1칸에 16픽셀 밀도로 질감을 입힌다
export const Block: React.FC<{
  size: Vec3
  color: string
  position?: Vec3
  edges?: boolean
  shadow?: boolean
  pixel?: PixelKind
  emissive?: string // 밤에 빛나는 창문·전등
}> = ({ size, color, position = [0, 0, 0], edges = true, shadow = true, pixel, emissive }) => {
  const [w, h, d] = size
  const look = useLook()
  if (look === 'plastic') return <PlasticBlock size={size} color={color} position={position} shadow={shadow} pixel={pixel} emissive={emissive} />
  const box = useMemo(() => new BoxGeometry(w, h, d), [w, h, d])
  const lines = useMemo(() => new EdgesGeometry(box), [box])
  const map = pixel ? blockTexture(pixel, color, Math.max(1, Math.round(Math.max(w, d))), Math.max(1, Math.round(h))) : null
  return (
    <group position={position}>
      <mesh geometry={box} castShadow={shadow} receiveShadow>
        {map ? <meshLambertMaterial map={map} emissive={emissive ?? '#000000'} /> : <meshLambertMaterial color={color} emissive={emissive ?? '#000000'} />}
      </mesh>
      {edges ? (
        <lineSegments geometry={lines}>
          <lineBasicMaterial color="#000000" transparent opacity={0.18} />
        </lineSegments>
      ) : null}
    </group>
  )
}

// 플라스틱 화풍: 모서리가 살짝 둥근 블록, 매끈한 재질(벽·바닥만 옅은 질감)
const SMOOTH: PixelKind[] = ['noise', 'leaves']
const PlasticBlock: React.FC<{ size: Vec3; color: string; position: Vec3; shadow: boolean; pixel?: PixelKind; emissive?: string }> = ({ size, color, position, shadow, pixel, emissive }) => {
  const [w, h, d] = size
  const r = Math.min(0.09, Math.min(w, h, d) * 0.18)
  const box = useMemo(() => new RoundedBoxGeometry(w, h, d, 2, r), [w, h, d, r])
  const map = pixel && !SMOOTH.includes(pixel) ? smoothTexture(pixel, color, Math.max(1, Math.round(Math.max(w, d) / 2)), Math.max(1, Math.round(h / 2))) : null
  return (
    <mesh geometry={box} position={position} castShadow={shadow} receiveShadow>
      <meshStandardMaterial color={map ? '#ffffff' : color} map={map} roughness={0.55} metalness={0} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 1.4 : 0} />
    </mesh>
  )
}
