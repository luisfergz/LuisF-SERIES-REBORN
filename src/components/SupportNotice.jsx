import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Globe, RefreshCw, ShieldAlert } from 'lucide-react'
import { frameOrigin, publisherOrigin } from '../adsterra'

function hidden(element) {
  const style = getComputedStyle(element)
  return style.display === 'none' || style.visibility === 'hidden' || element.getBoundingClientRect().width === 0
}

// Check cosmetic filtering locally. An empty ad or a slow connection alone is inconclusive.
function filteredOnPage() {
  const probe = document.createElement('div')
  probe.className = 'ad-slot adsbox ad-banner adsbygoogle pub_300x250'
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;z-index:-1'
  document.body.append(probe)
  const filtered = hidden(probe)
  probe.remove()
  return filtered
}

const checkSite = publisherOrigin && window.location.origin === publisherOrigin

function adsBlocked() {
  if (filteredOnPage()) return true
  // The responsive design intentionally hides the mobile banner on very small screens.
  const frames = document.querySelectorAll('.ad-slot iframe')
  return [...frames].some(frame => frame.width !== '100%' && window.innerWidth >= 320 && hidden(frame))
}

export default function SupportNotice({ children }) {
  const { pathname } = useLocation()
  const [access, setAccess] = useState(checkSite ? 'checking' : 'allowed')

  useEffect(() => {
    if (!checkSite || access === 'blocked') return

    function check() {
      if (document.hidden) return
      setAccess(adsBlocked() ? 'blocked' : 'allowed')
    }

    function handleFailure(event) {
      if (event.data?.type !== 'ad-script-error' || (event.origin !== 'null' && event.origin !== frameOrigin)) return
      const frames = document.querySelectorAll('.ad-slot iframe')
      // A provider outage by itself must not lock everyone out.
      if ([...frames].some(frame => frame.contentWindow === event.source)) check()
    }

    // Check before mounting the site, then recheck once for filters applied after loading.
    const timer = window.setTimeout(check, access === 'checking' ? 250 : 1800)
    window.addEventListener('message', handleFailure)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('message', handleFailure)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [access, pathname])

  if (access === 'allowed') return children
  if (access === 'checking') return <div className="support-screen" role="status">Comprobando la publicidad…</div>

  // Render the notice instead of mounting the site behind a dismissible overlay.
  return <main className="support-screen">
    <section className="support-notice" role="dialog" aria-modal="true" aria-labelledby="support-heading" aria-describedby="support-description">
      <span className="support-icon"><ShieldAlert size={28}/></span>
      <h1 id="support-heading">Desactiva tu bloqueador de anuncios</h1>
      <p id="support-description">Para entrar a LuisFSeries Plus, permite los anuncios en este sitio. La publicidad nos ayuda a mantener el catálogo gratis.</p>
      <div className="support-site"><Globe size={16}/> {window.location.hostname}</div>
      <p>Abre el icono de AdBlock, uBlock Origin o Brave Shields junto a la barra de direcciones. Desactiva el bloqueo solo para este sitio y recarga la página.</p>
      <button type="button" className="primary-button" onClick={() => window.location.reload()}><RefreshCw size={17}/> Recargar página</button>
    </section>
  </main>
}
