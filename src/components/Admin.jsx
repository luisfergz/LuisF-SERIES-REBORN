import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ExternalLink, Eye, ImagePlus, LoaderCircle, Pencil, Plus, Save, Search, ShieldCheck, SquarePen, Trash2, Upload, X } from 'lucide-react'
import { supabase } from '../supabase'
import { artworkTypes, uploadArtwork, verifyArtworkAlbum } from '../imgbb'
import { imgbbAlbumUrl } from '../imgbbUrls'
import { seasonEntries } from '../seasonEntries'
import MarkdownContent from './MarkdownContent'
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const emptySource = () => ({ label: '', source_url: '', seasons: [], technical: [], technical_text: '' })

export function externalUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '' } catch { return '' }
}

function imageUrl(value) {
  return value.startsWith('/') && !value.startsWith('//') ? value : externalUrl(value)
}

function draftFrom(item, position) {
  return {
    title: item?.title || '', type: item?.type || 'serie', genre: item?.genre || 'Animación',
    description: item?.description || '', summary: item?.summary || '', tagline: item?.tagline || '',
    poster: item?.poster || '', backdrop: item?.backdrop || '', image_album: item?.image_album || '', featured: item?.featured || false,
    position: item?.position ?? position, note: item?.note || '',
    sources: (item?.sources || []).map(source => ({
      label: source.label || '', source_url: source.source_url || '', technical_text: source.technical_text || '',
      seasons: seasonEntries(source),
      technical: Object.entries(source.technical || {}).map(([label, value]) => ({ label, value: String(value) })),
    })),
  }
}

export function AdminGate({ session, authReady, roleReady, isAdmin, children }) {
  const location = useLocation()
  if (!authReady || (session && !roleReady)) return <div className="empty-state"><ShieldCheck size={35} /><p>Comprobando permisos...</p></div>
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!isAdmin) return <div className="empty-state"><ShieldCheck size={35} /><h1>Acceso restringido</h1><p>Este panel requiere permisos de administrador.</p><Link to="/" className="primary-button">Volver al inicio</Link></div>
  return children
}

export function AdminCatalog({ items, catalogReady }) {
  const [search, setSearch] = useState('')
  const filtered = items.filter(item => normalize(`${item.title} ${item.genre}`).includes(normalize(search.trim())))
  return <div className="content-wrap page-content admin-page">
    <div className="admin-heading"><div className="page-intro mb-0"><span className="eyebrow text-brand"><ShieldCheck size={16} /> ADMINISTRACIÓN</span><h1>Gestionar catálogo</h1><p>Agrega series y películas y actualiza sus datos, imágenes y temporadas.</p></div><Link to="/admin/nueva" className="primary-button"><Plus size={20} /> Agregar contenido</Link></div>
    <section className="detail-panel mt-7"><div className="catalog-toolbar mt-0"><div className="catalog-search"><Search size={19}/><input aria-label="Buscar contenido" placeholder="Buscar serie o género" value={search} onChange={e => setSearch(e.target.value)} /></div><span className="text-sm text-slate-400">{filtered.length} títulos</span></div>
      {!catalogReady && <p className="text-slate-400">Cargando catálogo...</p>}
      <div className="admin-list">{filtered.map(item => <article key={item.id} className="admin-row"><img src={item.poster || '/canal.jpg'} alt="" loading="lazy"/><div className="min-w-0 flex-1"><h3>{item.title}</h3><p>{item.genre} · {item.type === 'serie' ? 'Serie' : 'Película'}{item.featured ? ' · Destacada' : ''}</p></div><Link className="icon-button" title="Ver ficha" aria-label={`Ver ${item.title}`} to={`/${item.type === 'serie' ? 'series' : 'peliculas'}/${item.id}`}><ExternalLink size={17}/></Link><Link className="secondary-button" aria-label={`Editar ${item.title}`} to={`/admin/editar/${item.id}`}><Pencil size={16}/> <span>Editar</span></Link></article>)}</div>
      {catalogReady && !filtered.length && <p className="text-slate-400 py-5">No hay títulos que coincidan.</p>}
    </section>
  </div>
}

