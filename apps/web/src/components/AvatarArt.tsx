import portraits from '../icons/avatars.webp'

// Optical centres keep the faces aligned inside the circular crop at every size.
const centers = [
  [218, 232], [625, 229], [1048, 222],
  [213, 638], [628, 637], [1043, 640],
  [217, 1046], [612, 1043], [1034, 1050],
]

export function AvatarArt({ index }: { index: number }) {
  const [x, y] = centers[index]
  return <svg aria-hidden="true" viewBox={`${x - 208} ${y - 208} 416 416`} overflow="hidden">
    <image href={portraits} width="1254" height="1254" />
  </svg>
}
