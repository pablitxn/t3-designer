import { useEffect, useState, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { ACESFilmicToneMapping, Box3, DirectionalLight, Group, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three'
import type { Orientation } from '@t3-designer/scene-schema'
import { PreviewBoundary } from './AssetModelPreview'
import { studioReflection } from './studio-reflection'
import { WebGLGuard } from './WebGLGuard'

// Only visible cards without a matching authored still need a render. They
// share one offscreen context and the same GLB cache as the interactive view.
function thumbnailStudio() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(480, 360)
  renderer.toneMapping = ACESFilmicToneMapping
  const scene = new Scene()
  const reflection = studioReflection(renderer)
  scene.environment = reflection.texture
  scene.environmentIntensity = .55
  const key = new DirectionalLight('#fff1df', 2.45)
  key.position.set(-2, 4, 3)
  const fill = new DirectionalLight('#dce8ff', 1.45)
  fill.position.set(3, 2, -3)
  scene.add(key, fill)
  const camera = new OrthographicCamera(-4 / 3, 4 / 3, 1, -1, .01, 100)
  return {
    draw(model: Group, [pitch, yaw, roll]: Orientation) {
      const view = new Group(), pose = new Group()
      view.rotation.set(.33, -.38, 0)
      pose.rotation.set(pitch, yaw, roll, 'YXZ')
      pose.add(model.clone(true))
      view.add(pose)
      const box = new Box3().setFromObject(view, true)
      const size = box.getSize(new Vector3())
      const scale = 1.82 / Math.max(size.y, .75 * size.x, .0001)
      camera.position.z = size.z * scale / 2 + 1
      camera.far = size.z * scale + 2
      camera.updateProjectionMatrix()
      view.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale)
      view.scale.setScalar(scale)
      scene.add(view)
      try {
        renderer.render(scene, camera)
        return renderer.domElement.toDataURL('image/webp', .94)
      } finally { scene.remove(view) }
    },
    dispose() {
      reflection.dispose()
      renderer.dispose()
    },
  }
}

let studio: ReturnType<typeof thumbnailStudio> | undefined
let users = 0
type Props = { url: string; orientation: Orientation; fallback: ReactNode }

function Thumbnail({ url, orientation: [pitch, yaw, roll], fallback }: Props) {
  const { scene } = useGLTF(url)
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    users++
    const frame = requestAnimationFrame(() => {
      try {
        studio ??= thumbnailStudio()
        setSrc(studio.draw(scene, [pitch, yaw, roll]))
      } catch { setSrc(undefined) }
    })
    return () => {
      cancelAnimationFrame(frame)
      if (--users === 0) {
        studio?.dispose()
        studio = undefined
      }
    }
  }, [scene, pitch, yaw, roll])
  return src ? <img alt="" src={src} /> : fallback
}

export default function OrientedThumbnail(props: Props) {
  return <PreviewBoundary fallback={props.fallback}>
    <WebGLGuard fallback={props.fallback}><Thumbnail {...props} /></WebGLGuard>
  </PreviewBoundary>
}
