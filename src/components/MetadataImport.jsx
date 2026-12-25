import { useEffect, useId, useRef, useState } from 'react'
import { Check, ExternalLink, Images, LoaderCircle, Save, Search, X } from 'lucide-react'
import { supabase } from '../supabase'
import { parseImdbId } from '../imdbId'
import { artworkOptions, metadataOptions } from '../metadataImport'
import MarkdownContent from './MarkdownContent'
import ArtworkVariantGrid from './ArtworkVariantGrid'

async function fetchMetadata(url, signal, type, selectedId) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Inicia sesión para importar datos.')
  const response = await fetch('/.netlify/functions/imdb-metadata', {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, type, selectedId }),
    signal,
  })
  const result = await response.json().catch(() => null)
  if (response.ok && result?.choices?.length) return result
  if (!response.ok || !result?.title) throw new Error(result?.error || 'No se pudo consultar la ficha en este momento.')
  return result
}

function ArtworkVariantPicker({ option, onSelect, onClose }) {
  const ref = useRef(null)
  const headingId = useId()
  const [selectedUrl, setSelectedUrl] = useState(option.image.url)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])

  return <dialog ref={ref} className="content-edit-dialog wide" aria-labelledby={headingId} onCancel={event => {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }}>
    <div className="content-edit-form">
      <header className="content-edit-dialog-heading">
        <h2 id={headingId}>Elegir {option.label.toLowerCase()}</h2>
        <button type="button" className="editor-dialog-close" aria-label="Cerrar selector de imágenes" onClick={onClose}><X size={20}/></button>
      </header>
      <div className="content-edit-dialog-body">
        <p className="metadata-variant-count">{option.variants.length} imágenes disponibles en Fanart.tv</p>
        <ArtworkVariantGrid images={option.variants} label={option.label} kind={option.kind} selectedUrl={selectedUrl} onSelect={setSelectedUrl}/>
      </div>
      <footer className="content-edit-dialog-footer">
        <button type="button" className="editor-cancel" onClick={onClose}>Cancelar</button>
        <button type="button" className="editor-save" onClick={() => onSelect(selectedUrl)}><Check size={16}/> Usar imagen</button>
      </footer>
    </div>
  </dialog>
}

export default function MetadataImport({ draft, existing, busy, activity, error, onApply, onClose }) {
  const ref = useRef(null)
  const controller = useRef(null)
  const titleId = useId()
  const [url, setUrl] = useState('')
  const [metadata, setMetadata] = useState(null)
  const [choices, setChoices] = useState([])
  const [selected, setSelected] = useState([])
  const [imageSelections, setImageSelections] = useState({})
  const [pickerKey, setPickerKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const options = metadata ? metadataOptions(draft, metadata, existing) : []
  const images = metadata ? artworkOptions(draft, metadata, imageSelections) : []
  const picker = images.find(option => option.key === pickerKey)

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
    setChoices([])
    setSelected([])
    setImageSelections({})
    setPickerKey('')
    setLookupError('')
  }

  async function search(value, selectedId) {
    if (controller.current || busy) return
    if (!selectedId) updateUrl(value.trim())
    else setLookupError('')
    if (!parseImdbId(value)) {
      setLookupError('Pega un enlace de IMDb como https://www.imdb.com/title/tt0108684/.')
      return
    }
    const request = new AbortController()
    controller.current = request
    setLoading(true)
    try {
      const result = await fetchMetadata(value, request.signal, draft.type, selectedId)
      if (result.choices) {
        setChoices(result.choices)
        return
      }
      setChoices([])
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

  function chooseImage(key, imageUrl) {
    setImageSelections(previous => ({ ...previous, [key]: imageUrl }))
    setSelected(previous => previous.includes(key) ? previous : [...previous, key])
    setPickerKey('')
  }

  function requestClose() {
    if (!busy) onClose()
  }

  const disabled = busy || loading
  const effectiveType = selected.includes('type') ? metadata?.type : draft.type
  const applicable = selected.filter(key => (key !== 'seasons' && !key.startsWith('season-image-')) || effectiveType === 'serie')

  return <><dialog ref={ref} className="content-edit-dialog wide" aria-labelledby={titleId} onCancel={event => {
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
        {choices.length > 0 && <section className="metadata-choices" aria-label="Coincidencias de IMDb">
          <h3>¿Qué ficha quieres importar?</h3>
          <p className="editor-hint">Varias fichas comparten este enlace. Revisa el título, el año y la descripción.</p>
          {choices.map(choice => <div key={choice.id}>
            <div>
              <strong>{choice.title}{choice.year && ` (${choice.year})`}</strong>
              <p>{choice.type === 'pelicula' ? 'Película' : 'Serie'} · <a target="_blank" rel="noreferrer" href={`https://www.wikidata.org/wiki/${choice.id}`}>{choice.id} <ExternalLink size={12}/></a></p>
              {choice.description && <p>{choice.description}</p>}
            </div>
            <button type="button" disabled={disabled} className="editor-upload-button" onClick={() => search(url, choice.id)}>Elegir ficha</button>
          </div>)}
        </section>}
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
              <p className="editor-hint">Elige una imagen para cada portada, fondo o temporada. Las imágenes seleccionadas se optimizan y se guardan en ImgBB y en el álbum del título.</p>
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
                {option.variants.length > 1 && <button type="button" className="metadata-variant-trigger"
                  aria-label={`Elegir entre ${option.variants.length} opciones de ${option.label.toLowerCase()}`}
                  disabled={option.kind === 'season' && effectiveType !== 'serie'} onClick={() => setPickerKey(option.key)}>
                  <Images size={14}/> Elegir ({option.variants.length})
                </button>}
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
          onClick={() => onApply(metadata, applicable, imageSelections)}><Save size={16}/> {existing ? 'Guardar datos seleccionados' : 'Importar datos'}</button>
      </footer>
    </div>
  </dialog>
  {picker && <ArtworkVariantPicker key={picker.key} option={picker} onClose={() => setPickerKey('')}
    onSelect={imageUrl => chooseImage(picker.key, imageUrl)}/>}
  </>
}
