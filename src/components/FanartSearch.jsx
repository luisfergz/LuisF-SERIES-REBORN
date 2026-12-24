import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ClipboardPaste, ExternalLink, LoaderCircle, Search, Upload, X } from 'lucide-react'
import { supabase } from '../supabase'
import { parseImdbId } from '../imdbId'
import { artworkTypes } from '../imgbb'
import ArtworkVariantGrid from './ArtworkVariantGrid'

async function fetchArtwork(query, type, kind, signal) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para buscar imágenes.')
  const response = await fetch('/.netlify/functions/fanart-search', {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, type, kind }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'No se pudieron consultar las imágenes.')
  return result
}

function preferredMatch(matches, query) {
  if (matches.length === 1) return matches[0]
  const normalize = value => value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const exact = matches.filter(match => [match.title, match.originalTitle].some(title => title && normalize(title) === normalize(query)))
  return exact.length === 1 ? exact[0] : null
}

function requestedSeason(label) {
  if (/^especiales?\b/i.test(label.trim())) return '0'
  const match = /^(?:temporada|season)\s+0*(\d+)(?:\s*\([^)]*\))?$/i.exec(label.trim())
  return match ? String(Number(match[1])) : ''
}

const seasonLabel = number => Number(number) === 0 ? 'Especiales (temporada 0)' : `Temporada ${number}`

function googleImageSearch(title, kind, type, season, seasonName) {
  const detail = kind === 'backdrop' ? 'wallpaper fondo' : kind === 'season' && type === 'serie' ?
    `${season === '' ? seasonName || 'temporada' : seasonLabel(season)} carátula DVD` : 'portada poster'
  const url = new URL('https://www.google.com/search')
  url.searchParams.set('tbm', 'isch')
  url.searchParams.set('q', `${title.trim()} ${detail}`)
  return url.href
}

function GoogleImageFallback({ href, onUpload }) {
  const fileInput = useRef(null)
  const [pasteError, setPasteError] = useState('')

  function pasteImage(event) {
    event.preventDefault()
    const file = Array.from(event.clipboardData.files).find(entry => artworkTypes.split(',').includes(entry.type))
    if (file) onUpload(file)
    else setPasteError('Copia el archivo de imagen o selecciónalo con Subir imagen encontrada.')
  }

  return <div className="google-image-fallback">
    <p className="editor-hint">Prueba con otro nombre o enlace de IMDb. También puedes buscar una imagen en Google o elegirla del álbum.</p>
    <div className="artwork-upload-actions">
      <a className="editor-upload-button" href={href} target="_blank" rel="noopener noreferrer"><Search size={16}/> Buscar en Google Imágenes <ExternalLink size={13}/></a>
      <input ref={fileInput} type="file" accept={artworkTypes} className="hidden" aria-label="Archivo de imagen encontrada" onChange={event => {
        const file = event.target.files?.[0]
        if (file) onUpload(file)
      }}/>
      <button type="button" className="editor-upload-button" onClick={() => fileInput.current?.click()}><Upload size={16}/> Subir imagen encontrada</button>
    </div>
    <div className="google-image-paste" tabIndex={0} role="group" aria-label="Pegar imagen copiada" onPaste={pasteImage}>
      <ClipboardPaste size={18}/><span>Copia la imagen, haz clic aquí y presiona Ctrl + V.</span>
    </div>
    {pasteError && <p className="editor-error" role="alert">{pasteError}</p>}
    <p className="editor-hint">Utiliza imágenes que tengas permiso de usar. La imagen se optimizará y guardará en el álbum mediante ImgBB.</p>
  </div>
}

