import { Minus, Plus, RotateCcw, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { createPortal } from 'react-dom'

const MIN_SCALE = 1
const MAX_SCALE = 5
const ZOOM_STEP = 0.5

type Point = { x: number; y: number }
type DragState = {
  pointerId: number
  startX: number
  startY: number
  origin: Point
} | null

export function ZoomableImage({ alt = '', ...props }: ComponentPropsWithoutRef<'img'>) {
  const [open, setOpen] = useState(false)
  const [scale, setScale] = useState(MIN_SCALE)
  const [position, setPosition] = useState<Point>({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const scaleRef = useRef(MIN_SCALE)
  const positionRef = useRef<Point>({ x: 0, y: 0 })
  const dragRef = useRef<DragState>(null)

  function clampPosition(point: Point, nextScale = scaleRef.current): Point {
    const stage = stageRef.current
    const image = imageRef.current
    if (!stage || !image || nextScale <= MIN_SCALE) return { x: 0, y: 0 }

    const maxX = Math.max(0, (image.clientWidth * nextScale - stage.clientWidth) / 2)
    const maxY = Math.max(0, (image.clientHeight * nextScale - stage.clientHeight) / 2)
    return {
      x: Math.max(-maxX, Math.min(maxX, point.x)),
      y: Math.max(-maxY, Math.min(maxY, point.y)),
    }
  }

  function updatePosition(nextPosition: Point) {
    const bounded = clampPosition(nextPosition)
    positionRef.current = bounded
    setPosition(bounded)
  }

  function changeZoom(nextScale: number) {
    const boundedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale))
    scaleRef.current = boundedScale
    setScale(boundedScale)
    const boundedPosition = clampPosition(positionRef.current, boundedScale)
    positionRef.current = boundedPosition
    setPosition(boundedPosition)
  }

  function resetView() {
    scaleRef.current = MIN_SCALE
    positionRef.current = { x: 0, y: 0 }
    setScale(MIN_SCALE)
    setPosition({ x: 0, y: 0 })
  }

  function closeViewer() {
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeViewer()
      if (event.key === '+' || event.key === '=') changeZoom(scaleRef.current + ZOOM_STEP)
      if (event.key === '-') changeZoom(scaleRef.current - ZOOM_STEP)
      if (event.key === '0') resetView()
    }

    function handleResize() {
      updatePosition(positionRef.current)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
      triggerRef.current?.focus()
      resetView()
    }
  }, [open])

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (scaleRef.current <= MIN_SCALE) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: positionRef.current,
    }
    setDragging(true)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    updatePosition({
      x: drag.origin.x + event.clientX - drag.startX,
      y: drag.origin.y + event.clientY - drag.startY,
    })
  }

  function stopDragging(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault()
    changeZoom(scaleRef.current + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP))
  }

  function handleDoubleClick() {
    changeZoom(scaleRef.current >= MAX_SCALE ? MIN_SCALE : scaleRef.current + 1)
  }

  const viewer = open ? createPortal(
    <div className="image-lightbox" role="dialog" aria-modal="true" aria-label={alt ? `查看大图：${alt}` : '查看大图'}>
      <div className="image-lightbox-toolbar" aria-label="图片缩放工具">
        <button type="button" onClick={() => changeZoom(scaleRef.current - ZOOM_STEP)} disabled={scale <= MIN_SCALE} aria-label="缩小图片"><Minus /></button>
        <output aria-live="polite">{Math.round(scale * 100)}%</output>
        <button type="button" onClick={() => changeZoom(scaleRef.current + ZOOM_STEP)} disabled={scale >= MAX_SCALE} aria-label="放大图片"><Plus /></button>
        <button type="button" onClick={resetView} disabled={scale === MIN_SCALE && position.x === 0 && position.y === 0} aria-label="重置图片视图"><RotateCcw /></button>
      </div>

      <button ref={closeButtonRef} className="image-lightbox-close" type="button" onClick={closeViewer} aria-label="关闭大图"><X /></button>

      <div
        ref={stageRef}
        className={`image-lightbox-stage${scale > MIN_SCALE ? ' is-zoomed' : ''}${dragging ? ' is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
      >
        <img
          {...props}
          ref={imageRef}
          className="image-lightbox-image"
          alt={alt}
          draggable="false"
          onLoad={() => updatePosition(positionRef.current)}
          style={{ transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${scale})` }}
        />
      </div>

      <p className="image-lightbox-help">滚轮或双击缩放 <span aria-hidden="true">·</span> 放大后拖动查看细节 <span aria-hidden="true">·</span> Esc 关闭</p>
    </div>,
    document.body,
  ) : null

  return (
    <>
      <button ref={triggerRef} className="zoomable-image-trigger" type="button" onClick={() => setOpen(true)} aria-label={alt ? `查看大图：${alt}` : '查看大图'}>
        <img {...props} alt={alt} loading={props.loading ?? 'lazy'} />
        <span className="zoomable-image-hint" aria-hidden="true"><Search /> 点击放大</span>
      </button>
      {viewer}
    </>
  )
}
