import { useEffect, useRef, useState } from 'react'

const zones = {
  top: { key: import.meta.env.VITE_ADSTERRA_TOP_KEY, width: 728, height: 90 },
  catalog: { key: import.meta.env.VITE_ADSTERRA_CATALOG_KEY, width: 468, height: 60 },
  detail: { key: import.meta.env.VITE_ADSTERRA_DETAIL_KEY, width: 300, height: 250 },
  mobile: { key: import.meta.env.VITE_ADSTERRA_MOBILE_KEY, width: 320, height: 50 },
}

const host = import.meta.env.VITE_ADSTERRA_HOST?.trim()
const site = import.meta.env.VITE_ADSTERRA_SITE?.trim()
const bannerPath = import.meta.env.VITE_ADSTERRA_SCRIPT_PATH?.trim() || '/{key}/invoke.js'

function adScript(key, scriptPath) {
  if (!scriptPath || (site && window.location.hostname !== site)) return ''
  const validPath = /^\/(?:[a-zA-Z0-9._-]+\/)*\{key\}(?:\/[a-zA-Z0-9._-]+)*$/.test(scriptPath)
  if (!validPath || !/^[a-zA-Z0-9]{16,80}$/.test(key || '') || !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(host || '')) return ''
  return `https://${host}${scriptPath.replace('{key}', key)}`
}

function AdFrame({ zone, width, height, html, frameRef }) {
  // An opaque data document isolates the provider from the site's authenticated session.
  const frameUrl = html ? `data:text/html;charset=utf-8,${encodeURIComponent(html)}` : undefined

  return (
    <aside aria-label="Publicidad" className={`ad-slot ad-slot--${zone} flex`}>
      <span className="ad-label">PUBLICIDAD</span>
      {frameUrl ? <iframe ref={frameRef} title={`Publicidad ${zone}`} src={frameUrl} width={width} height={height} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" />
        : <div className="ad-placeholder" style={{ minHeight: zone === 'detail' ? 110 : 62 }}>Espacio publicitario</div>}
    </aside>
  )
}

const frameStyle = '<style>html,body{margin:0;overflow:hidden;background:transparent;color:#e2e8f0;font:14px system-ui}iframe{display:block;border:0}</style>'

function Banner({ zone }) {
  const { key, width, height } = zones[zone]
  const script = adScript(key, bannerPath)
  const options = JSON.stringify({ key, format: 'iframe', height, width, params: {} })
  const html = script && `<!doctype html><html><head>${frameStyle}</head><body><script>window.atOptions=${options};</script><script data-cfasync="false" src="${script}"></script></body></html>`
  return <AdFrame zone={zone} width={width} height={height} html={html}/>
}

const nativeKey = import.meta.env.VITE_ADSTERRA_NATIVE_KEY?.trim()
const nativeScript = adScript(nativeKey, import.meta.env.VITE_ADSTERRA_NATIVE_SCRIPT_PATH?.trim())
const nativeHtml = nativeScript && `<!doctype html><html><head>${frameStyle}</head><body>
  <script async fetchpriority="high" data-cfasync="false" src="${nativeScript}"></script>
  <div id="container-${nativeKey}"></div>
  <script>
    new ResizeObserver(([entry]) => {
      const height = Math.ceil(entry.target.getBoundingClientRect().height)
      parent.postMessage({ type: 'native-ad-height', height }, '*')
    }).observe(document.getElementById('container-${nativeKey}'))
  </script>
</body></html>`

export function NativeAd() {
  const frame = useRef(null)
  const [height, setHeight] = useState(0)
  useEffect(() => {
    if (!nativeHtml) return
    function resize(event) {
      if (!frame.current || event.source !== frame.current.contentWindow || event.data?.type !== 'native-ad-height') return
      const next = event.data.height
      if (Number.isInteger(next) && next >= 0 && next <= 600) setHeight(next)
    }
    window.addEventListener('message', resize)
    return () => window.removeEventListener('message', resize)
  }, [])
  if (!nativeHtml) return null
  return <AdFrame zone="native" width="100%" height={height || 1} html={nativeHtml} frameRef={frame}/>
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
