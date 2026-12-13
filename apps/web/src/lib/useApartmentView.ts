import { useMemo, useState } from 'react'
import { apartmentPreferences } from './view-preferences'

/** Owned by App so switching workspaces does not discard apartment selections. */
export function useApartmentView() {
  const { camera, cutaway, showLabels, showFixtures, showContext } = apartmentPreferences.useValue()
  const [focusRoomId, setFocusRoomId] = useState<string>()
  const [panel, setPanel] = useState<'sun' | 'rooms' | 'assets'>('sun')
  const [selectedAsset, setSelectedAsset] = useState<string>()
  const [arranging, setArranging] = useState(false)
  const [revision, setRevision] = useState(0)
  const view = useMemo(() => ({ mode: camera, revision }), [camera, revision])

  function resetView(mode: '3d' | 'top') {
    apartmentPreferences.update({ camera: mode })
    setRevision(previous => previous + 1)
  }
  function focusRoom(id?: string) {
    setFocusRoomId(id)
    setRevision(previous => previous + 1)
  }
  function resetSession() {
    setFocusRoomId(undefined)
    setPanel('sun')
    setSelectedAsset(undefined)
    setArranging(false)
    setRevision(previous => previous + 1)
  }

  return {
    cutaway, setCutaway: (value: boolean) => apartmentPreferences.update({ cutaway: value }),
    showLabels, setShowLabels: (value: boolean) => apartmentPreferences.update({ showLabels: value }),
    showFixtures, setShowFixtures: (value: boolean) => apartmentPreferences.update({ showFixtures: value }),
    showContext, setShowContext: (value: boolean) => apartmentPreferences.update({ showContext: value }),
    focusRoomId, setFocusRoomId, panel, setPanel,
    selectedAsset, setSelectedAsset, view, resetView, resetSession, focusRoom, arranging, setArranging,
  }
}

export type ApartmentView = ReturnType<typeof useApartmentView>
