import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Globe, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { frameOrigin, publisherOrigin } from '../adsterra'

const dismissedKey = 'lfs:publicidad:aviso-cerrado'
let dismissed = false

function alreadyDismissed() {
  try { return dismissed || sessionStorage.getItem(dismissedKey) === '1' }
  catch { return dismissed }
}

function hidden(element) {
  const style = getComputedStyle(element)
  return style.display === 'none' || style.visibility === 'hidden' || element.getBoundingClientRect().width === 0
}

// Check cosmetic filtering locally. An empty ad or a slow connection alone is inconclusive.
function filteredOnPage() {
  const probe = document.createElement('div')
  probe.className = 'adsbox ad-banner adsbygoogle pub_300x250'
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;z-index:-1'
  document.body.append(probe)
  const filtered = hidden(probe)
  probe.remove()
  return filtered
}

export default function SupportNotice() {
  const { pathname } = useLocation()
  const dialog = useRef(null)
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (alreadyDismissed() || (publisherOrigin && location.origin !== publisherOrigin)) return
    let failedFrame = null
    let timer
    function check() {
      if (alreadyDismissed() || !navigator.onLine || document.hidden || document.querySelector('dialog[open]')) return
      const frames = [...document.querySelectorAll('.ad-slot iframe')]
      if (!frames.length) return
      const concealed = frames.some(frame => frame.width !== '100%' && window.innerWidth >= 320 && hidden(frame))
      if (concealed || filteredOnPage()) setReason('blocked')
      else if (failedFrame?.isConnected) setReason('unavailable')
    }
    function schedule() {
      window.clearTimeout(timer)
      timer = window.setTimeout(check, 1800)
    }
    function handleFailure(event) {
      if (event.data?.type !== 'ad-script-error' || (event.origin !== 'null' && event.origin !== frameOrigin)) return
      const frame = [...document.querySelectorAll('.ad-slot iframe')].find(node => node.contentWindow === event.source)
      if (!frame) return
      failedFrame = frame
      schedule()
    }
    window.addEventListener('message', handleFailure)
    document.addEventListener('visibilitychange', schedule)
    schedule()
    return () => {
      window.removeEventListener('message', handleFailure)
      document.removeEventListener('visibilitychange', schedule)
      window.clearTimeout(timer)
      setReason('')
    }
  }, [pathname])

  useEffect(() => {
    if (!reason) return
    const modal = dialog.current
    modal.showModal()
    return () => modal.close()
  }, [reason])

  function dismiss() {
    dismissed = true
    try { sessionStorage.setItem(dismissedKey, '1') } catch { /* Keep the choice in memory. */ }
    setReason('')
  }

  if (!reason) return null
  return <dialog className="support-notice" ref={dialog} aria-labelledby="support-heading" aria-describedby="support-description"
    onCancel={event => { event.preventDefault(); dismiss() }}>
    <button type="button" className="icon-button" aria-label="Cerrar aviso" onClick={dismiss}><X size={18}/></button>
    <span className="support-icon"><ShieldAlert size={28}/></span>
    <h2 id="support-heading">{reason === 'blocked' ? 'Desactiva tu bloqueador de anuncios' : '¿Usas un bloqueador de anuncios?'}</h2>
    <p id="support-description">La publicidad nos ayuda a mantener LuisFSeries Plus gratis. Si usas AdBlock, uBlock Origin o Brave Shields, permite los anuncios solo en este sitio.</p>
    <div className="support-site"><Globe size={16}/> {location.hostname}</div>
    <p>Haz clic en el icono del bloqueador junto a la barra de direcciones, desactívalo para este sitio y recarga la página.</p>
    <button type="button" className="primary-button" onClick={() => window.location.reload()}><RefreshCw size={17}/> Recargar página</button>
    <button type="button" className="support-continue" onClick={dismiss}>Seguir navegando</button>
  </dialog>
}
