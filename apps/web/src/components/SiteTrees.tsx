import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { CanvasTexture, Color, IcosahedronGeometry, InstancedMesh, Object3D, RepeatWrapping, Vector3, type MeshLambertMaterial, type MeshBasicMaterial } from 'three'
import { SiteShadowCoverage } from './site-shadows'
import { siteRandom, treeShade, type Tree } from '../lib/site-trees'
import type { SolarPosition } from '@t3-designer/scene-model/solar'

const branches = 12
const shrubs = 6
const greens = ['#748751', '#65805c', '#83965a', '#828955', '#557957', '#7b9663']
const broadleaf = ['#738c60', '#8e9c60', '#597a60', '#749553', '#929d71', '#5b7c54', '#74916b', '#4b705a']
const canopyDefines = { SURVEYED_CANOPY: 1 }
const defaultDefines = {}
const closeParts = 1 + 9 * 2

// Stable tiers in site metres avoid rebuilding the grove as the camera moves.
// Each close fork has two tapered limbs and two leaf clusters, plus the leader.
function crownParts([x, z]: Tree['position']) {
  const distanceSq = x * x + z * z
  if (distanceSq < 105 * 105) return closeParts
  return distanceSq < 210 * 210 ? 5 : 3
}

// Small sprays form larger, irregular patches. The alpha channel records leaf
// density for the edges of each bough, while the core stays dense at distance.
function makeTreeMaps() {
  const leaves = document.createElement('canvas')
  leaves.width = 512
  leaves.height = 256
  const c = leaves.getContext('2d')!
  const random = siteRandom(983)
  c.fillStyle = 'rgba(77,81,62,.24)'
  c.fillRect(0, 0, leaves.width, leaves.height)
  for (let spray = 0; spray < 470; spray++) {
    const cx = random() * leaves.width, cy = random() * leaves.height
    const light = 80 + random() * 128
    for (let i = 0; i < 17; i++) {
      const bearing = 2 * Math.PI * random(), distance = 15 * Math.sqrt(random())
      const x = cx + Math.cos(bearing) * distance, y = cy + Math.sin(bearing) * distance
      const value = Math.round(light * (.68 + random() * .66))
      c.fillStyle = `rgba(${value},${value},${Math.round(value * .9)},.62)`
      c.beginPath()
      c.ellipse(x, y, 2 + random() * 3, 1 + random() * 1.5, bearing + random(), 0, Math.PI * 2)
      c.fill()
    }
  }
  const map = new CanvasTexture(leaves)
  map.wrapS = map.wrapT = RepeatWrapping
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const ground = shade.getContext('2d')!
  for (let i = 0; i < 100; i++) {
    const a = i * 2.4, r = Math.sqrt(random()) * 43
    const x = 64 + Math.sin(a) * r, y = 64 + Math.cos(a) * r
    const fade = ground.createRadialGradient(x, y, 6, x, y, 14 + random() * 7)
    fade.addColorStop(0, 'rgba(10,18,26,.42)')
    fade.addColorStop(1, 'rgba(10,18,26,0)')
    ground.fillStyle = fade
    ground.fillRect(x - 21, y - 21, 42, 42)
  }
  return { leaves: map, shade: new CanvasTexture(shade) }
}

