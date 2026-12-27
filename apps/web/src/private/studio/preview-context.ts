import { createContext } from 'react'
import type { WebGLRenderer } from 'three'

export const PreviewContext = createContext<{ gl: WebGLRenderer | null; projectId: string } | null>(null)
