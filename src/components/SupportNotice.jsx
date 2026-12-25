import { createContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useMatch } from 'react-router-dom'
import { Globe, ShieldAlert } from 'lucide-react'
import { frameOrigin, publisherOrigin } from '../adsterra'

export const AdsEnabled = createContext(true)

const memes = [
  { seriesId: 'rgsw', image: 'rigby.jpg', alt: 'Rigby le suplica a Mordecai con las manos juntas', caption: '¡Mordecai, hazme el paro!' },
  { seriesId: 'ctcd1', image: 'coraje.jpg', alt: 'Coraje con lágrimas en los ojos', caption: '¡Por Muriel, por favor!' },
  { seriesId: 'ivz', image: 'gir.jpg', alt: 'GIR con su disfraz de perro y mirada triste', caption: '¿Y si te doy un taquito?', portrait: true },
  { seriesId: 'drb4ll', image: 'goku.jpg', alt: 'Goku levanta los brazos para la Genkidama', caption: '¡Préstame tu energía!' },
  { seriesId: 'lmaf', image: 'flapjack.jpg', alt: 'Flapjack con las manos juntas y ojos de súplica', caption: '¿Y si te doy un dulce?' },
  { seriesId: 'cwr1', image: 'chowder.jpg', alt: 'Chowder con los ojos llenos de lágrimas', caption: '¡Por favooooor!' },
  { image: 'por-favor-amigo.png', alt: 'Un hombre suplicando: «Por favor, amigo…»' },
  { image: 'kevin-hart.jpg', alt: 'Kevin Hart con las manos juntas', caption: '¿Y si te digo porfa?', portrait: true },
  { image: 'llorando.jpg', alt: 'Un hombre al borde del llanto', caption: 'Ni mi ex me bloqueó tanto' },
  { image: 'homero.jpg', alt: 'Homero suplicando frente al sofá', caption: '¡Te lo pido de rodillas!' },
  { image: 'gato-con-botas.jpg', alt: 'El Gato con Botas con ojos de súplica', caption: '¿Me haces un favorcito?' },
  { image: 'bob-esponja.jpg', alt: 'Bob Esponja de rodillas con las manos juntas', caption: '¡Por favor, amigo!' },
  { image: 'eddie-brock.jpg', alt: 'Eddie Brock suplicando: «Señor, nunca te he pedido nada, pero…»' },
]

function SupportMeme() {
  const series = useMatch('/series/:id')
  const [meme, setMeme] = useState(() => {
    const match = series && memes.find(item => item.seriesId === series.params.id)
    return match || memes[Math.floor(Math.random() * memes.length)]
  })
  if (!meme) return <span className="support-icon"><ShieldAlert size={28}/></span>

  return <figure className={meme.portrait ? 'support-meme support-meme--portrait' : 'support-meme'}>
    <img src={`/memes/${meme.image}`} alt={meme.alt} onError={() => setMeme(null)}/>
    {meme.caption && <figcaption>{meme.caption}</figcaption>}
  </figure>
}

function hidden(element) {
  const style = getComputedStyle(element)
  return style.display === 'none' || style.visibility === 'hidden' || element.getBoundingClientRect().width === 0
}

// Check cosmetic filtering locally. An empty ad or a slow connection alone is inconclusive.
function createProbe() {
  const probe = document.createElement('div')
  probe.className = 'ad-slot adsbox ad-banner adsbygoogle pub_300x250'
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;z-index:-1'
  document.body.append(probe)
  return probe
}

const checkSite = publisherOrigin && window.location.origin === publisherOrigin

function adsBlocked(probe) {
  if (hidden(probe)) return true
  // The responsive design intentionally hides the mobile banner on very small screens.
  const frames = document.querySelectorAll('.ad-slot iframe')
  return [...frames].some(frame => frame.width !== '100%' && window.innerWidth >= 320 && hidden(frame))
}

export default function SupportNotice({ children }) {
  const { pathname } = useLocation()
  const [access, setAccess] = useState(checkSite ? 'checking' : 'allowed')
  const modal = useRef(null)
  const blocked = access === 'blocked'
  const allowed = access === 'allowed'

  useLayoutEffect(() => {
    if (!blocked) return
    const notice = modal.current
    notice.showModal()
    return () => notice.close()
  }, [blocked])

  useEffect(() => {
    if (!checkSite) return

    const probe = createProbe()
    function check() {
      if (document.hidden) return
      setAccess(adsBlocked(probe) ? 'blocked' : 'allowed')
    }

    function handleFailure(event) {
      if (event.data?.type !== 'ad-script-error' || (event.origin !== 'null' && event.origin !== frameOrigin)) return
      const frames = document.querySelectorAll('.ad-slot iframe')
      // A provider outage by itself must not lock everyone out.
      if ([...frames].some(frame => frame.contentWindow === event.source)) check()
    }

    // Check locally even when the browser defers resize events in an inactive tab.
    const observer = new ResizeObserver(check)
    if (access !== 'checking') observer.observe(probe)
    const initialCheck = window.setTimeout(check, allowed ? 1800 : 250)
    const interval = window.setInterval(check, blocked ? 1000 : 5000)
    window.addEventListener('message', handleFailure)
    window.addEventListener('pageshow', check)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearTimeout(initialCheck)
      window.clearInterval(interval)
      observer.disconnect()
      probe.remove()
      window.removeEventListener('message', handleFailure)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [access, pathname])

  return <AdsEnabled.Provider value={allowed}>
    <div inert={allowed ? undefined : ''}>{children}</div>
    {blocked && <dialog ref={modal} className="support-notice" aria-labelledby="support-heading" aria-describedby="support-description"
      onCancel={event => event.preventDefault()}>
      <SupportMeme key={pathname}/>
      <h1 id="support-heading">Desactiva tu bloqueador de anuncios</h1>
      <p id="support-description">Los anuncios nos ayudan a mantener activa la página.</p>
      <div className="support-site"><Globe size={16}/> {window.location.hostname}</div>
      <p>Permite los anuncios en esta página para continuar.</p>
      <p className="support-auto">El aviso se cerrará automáticamente al detectar el cambio.</p>
    </dialog>}
  </AdsEnabled.Provider>
}