function ArtworkField({ label, value, kind = 'season', onValue, uploads }) {
  const input = useRef(null)
  const uploaded = uploads.records[value]
  const verified = uploaded?.verifiedAlbum === uploads.albumUrl && Boolean(uploads.albumUrl)
  return <div className="artwork-field">
    <div className={`artwork-preview ${kind === 'backdrop' ? 'wide' : ''}`}>
      {imageUrl(value) ? <img src={imageUrl(value)} alt={`Vista previa de ${label}`} onError={e => { if (!e.currentTarget.src.endsWith('/canal.jpg')) e.currentTarget.src = '/canal.jpg' }}/> : <ImagePlus size={30}/>}
    </div>
    <div className="flex-1 min-w-0">
      <label>{label}<input value={value} placeholder="https://i.ibb.co/..." onChange={e => onValue(e.target.value)} /></label>
      <input ref={input} type="file" accept={artworkTypes} className="hidden" aria-label={`Archivo de ${label}`} onChange={e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) uploads.upload(file, kind, onValue)
      }}/>
      <button type="button" className="editor-upload-button" disabled={!uploads.albumUrl || !uploads.title.trim()} onClick={() => input.current?.click()}><Upload size={16}/> Subir imagen</button>
      {!uploads.albumUrl || !uploads.title.trim() ? <p className="editor-hint">Vincula el título y su álbum de ImgBB para subir archivos.</p> : <p className="editor-hint">JPG, PNG, WebP o AVIF. Se optimiza automáticamente a WebP.</p>}
      {uploaded && <div className={`album-upload-status ${verified ? 'verified' : ''}`} role="status">
        {verified ? <><CheckCircle2 size={17}/><span>Imagen verificada en el álbum</span></> : <div>
          <strong>Imagen subida a ImgBB</strong>
          <p>Abre la imagen, pulsa Editar, selecciona el álbum de este título y guarda. Después verifica aquí el álbum.</p>
          <div className="album-upload-actions"><a className="editor-upload-button" href={uploaded.viewerUrl} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Editar en ImgBB</a><button type="button" className="editor-upload-button" onClick={() => uploads.verify(uploaded)}>Verificar álbum</button></div>
        </div>}
      </div>}
    </div>
  </div>
}

function SeasonEditor({ seasons, onChange, uploads }) {
  const update = (index,key,value) => onChange(seasons.map((season,i)=>i===index ? {...season,[key]:value} : season))
  return <div className="space-y-3">{seasons.map((season,index)=><article className="admin-season-edit" key={index}><div className="admin-fields-row"><label>Temporada o episodio<input value={season.label} onChange={e=>update(index,'label',e.target.value)}/></label><label>Grupo o versión (opcional)<input value={season.group} placeholder="Ej. Temporadas 1080p" onChange={e=>update(index,'group',e.target.value)}/></label><button className="icon-button self-end" type="button" aria-label={`Quitar temporada ${index+1}`} onClick={()=>onChange(seasons.filter((_,i)=>i!==index))}><Trash2 size={17}/></button></div><label className="mt-3">Enlace (opcional)<input value={season.url} placeholder="https://..." onChange={e=>update(index,'url',e.target.value)}/></label><div className="mt-3"><ArtworkField label="Carátula de temporada" value={season.poster} onValue={value=>update(index,'poster',value)} uploads={uploads}/></div></article>)}<button className="secondary-button" type="button" onClick={()=>onChange([...seasons,{label:'',url:'',group:'',poster:'',anchor:''}])}><Plus size={16}/> Añadir temporada</button></div>
}

