import { chrome, Parts, shadow, white, type XYZ } from './parts.ts'

export function radiator(p: Parts, [w, h, d]: XYZ) {
  const count = Math.max(3, Math.round(w / .105)), unit = w / count
  // Leave the channels between sections open at the top. Headers and valve
  // sit behind the white pressed front rather than intersecting its face.
  const half = w / 2, t = d / 2
  for (const y of [.054, h - .054]) p.rod([-half, y, 0], [half, y, 0], .022, '#dfded7', 'enamel')
  for (let i = 0; i < count; i++) {
    const x = -half + unit * (i + .5)
    p.box([x, h / 2, t - .01], [unit - .004, h, .019], white, 'enamel', .006)
    p.box([x, h / 2, -t + .013], [unit - .008, h - .006, .016], '#cbc9c1', 'enamel', .006)
    p.box([x, h / 2, 0], [unit * .26, h - .025, d - .027], '#d0d0c8', 'enamel')
    for (const sign of [-1, 1]) {
      p.box([x + sign * unit * .38, h / 2, 0], [.004, h - .012, d - .03], '#e0ded7', 'enamel')
      p.box([x, h / 2 + sign * (h / 2 - .007), t - .019], [unit - .008, .012, .023], white, 'enamel')
    }
    p.box([x, h - .041, 0], [unit - .012, .003, d - .036], '#6d716c')
  }
  for (const x of [-half, half]) {
    const sign = Math.sign(x)
    p.rod([x, h - .061, 0], [x + sign * .019, h - .061, 0], .013, chrome, 'satin', 8)
  }
  p.rod([-half, .068, 0], [-half - .056, .068, 0], .013, '#aa9167', 'satin', 8)
  p.rod([-half - .042, .054, 0], [-half - .042, .105, 0], .013, chrome, 'satin', 8)
  p.rod([-half - .042, .09, 0], [-half - .042, .121, 0], .019, '#e6e2d5', 'enamel')
}

export function shelves(p: Parts, [w, h, d]: XYZ, slatted: boolean, cutaway: boolean) {
  const height = cutaway ? Math.min(h, .98) : h
  const pine = slatted ? '#edb06f' : '#c29d70'
  for (const side of [-1, 1]) {
    for (const edge of [-1, 1]) {
      p.box([side * (w / 2 - .018), height / 2, edge * (d / 2 - .016)], [.036, height, .032], pine, 'oak', .002)
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = .095 + (h - .14) * i / 4
    if (y + .036 > height) break
    if (slatted) {
      for (let j = -1; j <= 1; j++) p.box([0, y, j * d * .321], [w - .059, .018, d * .286], pine, 'timber', .0015)
      p.box([0, y - .018, d / 2 - .009], [w - .068, .059, .018], pine, 'timber', .002)
      for (const sign of [-1, 1]) p.rod([sign * (w / 2 - .049), y - .015, d / 2], [sign * (w / 2 - .049), y - .015, d / 2 + .002], .0035, chrome, 'satin')
    } else {
      p.box([0, y, 0], [w - .04, .025, d - .018], pine, 'timber', .002)
      p.box([0, y - .023, -d / 2 + .024], [w, .037, .017], '#a5794d', 'timber')
    }
  }
}

export function distributionBoard(p: Parts, [w, h, d]: XYZ) {
  const cream = '#e9e1c8'
  p.box([0, h / 2, 0], [w, h, d], cream, 'enamel', .008)
  for (const row of [.31, .76]) {
    const y = row * h
    p.box([0, y, d / 2], [w - .025, .076, .012], shadow)
    p.box([0, y - .061, d / 2], [w - .022, .027, .008], '#cf9f63')
    for (let i = 0; i < 10; i++) {
      const pitch = (w - .03) / 10, x = pitch * (i - 4.5)
      p.box([x, y, d / 2 + .007], [pitch - .001, .075, .016], '#e4dfd1', 'enamel')
      p.box([x, y + .002, d / 2 + .019], [pitch * .82, .021, .009], i < 2 ? '#6c98a8' : '#7b817b')
      p.box([x, y - .022, d / 2 + .016], [.01, .003, .002], '#b47949')
    }
  }
}