// Rounded normals and a porous silhouette on closed volumes keep the crown
// continuous during camera motion, including when seen directly from above.
const leafEdges: MeshLambertMaterial['onBeforeCompile'] = shader => {
  // Project along the three local axes to avoid streaks at spherical UV poles.
  const varying = `
    varying vec3 branchPoint;
    #ifdef SURVEYED_CANOPY
      varying float crownHeight;
    #endif
  `
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    branchPoint = position;
    #ifdef SURVEYED_CANOPY
      crownHeight = normalize(mat3(instanceMatrix) * position).y;
    #endif
  `)
  shader.fragmentShader = varying + shader.fragmentShader.replace('#include <map_fragment>', `
    vec3 p = normalize(branchPoint);
    vec3 weights = p * p;
    weights *= weights;
    weights /= dot(weights, vec3(1.));
    vec2 scale = vec2(.31, .62);
    vec4 leaf = texture2D(map, p.yz * scale) * weights.x +
                texture2D(map, p.xz * scale) * weights.y +
                texture2D(map, p.xy * scale) * weights.z;
    float facing = dot(normalize(vNormal), normalize(vViewPosition));
    diffuseColor.rgb *= mix(vec3(.86), leaf.rgb, .78);
    diffuseColor.a = mix(leaf.a, 1., smoothstep(.44, .85, facing)) * smoothstep(-.21, .71, facing);
    #ifdef SURVEYED_CANOPY
      // Shade the inside of each spray and warm its sun-facing upper leaves.
      diffuseColor.rgb *= mix(vec3(.52, .61, .71), vec3(1.15, 1.13, 1.06), smoothstep(-.9, .92, crownHeight));
    #endif
  `).replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    // Broadleaf clusters scatter sky illumination through both faces.
    reflectedLight.indirectDiffuse *= 1.55;
  `)
}

/** Three instanced draws for all trees. Only the ground projection changes
 * with the sun. The grove never participates in picking or shadow casting. */
