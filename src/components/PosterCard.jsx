import { Bookmark, ChevronRight, Tv } from 'lucide-react'
import { Link } from 'react-router-dom'
import { artworkUrl } from '../artwork'

export default function PosterCard({ item, saved, onToggle }) {
  return (
    <article className="poster-card group">
      <Link to={`/${item.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`} className="poster-link" aria-label={`Ver ${item.title}`}>
        <img src={artworkUrl(item.poster)} alt={`Carátula de ${item.title}`} loading="lazy" decoding="async" onError={event => { if (!event.currentTarget.src.endsWith('/canal.jpg')) event.currentTarget.src = '/canal.jpg' }} />
        <div className="poster-shade" />
        <span className="type-pill"><Tv size={12} /> {item.type === 'pelicula' ? 'PELÍCULA' : 'SERIE'}</span>
        <div className="poster-action"><ChevronRight size={20} /></div>
      </Link>
      <button type="button" className={`bookmark ${saved ? 'is-saved' : ''}`} aria-label={saved ? `Quitar ${item.title} de mi lista` : `Guardar ${item.title} en mi lista`} aria-pressed={saved} onClick={() => onToggle(item.id)}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} /></button>
      <Link className="card-title" to={`/${item.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`}>{item.title}</Link>
      <p className="card-genre">{item.genre}</p>
    </article>
  )
}
