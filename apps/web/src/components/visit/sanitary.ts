import { BufferGeometry, Float32BufferAttribute } from 'three'
import { chrome, Parts, white } from './parts.ts'

// Height, lateral radius, longitudinal radius, longitudinal offset and
// occlusion. The bowl rolls into the throat in the same continuous surface.
type Section = [number, number, number, number, number?]

function shell(profile: Section[], closed = false) {
  const count = 48, positions: number[] = [], indices: number[] = [], colors: number[] = []
  const curve = (x: number) => Math.sign(x) * Math.abs(x) ** .86
  for (const [y, rx, rz, z, shade = 1] of profile) {
    for (let i = 0; i < count; i++) {
      const t = i * 2 * Math.PI / count
      positions.push(rx * curve(Math.sin(t)), y, z + rz * curve(Math.cos(t)))
      colors.push(shade, shade, shade)
    }
  }
  for (let row = 0; row < profile.length - (closed ? 0 : 1); row++) {
    for (let i = 0; i < count; i++) {
      const a = row * count, b = (row + 1) % profile.length * count, j = (i + 1) % count
      indices.push(a + i, a + j, b + i, a + j, b + j, b + i)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/** Floor-mounted suite, 380 × 650 mm. Keep the raised lid, hinges and two
 * small rubber stops visible from the narrow doorway. */
export function toiletSuite(p: Parts) {
  const china = '#f3f1e9'
  p.add(shell([
    [0, .098, .174, -.018, .46], [.006, .102, .178, -.018, .7], [.014, .102, .178, -.018, .84],
    [.09, .091, .164, -.028, .87], [.16, .089, .159, -.025, .78], [.20, .099, .17, -.004, .71],
    [.24, .12, .186, .033, .82], [.275, .145, .204, .073], [.33, .168, .219, .091],
    [.362, .175, .227, .098], [.382, .175, .226, .098], [.39, .168, .221, .098],
    [.39, .14, .187, .111, .84], [.382, .134, .18, .111, .78], [.356, .135, .18, .111, .62],
    [.349, .139, .185, .111, .55], [.32, .132, .166, .108, .86], [.29, .118, .145, .097, .82],
    [.25, .079, .095, .061, .7], [.222, .056, .064, .052, .55], [.168, .042, .046, .044, .24],
  ]), china, 'enamel')
  p.ball([0, .211, .051], [.055, .004, .062], '#a6b0a7', 'glaze')
  p.box([0, .34, -.19], [.253, .101, .216], china, 'enamel', .036)
  p.box([0, .561, -.234], [.36, .362, .164], china, 'enamel', .037)
  p.box([0, .741, -.234], [.354, .007, .156], '#a39c90', 'enamel', .002)
  p.box([0, .76, -.234], [.38, .034, .18], china, 'enamel', .016)
  p.rod([0, .776, -.233], [0, .78, -.233], .022, chrome, 'chrome', 32)
  p.rod([-.02, .78, -.234], [.02, .78, -.234], .0009, '#676663', 'satin', 6)
  p.add(shell([
    [.396, .164, .199, .114, .74], [.399, .173, .209, .114], [.412, .174, .209, .114],
    [.418, .17, .204, .114], [.421, .154, .188, .114], [.419, .121, .16, .114],
    [.414, .114, .154, .114], [.402, .115, .155, .114, .93], [.396, .123, .161, .114, .8],
  ], true), white, 'enamel')
  const lid = shell([
    [-.008, .001, .001, .169, .94], [-.008, .154, .166, .169, .97], [-.012, .16, .171, .169],
    [-.012, .166, .175, .169], [-.008, .17, .179, .169], [.001, .17, .179, .169],
    [.007, .164, .175, .169], [.011, .146, .161, .169], [.013, .001, .001, .169],
  ])
  p.add(lid.rotateX(-1.707).translate(0, .425, -.083), white, 'enamel')
  for (const x of [-.102, .102]) {
    p.box([x, .408, -.079], [.024, .035, .068], white, 'enamel', .006)
    p.rod([x - .016, .424, -.084], [x + .016, .424, -.084], .011, white, 'enamel', 16)
    p.ball([x, .652, -.103], [.008, .008, .007], '#eeeade')
  }
}
