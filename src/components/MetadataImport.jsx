import { useEffect, useId, useRef, useState } from 'react'
import { ExternalLink, LoaderCircle, Save, Search, X } from 'lucide-react'
import { supabase } from '../supabase'
import { parseImdbId } from '../imdbId'
import { artworkOptions, metadataOptions } from '../metadataImport'
import MarkdownContent from './MarkdownContent'

async function fetchMetadata(url, signal) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para importar datos.')
  const response = await fetch('/.netlify/functions/imdb-metadata', {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.title) throw new Error(result?.error || 'No se pudo consultar la ficha en este momento.')
  return result
}

export default function MetadataImport({ draft, existing, busy, activity, error, onApply, onClose }) {
  const ref = useRef(null)
  const controller = useRef(null)
  const titleId = useId()
  const [url, setUrl] = useState('')
  const [metadata, setMetadata] = useState(null)
  const [selected, setSelected] = useState([])
  const [loading, setLoading] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const options = metadata ? metadataOptions(draft, metadata, existing) : []
  const images = metadata ? artworkOptions(draft, metadata) : []

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => {
      controller.current?.abort()
      if (dialog.open) dialog.close()
    }
  }, [])

  function updateUrl(value) {
    setUrl(value)
    setMetadata(null)
    setSelected([])
    setLookupError('')
  }

  async function search(value) {
    if (controller.current || busy) return
    updateUrl(value.trim())
    if (!parseImdbId(value)) {
      setLookupError('Pega un enlace de IMDb como https://www.imdb.com/title/tt0108684/.')
      return
    }
    const request = new AbortController()
    controller.current = request
    setLoading(true)
    try {
      const result = await fetchMetadata(value, request.signal)
      setMetadata(result)
      setSelected([...metadataOptions(draft, result, existing), ...artworkOptions(draft, result)]
        .filter(option => option.selected && !option.unchanged).map(option => option.key))
    } catch (failure) {
      if (!request.signal.aborted) setLookupError(failure.message || 'No se pudo buscar la ficha.')
    } finally {
      controller.current = null
      if (!request.signal.aborted) setLoading(false)
    }
  }

  function toggle(key) {
    setSelected(previous => previous.includes(key) ? previous.filter(value => value !== key) : [...previous, key])
  }

  function requestClose() {
    if (!busy) onClose()
  }

  const disabled = busy || loading
  const effectiveType = selected.includes('type') ? metadata?.type : draft.type
  const applicable = selected.filter(key => (key !== 'seasons' && !key.startsWith('season-image-')) || effectiveType === 'serie')

  return <dialog ref={ref} className="content-edit-dialog wide" aria-labelledby={titleId} onCancel={event => {
    event.preventDefault()
    requestClose()
  }}>
    <div className="content-edit-form">
      <header className="content-edit-dialog-heading">
        <h2 id={titleId}>Importar datos desde IMDb</h2>
        <button type="button" className="editor-dialog-close" aria-label="Cerrar ventana" disabled={busy} onClick={requestClose}><X size={20}/></button>
      </header>
      <div className="content-edit-dialog-body">
        <form className="metadata-search" onSubmit={event => { event.preventDefault(); search(url) }}>
          <label>Enlace de IMDb
            <input value={url} maxLength={2048} disabled={disabled} placeholder="https://www.imdb.com/title/tt0108684/" inputMode="url"
              onChange={event => updateUrl(event.target.value)}
              onPaste={event => {
                const pasted = event.clipboardData.getData('text')
                if (!parseImdbId(pasted)) return
                event.preventDefault()
                search(pasted)
              }}/>
          </label>
          <button type="submit" className="editor-upload-button" disabled={disabled || !url.trim()}>
            {loading ? <LoaderCircle size={16} className="animate-spin"/> : <Search size={16}/>} {loading ? 'Buscando…' : 'Buscar datos'}
          </button>
        </form>
        <p className="editor-hint">Consulta datos en Wikidata y Wikipedia e imágenes en Fanart.tv, TVmaze y Wikimedia Commons.</p>
        {lookupError && <p role="alert" className="editor-error">{lookupError}</p>}
        {loading && <p className="editor-progress" role="status"><LoaderCircle size={16} className="animate-spin"/> Buscando la ficha y los datos disponibles…</p>}
        {metadata && <div className="metadata-result">
          <div className="metadata-result-heading">
            <div><h3>{metadata.title}</h3><p>{metadata.type === 'serie' ? 'Serie' : 'Película'} · {metadata.imdbId}</p></div>
            <div className="metadata-source-links">
              {metadata.wikidataUrl && <a href={metadata.wikidataUrl} target="_blank" rel="noreferrer">Wikidata <ExternalLink size={13}/></a>}
              {metadata.wikipediaUrl && <a href={metadata.wikipediaUrl} target="_blank" rel="noreferrer">Wikipedia <ExternalLink size={13}/></a>}
              {metadata.source === 'fanart' && <a href="https://fanart.tv/" target="_blank" rel="noreferrer">Fanart.tv <ExternalLink size={13}/></a>}
            </div>
          </div>
          {metadata.partial && <p className="editor-hint">{metadata.source === 'fanart' ? 'Wikidata no respondió con la ficha completa. Puedes importar las imágenes disponibles en Fanart.tv y completar el resto de los datos después.' : 'Algunos datos no están disponibles en este momento.'}</p>}
          {metadata.language === 'en' && <p className="editor-hint">La descripción disponible está en inglés.</p>}
          <p className="metadata-select-hint">Selecciona los campos que deseas importar.</p>
          <fieldset disabled={disabled} className="metadata-fields">
            {options.map(option => <div className={`metadata-field ${option.unchanged ? 'unchanged' : ''}`} key={option.key}>
              <input id={`${titleId}-${option.key}`} type="checkbox" checked={option.unchanged || applicable.includes(option.key)} disabled={option.unchanged || (option.key === 'seasons' && effectiveType !== 'serie')} onChange={() => toggle(option.key)}/>
              <div className="min-w-0">
                <label htmlFor={`${titleId}-${option.key}`}>{option.label}</label>
                {option.unchanged && <span className="metadata-match">Ya coincide</span>}
                {option.key === 'description' ? <MarkdownContent text={option.value} className="metadata-preview"/> : <p>{option.value}</p>}
                {option.current && <p className="metadata-current">Actual · {option.current.length > 180 ? `${option.current.slice(0, 180)}…` : option.current}</p>}
              </div>
            </div>)}
            <div className="metadata-artwork-section">
              <h3>Portada, carátulas y fondo</h3>
              <p className="editor-hint">Las imágenes seleccionadas se optimizan y se guardan en ImgBB y en el álbum del título.</p>
              {metadata.artwork?.fanartStatus === 'unconfigured' && <p className="editor-hint">Fanart.tv está pendiente de configurar en Netlify.</p>}
              {images.some(option => option.image.credit.provider === 'Fanart.tv') && <p className="editor-hint">Las imágenes de Fanart.tv conservan los derechos de sus titulares. Comprueba que puedes utilizarlas antes de publicarlas.</p>}
              {metadata.artwork?.partial && <p className="editor-hint">Algunos proveedores de imágenes no están disponibles en este momento.</p>}
              {images.length ? <div className="metadata-artwork-grid">{images.map(option => <article className="metadata-artwork-card" key={option.key}>
                <img src={option.image.preview} alt={option.label} loading="lazy" decoding="async"
                  onError={event => { if (!event.currentTarget.src.endsWith('/canal.jpg')) event.currentTarget.src = '/canal.jpg' }}/>
                <div className="metadata-artwork-choice">
                  <input id={`${titleId}-${option.key}`} type="checkbox" checked={applicable.includes(option.key)}
                    disabled={option.kind === 'season' && effectiveType !== 'serie'} onChange={() => toggle(option.key)}/>
                  <div>
                    <label htmlFor={`${titleId}-${option.key}`}>{option.label}</label>
                    {option.current && <p>La ficha ya tiene imagen.</p>}
                    <a href={option.image.credit.sourceUrl} target="_blank" rel="noreferrer">{option.image.credit.provider} <ExternalLink size={11}/></a>
                  </div>
                </div>
              </article>)}</div> : <p className="editor-hint">No se encontraron carátulas disponibles para este título.</p>}
            </div>
          </fieldset>
        </div>}
        {error && <p role="alert" className="editor-error">{error}</p>}
        {busy && <p role="status" className="editor-progress"><LoaderCircle size={17} className="animate-spin"/>{activity}</p>}
      </div>
      <footer className="content-edit-dialog-footer">
        <button type="button" className="editor-cancel" disabled={busy} onClick={requestClose}>Cancelar</button>
        <button type="button" className="editor-save" disabled={disabled || !metadata || !applicable.length}
          onClick={() => onApply(metadata, applicable)}><Save size={16}/> {existing ? 'Guardar datos seleccionados' : 'Importar datos'}</button>
      </footer>
    </div>
  </dialog>
}
