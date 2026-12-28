import { useEffect, useRef } from 'react'

/** 화면 위·아래 끝에 닿으면 자동으로 스크롤하는 범위와 속도(px) */
const EDGE_SCROLL_ZONE_PX = 90
const EDGE_SCROLL_STEP_PX = 12

/**
 * 터치로 목록 순서를 바꾼다. (HTML5 드래그는 휴대폰 WebView에서 동작이 보장되지 않는다)
 * - 손잡이: [data-drag-handle], 끌 항목: [data-drag-id]
 * - 놓을 위치: [data-drop-index] (시간대 보기는 data-drop-section 도 사용)
 * @param {{
 *   onStart: (id: string, index: number) => void,
 *   onOver: (target: { section?: string, index: number }) => void,
 *   onDrop: (target: { section?: string, index: number }) => void,
 *   onCancel: () => void,
 * }} handlers
 * @returns {{ onPointerDown: (event: React.PointerEvent) => void }}
 */
export function useTouchReorder(handlers) {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  const stopRef = useRef(null)

  useEffect(() => () => stopRef.current?.(), [])

  const onPointerDown = (event) => {
    if (event.pointerType === 'mouse' || stopRef.current) return
    const item = event.target.closest('[data-drag-handle]')?.closest('[data-drag-id]')
    if (!item) return

    const { pointerId } = event
    let target = null

    const readTarget = (x, y) => {
      const element = document.elementFromPoint(x, y)?.closest('[data-drop-index]')
      if (!element) return null
      return { section: element.dataset.dropSection, index: Number(element.dataset.dropIndex) }
    }

    const handleMove = (e) => {
      if (e.pointerId !== pointerId) return
      if (e.clientY < EDGE_SCROLL_ZONE_PX) window.scrollBy(0, -EDGE_SCROLL_STEP_PX)
      else if (e.clientY > window.innerHeight - EDGE_SCROLL_ZONE_PX) window.scrollBy(0, EDGE_SCROLL_STEP_PX)

      const next = readTarget(e.clientX, e.clientY)
      if (next) {
        target = next
        handlersRef.current.onOver(next)
      }
    }
    // 길게 누를 때 브라우저 기본 드래그가 함께 시작되지 않게 막는다
    const blockNativeDrag = (e) => e.preventDefault()

    const stop = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
      window.removeEventListener('dragstart', blockNativeDrag, true)
      stopRef.current = null
    }
    const handleUp = (e) => {
      if (e.pointerId !== pointerId) return
      stop()
      if (target) handlersRef.current.onDrop(target)
      else handlersRef.current.onCancel()
    }
    const handleCancel = (e) => {
      if (e.pointerId !== pointerId) return
      stop()
      handlersRef.current.onCancel()
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    window.addEventListener('dragstart', blockNativeDrag, true)
    stopRef.current = stop
    handlersRef.current.onStart(item.dataset.dragId, Number(item.dataset.dropIndex))
  }

  return { onPointerDown }
}
