import { SRGBColorSpace, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three'

// Reuse the live renderer and its shadow maps. Restore its target before
// yielding so a thumbnail can never redirect a frame of the editor or walk.
export async function renderPreview(gl: WebGLRenderer, scene: Scene, camera: Camera, width: number, height: number) {
  if (gl.getContext().isContextLost()) return
  const target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace })
  const prior = gl.getRenderTarget()
  const { autoUpdate, needsUpdate } = gl.shadowMap
  const pixels = new Uint8Array(width * height * 4)
  try {
    try {
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false
      gl.setRenderTarget(target)
      gl.render(scene, camera)
    } finally {
      gl.setRenderTarget(prior)
      gl.shadowMap.autoUpdate = autoUpdate
      gl.shadowMap.needsUpdate = needsUpdate
    }
    await gl.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels)
  } finally { target.dispose() }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  const image = context.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    const start = (height - y - 1) * width * 4
    image.data.set(pixels.subarray(start, start + width * 4), y * width * 4)
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL('image/webp', .88)
}