function EditableRows({ rows, fields, onChange, addLabel }) {
  function update(index, key, value) { onChange(rows.map((row, i) => i === index ? { ...row, [key]: value } : row)) }
  return <div className="space-y-2">{rows.map((row, index) => <div className="admin-fields-row" key={index}>{fields.map(([key, label]) => <label key={key}>{label}<input value={row[key]} onChange={e => update(index, key, e.target.value)} /></label>)}<button className="icon-button self-end" type="button" aria-label={`Quitar fila ${index + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== index))}><Trash2 size={17}/></button></div>)}<button type="button" className="secondary-button" onClick={() => onChange([...rows, Object.fromEntries(fields.map(([key]) => [key, '']))])}><Plus size={16}/>{addLabel}</button></div>
}

function SourceEditor({ source, index, change, remove, uploads }) {
  return <section className="admin-source"><div className="section-heading mb-3"><h3>Versión {index + 1}</h3><button type="button" className="icon-button" aria-label={`Quitar versión ${index + 1}`} onClick={remove}><Trash2 size={17}/></button></div><div className="admin-fields-row"><label>Nombre de la versión<input value={source.label} placeholder="Ej. WEB-DL" onChange={e => change('label', e.target.value)}/></label><label>Enlace de la ficha original<input value={source.source_url} placeholder="https://..." onChange={e => change('source_url', e.target.value)}/></label></div><h4 className="mt-5 mb-2 font-semibold">Temporadas</h4><SeasonEditor seasons={source.seasons} onChange={value=>change('seasons',value)} uploads={uploads}/><h4 className="mt-5 mb-2 font-semibold">Información técnica</h4><EditableRows rows={source.technical} fields={[[ 'label','Dato'],['value','Valor']]} onChange={value => change('technical', value)} addLabel="Añadir dato técnico"/><label className="mt-4">Información adicional<textarea rows={2} value={source.technical_text} onChange={e => change('technical_text', e.target.value)}/></label></section>
}

function checkedUrl(value, name, artwork = false) {
  const input = value.trim()
  if (!input) return ''
  const result = artwork ? imageUrl(input) : externalUrl(input)
  if (!result) throw new Error(`${name} debe ser un enlace válido.`)
  return result
}

function serializeField(key, value) {
  switch (key) {
    case 'title':
    case 'genre':
      if (!value.trim()) throw new Error('Escribe el título y el género.')
      return value.trim()
    case 'description':
      if (value.length > 5000) throw new Error('La descripción admite hasta 5000 caracteres.')
      return value.trim()
    case 'position': {
      const position = Number(value)
      if (value === '' || !Number.isInteger(position) || position < -2147483648 || position > 2147483647) throw new Error('La posición debe ser un número entero válido.')
      return position
    }
    case 'type':
    case 'featured':
      return value
    case 'image_album': {
      const album = imgbbAlbumUrl(value)
      if (!album) throw new Error('Pega el enlace de un álbum de ImgBB válido.')
      return album
    }
    case 'poster':
      return checkedUrl(value, 'La carátula', true) || '/canal.jpg'
    case 'backdrop':
      return checkedUrl(value, 'La imagen de fondo', true)
    case 'sources':
      return value.map(source => ({
        label: source.label.trim(),
        source_url: checkedUrl(source.source_url, 'El enlace de la ficha'),
        technical_text: source.technical_text.trim(),
        seasons: source.seasons.filter(season => season.label.trim() || season.url.trim() || season.poster.trim() || season.group.trim()).map(season => {
          if (!season.label.trim()) throw new Error('Cada temporada necesita un nombre.')
          return {
            label: season.label.trim(), group: season.group.trim(), anchor: season.anchor || '',
            url: checkedUrl(season.url, 'El enlace de la temporada'),
            poster: checkedUrl(season.poster, 'La carátula de temporada', true),
          }
        }),
        technical: Object.fromEntries(source.technical.filter(row => row.label.trim()).map(row => [row.label.trim(), row.value.trim()])),
      }))
    default:
      return value.trim()
  }
}

const fields = {
  title: { label: 'Título', required: true, maxLength: 200 },
  type: { label: 'Tipo' },
  genre: { label: 'Género', required: true },
  position: { label: 'Posición en el catálogo' },
  featured: { label: 'Destacar en portada' },
  description: { label: 'Descripción' },
  summary: { label: 'Resumen corto', multiline: true },
  tagline: { label: 'Frase destacada' },
  note: { label: 'Nota', multiline: true },
  image_album: { label: 'Álbum de ImgBB' },
  poster: { label: 'Imagen de portada' },
  backdrop: { label: 'Imagen de fondo' },
  sources: { label: 'Temporadas y versiones' },
}

function EditorPanel({ title, children }) {
  return <section className="content-editor-panel"><h2>{title}</h2>{children}</section>
}

function EditorRow({ field, children, stacked = false, onEdit }) {
  return <div className={`content-editor-row ${stacked ? 'stacked' : ''}`}>
    <h3>{fields[field].label}</h3>
    <div className="content-editor-value">{children ?? <span className="editor-muted">Sin definir</span>}</div>
    <button type="button" className="editor-change" onClick={() => onEdit(field)} aria-label={`Cambiar ${fields[field].label.toLowerCase()}`}>Cambiar</button>
  </div>
}

function ArtworkSummary({ value, label, wide = false }) {
  if (!imageUrl(value)) return <span className="editor-muted">Sin imagen</span>
  return <div className="editor-artwork-summary">
    <img className={wide ? 'wide' : ''} src={imageUrl(value)} alt={label} loading="lazy" decoding="async" />
    <span>{value}</span>
  </div>
}

function SourceSummary({ sources }) {
  if (!sources.length) return <span className="editor-muted">Sin temporadas ni versiones añadidas</span>
  return <div className="editor-source-list">{sources.map((source, index) => <div key={index}>
    <div className="editor-source-summary">
      <strong>{source.label || `Versión ${index + 1}`}</strong>
      <span>{source.seasons.length} {source.seasons.length === 1 ? 'temporada' : 'temporadas'}</span>
    </div>
    <div className="editor-season-summary">{source.seasons.map((season, i) => <span key={i} title={season.group || undefined}>{season.label}</span>)}</div>
    {source.source_url && <p className="editor-muted break-all">{source.source_url}</p>}
  </div>)}</div>
}

function DescriptionEditor({ value, onChange }) {
  const [preview, setPreview] = useState(false)
  const inputId = useId()
  return <div className="markdown-editor">
    <div className="markdown-editor-heading">
      <label htmlFor={inputId}>Descripción</label>
      <button type="button" className="markdown-toggle" onClick={() => setPreview(current => !current)}>{preview ? <Pencil size={15}/> : <Eye size={15}/>} {preview ? 'Editar' : 'Vista'}</button>
    </div>
    <div className="markdown-editor-box">
      {preview ? <div className="markdown-preview"><MarkdownContent text={value}/></div> : <textarea id={inputId} value={value} maxLength={5000} rows={9} onChange={e => onChange(e.target.value)} placeholder="Escribe la descripción usando Markdown…" />}
      <div className="markdown-counter">{value.length} / 5000 caracteres</div>
    </div>
  </div>
}

function ModalField({ field, value, onChange, uploads }) {
  const config = fields[field]
  if (field === 'description') return <DescriptionEditor value={value} onChange={onChange}/>
  if (field === 'type') return <label>Tipo<select value={value} onChange={e => onChange(e.target.value)}><option value="serie">Serie</option><option value="pelicula">Película</option></select></label>
  if (field === 'featured') return <label className="admin-check"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} /> Mostrar este título en la portada</label>
  if (field === 'image_album') return <>
    <label>Enlace del álbum<input required value={value} placeholder="https://ibb.co/album/..." onChange={e => onChange(e.target.value)} /></label>
    <a className="editor-upload-button" href={imgbbAlbumUrl(value) || 'https://imgbb.com/'} target="_blank" rel="noreferrer"><ExternalLink size={16}/> {imgbbAlbumUrl(value) ? 'Abrir álbum' : 'Crear álbum en ImgBB'}</a>
  </>
  if (field === 'poster' || field === 'backdrop') return <ArtworkField label={config.label} value={value} kind={field} onValue={onChange} uploads={uploads}/>
  if (field === 'sources') return <>
    {value.map((source, index) => <SourceEditor key={index} index={index} source={source} uploads={uploads} change={(key, next) => onChange(value.map((entry, i) => i === index ? { ...entry, [key]: next } : entry))} remove={() => onChange(value.filter((_, i) => i !== index))}/>)}
    <button type="button" className="secondary-button" onClick={() => onChange([...value, emptySource()])}><Plus size={16}/> Añadir versión</button>
  </>
  if (field === 'position') return <label>{config.label}<input type="number" required value={value} onChange={e => onChange(e.target.value)} /></label>
  if (field === 'genre') return <label>Género<input required value={value} list="catalog-editor-genres" onChange={e => onChange(e.target.value)}/><datalist id="catalog-editor-genres">{['Animación', 'Anime', 'Acción real', 'Animación para adultos', 'Drama', 'Comedia'].map(genre => <option key={genre} value={genre}/>)}</datalist></label>
  if (config.multiline) return <label>{config.label}<textarea value={value} rows={4} onChange={e => onChange(e.target.value)}/></label>
  return <label>{config.label}{config.required ? ' *' : ''}<input required={config.required} maxLength={config.maxLength} value={value} onChange={e => onChange(e.target.value)}/></label>
}

function EditDialog({ modal, onChange, onClose, onSave, error, busy, activity, unchanged, uploads }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  const wide = modal.field === 'description' || modal.field === 'sources' || modal.field === 'poster' || modal.field === 'backdrop'
  return <dialog ref={ref} className={`content-edit-dialog ${wide ? 'wide' : ''}`} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); if (!busy) onClose() }} onClick={e => { if (e.target === ref.current && !busy) onClose() }}>
    <form onSubmit={onSave} className="content-edit-form">
      <header className="content-edit-dialog-heading"><h2 id={titleId}>Cambiar {fields[modal.field].label.toLowerCase()}</h2><button type="button" aria-label="Cerrar ventana" className="editor-dialog-close" onClick={onClose} disabled={busy}><X size={20}/></button></header>
      <div className="content-edit-dialog-body">
        <fieldset disabled={busy}><ModalField field={modal.field} value={modal.value} onChange={onChange} uploads={uploads}/></fieldset>
        {error && <p role="alert" className="editor-error">{error}</p>}
        {busy && <p role="status" className="editor-progress"><LoaderCircle className="animate-spin" size={17}/>{activity}</p>}
      </div>
      <footer className="content-edit-dialog-footer"><button type="button" className="editor-cancel" onClick={onClose} disabled={busy}>Cancelar</button><button type="submit" className="editor-save" disabled={busy || unchanged}><Save size={16}/> Guardar cambios</button></footer>
    </form>
  </dialog>
}

function Editor({ item, position, onSaved }) {
  const [draft, setDraft] = useState(() => draftFrom(item, position))
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [activity, setActivity] = useState('')
  const [error, setError] = useState('')
  const [records, setRecords] = useState({})
  const running = useRef(false)
  const navigate = useNavigate()

  const albumUrl = imgbbAlbumUrl(draft.image_album)
  function open(field) {
    setError('')
    setModal({ field, value: structuredClone(draft[field]) })
  }
  function close() { setModal(null); setError('') }
  function setModalValue(value) { setModal(previous => ({ ...previous, value })) }

  async function run(activityText, operation) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setActivity(activityText)
    setError('')
    try { await operation() }
    catch (failure) { setError(failure.message || 'No se pudo completar la operación.') }
    finally { running.current = false; setBusy(false); setActivity('') }
  }

  const uploads = {
    albumUrl, title: draft.title, records,
    upload(file, kind, applyValue) {
      return run('Optimizando y subiendo imagen a ImgBB…', async () => {
        const result = await uploadArtwork(file, { title: draft.title, kind, album: draft.image_album })
        setRecords(previous => ({ ...previous, [result.url]: result }))
        applyValue(result.url)
      })
    },
    verify(uploaded) {
      return run('Comprobando el álbum en ImgBB…', async () => {
        const result = await verifyArtworkAlbum(uploaded.viewerUrl, draft.image_album)
        if (!result.inAlbum) throw new Error('La imagen aún no aparece en el álbum de este título. Guarda el cambio en ImgBB y vuelve a verificar.')
        setRecords(previous => ({ ...previous, [uploaded.url]: { ...uploaded, verifiedAlbum: result.albumUrl } }))
      })
    },
  }

  function validatePending(candidate, field) {
    const album = imgbbAlbumUrl(candidate.image_album)
    const images = []
    if (!field || field === 'poster') images.push(candidate.poster)
    if (!field || field === 'backdrop') images.push(candidate.backdrop)
    if (!field || field === 'sources') images.push(...candidate.sources.flatMap(source => source.seasons.map(season => season.poster)))
    if (images.some(url => records[url] && records[url].verifiedAlbum !== album)) throw new Error('Verifica el álbum de las imágenes que acabas de subir antes de guardar.')
  }

  function saveModal(event) {
    event.preventDefault()
    return run('Guardando cambios…', async () => {
      const { field, value } = modal
      const candidate = { ...draft, [field]: value }
      const serialized = serializeField(field, value)
      validatePending(candidate, field)
      if (item) {
        const { data, error: saveError } = await supabase.from('catalog').update({ [field]: serialized }).eq('id', item.id).select('*').single()
        if (saveError) throw saveError
        setDraft(draftFrom(data, position))
        onSaved(data)
      } else {
        setDraft(field === 'sources' ? candidate : { ...candidate, [field]: serialized })
      }
      close()
    })
  }

  function create() {
    return run('Creando contenido…', async () => {
      validatePending(draft)
      const payload = Object.fromEntries(Object.entries(draft).map(([field, value]) => [field, serializeField(field, value)]))
      const id = `${normalize(payload.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 65) || 'contenido'}-${crypto.randomUUID().slice(0, 8)}`
      const { data, error: saveError } = await supabase.from('catalog').insert({ id, ...payload }).select('*').single()
      if (saveError) throw saveError
      onSaved(data)
      navigate('/admin', { replace: true })
    })
  }

  return <div className="content-wrap page-content admin-page content-editor">
    <Link to="/admin" className="editor-back"><ArrowLeft size={17}/> Volver al panel</Link>
    <div className="content-editor-heading"><span className="editor-heading-icon"><SquarePen size={22}/></span><div><h1>{item ? 'Editar contenido' : 'Agregar contenido'}</h1>{item && <p>{draft.title}</p>}</div>{item && <Link to={`/${draft.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`} className="editor-view-link"><ExternalLink size={16}/> Ver ficha</Link>}</div>

    <EditorPanel title="Información general">
      <EditorRow field="title" onEdit={open}>{draft.title || undefined}</EditorRow>
      <EditorRow field="type" onEdit={open}>{draft.type === 'pelicula' ? 'Película' : 'Serie'}</EditorRow>
      <EditorRow field="genre" onEdit={open}>{draft.genre || undefined}</EditorRow>
      <EditorRow field="position" onEdit={open}>{draft.position}</EditorRow>
      <EditorRow field="featured" onEdit={open}>{draft.featured ? 'Sí' : 'No'}</EditorRow>
    </EditorPanel>

    <EditorPanel title="Detalles del contenido">
      <EditorRow field="description" stacked onEdit={open}>{draft.description ? <MarkdownContent text={draft.description}/> : undefined}</EditorRow>
      <EditorRow field="summary" stacked onEdit={open}>{draft.summary || undefined}</EditorRow>
      <EditorRow field="tagline" stacked onEdit={open}>{draft.tagline || undefined}</EditorRow>
      <EditorRow field="note" stacked onEdit={open}>{draft.note || undefined}</EditorRow>
    </EditorPanel>

    <EditorPanel title="Multimedia">
      <EditorRow field="image_album" stacked onEdit={open}>{albumUrl ? <a className="editor-album-link" href={albumUrl} target="_blank" rel="noreferrer">{albumUrl} <ExternalLink size={14}/></a> : undefined}</EditorRow>
      <EditorRow field="poster" stacked onEdit={open}><ArtworkSummary value={draft.poster} label="Imagen de portada"/></EditorRow>
      <EditorRow field="backdrop" stacked onEdit={open}><ArtworkSummary value={draft.backdrop} label="Imagen de fondo" wide/></EditorRow>
    </EditorPanel>

    <EditorPanel title="Temporadas y versiones">
      <EditorRow field="sources" stacked onEdit={open}><SourceSummary sources={draft.sources}/></EditorRow>
    </EditorPanel>

    {!item && <div className="content-editor-create">
      {error && !modal && <p className="editor-error" role="alert">{error}</p>}
      <Link className="editor-cancel" to="/admin">Cancelar</Link>
      <button className="editor-save" type="button" onClick={create} disabled={busy}><Save size={16}/> {busy ? activity : 'Crear contenido'}</button>
    </div>}
    {modal && <EditDialog key={modal.field} modal={modal} onChange={setModalValue} onClose={close} onSave={saveModal} error={error} busy={busy} activity={activity} unchanged={JSON.stringify(modal.value) === JSON.stringify(draft[modal.field])} uploads={uploads}/>}
  </div>
}

export function AdminEditor({ items, catalogReady, onSaved }) {
  const { id } = useParams()
  const item = id ? items.find(entry => entry.id === id) : null
  if (!catalogReady) return <div className="empty-state">Cargando catálogo...</div>
  if (id && !item) return <div className="empty-state"><h1>Contenido no encontrado</h1><Link to="/admin" className="primary-button">Volver al panel</Link></div>
  const position = Math.min(0, ...items.map(entry => entry.position)) - 1
  return <Editor key={id || 'new'} item={item} position={position} onSaved={onSaved}/>
}
