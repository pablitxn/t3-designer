import type { Fixture } from '@t3-designer/scene-schema'
import type { SchematicView } from '../components/ApartmentFallback'
import { labelPoint, type Dimension } from '../private/studio/spatial.ts'
import type { SceneToolState } from './SceneTools'

export type Box = [number, number, number, number]
export function reservedAreas(svg: SVGSVGElement): Box[] {
  if (!svg.parentElement) return []
  const bounds = svg.getBoundingClientRect()
  const elements = svg.parentElement.querySelectorAll('.rail,.dock,.editing,.roomButton,.toggles,.rulernote,.lowleft,.lowright,.locknotice,.toolsPanel,.canvas-fallback')
  return Array.from(elements, node => node.getBoundingClientRect()).filter(r => r.width && r.height)
    .map(r => [r.left - bounds.left, r.top - bounds.top, r.right - bounds.left, r.bottom - bounds.top])
}

// WebGL and the schematic projection share label placement and collision
// handling so a device without a GPU can still use the ruler.
export function drawRulers(svg: SVGSVGElement, lines: Dimension[], width: number, height: number,
  project: (point: Dimension['start'], local?: boolean) => number[], occupied: Box[]) {
  for (const [i, line] of lines.entries()) {
    const group = svg.children[i] as SVGGElement | undefined
    if (!group) continue
    const [x, y, z] = project(line.start, line.local), [x2, y2, z2] = project(line.end, line.local)
    const dx = x2 - x, dy = y2 - y, distance = Math.hypot(dx, dy)
    const center = distance >= 27 && Number.isFinite(distance) && Math.abs(z) <= 1 && Math.abs(z2) <= 1 &&
      labelPoint(x, y, dx, dy, distance, width, height, line.text.length * 3.65 + 9, occupied)
    group.style.display = center ? '' : 'none'
    if (!center) continue
    const [cx, cy] = center, ex = -dy / distance * 6, ey = dx / distance * 6
    group.children[0].setAttribute('d', `M${x} ${y}L${x2} ${y2}M${x - ex} ${y - ey}l${2 * ex} ${2 * ey}M${x2 - ex} ${y2 - ey}l${2 * ex} ${2 * ey}`)
    group.children[1].setAttribute('transform', `translate(${cx} ${cy})`)
  }
}

export function schematicTools(tools: SceneToolState, fixture?: Fixture) {
  return ({ camera, bounds, scale, zoom, zoomBy, fit }: SchematicView) => {
    const { cameraApi, zoomLabel, sheet, lines } = tools
    cameraApi.current = { fit, zoom: zoomBy }
    if (zoomLabel.current) zoomLabel.current.textContent = Math.round(zoom * 100) + '%'
    const svg = sheet.current
    if (svg && lines.length) {
      const sin = Math.sin(fixture?.rotation ?? 0), cos = Math.cos(fixture?.rotation ?? 0)
      drawRulers(svg, lines, bounds.width * scale, bounds.height * scale, (point, local) => {
        const [u, height, v] = point
        // Match the editor group's Y rotation without importing Three.js for the SVG plan.
        const [x, y] = local && fixture
          ? camera.at([fixture.position[0] + cos * u + sin * v, fixture.position[2] + cos * v - sin * u], height + fixture.position[1])
          : camera.at([u, v], height)
        return [(x - bounds.x) * scale, (y - bounds.y) * scale, 0]
      }, reservedAreas(svg))
    }
    return () => { cameraApi.current = null }
  }
}
