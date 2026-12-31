import { memo, useCallback, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { WebGLGuard } from '../components/WebGLGuard'
import { pageWithFallback } from '../lib/route-page'
import type { EditorSceneProps } from './EditorScene'
import { schematicTools } from './ruler-projection'

function Loading() {
  const { t } = useTranslation('assets')
  return <p className="workspace-pending tw:grid tw:h-full tw:place-items-center tw:m-0 tw:text-sm" role="status">{t('library.loading')}</p>
}

// Test capabilities before importing either renderer. A later mount can retry a failed WebGL probe.
const EditorScene = pageWithFallback(() => import('./EditorScene').then(module => module.EditorScene), Loading)
const FloorPlanFallback = pageWithFallback(() => import('../components/ApartmentFallback').then(module => module.FloorPlanFallback), Loading)

const Renderer = memo(function Renderer(props: EditorSceneProps) {
  const selection = props.focus?.id ?? props.selectedId
  return <div className="editor-scene" style={{ height: '100%', minHeight: props.tools || props.cover || props.visitPreview ? 0 : 420, position: 'relative' }}>
    <WebGLGuard fallback={<FloorPlanFallback scene={props.scene} mode={props.mode}
      cutaway={props.cutaway} selectedId={selection} onSelect={props.cover || props.tools?.locked ? undefined : props.onSelect}
      focusRoomId={props.tools?.room ?? undefined} showGrid={props.cover ? false : props.tools?.grid}
      onView={props.tools && schematicTools(props.tools, props.scene.fixtures.find(obj => obj.id === selection))} />}>
      <EditorScene {...props} />
    </WebGLGuard>
  </div>
})

export function EditorViewport({ onMove, onSelect, ...view }: EditorSceneProps) {
  // Notes and dialogs can change the callbacks without changing a pixel of
  // the scene. Keep event handlers current without rebuilding either view.
  const actions = useRef({ onMove, onSelect })
  useLayoutEffect(() => { actions.current = { onMove, onSelect } })
  const select = useCallback<EditorSceneProps['onSelect']>(id => actions.current.onSelect(id), [])
  const move = useCallback<EditorSceneProps['onMove']>((id, position) => actions.current.onMove(id, position), [])
  return <Renderer {...view} onSelect={select} onMove={move} />
}
