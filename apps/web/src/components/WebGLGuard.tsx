import { useState, type ReactNode } from 'react'
import { supportsWebGL2 } from '../lib/webgl-capabilities'

/** R3F's Canvas fallback handles missing canvas support, not a failed GL context. */
export function WebGLGuard({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [available] = useState(supportsWebGL2)
  return available ? children : fallback
}
