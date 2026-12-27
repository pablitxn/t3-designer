import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { fittedT3 } from '../../lib/fixture-sizing'
import { roomLabel } from '../../i18n/workspace-labels'
import { useLocale } from '../../i18n/useLocale'
import { studioCopy } from './copy'
import type { Apartment } from './spatial'

export function useRooms(apartment: Apartment) {
  const { t } = useTranslation('workspace'), { locale } = useLocale()
  return useMemo(() => {
    const rooms = [...apartment.rooms, ...(apartment.balcony ? [apartment.balcony] : [])]
    const known = fittedT3(apartment)
    const names = new Map(rooms.map(room => [room.id, known
      ? room.id === 'living' ? studioCopy[locale].living : roomLabel(t, room.id)
      : room.name]))
    return { rooms, name: (id: string) => names.get(id) ?? id }
  }, [apartment, locale, t])
}
