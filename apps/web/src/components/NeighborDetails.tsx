import { useContext, useEffect, useMemo } from 'react'
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type MeshStandardMaterial } from 'three'
import type { BuildingFootprint } from '../data/building-site'
import { siteRandom } from '../lib/site-trees'
import { neighborGeometry } from './neighbor-geometry'
import { SiteShadowCoverage } from './site-shadows'

// Linear modulation over the footprint's own roof color. The same staggered
// joints control relief and color, with mipmaps for oblique and distant views.
function roofMap(slate: boolean) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const random = siteRandom(482)
  const tones = Array.from({ length: 256 }, () => random())
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / 16), u = (x + (row % 2) * 8) % size
    const tile = tones[row * 16 + Math.floor(u / 16)]
    const slateTone = y % 16 < 2 || u % 16 < 1 ? 108 : 183 + tile * 50 + y % 16
    const zincTone = x % 64 < 2 ? 142 : x % 64 < 4 ? 250 : 201 + tones[Math.floor(x / 64)] * 33
    const value = (slate ? slateTone : zincTone) + (random() - .5) * 10
    pixels.set([value, value, value, 255], (y * size + x) * 4)
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// These windows are opaque distant proxies. Keep the standard material's
// sun highlights, fog and shadows. Add a low-frequency sky reflection and
// filter the frames, curtain folds and shutter slats as they become subpixel.
const windowFinish: MeshStandardMaterial['onBeforeCompile'] = shader => {
  const varyings = 'varying vec2 pane; varying vec4 style;\n'
  shader.vertexShader = varyings + 'attribute vec4 roomStyle;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    pane = uv;
    style = roomStyle;
  `)
  shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    vec2 pixel = max(fwidth(pane), vec2(.001));
    vec2 edge = min(pane, 1. - pane);
    float reveal = smoothstep(.0, .11, min(edge.x, edge.y));
    float border = 1. - smoothstep(.018, .018 + min(pixel.x, .06), min(edge.x, edge.y));
    float frame = border;
    #ifndef MODELED_MULLIONS
      float stile = 1. - smoothstep(.022 - pixel.x * .5, .022 + pixel.x * .5, abs(pane.x - .5));
      float transom = 1. - smoothstep(.016 - pixel.y * .5, .016 + pixel.y * .5, abs(pane.y - .71));
      frame = max(border, max(stile, transom));
    #endif
    frame *= 1. - smoothstep(.10, .45, max(pixel.x, pixel.y));

    float gathered = .04 * sin(pane.y * 4.) + .42 * style.z;
    float curtains = 1. - smoothstep(gathered - pixel.x, gathered + pixel.x, edge.x);
    float weave = .5 + .5 * cos(pane.x * 76. + style.y * 5.) * (1. - smoothstep(.018, .05, pixel.x));
    float shutter = smoothstep(1. - style.w - pixel.y * .5, 1. - style.w + pixel.y * .5, pane.y) * step(.01, style.w);
    float slats = cos(130. * pane.y) * (1. - smoothstep(.01, .04, pixel.y));

    vec3 eye = normalize(vViewPosition);
    vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
    float fresnel = .04 + .42 * pow(1. - clamp(dot(eye, normal), 0., 1.), 5.);
    float night = emissive.r;
    vec3 sky = mix(vec3(.10, .18, .24), vec3(.73, .88, 1.), smoothstep(-.30, .14, ray.y));
    vec3 glass = mix(vec3(.022, .046, .066), vec3(.18, .18, .16) * (.53 + .8 * weave), curtains);
    vec3 lamp = mix(vec3(1., .42, .16), vec3(1., .79, .53), style.y);
    float falloff = .36 + .78 * smoothstep(.0, .8, pane.y);
    vec3 room = lamp * night * style.x * falloff * mix(1., .46 + .4 * weave, curtains);
    vec3 reflection = sky * fresnel * (1. - .94 * night);
    totalEmissiveRadiance = (reflection + room) * (.52 + .48 * reveal) * (1. - frame) * (1. - shutter);
    diffuseColor.rgb = mix(glass * (.4 + .6 * reveal), vec3(.64, .62, .55), frame);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.39, .41, .40) * (.93 + .23 * slats), shutter);
    roughnessFactor = mix(.29, .78, max(shutter, frame));
  `)
}

const facadeDefines = { MODELED_MULLIONS: 1 }
const neighborDefines = {}

export function WindowFinish({ altitude, modeledMullions = false }: { altitude: number; modeledMullions?: boolean }) {
  return <meshStandardMaterial onBeforeCompile={windowFinish} defines={modeledMullions ? facadeDefines : neighborDefines}
    emissive="#ffffff" emissiveIntensity={Math.max(0, Math.min(1, (2 - altitude) / 8))} />
}

/** Visible details only. Solar occluders, collision and picking all retain
 * their original geometry. Changing the hour updates one material scalar. */
export function NeighborDetails({ buildings, altitude, flatDatum = false, includeWalls = false, local = false }: {
  buildings: BuildingFootprint[]; altitude: number; flatDatum?: boolean; includeWalls?: boolean; local?: boolean
}) {
  const receiveShadow = useContext(SiteShadowCoverage)
  const geometry = useMemo(() => neighborGeometry(buildings, flatDatum, includeWalls, local), [buildings, flatDatum, includeWalls, local])
  const maps = useMemo(() => ({ slate: roofMap(true), zinc: roofMap(false) }), [])
  useEffect(() => () => { for (const mesh of Object.values(geometry)) mesh.dispose() }, [geometry])
  useEffect(() => () => { maps.slate.dispose(); maps.zinc.dispose() }, [maps])
  return <group name="illustrative-neighbor-details">
    <mesh geometry={geometry.details} receiveShadow={receiveShadow} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={.84} />
    </mesh>
    <mesh geometry={geometry.windows} receiveShadow={receiveShadow} raycast={() => null}>
      <WindowFinish altitude={altitude} />
    </mesh>
    {(['slate', 'zinc'] as const).map(finish => <mesh key={finish} geometry={geometry[finish]} receiveShadow={receiveShadow} raycast={() => null}>
      <meshStandardMaterial vertexColors map={maps[finish]} bumpMap={maps[finish]}
        bumpScale={finish === 'slate' ? .016 : .008} roughness={finish === 'slate' ? .83 : .58} />
    </mesh>)}
  </group>
}
