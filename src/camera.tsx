import type React from 'react'
import { useThree } from '@react-three/fiber'
import type { Vec3 } from './timeline'

// 프레임마다 카메라 위치·시선을 정한다
export const CameraRig: React.FC<{ pos: Vec3; look: Vec3 }> = ({ pos, look }) => {
  const camera = useThree((s) => s.camera)
  camera.position.set(...pos)
  camera.lookAt(...look)
  camera.updateProjectionMatrix()
  return null
}