export default function FanartSearch({ title, type, kind, label, seasonName = '', currentOrigin = '', onSelect, onUpload, onClose }) {
  const ref = useRef(null)
  const controller = useRef(null)
  const headingId = useId()
  const initialSeason = requestedSeason(seasonName)
  const [query, setQuery] = useState(title)
  const [matches, setMatches] = useState(null)
  const [result, setResult] = useState(null)
  const [season, setSeason] = useState(initialSeason)
  const [selectedUrl, setSelectedUrl] = useState(currentOrigin)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function search(value, keepMatches = false) {
    if (!value.trim()) return
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    setLoading(true)
    setError('')
    setResult(null)
    setSelectedUrl(currentOrigin)
    setSeason(initialSeason)
    if (!keepMatches) setMatches(null)
    try {
      let data = await fetchArtwork(value.trim(), type, kind, request.signal)
      if (request.signal.aborted) return
      if (data.matches) {
        setMatches(data.matches)
        const match = preferredMatch(data.matches, value)
        if (!match) return
        data = await fetchArtwork(match.imdbId, type, kind, request.signal)
      }
      if (!request.signal.aborted) setResult(data)
    } catch (failure) {
      if (!request.signal.aborted) setError(failure.message || 'No se pudo buscar imágenes.')
    } finally {
      if (controller.current === request) {
        controller.current = null
        if (!request.signal.aborted) setLoading(false)
      }
    }
  }

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    if (title.trim()) search(title)
    return () => {
      controller.current?.abort()
      if (dialog.open) dialog.close()
    }
  }, [])

  const seasons = result?.seasons
  const variants = seasons ? seasons.find(entry => String(entry.number) === season)?.images || [] : result?.images || []
  const selected = variants.find(image => image.url === selectedUrl) || variants[0]
  const providers = [...new Set(variants.map(image => image.credit?.provider).filter(Boolean))]
  const noResults = !loading && (error || matches?.length === 0 || (result && !variants.length && !(seasons && season === '' && seasons.length)))
  const googleTitle = result?.title || (parseImdbId(query) || /https?:\/\/|imdb\.com\//i.test(query) ? title : query.trim() || title)

  return createPortal(<dialog ref={ref} className="content-edit-dialog wide" aria-labelledby={headingId} onCancel={event => {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }}>
    <div className="content-edit-form">
      <header className="content-edit-dialog-heading">
        <h2 id={headingId}>Buscar {label.toLowerCase()} en Fanart.tv</h2>
        <button type="button" className="editor-dialog-close" aria-label="Cerrar búsqueda de Fanart.tv" onClick={onClose}><X size={20}/></button>
      </header>
      <div className="content-edit-dialog-body">
        <form className="metadata-search" onSubmit={event => { event.preventDefault(); event.stopPropagation(); search(query) }}>
          <label>Título o enlace de IMDb<input value={query} maxLength={2048} disabled={loading} placeholder="Nombre de la serie o película" onChange={event => {
            setQuery(event.target.value)
            setMatches(null)
            setResult(null)
            setError('')
          }}/></label>
          <button type="submit" className="editor-upload-button" disabled={loading || !query.trim()}>{loading ? <LoaderCircle size={16} className="animate-spin"/> : <Search size={16}/>} {loading ? 'Buscando…' : 'Buscar'}</button>
        </form>
        {loading && <p className="editor-progress" role="status"><LoaderCircle size={16} className="animate-spin"/> Consultando imágenes disponibles…</p>}
        {error && <p className="editor-error" role="alert">{error}</p>}
        {matches?.length === 0 && <p className="editor-hint">No se encontraron títulos.</p>}
        {matches?.length > 0 && (!result || matches.length > 1) && <div className="fanart-matches">
          <p>{result ? 'Otras coincidencias del título' : 'Elige el título que buscas'}</p>
          <div className="fanart-match-list">{matches.map(match => <button type="button" key={match.imdbId}
            className={`fanart-match ${result?.imdbId === match.imdbId ? 'selected' : ''}`} disabled={loading} onClick={() => search(match.imdbId, true)}>
            <div><strong>{match.title}{match.year ? ` (${match.year})` : ''}</strong>
              {match.description && <span>{match.description}</span>}</div>
            <span className="fanart-match-id">{match.imdbId}{result?.imdbId === match.imdbId && <Check size={15}/>}</span>
          </button>)}</div>
        </div>}
        {result && <div className="fanart-artwork-result">
          <div className="fanart-result-heading"><h3>{result.title}</h3><a href={`https://www.imdb.com/title/${result.imdbId}/`} target="_blank" rel="noreferrer">IMDb <ExternalLink size={13}/></a></div>
          {seasons && <label className="fanart-season-filter">Temporada<select value={season} onChange={event => { setSeason(event.target.value); setSelectedUrl(currentOrigin) }}>
            <option value="">Selecciona una temporada</option>
            {season !== '' && !seasons.some(entry => String(entry.number) === season) && <option value={season}>{seasonLabel(season)} (sin imágenes)</option>}
            {seasons.map(entry => <option key={entry.number} value={entry.number}>{seasonLabel(entry.number)}</option>)}
          </select></label>}
          {variants.length > 0 ? <>
            <p className="metadata-variant-count">{variants.length} {variants.length === 1 ? 'imagen disponible' : 'imágenes disponibles'} en {providers.join(' y ')}</p>
            <ArtworkVariantGrid images={variants} label={label} kind={kind} selectedUrl={selected?.url} onSelect={setSelectedUrl}/>
            <p className="editor-hint">Las imágenes conservan los derechos de sus titulares. La elegida se optimizará y guardará en el álbum de este título.</p>
          </> : <p className="editor-hint">{seasons && season === '' && seasons.length ? 'Selecciona una temporada para ver sus carátulas.' : 'No se encontraron imágenes para esta selección.'}</p>}
          {result.partial && <p className="editor-hint">Alguna fuente no respondió. Puedes volver a buscar más tarde.</p>}
        </div>}
        {noResults && <GoogleImageFallback href={googleImageSearch(googleTitle, kind, type, season, seasonName)} onUpload={onUpload}/>}
      </div>
      <footer className="content-edit-dialog-footer">
        <button type="button" className="editor-cancel" onClick={onClose}>Cancelar</button>
        <button type="button" className="editor-save" disabled={loading || !selected} onClick={() => onSelect(selected)}><Check size={16}/> Usar imagen</button>
      </footer>
    </div>
  </dialog>, document.body)
}
