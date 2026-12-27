export const slate = '#566777'

export function casing(id: string, side: number) {
  if (id.startsWith('bedroom-')) return side < 0 ? '#e7d8aa' : '#9daab3'
  if (id === 'closet-entry') return '#abb6b9'
  if (id === 'bathroom-entry' && side > 0) return '#ecece4'
  if (id === 'kitchen-passage') return '#e8e7de'
  return slate
}

// Side follows the wall's local Z axis. A single partition may have two
// finishes, such as cream inside a bedroom and blue grey in the living room.
export function skirting(id: string, side: number) {
  if ((id.startsWith('bedroom-') && side < 0) || id === 'bedroom-divider' || id.startsWith('projection-')
    || ['exterior-north', 'north-small', 'exterior-bedroom-west', 'exterior-east'].includes(id)) return '#ebddb2'
  if (id === 'exterior-entrance-north' || (id === 'entrance-service' && side < 0)) return '#414955'
  if ((id === 'wc-east' && side > 0) || (id === 'wc-south' && side < 0)) return '#827568'
  if ((id === 'service-spine' && side > 0) || (id === 'bathroom-south' && side < 0)) return '#dddcd2'
  return '#a0a9af'
}
