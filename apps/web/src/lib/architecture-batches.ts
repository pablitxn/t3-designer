import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'

/** The demo's fixed walls, doors and railings contain hundreds of untextured
 * boxes. Keep glass, shaped hardware, and anything with its own shader or
 * maps on the original path. Never include pickable furniture in this group. */
export function batchArchitecture(root: Group) {
  const sets = new Map<string, Mesh<BoxGeometry, MeshStandardMaterial>[]>()
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  root.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh) || mesh instanceof InstancedMesh || mesh.children.length ||
        !(mesh.geometry instanceof BoxGeometry) || !(mesh.material instanceof MeshStandardMaterial)) return
    const m = mesh.material
    if (m.type !== 'MeshStandardMaterial' || m.transparent || m.vertexColors || m.alphaTest ||
        m.emissive.getHex() || m.onBeforeCompile !== MeshStandardMaterial.prototype.onBeforeCompile ||
        Object.values(m).some(value => value?.isTexture)) return
    const key = [m.color.r, m.color.g, m.color.b, m.roughness, m.metalness, m.side, mesh.castShadow, mesh.receiveShadow].join('/')
    const set = sets.get(key)
    if (set) set.push(mesh)
    else sets.set(key, [mesh])
  })

  const unit = new BoxGeometry()
  const transform = new Matrix4(), scale = new Vector3()
  const batches: InstancedMesh[] = []
  for (const meshes of sets.values()) {
    if (meshes.length < 2) continue
    const first = meshes[0]
    const batch = new InstancedMesh(unit, first.material, meshes.length)
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    meshes.forEach((mesh, index) => {
      const { width, height, depth } = mesh.geometry.parameters
      transform.multiplyMatrices(inverse, mesh.matrixWorld)
      // Some doors mirror the hinge frame. A centered, untextured box is
      // symmetric, so cancel the reflection to preserve front-face winding.
      transform.scale(scale.set(transform.determinant() < 0 ? -width : width, height, depth))
      batch.setMatrixAt(index, transform)
      mesh.visible = false
    })
    batches.push(batch)
    root.add(batch)
  }
  return () => {
    for (const batch of batches) {
      root.remove(batch)
      batch.dispose()
    }
    unit.dispose()
    for (const meshes of sets.values()) for (const mesh of meshes) mesh.visible = true
  }
}
