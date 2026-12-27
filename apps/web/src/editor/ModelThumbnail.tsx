import { useEffect, useState, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { Box3, Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3, type Group, type WebGLRenderer } from 'three'
import { renderPreview } from './preview-render'

const rendered = new WeakMap<Group, Promise<string | undefined>>()

async function preview(gl: WebGLRenderer, source: Group) {
  const scene = new Scene()
  scene.background = new Color(0xffffff)
  const model = source.clone(true)
  const bounds = new Box3().setFromObject(model)
  if (bounds.isEmpty()) return
  const center = bounds.getCenter(new Vector3())
  const w = bounds.getSize(new Vector3())
  const scale = Math.max(.001, w.x, w.y, w.z)
  const side = Math.max(w.x * .91 + w.z * .42, w.y * .92 + (w.x * .42 + w.z * .91) * .39) * .55
  const camera = new OrthographicCamera(-side, side, side, -side, .0001, scale * 8)
  camera.position.copy(center).addScaledVector(new Vector3(-.42, .38, .91), scale * 3)
  camera.lookAt(center)
  const key = new DirectionalLight(0xfffaf4, 2.45)
  key.position.set(-2, 4, 3)
  const rim = new DirectionalLight(0xfff0de, 1.15)
  rim.position.set(1, 2, -3)
  scene.add(model, new HemisphereLight(0xffffff, 0xe9e1d8, 1.85), key, rim)
  return renderPreview(gl, scene, camera, 384, 384)
}

// The attachment endpoint only shares the model. Render the authorized GLB
// from the same cache as the editor, without asking for the owner's files.
export default function ModelThumbnail({ url, gl, fallback }: { url: string; gl: WebGLRenderer; fallback: ReactNode }) {
  const { scene } = useGLTF(url)
  const [image, setImage] = useState('')
  useEffect(() => {
    let active = true
    let promise = rendered.get(scene)
    if (!promise) {
      promise = preview(gl, scene).catch(() => undefined)
      rendered.set(scene, promise)
    }
    void promise.then(result => {
      if (!result) rendered.delete(scene)
      else if (active) setImage(result)
    })
    return () => { active = false }
  }, [gl, scene])
  return image ? <img alt="" className="from-model" src={image} /> : fallback
}
