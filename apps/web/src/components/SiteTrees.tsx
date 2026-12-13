import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { CanvasTexture, Color, IcosahedronGeometry, InstancedMesh, Object3D, RepeatWrapping, Vector3, type MeshLambertMaterial, type MeshBasicMaterial } from 'three'
import { SiteShadowCoverage } from './site-shadows'
import { siteRandom, treeShade, type Tree } from '../lib/site-trees'
import type { SolarPosition } from '../lib/solar'

const branches = 12
const shrubs = 6
const greens = ['#748751', '#65805c', '#83965a', '#828955', '#557957', '#7b9663']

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
  const varying = 'varying vec3 branchPoint;\n'
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    branchPoint = position;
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
  `).replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    // Broadleaf clusters scatter sky illumination through both faces.
    reflectedLight.indirectDiffuse *= 1.55;
  `)
}

/** Three instanced draws for all trees. Only the ground projection changes
 * with the sun. The grove never participates in picking or shadow casting. */
export function SiteTrees({ trees, border, groundY, sun, groundMask }: {
  trees: Tree[]; border: Tree[]; groundY: number; sun?: SolarPosition; groundMask?: CanvasTexture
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
    trees.forEach(({ position: [x, z], radius, height, seed }) => {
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
      leaves.setColorAt(cluster++, tint.set(random() < .24 ? '#9ea859' : '#587747').multiplyScalar(.8 + random() * .57))
    }
    leaves.count = cluster
    for (const mesh of [stems, leaves]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [trees, border, groundY])

  const projection = trees.length && sun ? treeShade(trees[0], sun) : null
  return <group name="illustrative-site-trees">
    <instancedMesh ref={wood} args={[undefined, undefined, trees.length * (branches + 1)]} raycast={() => null} receiveShadow={receiveShadow}>
      <cylinderGeometry args={[.25, 1, 1, 5, 1, true]} />
      <meshLambertMaterial color="#665641" />
    </instancedMesh>
    <instancedMesh ref={foliage} args={[crown, undefined, trees.length * (branches + shrubs) + border.length]} raycast={() => null} receiveShadow={receiveShadow}>
      <meshLambertMaterial map={maps.leaves} alphaTest={.33} alphaToCoverage={!groundMask} onBeforeCompile={leafEdges} />
    </instancedMesh>
    {projection && <instancedMesh ref={shade} args={[undefined, undefined, trees.length]} raycast={() => null}>
      <planeGeometry />
      <meshBasicMaterial map={maps.shade} onBeforeCompile={clipShadows} transparent opacity={projection.opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </instancedMesh>}
  </group>
}
