import {
  ACESFilmicToneMapping, DirectionalLight, Group, Mesh, MeshBasicMaterial, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three'
import { studioReflection } from '../studio-reflection'
import { floorPoint, placeAt } from './metric'

export type Tracking = 'searching' | 'ready' | 'placed' | 'lost'
type Options = { model: Group; overlay: HTMLElement; signal: AbortSignal; onTracking: (state: Tracking) => void }

/** Use a dedicated transparent framebuffer. The browser composites the surroundings. */
function createWorld(model: Group) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const camera = new PerspectiveCamera(65, 1, .02, 50)
  const reflection = studioReflection(renderer)
  scene.environment = reflection.texture
  scene.environmentIntensity = .45
  const key = new DirectionalLight(0xfff0df, 2.4)
  key.position.set(-3.2, 6, 3.8)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = .002
  key.shadow.radius = 4
  const fill = new DirectionalLight(0xe4eeff, 1.3)
  fill.position.set(3.5, 2, -4.5)
  const shadow = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: .22, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -.002
  shadow.receiveShadow = true
  const anchor = new Group()
  anchor.add(model.clone(true), shadow, key, key.target, fill, fill.target)
  const marker = new Group()
  for (const [inner, outer, color] of [[.094, .117, 0x174332], [.1, .111, 0xffffff], [0, .009, 0xffffff]]) {
    const ring = new Mesh(new RingGeometry(inner, outer, 64).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color, toneMapped: false, depthTest: false }))
    ring.renderOrder = marker.children.length + 1
    marker.add(ring)
  }
  marker.visible = anchor.visible = false
  scene.add(marker, anchor)
  return {
    renderer, scene, camera, anchor, marker,
    dispose() {
      renderer.setAnimationLoop(null)
      renderer.xr.enabled = false
      // Geometry and materials in the model belong to the shared GLTF cache.
      for (const mesh of [shadow, ...marker.children]) {
        if (mesh instanceof Mesh) { mesh.geometry.dispose(); mesh.material.dispose() }
      }
      key.shadow.dispose()
      reflection.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

/** Call directly from the launch tap, before any asynchronous asset preparation. */
export async function runVisitXR({ model, overlay, signal, onTracking }: Options) {
  if (!navigator.xr || signal.aborted) return
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay },
  })
  let ended = false
  let finish: () => void
  const closed = new Promise<void>(resolve => { finish = resolve })
  const events = new AbortController()
  const options = { signal: events.signal }
  const exit = () => { if (!ended) void session.end().catch(() => finish()) }
  session.addEventListener('end', () => { ended = true; finish() }, options)
  signal.addEventListener('abort', exit, options)
  let world: ReturnType<typeof createWorld> | undefined
  let hit: XRHitTestSource | undefined
  try {
    if (signal.aborted) return
    world = createWorld(model)
    const { renderer, anchor, camera, scene, marker } = world
    renderer.domElement.addEventListener('webglcontextlost', exit, options)
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType('local')
    const eye = new Vector3()
    let placed = false
    let yaw = 0
    let previous: Tracking | undefined
    const hasOverlay = !!session.domOverlayState
    const report = (state: Tracking) => {
      if (state !== previous && hasOverlay) onTracking(state)
      previous = state
    }
    function seek() {
      placed = marker.visible = anchor.visible = false
      report('searching')
    }
    function place() {
      if (!marker.visible) return
      placeAt(anchor, marker.position, eye, yaw)
      placed = anchor.visible = true
      marker.visible = false
      report('placed')
    }
    session.addEventListener('select', () => { if (!placed || !hasOverlay) place() }, options)
    overlay.addEventListener('beforexrselect', event => {
      if ((event.target as Element).closest('button')) event.preventDefault()
    }, options)
    overlay.addEventListener('click', event => {
      const action = (event.target as Element).closest('button')?.dataset.xr
      if (action === 'exit') exit()
      if (action === 'place') { if (placed) seek(); else place() }
      if (placed && (action === 'left' || action === 'right')) {
        const delta = (action === 'left' ? 1 : -1) * Math.PI / 12
        yaw += delta
        anchor.rotation.y += delta
      }
    }, options)
    renderer.setAnimationLoop((_, frame) => {
      if (!frame || !hit || ended) return
      const space = renderer.xr.getReferenceSpace()
      if (!space) return
      const view = frame.getViewerPose(space)
      if (!view) {
        marker.visible = false
        report('lost')
        return
      }
      if (!placed || !hasOverlay) {
        eye.fromArray(view.transform.matrix, 12)
        marker.visible = frame.getHitTestResults(hit).some(result => {
          const pose = result.getPose(space)
          return !!pose && floorPoint(pose.transform.matrix, eye, marker.position)
        })
      }
      report(placed ? 'placed' : marker.visible ? 'ready' : 'searching')
      renderer.render(scene, camera)
    })
    await renderer.xr.setSession(session)
    if (ended || signal.aborted) return
    renderer.xr.getReferenceSpace()?.addEventListener('reset', seek, options)
    const viewer = await session.requestReferenceSpace('viewer')
    if (ended || signal.aborted || !session.requestHitTestSource) throw new Error('Hit testing unavailable')
    hit = await session.requestHitTestSource({ space: viewer })
    if (!hit) throw new Error('Missing hit test source')
    seek()
    await closed
  } finally {
    events.abort()
    try { hit?.cancel() } catch { /* The browser may already have released it. */ }
    if (!ended) await session.end().catch(() => undefined)
    world?.dispose()
  }
}
