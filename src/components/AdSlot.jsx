import { useContext, useEffect, useRef, useState } from 'react'
import { AdsEnabled } from './SupportNotice'
import { adScript, frameOrigin, hasFrameOrigin, nativeScript, publisherOrigin } from '../adsterra'

const zones = {
  top: { key: import.meta.env.VITE_ADSTERRA_TOP_KEY, width: 728, height: 90 },
  catalog: { key: import.meta.env.VITE_ADSTERRA_CATALOG_KEY, width: 468, height: 60 },
  detail: { key: import.meta.env.VITE_ADSTERRA_DETAIL_KEY, width: 300, height: 250 },
  mobile: { key: import.meta.env.VITE_ADSTERRA_MOBILE_KEY, width: 320, height: 50 },
}

const bannerPath = import.meta.env.VITE_ADSTERRA_SCRIPT_PATH?.trim() || '/{key}/invoke.js'

function AdFrame({ zone, width, height, frameUrl, frameRef }) {
  const enabled = useContext(AdsEnabled)
  return (
    <aside aria-label="Publicidad" className={`ad-slot ad-slot--${zone} flex`}>
      <span className="ad-label">PUBLICIDAD</span>
      {frameUrl ? <iframe key={enabled ? 'active' : 'waiting'} ref={frameRef} title={`Publicidad ${zone}`} src={enabled ? frameUrl : undefined} width={width} height={height} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" />
        : <div className="ad-placeholder" style={{ minHeight: zone === 'detail' ? 110 : 62 }}>Espacio publicitario</div>}
    </aside>
  )
}

const frameStyle = '<style>html,body{margin:0;overflow:hidden;background:transparent;color:#e2e8f0;font:14px system-ui}iframe{display:block;border:0}</style>'

function Banner({ zone }) {
  const { key, width, height } = zones[zone]
  const script = !publisherOrigin || window.location.origin === publisherOrigin ? adScript(key, bannerPath) : ''
  const options = JSON.stringify({ key, format: 'iframe', height, width, params: {} })
  const html = script && `<!doctype html><html><head>${frameStyle}</head><body><script>window.atOptions=${options};</script><script data-cfasync="false" src="${script}" onerror="parent.postMessage({type:'ad-script-error'}, '*')"></script></body></html>`
  const frameUrl = html ? `data:text/html;charset=utf-8,${encodeURIComponent(html)}` : undefined
  return <AdFrame zone={zone} width={width} height={height} frameUrl={frameUrl}/>
}

const nativeUrl = hasFrameOrigin && nativeScript && window.location.origin === publisherOrigin
  ? `${frameOrigin}/native-ad.html` : ''

export function NativeAd() {
  const frame = useRef(null)
  const [height, setHeight] = useState(0)
  useEffect(() => {
    if (!nativeUrl) return
    function resize(event) {
      if (event.origin !== frameOrigin || !frame.current || event.source !== frame.current.contentWindow || event.data?.type !== 'native-ad-height') return
      const next = event.data.height
      if (Number.isInteger(next) && next >= 0 && next <= 600) setHeight(next)
    }
    window.addEventListener('message', resize)
    return () => window.removeEventListener('message', resize)
  }, [])
  if (!nativeUrl) return null
  return <AdFrame zone="native" width="100%" height={height || 1} frameUrl={nativeUrl} frameRef={frame}/>
}

export default function AdSlot({ zone = 'top' }) {
  // The catalog banner also fits tablets and landscape phones.
  const breakpoint = zone === 'catalog' ? '(max-width: 511px)' : '(max-width: 799px)'
  const [mobile, setMobile] = useState(() => window.matchMedia(breakpoint).matches)
  useEffect(() => {
    const media = window.matchMedia(breakpoint)
    setMobile(media.matches)
    const update = event => setMobile(event.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [breakpoint])

  if (zone === 'detail') return <Banner zone="detail" />
  if (mobile) return <Banner zone="mobile" />
  return <Banner zone={zone} />
}
