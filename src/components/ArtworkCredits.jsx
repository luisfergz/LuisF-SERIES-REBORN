import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

function safeLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : '' }
  catch { return '' }
}

export default function ArtworkCredits({ item }) {
  const [credits, setCredits] = useState([])
  useEffect(() => {
    let active = true
    setCredits([])
    if (supabase) {
      supabase.rpc('catalog_artwork_credits', { p_catalog_id: item.id }).then(({ data, error }) => {
        if (active && !error) setCredits(data || [])
      })
    }
    return () => { active = false }
  }, [item.id, item.poster, item.backdrop, item.sources])
  if (!credits.length) return null
  return <section className="detail-panel artwork-credits">
    <h3>Créditos de imágenes</h3>
    <ul>{credits.map(({ url, credit }) => <li key={url}>
      {safeLink(credit.sourceUrl) && <a href={safeLink(credit.sourceUrl)} target="_blank" rel="noreferrer">{String(credit.title || credit.provider || 'Imagen')}</a>}
      {credit.author ? ` · ${String(credit.author)}` : ''} · {String(credit.provider || '')}
      {credit.licenseName && <> · {safeLink(credit.licenseUrl) ?
        <a href={safeLink(credit.licenseUrl)} target="_blank" rel="noreferrer">{String(credit.licenseName)}</a> :
        String(credit.licenseName)}</>}
      {' · Optimizada a WebP'}
    </li>)}</ul>
  </section>
}
