import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { BoxGeometry, DataTexture, Group, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, Vector2, Vector4 } from 'three'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { bakeInteriorLight, type FixtureContacts } from './interior-light'
import { useRenovations } from '../components/visit/context'
import type { WalkDoorStates } from './navigation'

/** One shared lookup per architectural surface fragment, with no additional
 * render passes. Apply before tone mapping and leave direct lighting intact. */
const shade = /* glsl */ `
  vec2 lightUV = (planPosition.xz + planNormal.xz * .19 - planBounds.xy) * planBounds.zw;
  vec4 field = texture2D(planMap, lightUV);
  float lower = max(0., planPosition.y - planHeights.x);
  float upper = max(0., planHeights.y - planPosition.y);
  float side = 1. - abs(planNormal.y);
  float contact = mix(field.g * exp(-upper * 4.), field.r * exp(-lower * 4.), step(0., planNormal.y));
  float corner = max(0., mix(field.g, field.a, smoothstep(.5, 1.1, upper)) - .23);
  float wallShade = .5 * corner + .55 * exp(-lower * 2.8) + .36 * exp(-upper * 3.2);
  float occlusion = 1. - min(.69, mix(.58 * contact, wallShade, side));
  float windowLight = field.b * planDaylight * (.72 + .28 * smoothstep(0., .9, min(lower, upper)));
  vec3 bounce = mix(vec3(1., .86, .68), vec3(.91, .97, 1.), smoothstep(.1, 1.25, lower));
  reflectedLight.indirectDiffuse += material.diffuseContribution * bounce * windowLight * 1.45;
  // Fine, stationary plaster grain. Fade it before its scale becomes
  // subpixel to keep highlights stable in motion.
  vec2 plaster = vec2(dot(planPosition.xz, vec2(planNormal.z, -planNormal.x)), planPosition.y) * 480.;
  float grain = rand(floor(plaster)) - .5;
  float detail = 1. - smoothstep(.5, 2., length(fwidth(plaster)));
  occlusion *= 1. + grain * detail * side * .087;
  // Broaden the window reflection on varnished floors and ceramic finishes.
  float grazing = 1. - saturate(dot(geometryViewDir, geometryNormal));
  float planSheen = max(planNormal.y, 0.) * pow2(grazing) * (1. - material.roughness);
  reflectedLight.indirectSpecular += vec3(.92, .95, 1.) * planSheen * windowLight * .6;
  // Project a blurred reflection of the illuminated region onto the floor.
  // Read the same level's sky field along the bounce, avoiding another scene pass.
  if (planSheen > .005 && windowLight > .01) {
    vec3 incoming = planPosition - (planTransform * vec4(cameraPosition, 1.)).xyz;
    vec2 shift = incoming.xz / max(.3, -incoming.y) * planBounds.zw;
    float nearSky = texture2D(planMap, lightUV + shift * .55).b;
    float farSky = texture2D(planMap, lightUV + shift * 1.22).b;
    float reflectedSky = max(nearSky, farSky) * smoothstep(.05, .45, nearSky);
    reflectedLight.indirectSpecular += vec3(.82, .93, 1.) * planSheen * windowLight * pow2(reflectedSky) * 2.4;
  }
  reflectedLight.indirectDiffuse *= occlusion;
  reflectedLight.indirectSpecular *= occlusion;
`

export function InteriorLight({ snapshot, doors, daylight, children, contacts }: {
  snapshot: ProjectSnapshot; doors: WalkDoorStates; daylight: number; children: ReactNode; contacts?: FixtureContacts
}) {
  const group = useRef<Group>(null)
  const renovations = useRenovations()
  // Keep the wrappers stable across edits: Three reuses compiled programs
  // when the geometry, material inputs or door positions change.
  const uniforms = useMemo(() => ({
    planMap: { value: null as DataTexture | null },
    planBounds: { value: new Vector4() },
    planHeights: { value: new Vector2() },
    planDaylight: { value: 0 },
    planTransform: { value: new Matrix4() },
  }), [])

  useLayoutEffect(() => {
    const { pixels, width, depth, left, top, scale } = bakeInteriorLight(snapshot, doors, contacts)
    const map = new DataTexture(pixels, width, depth)
    map.minFilter = map.magFilter = LinearFilter
    map.needsUpdate = true
    uniforms.planMap.value = map
    uniforms.planBounds.value.set(left, top, scale / width, scale / depth)
    uniforms.planHeights.value.set(snapshot.geometry.floor.elevation, snapshot.geometry.ceiling.elevation)
    return () => map.dispose()
  }, [snapshot, doors, uniforms, contacts])

  useLayoutEffect(() => {
    const root = group.current!
    root.updateWorldMatrix(true, false)
    uniforms.planTransform.value.copy(root.matrixWorld).invert()
    uniforms.planDaylight.value = daylight
  })

  useLayoutEffect(() => {
    // All materials below this group are R3F-owned instances. Never change a
    // material on a cached GLTF model, which may be shared with other levels.
    group.current!.traverse(node => {
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
      const material = node.material
      if (material.transparent) return
      // The shared editor uses cutaway slabs that only receive shadows.
      // Closed floors and ceilings must also separate lights across storeys.
      if (node.parent?.name.startsWith('floor-region-')) node.castShadow = true
      // Skip interior end caps between consecutive solid wall segments.
      // Window and door frames already line the reveals. BoxGeometry puts
      // +X, then -X first, so turn the last segment to retain its outer cap.
      if (node.parent?.parent === group.current && node.geometry instanceof BoxGeometry) {
        const halfWidth = node.geometry.parameters.width / 2
        const hasNeighbour = (side: number) => node.parent!.children.some(item =>
          item instanceof Mesh && item !== node && item.geometry instanceof BoxGeometry
          && Math.abs((item.position.x - node.position.x) * side - halfWidth - item.geometry.parameters.width / 2) < 1e-5)
        const before = hasNeighbour(-1), after = hasNeighbour(1)
        node.rotation.y = before && !after ? Math.PI : 0
        node.geometry.setDrawRange(node.geometry.groups[Number(before) + Number(after)].start, Infinity)
      }
      material.customProgramCacheKey = () => 'walkthrough-interior-light'
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms)
        const varyings = 'varying vec3 planPosition; varying vec3 planNormal;\n'
        shader.vertexShader = varyings + 'uniform mat4 planTransform;\n' + shader.vertexShader.replace('#include <project_vertex>', `
          #include <project_vertex>
          planPosition = (planTransform * modelMatrix * vec4(transformed, 1.)).xyz;
          planNormal = mat3(planTransform) * transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);
        `)
        shader.fragmentShader = varyings + `
          uniform mat4 planTransform;
          uniform sampler2D planMap;
          uniform vec4 planBounds;
          uniform vec2 planHeights;
          uniform float planDaylight;
        ` + shader.fragmentShader.replace('#include <aomap_fragment>', shade + '\n#include <aomap_fragment>')
      }
      material.needsUpdate = true
    })
  }, [uniforms, snapshot, renovations])
  return <group ref={group}>{children}</group>
}
