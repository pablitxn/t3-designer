import { useContext, useId, useState, type ReactNode } from 'react'
import { IconFamilyContext, type IconFamily } from '../lib/icon-family'
import bloque from '../icons/bloque.png'
import fiesta from '../icons/fiesta.webp'
import fiestaStudio from '../icons/fiesta-studio.webp'
import gelato from '../icons/gelato.webp'
import gelatoStudio from '../icons/gelato-studio.webp'
import modulo from '../icons/modulo.png'
import orbita from '../icons/orbita.png'
import prisma from '../icons/prisma.webp'
import prismaStudio from '../icons/prisma-studio.webp'
import trazo from '../icons/trazo.png'
import volumen from '../icons/volumen.png'

// Each transparent sheet measures 1619 × 971. The glyphs have individual
// optical centres and extents rather than perfectly uniform grid cells.
const names = [
  'apartment', 'building', 'walkthrough', 'documentation', 'assets',
  'perspective', 'plan', 'reset', 'furniture', 'lamp',
  'sun', 'layers', 'expand', 'login', 'user',
]
const studioNames = [
  'neighborhood', 'river', 'map', 'labels', 'panels',
  'settings', 'system', 'dark', 'sunrise', 'sunset',
  'calendar', 'mouse', 'edit', 'preferences', 'privacy',
]
type Family = Exclude<IconFamily, 'original'>
type Bounds = [centerX: number, centerY: number, extent: number]
type Sheet = { src: string; color?: boolean; bounds: Bounds[] }
const studioSheets: Partial<Record<Family, Sheet>> = {
  gelato: { src: gelatoStudio, color: true, bounds: [
    [168,188,267], [492,190,255], [806,182,267], [1124,192,251], [1447,203,280],
    [174,496,267], [494,496,259], [804,494,239], [1122,486,273], [1446,498,270],
    [172,798,272], [491,799,272], [797,800,268], [1120,800,271], [1444,800,277],
  ] },
  fiesta: { src: fiestaStudio, color: true, bounds: [
    [183,204,276], [505,212,252], [810,192,265], [1120,206,235], [1433,216,268],
    [185,508,250], [505,512,256], [806,506,240], [1114,486,261], [1433,518,278],
    [190,803,250], [506,805,244], [805,804,243], [1114,808,249], [1434,808,247],
  ] },
  prisma: { src: prismaStudio, color: true, bounds: [
    [172,192,249], [501,199,244], [808,186,235], [1112,196,219], [1435,200,266],
    [182,498,243], [498,495,245], [800,495,228], [1108,486,257], [1428,498,262],
    [184,792,244], [497,792,257], [800,793,244], [1104,798,250], [1428,799,246],
  ] },
}
const sheets: Record<Family, Sheet> = {
  gelato: { src: gelato, color: true, bounds: [
    [180,172,274], [502,170,267], [806,170,269], [1122,170,255], [1440,172,259],
    [180,491,266], [500,489,248], [810,485,256], [1122,487,271], [1440,488,274],
    [178,798,265], [495,799,256], [806,794,238], [1114,798,249], [1440,796,255],
  ] },
  fiesta: { src: fiesta, color: true, bounds: [
    [216,186,265], [526,189,265], [820,192,276], [1120,190,247], [1420,190,260],
    [211,506,265], [522,500,237], [810,502,246], [1116,512,271], [1421,507,270],
    [202,807,264], [505,806,238], [809,804,230], [1102,810,230], [1416,810,246],
  ] },
  prisma: { src: prisma, color: true, bounds: [
    [183,196,236], [501,190,227], [800,190,250], [1114,192,225], [1431,194,231],
    [182,502,242], [496,490,227], [808,496,221], [1118,504,260], [1430,494,250],
    [181,790,250], [498,791,233], [804,790,217], [1102,792,237], [1428,794,240],
  ] },
  trazo: { src: trazo, bounds: [
    [192,210,215], [504,202,224], [820,201,222], [1125,206,213], [1424,206,221],
    [190,510,211], [505,500,206], [814,505,196], [1120,508,230], [1424,501,226],
    [192,794,230], [504,796,218], [808,794,185], [1114,799,186], [1423,796,215],
  ] },
  orbita: { src: orbita, bounds: [
    [194,202,230], [506,198,227], [806,196,229], [1114,201,232], [1426,202,235],
    [194,504,244], [506,500,230], [808,502,209], [1112,506,262], [1426,504,247],
    [194,798,248], [505,799,218], [808,796,207], [1108,798,212], [1425,800,232],
  ] },
  bloque: { src: bloque, bounds: [
    [176,179,239], [506,174,232], [813,177,238], [1128,180,224], [1447,178,235],
    [176,501,236], [502,493,239], [812,492,233], [1124,500,247], [1446,500,252],
    [175,808,236], [496,806,227], [809,804,212], [1120,808,229], [1446,810,232],
  ] },
  volumen: { src: volumen, bounds: [
    [196,194,237], [513,194,245], [808,198,231], [1118,194,235], [1431,197,228],
    [196,498,235], [508,492,219], [808,498,195], [1110,500,241], [1426,496,242],
    [193,796,234], [506,798,225], [808,795,193], [1110,797,222], [1424,797,232],
  ] },
  modulo: { src: modulo, bounds: [
    [186,182,242], [512,186,231], [818,185,232], [1128,188,227], [1440,188,223],
    [186,505,246], [512,496,229], [820,492,219], [1127,506,246], [1441,500,245],
    [183,800,240], [498,800,221], [812,799,199], [1114,800,204], [1440,799,238],
  ] },
}

function Glyph({ name, family, size, children }: { name: string; family: Family; size: number; children: ReactNode }) {
  const id = useId()
  const [failed, setFailed] = useState(false)
  const index = names.indexOf(name)
  const sheet = index === -1 ? studioSheets[family] : sheets[family]
  const bounds = sheet?.bounds[index === -1 ? studioNames.indexOf(name) : index]
  if (failed || !sheet || !bounds) return children
  const [cx, cy, extent] = bounds
  const side = Math.round(extent * (sheet.color || family === 'trazo' ? 1.06 : 1.13))
  const art = <image href={sheet.src} x={side / 2 - cx} y={side / 2 - cy} width="1619" height="971" onError={() => setFailed(true)} />
  return <svg width={size} height={size} viewBox={`0 0 ${side} ${side}`} aria-hidden="true"
    data-icon-family={family} data-icon={name} data-color={sheet.color} overflow="hidden">
    {sheet.color ? art : <>
      <mask id={id} style={{ maskType: 'alpha' }} maskUnits="userSpaceOnUse" x="0" y="0" width={side} height={side}>
        {art}
      </mask>
      <rect width={side} height={side} fill="currentColor" mask={`url(#${id})`} />
    </>}
  </svg>
}

/** The original path is also the fallback for missing or unsupported art. */
export function FamilyIcon({ name, size = 16, family, children }: {
  name: string; size?: number; family?: IconFamily; children: ReactNode
}) {
  const selected = useContext(IconFamilyContext)
  const style = family ?? selected
  if (style === 'original') return children
  return <Glyph key={style} family={style} name={name} size={size}>{children}</Glyph>
}
