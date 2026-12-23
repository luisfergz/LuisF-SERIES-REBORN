const zones = {
  top: { key: import.meta.env.VITE_ADSTERRA_TOP_KEY, width: 728, height: 90 },
  catalog: { key: import.meta.env.VITE_ADSTERRA_CATALOG_KEY, width: 728, height: 90 },
  detail: { key: import.meta.env.VITE_ADSTERRA_DETAIL_KEY, width: 300, height: 250 },
  mobile: { key: import.meta.env.VITE_ADSTERRA_MOBILE_KEY, width: 320, height: 50 },
}

function Banner({ zone, className = '' }) {
  const { key, width, height } = zones[zone]
  const host = import.meta.env.VITE_ADSTERRA_HOST?.trim()
  const configured = /^[a-zA-Z0-9]{16,80}$/.test(key || '') && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(host || '')
  const options = JSON.stringify({ key, format: 'iframe', height, width, params: {} })
  const document = configured ? `<!doctype html><html><body style="margin:0"><script>var atOptions=${options};</script><script src="https://${host}/${key}/invoke.js"></script></body></html>` : ''

  return (
    <aside aria-label="Publicidad" className={`ad-slot ${className}`}>
      <span className="ad-label">PUBLICIDAD</span>
      {configured ? <iframe title={`Publicidad ${zone}`} srcDoc={document} width={width} height={height} loading="lazy" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" />
        : <div className="ad-placeholder" style={{ minHeight: zone === 'detail' ? 110 : 62 }}>Espacio publicitario</div>}
    </aside>
  )
}

export default function AdSlot({ zone = 'top' }) {
  if (zone === 'detail') return <Banner zone="detail" />
  return <><Banner zone={zone} className="hidden md:flex" /><Banner zone="mobile" className="flex md:hidden" /></>
}
