import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, LoaderCircle, Minus, Plus, RotateCw, RotateCcw, X } from 'lucide-react'
import { encodePhoto, openPhoto } from '../profilePhoto'

const centered = { x: 0, y: 0, zoom: 1, turns: 0 }
const maxZoom = 4
const clamp = (n, limit) => Math.max(-limit, Math.min(limit, n))

// Offsets are fractions of the original short side, independent of screen size.
function constrain(view, image) {
  const width = view.turns % 2 ? image.height : image.width
  const height = view.turns % 2 ? image.width : image.height
  const side = Math.min(width, height)
  return {
    ...view,
    x: clamp(view.x, (width / side - 1 / view.zoom) / 2),
    y: clamp(view.y, (height / side - 1 / view.zoom) / 2),
  }
}

function drawPhoto(canvas, image, view) {
  const size = Math.min(image.width, image.height, 320)
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const scale = size * view.zoom / Math.min(image.width, image.height)
  context.imageSmoothingQuality = 'high'
  context.translate(size * (0.5 + view.x * view.zoom), size * (0.5 + view.y * view.zoom))
  context.rotate(view.turns * Math.PI / 2)
  context.scale(scale, scale)
  context.drawImage(image, -image.width / 2, -image.height / 2)
}

export default function ProfilePhotoCrop({ source, initialView, onApply, onCancel }) {
  const dialog = useRef(null)
  const canvas = useRef(null)
  const drag = useRef(null)
  const titleId = useId()
  const [image, setImage] = useState(null)
  const [view, setView] = useState(initialView || centered)
  const [error, setError] = useState('')

  useEffect(() => {
    const modal = dialog.current
    modal.showModal()
    const controller = new AbortController()
    let bitmap
    openPhoto(source, controller.signal).then(result => {
      if (controller.signal.aborted) { result.close(); return }
      bitmap = result
      setImage(result)
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message || 'No se pudo abrir la imagen.')
    })
    return () => {
      controller.abort()
      bitmap?.close()
      modal.close()
    }
  }, [source])

  useLayoutEffect(() => {
    if (image) drawPhoto(canvas.current, image, view)
  }, [image, view])

  function zoomTo(zoom) {
    setView(constrain({ ...view, zoom: Math.min(maxZoom, Math.max(1, zoom)) }, image))
  }

  function moveWithKeys(event) {
    const step = (event.shiftKey ? 0.1 : 0.02) / view.zoom
    const directions = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const delta = directions[event.key]
    if (!delta) return
    event.preventDefault()
    setView(constrain({ ...view, x: view.x + delta[0], y: view.y + delta[1] }, image))
  }

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return
    const area = event.currentTarget
    area.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, view, size: area.getBoundingClientRect().width * view.zoom }
  }

  function move(event) {
    const start = drag.current
    if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    setView(constrain({
      ...start.view,
      x: start.view.x + (event.clientX - start.x) / start.size,
      y: start.view.y + (event.clientY - start.y) / start.size,
    }, image))
  }

  function apply() {
    try { onApply(encodePhoto(canvas.current), view) }
    catch (failure) { setError(failure.message || 'No se pudo aplicar el recorte.') }
  }

  return createPortal(<dialog ref={dialog} className="content-edit-dialog photo-crop" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onCancel() }}>
    <header>
      <h2 id={titleId}>Ajustar foto de perfil</h2>
      <button type="button" className="icon-button" aria-label="Cerrar recortador" onClick={onCancel}><X size={20}/></button>
    </header>
    {image ? <>
      <div className="photo-crop-frame" tabIndex={0} role="group" aria-label="Mover foto con el ratón o las flechas del teclado"
        onPointerDown={startDrag} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }} onKeyDown={moveWithKeys}>
        <canvas ref={canvas} aria-label="Vista previa del recorte"/>
      </div>
      <p>Arrastra la foto para centrarla en el círculo.</p>
      <div className="photo-crop-zoom">
        <button type="button" className="icon-button" aria-label="Alejar" disabled={view.zoom <= 1} onClick={() => zoomTo(view.zoom - 0.25)}><Minus size={17}/></button>
        <input type="range" aria-label="Zoom de la foto" min="1" max={maxZoom} step="0.05" value={view.zoom}
          aria-valuetext={Math.round(view.zoom * 100) + '%'} onChange={event => zoomTo(event.target.valueAsNumber)}/>
        <button type="button" className="icon-button" aria-label="Acercar" disabled={view.zoom >= maxZoom} onClick={() => zoomTo(view.zoom + 0.25)}><Plus size={17}/></button>
        <output>{Math.round(view.zoom * 100)}%</output>
      </div>
      <div className="photo-crop-actions">
        <button type="button" onClick={() => setView({ ...view, x: -view.y, y: view.x, turns: (view.turns + 1) % 4 })}><RotateCw size={16}/> Girar 90°</button>
        <button type="button" onClick={() => setView(centered)}><RotateCcw size={16}/> Restablecer</button>
      </div>
    </> : !error && <p role="status"><LoaderCircle className="inline animate-spin" size={16}/> Preparando foto…</p>}
    {error && <p role="alert" className="notice">{error}</p>}
    <footer>
      <button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button>
      <button type="button" className="primary-button" disabled={!image} onClick={apply}><Check size={17}/> Aplicar recorte</button>
    </footer>
  </dialog>, document.body)
}
