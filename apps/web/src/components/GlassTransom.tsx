import { useEffect, useMemo } from 'react'
import { BoxGeometry, BufferGeometry, Mesh, type Group } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// P02 shows a ceiling-height return. Reuse three courses from the pressed
// glass GLB so the additional blocks have the same edges and transmission.
function upperCourses(model: Group) {
  let blocks: Mesh | undefined
  model.traverse(node => {
    if (node instanceof Mesh && node.material.name?.endsWith('· glass-block')) blocks = node
  })
  const source = blocks?.geometry
  if (!blocks || !source?.index) return
  const indices = []
  const position = source.getAttribute('position')
  for (let i = 0; i < source.index.count; i++) {
    const index = source.index.getX(i)
    if (position.getY(index) < .684) indices.push(index)
  }
  const glass = new BufferGeometry()
  // The GLB owns the vertex attributes. Only the index belongs to the transom.
  for (const [name, attribute] of Object.entries(source.attributes)) glass.setAttribute(name, attribute)
  glass.setIndex(indices)
  const grout = mergeGeometries([
    ...[-.2, 0, .2].map(x => new BoxGeometry(.008, .585, .054).translate(x, 2.3925, 0)),
    ...[2.284, 2.484, 2.68].map(y => new BoxGeometry(.8, .009, .054).translate(0, y, 0)),
    ...[-.4, .4].map(x => new BoxGeometry(.012, 2.685, .082).translate(x, 2.685 / 2, 0)),
  ])
  return { glass, grout, material: blocks.material }
}

export function GlassTransom({ model }: { model: Group }) {
  const upper = useMemo(() => upperCourses(model), [model])
  useEffect(() => () => { upper?.glass.dispose(); upper?.grout.dispose() }, [upper])
  if (!upper) return null
  return <group name="Glass return to ceiling">
    <mesh geometry={upper.glass} material={upper.material} position-y={2} castShadow receiveShadow />
    <mesh geometry={upper.grout} castShadow receiveShadow>
      <meshStandardMaterial color="#eeeade" roughness={.63} />
    </mesh>
  </group>
}
