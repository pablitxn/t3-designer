export type FloorFinish = 'parquet' | 'slate' | 'ivory-tile' | 'entry-tile' | 'balcony'

export function roomFinish(roomId: string): FloorFinish {
  if (roomId === 'bathroom') return 'ivory-tile'
  if (roomId === 'kitchen') return 'slate'
  if (roomId === 'entrance' || roomId === 'wc') return 'entry-tile'
  return 'parquet'
}
