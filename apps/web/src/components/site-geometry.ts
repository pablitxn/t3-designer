import { BufferGeometry, Color, Float32BufferAttribute, Path, Shape, ShapeGeometry, ShapeUtils, Vector2 } from 'three'
import { roofRidgeFrame } from '@t3-designer/geometry'
import type { BuildingFootprint, SitePoint } from '../data/building-site'

// Site outlines run in either direction. For a positive XZ area, a vertical
// panel must start at the far end of each edge to face away from the building.
export function reverseFacadeEdges(ring: SitePoint[]) {
  return ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]
    return sum + a[0] * b[1] - b[0] * a[1]
  }, 0) > 0
}

export function polygonShape(points: SitePoint[], holes: SitePoint[][] = []) {
  const shape = new Shape()
  points.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z))
  shape.closePath()
  shape.holes.push(...holes.map(ring => {
    const path = new Path()
    ring.forEach(([x, z], i) => i ? path.lineTo(x, -z) : path.moveTo(x, -z))
    path.closePath()
    return path
  }))
  return shape
}

// Complex or courtyard buildings keep a flat cap rather than bridging holes.
export function roofRise(building: BuildingFootprint) {
  const rise = building.holes?.length || building.footprint.length > 18 ? 0 : Math.min(5, building.roofHeight)
  return rise > .4 ? rise : 0
}

/** Roof silhouettes are inferred, not supplied by IGN. Split at the ridge
 * before triangulation so the low-pitch target roof casts a coherent shadow. */
export function roofGeometry(building: BuildingFootprint, roofDatum = building) {
  const p = building.footprint
  const { ridgeAxis: axis, ridgeOffsetM: middle, halfSpanM } = roofRidgeFrame(roofDatum)
  const across = ([x, z]: SitePoint) => -axis[1] * x + axis[0] * z
  const split = (outline: SitePoint[], side: number) => {
    const result: SitePoint[] = []
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], da = (across(a) - middle) * side, db = (across(b) - middle) * side
      if (da >= 0) result.push(a)
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db)
        result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    })
    return result
  }
  const positions: number[] = []
  const rise = roofRise(building)
  const heightAt = (point: SitePoint) => building.height + (rise ? rise * Math.max(0, 1 - Math.abs(across(point) - middle) / halfSpanM) : .08)
  // A ridge can cross a concave outline more than twice. Clipping the whole
  // ring in that case would join separate wings across an open courtyard.
  const crossings = rise && p.filter((a, i) => (across(a) > middle) !== (across(p[(i + 1) % p.length]) > middle)).length
  const parts = crossings > 2
    ? ShapeUtils.triangulateShape(p.map(([x, z]) => new Vector2(x, z)), []).map(face => face.map(i => p[i]))
    : [p]
  for (const ring of rise ? parts.flatMap(part => [split(part, 1), split(part, -1)]) : parts) {
    if (ring.length < 3) continue
    const shape = new ShapeGeometry(polygonShape(ring, rise ? [] : building.holes))
    const points = shape.getAttribute('position'), indices = shape.index
    for (let i = 0; i < (indices?.count ?? points.count); i++) {
      const index = indices ? indices.getX(i) : i
      const x = points.getX(index), z = -points.getY(index)
      positions.push(x, heightAt([x, z]), z)
    }
    shape.dispose()
  }
  const slopeEnd = positions.length
  // Close the eaves and gables to prevent light leaks.
  const reverse = reverseFacadeEdges(p)
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], da = across(a) - middle, db = across(b) - middle
    const edge = [a]
    if (da * db < 0) { const t = da / (da - db); edge.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
    edge.push(b)
    if (reverse) edge.reverse()
    edge.slice(1).forEach((end, j) => {
      const start = edge[j], base = building.height
      positions.push(start[0], base, start[1], end[0], base, end[1], end[0], heightAt(end), end[1],
        start[0], base, start[1], end[0], heightAt(end), end[1], start[0], heightAt(start), start[1])
    })
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  if (building.isTarget) {
    // Use the common ridge frame so the texture continues across cutaway seams.
    const uv: number[] = []
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], z = positions[i + 2]
      uv.push((x * axis[0] + z * axis[1]) / 2.8, (across([x, z]) - middle) / 2.2)
    }
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  } else {
    const finish = neighborFinish(building)
    const colors = new Float32Array(positions.length)
    const slate = new Color(finish.slate), plaster = new Color(finish.plaster)
    for (let i = 0; i < colors.length; i += 3) {
      const tint = i < slopeEnd ? slate : plaster
      tint.toArray(colors, i)
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  }
  geometry.computeVertexNormals()
  return geometry
}

// Use stable finishes per footprint, independent of sorting, time and visibility.
export function neighborFinish(building: BuildingFootprint) {
  const [x, z] = building.footprint[0]
  const key = Math.abs(Math.round(x * 37 + z * 113))
  return {
    plaster: ['#dacdb6', '#d2c8bc', '#dbd8cb', '#c4b8ac', '#e1d8c6'][key % 5],
    slate: roofRise(building)
      ? ['#555b64', '#686769', '#485463', '#606973', '#767571', '#856557'][key % 6]
      : ['#7b8182', '#858886', '#70777a'][key % 3],
  }
}
