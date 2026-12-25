import { Download, ExternalLink } from 'lucide-react'
import { externalUrl } from './Admin'
import { recordActivity } from '../catalogActivity'
import { seasonGroups } from '../seasonEntries'
import { artworkUrl } from '../artwork'

function seasonLink(season, source) {
  const direct = externalUrl(season.url)
  if (direct) return { href: direct, direct: true }
  const original = externalUrl(season.source_url || source.source_url)
  if (!original) return { href: '', direct: false }
  const url = new URL(original)
  if (season.anchor) url.hash = season.anchor
  return { href: url.href, direct: false }
}

export default function SeasonCards({ itemId, source, seriesPoster }) {
  const groups = seasonGroups(source.entries)
  if (!groups.length) return <p className="text-slate-400">{externalUrl(source.source_url) ? 'Consulta las temporadas en la ficha original.' : 'Aún no se han añadido temporadas.'}</p>

  return <div className="season-groups">{groups.map(({ title, entries }) => <div key={title} className="season-group">
    {title && <h4 className="season-group-title">{title}</h4>}
    <div className="season-grid">{entries.map((season, index) => {
      const { href, direct } = seasonLink(season, source)
      return <article className="season-card" key={`${season.label}-${index}`}>
        <img className="season-cover" src={artworkUrl(season.poster || seriesPoster)} alt={`Carátula de ${season.label}`} loading="lazy" decoding="async" onError={event => { if (!event.currentTarget.src.endsWith('/canal.jpg')) event.currentTarget.src = '/canal.jpg' }}/>
        <div className="season-shade"/>
        <h4 className="season-title">{season.label}</h4>
        <div className="season-actions">{href ? <a className="season-cta" href={href} onClick={direct ? () => recordActivity(itemId, 'downloads') : undefined} target="_blank" rel="noreferrer" aria-label={`${direct ? 'Descargar' : 'Ver'} ${season.label}`}>{direct ? <Download size={15}/> : <ExternalLink size={15}/>} {direct ? 'Descargar' : 'Ver temporada'}</a> : <span className="season-cta unavailable">Sin enlace</span>}</div>
      </article>
    })}</div>
  </div>)}</div>
}
