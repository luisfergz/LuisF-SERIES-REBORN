import { useEffect, useState } from 'react'

const zones = {
  top: { key: import.meta.env.VITE_ADSTERRA_TOP_KEY, width: 728, height: 90 },
  catalog: { key: import.meta.env.VITE_ADSTERRA_CATALOG_KEY, width: 468, height: 60 },
  detail: { key: import.meta.env.VITE_ADSTERRA_DETAIL_KEY, width: 300, height: 250 },
  mobile: { key: import.meta.env.VITE_ADSTERRA_MOBILE_KEY, width: 320, height: 50 },
}

function Banner({ zone }) {
  const { key, width, height } = zones[zone]
  const host = import.meta.env.VITE_ADSTERRA_HOST?.trim()
  const site = import.meta.env.VITE_ADSTERRA_SITE?.trim()
  const scriptPath = import.meta.env.VITE_ADSTERRA_SCRIPT_PATH?.trim() || '/{key}/invoke.js'
  const validPath = /^\/(?:[a-zA-Z0-9._-]+\/)*\{key\}(?:\/[a-zA-Z0-9._-]+)*$/.test(scriptPath)
  const approvedSite = !site || window.location.hostname === site
  const configured = /^[a-zA-Z0-9]{16,80}$/.test(key || '') && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(host || '') && validPath && approvedSite
  const options = JSON.stringify({ key, format: 'iframe', height, width, params: {} })
  const document = configured ? `<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:transparent}iframe{display:block;border:0}</style></head><body><script>window.atOptions=${options};</script><script data-cfasync="false" src="https://${host}${scriptPath.replace('{key}', key)}"></script></body></html>` : ''
  // A data document has its own opaque origin. This lets Adsterra populate its
  // nested about:blank frame without granting access to the site's origin.
  const frameUrl = configured ? `data:text/html;charset=utf-8,${encodeURIComponent(document)}` : undefined

  return (
    <aside aria-label="Publicidad" className={`ad-slot ad-slot--${zone} flex`}>
      <span className="ad-label">PUBLICIDAD</span>
      {configured ? <iframe title={`Publicidad ${zone}`} src={frameUrl} width={width} height={height} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" />
        : <div className="ad-placeholder" style={{ minHeight: zone === 'detail' ? 110 : 62 }}>Espacio publicitario</div>}
    </aside>
  )
}

export default function AdSlot({ zone = 'top', desktopOnly = false }) {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 799px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 799px)')
    const update = event => setMobile(event.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  if (zone === 'detail') return <Banner zone="detail" />
  if (mobile) return desktopOnly ? null : <Banner zone="mobile" />
  return <Banner zone={zone} />
}
