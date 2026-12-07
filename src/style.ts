import { createContext, useContext } from 'react'

// 화풍: pixel(지금까지의 픽셀 블록) | plastic(둥근 모서리 플라스틱, 부드러운 빛·그림자)
export type Look = 'pixel' | 'plastic'
export const LookCtx = createContext<Look>('pixel')
export const useLook = () => useContext(LookCtx)
