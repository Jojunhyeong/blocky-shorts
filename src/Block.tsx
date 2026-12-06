import React, { useMemo } from 'react'
import { BoxGeometry, EdgesGeometry } from 'three'
import type { Vec3 } from './timeline'
import { blockTexture, type PixelKind } from './pixel'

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
