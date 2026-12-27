import { Mesh, MeshStandardMaterial, type Object3D } from 'three'
import type { LightSource } from '@t3-designer/scene-schema'
import { kelvinColor } from './design-lighting.ts'
import { pendantLumens, validDrop } from './pendant-light.ts'

// The Orane recipe exports these two strain reliefs in local metres.
const cordStart = .195, upperFitting = .051

// Use the view angle of the clear globe to distinguish its thin amber rim
// from the centre. The extra illumination vanishes with the filament and
// uses the existing glass draw, without a second transparency pass.
const amberGlass: MeshStandardMaterial['onBeforeCompile'] = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float facing = saturate(dot(normal, geometryViewDir));
    float edge = pow(1.0 - facing, 3.0);
    float core = pow(facing, 14.0);
    diffuseColor.a = mix(diffuseColor.a * .78, .76, edge);
    outgoingLight += totalSpecular * (1.0 - facing)
                   + totalEmissiveRadiance * (core * 7.5 - .65);
    #include <opaque_fragment>
  `)
}

/** Apply only to an instance clone. The GLTF cache can be shared by several
 * placements with different cord lengths, light settings and shadow maps. */
export function fitPendant(model: Object3D, base?: number, drop?: number, light?: LightSource) {
  if (model.userData.t3Pendant !== 'orane-78') return
  const cord = model.getObjectByName('OraneCord'), rose = model.getObjectByName('OraneRose')
  if (!cord || !rose) return
  if (base && drop && validDrop(base) && validDrop(drop)) {
    const fittings = cordStart + upperFitting
    // Scale around the lower ferrule. The shade, socket and globe stay rigid.
    cord.scale.y = (drop - fittings) / (base - fittings)
    cord.position.y = cordStart * (1 - cord.scale.y)
    rose.position.y = drop - base
  }
  const restore: (() => void)[] = []
  for (const name of ['OraneGlass', 'OraneFilaments', 'OraneWires']) {
    const node = model.getObjectByName(name)
    if (!(node instanceof Mesh)) continue
    // An opaque shadow map of the globe would trap the light at its centre.
    const { castShadow, receiveShadow } = node
    node.castShadow = node.receiveShadow = false
    restore.push(() => { node.castShadow = castShadow; node.receiveShadow = receiveShadow })
    const original = node.material
    if (!(original instanceof MeshStandardMaterial) || name === 'OraneWires') continue
    const material = original.clone()
    const glass = name === 'OraneGlass'
    if (glass) {
      material.depthWrite = false
      material.onBeforeCompile = amberGlass
    }
    material.emissiveIntensity = 0
    if (light?.enabled && light.lumens > 0) {
      material.emissive.set(kelvinColor(light.kelvin))
      material.emissiveIntensity = (glass ? .36 : 8) * Math.min(2, Math.sqrt(light.lumens / pendantLumens))
    }
    node.material = material
    restore.push(() => { node.material = original; material.dispose() })
  }
  return () => {
    cord.scale.y = 1
    cord.position.y = rose.position.y = 0
    for (const reset of restore) reset()
  }
}