export function SiteTrees({ trees, border, groundY, sun, groundMask, surveyed = false }: {
  trees: Tree[]; border: Tree[]; groundY: number; sun?: SolarPosition; groundMask?: CanvasTexture; surveyed?: boolean
}) {
  const clipShadows = useMemo<MeshBasicMaterial['onBeforeCompile']>(() => groundMask ? shader => {
    shader.uniforms.groundMask = { value: groundMask }
    shader.uniforms.groundMatrix = { value: groundMask.matrix }
    shader.vertexShader = 'uniform mat3 groundMatrix; varying vec2 groundUV;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      groundUV = (groundMatrix * vec3((instanceMatrix * vec4(transformed, 1.)).xz, 1.)).xy;
    `)
    shader.fragmentShader = 'uniform sampler2D groundMask; varying vec2 groundUV;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      diffuseColor.a *= texture2D(groundMask, groundUV).a;
    `)
  } : () => {}, [groundMask])
  const receiveShadow = useContext(SiteShadowCoverage)
  const maps = useMemo(makeTreeMaps, [])
  const crown = useMemo(() => {
    const geometry = new IcosahedronGeometry(1, 0)
    geometry.setAttribute('normal', geometry.getAttribute('position').clone())
    return geometry
  }, [])
  useEffect(() => () => crown.dispose(), [crown])
  useEffect(() => () => { maps.leaves.dispose(); maps.shade.dispose() }, [maps])
  const wood = useRef<InstancedMesh>(null)
  const foliage = useRef<InstancedMesh>(null)
  const shade = useRef<InstancedMesh>(null)
  const capacity = useMemo(() => {
    if (!surveyed) return { stems: trees.length * (branches + 1), leaves: trees.length * (branches + shrubs) }
    let stems = 0, leaves = 0
    for (const tree of trees) {
      const count = crownParts(tree.position)
      stems += count === closeParts ? count : 1
      leaves += count
    }
    return { stems, leaves }
  }, [trees, surveyed])
  useLayoutEffect(() => {
    const shadow = shade.current
    if (!shadow || !sun) return
    const object = new Object3D()
    trees.forEach((tree, index) => {
      const projection = treeShade(tree, sun)
      if (!projection) return
      object.position.set(projection.x, groundY + .008, projection.z)
      object.rotation.set(-Math.PI / 2, projection.angle, 0, 'YXZ')
      object.scale.set(projection.width, projection.length, 1)
      object.updateMatrix()
      shadow.setMatrixAt(index, object.matrix)
    })
    shadow.instanceMatrix.needsUpdate = true
    shadow.computeBoundingSphere()
  }, [trees, groundY, sun])

  useLayoutEffect(() => {
    const stems = wood.current, leaves = foliage.current
    if (!stems || !leaves) return
    const object = new Object3D(), up = new Vector3(0, 1, 0)
    const start = new Vector3(), end = new Vector3(), delta = new Vector3()
    const trunk = new Vector3(), leader = new Vector3(), fork = new Vector3(), tip = new Vector3()
    const tint = new Color()
    let stem = 0, cluster = 0
    function limb(mesh: InstancedMesh, width: number) {
      delta.subVectors(end, start)
      object.position.lerpVectors(start, end, .5)
      object.scale.set(width, delta.length(), width)
      object.quaternion.setFromUnitVectors(up, delta.normalize())
      object.updateMatrix()
      mesh.setMatrixAt(stem++, object.matrix)
    }
    function canopy(tree: Tree, mesh: InstancedMesh, foliage: InstancedMesh) {
      const { position: [x, z], radius, height, seed } = tree
      const parts = crownParts(tree.position)
      const close = parts === closeParts
      const boughs = close ? (parts - 1) / 2 : parts - 1
      const random = siteRandom(seed)
      const base = broadleaf[Math.floor(random() * broadleaf.length)]
      const phase = random() * Math.PI * 2
      const tilt = radius * (.05 + random() * .23)
      const fullness = .52 + .16 * random()
      const low = .4 + random() * .13
      trunk.set(x, groundY - .15, z)
      leader.set(x + Math.sin(phase) * tilt, groundY + height * .77, z + Math.cos(phase) * tilt)
      start.copy(trunk)
      end.copy(leader)
      limb(mesh, height * (.017 + random() * .008))
      function spray(angle: number, width: number, rise: number, light: number) {
        object.rotation.set(random() * .5 - .25, angle, random() * .65 - .325, 'YXZ')
        object.scale.set(width, rise, width * (.72 + random() * .39))
        object.updateMatrix()
        foliage.setMatrixAt(cluster, object.matrix)
        foliage.setColorAt(cluster++, tint.set(base).multiplyScalar(light))
      }
      object.position.copy(leader)
      object.position.y = groundY + height * .69
      spray(phase, radius * (close ? .73 : .88), height * .337, .92 + random() * .23)
      for (let i = 0; i < boughs; i++) {
        const t = i / boughs
        const angle = phase + 2.4 * i + random() * .37
        const h = low + (.85 - low) * t + (random() - .5) * .068
        const spread = radius * (.45 + random() * .22) * Math.sqrt(1 - t * t)
        end.lerpVectors(trunk, leader, h / .77)
        end.x += Math.sin(angle) * spread
        end.z += Math.cos(angle) * spread
        const size = radius * fullness * (.85 + random() * .25)
        if (close) {
          // Root the fork on the inclined trunk and continue through its elbow.
          start.lerpVectors(trunk, leader, (h - .22) / .77)
          fork.lerpVectors(start, end, .54)
          fork.y -= height * .037
          fork.x += Math.cos(angle) * radius * .075
          fork.z -= Math.sin(angle) * radius * .075
          const width = height * (.009 - t * .004)
          tip.copy(end)
          end.copy(fork)
          limb(mesh, width)
          start.copy(fork)
          end.copy(tip)
          limb(mesh, width * .48)
          object.position.copy(fork).lerp(end, .63)
          object.position.x += Math.cos(angle) * size * .68
          object.position.z -= Math.sin(angle) * size * .68
          spray(angle + .84, size * .63, height * .132, .69 + t * .43 + random() * .24)
        }
        object.position.copy(end)
        spray(angle, size, height * (.17 + random() * .059), .74 + t * .41 + random() * .31)
      }
    }
    trees.forEach(tree => {
      if (surveyed) return canopy(tree, stems, leaves)
      const { position: [x, z], radius, height, seed } = tree
      const random = siteRandom(seed)
      const green = greens[Math.floor(random() * greens.length)]
      const phase = random() * 2 * Math.PI
      const lean = (random() - .5) * radius * .32
      const base = .38 + random() * .16
      const fullness = .52 + random() * .21
      start.set(x, groundY - .15, z)
      end.set(x + lean, groundY + height * .8, z)
      limb(stems, height * .022)
      for (let i = 0; i < branches; i++) {
        const t = i / (branches - 1)
        const angle = phase + i * 2.4 + random() * .55
        const spread = radius * (.39 + .27 * random()) * Math.sqrt(1 - t * t)
        const h = base + t * (.85 - base) + (random() - .5) * .075
        const fork = h - .18
        start.set(x + lean * fork / .8, groundY + height * fork, z)
        end.set(x + lean * t + Math.sin(angle) * spread, groundY + height * h, z + Math.cos(angle) * spread)
        limb(stems, height * (.008 - t * .004))
        object.position.copy(end)
        object.rotation.set(random() * .5, angle, random() * .7 - .35, 'YXZ')
        const size = radius * fullness * (.83 + random() * .38)
        object.scale.set(size, height * (.16 + random() * .065), size * .96)
        object.updateMatrix()
        leaves.setMatrixAt(cluster, object.matrix)
        leaves.setColorAt(cluster++, tint.set(green).multiplyScalar(.73 + t * .41 + random() * .33))
      }
      // Loosely spaced shrubs around some trunks, rooted below grass level.
      if (random() < .6) for (let i = 0; i < shrubs; i++) {
        const angle = phase + i * .42
        const size = Math.min(.95, radius * (.25 + .18 * random()))
        object.position.set(x + Math.sin(angle) * radius * .5, groundY + size * .32, z + Math.cos(angle) * radius * .5)
        object.rotation.set(0, angle, random() * .45 - .225, 'YXZ')
        object.scale.set(size, size * (.64 + random() * .32), size)
        object.updateMatrix()
        leaves.setMatrixAt(cluster, object.matrix)
        leaves.setColorAt(cluster++, tint.set('#718946').multiplyScalar(.77 + random() * .54))
      }
    })
    for (const { position: [x, z], radius, height, seed } of border) {
      const random = siteRandom(seed)
      object.position.set(x, groundY + height * .32, z)
      object.rotation.set(.16 * random(), 2 * Math.PI * random(), random() * .24, 'YXZ')
      object.scale.set(radius, height * .88, radius)
      object.updateMatrix()
      leaves.setMatrixAt(cluster, object.matrix)
      const color = surveyed ? (random() < .21 ? '#85995d' : '#53754d') : (random() < .24 ? '#9ea859' : '#587747')
      leaves.setColorAt(cluster++, tint.set(color).multiplyScalar(.8 + random() * .57))
    }
    stems.count = stem
    leaves.count = cluster
    for (const mesh of [stems, leaves]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [trees, border, groundY, surveyed])

  const projection = trees.length && sun ? treeShade(trees[0], sun) : null
  return <group name="illustrative-site-trees">
    <instancedMesh ref={wood} args={[undefined, undefined, capacity.stems]} raycast={() => null} receiveShadow={receiveShadow}>
      <cylinderGeometry args={[.25, 1, 1, 5, 1, true]} />
      <meshLambertMaterial color="#665641" />
    </instancedMesh>
    <instancedMesh ref={foliage} args={[crown, undefined, capacity.leaves + border.length]} raycast={() => null} receiveShadow={receiveShadow}>
      <meshLambertMaterial map={maps.leaves} alphaTest={.33} alphaToCoverage={!groundMask} defines={surveyed ? canopyDefines : defaultDefines} onBeforeCompile={leafEdges} />
    </instancedMesh>
    {projection && <instancedMesh ref={shade} args={[undefined, undefined, trees.length]} raycast={() => null}>
      <planeGeometry />
      <meshBasicMaterial map={maps.shade} onBeforeCompile={clipShadows} transparent opacity={projection.opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </instancedMesh>}
  </group>
}
