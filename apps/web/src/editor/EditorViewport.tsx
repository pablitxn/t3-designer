import { memo, useCallback, useLayoutEffect, useRef } from 'react'
import { WebGLGuard } from '../components/WebGLGuard'
import type { EditorSceneProps } from './EditorScene'
import { EditorScene, FloorPlanFallback } from './renderer-pages'
import { schematicTools } from './ruler-projection'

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
