import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, ImagePlus, Pencil, Plus, Save, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { supabase } from '../supabase'

const bucket = 'series-artwork'
const fileTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }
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
    poster: item?.poster || '', backdrop: item?.backdrop || '', featured: item?.featured || false,
    position: item?.position ?? position, note: item?.note || '',
    sources: (item?.sources || []).map(source => ({
      label: source.label || '', source_url: source.source_url || '', technical_text: source.technical_text || '',
      seasons: (source.seasons || []).map(season => typeof season === 'string' ? { label: season, url: '' } : { label: season.label || '', url: season.url || '' }),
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
    <div className="admin-heading"><div className="page-intro mb-0"><span className="eyebrow text-brand"><ShieldCheck size={16} /> ADMINISTRACIÓN</span><h1>Gestionar catálogo</h1><p>Agrega series y actualiza sus datos, imágenes y temporadas.</p></div><Link to="/admin/nueva" className="primary-button"><Plus size={20} /> Agregar serie</Link></div>
    <section className="detail-panel mt-7"><div className="catalog-toolbar mt-0"><div className="catalog-search"><Search size={19}/><input aria-label="Buscar contenido" placeholder="Buscar serie o género" value={search} onChange={e => setSearch(e.target.value)} /></div><span className="text-sm text-slate-400">{filtered.length} títulos</span></div>
      {!catalogReady && <p className="text-slate-400">Cargando catálogo...</p>}
      <div className="admin-list">{filtered.map(item => <article key={item.id} className="admin-row"><img src={item.poster || '/canal.jpg'} alt="" loading="lazy"/><div className="min-w-0 flex-1"><h3>{item.title}</h3><p>{item.genre} · {item.type === 'serie' ? 'Serie' : 'Película'}{item.featured ? ' · Destacada' : ''}</p></div><Link className="icon-button" title="Ver ficha" aria-label={`Ver ${item.title}`} to={`/${item.type === 'serie' ? 'series' : 'peliculas'}/${item.id}`}><ExternalLink size={17}/></Link><Link className="secondary-button" aria-label={`Editar ${item.title}`} to={`/admin/editar/${item.id}`}><Pencil size={16}/> <span>Editar</span></Link></article>)}</div>
      {catalogReady && !filtered.length && <p className="text-slate-400 py-5">No hay títulos que coincidan.</p>}
    </section>
  </div>
}

function ArtworkField({ label, value, file, onValue, onFile }) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <div className="artwork-field"><div className="artwork-preview">{preview || imageUrl(value) ? <img src={preview || imageUrl(value)} alt={`Vista previa de ${label}`} onError={e => { if (!e.currentTarget.src.endsWith('/canal.jpg')) e.currentTarget.src = '/canal.jpg' }} /> : <ImagePlus size={30}/>}</div><div className="flex-1 min-w-0"><label>{label}<input value={value} placeholder="https://... o /posters/..." onChange={e => { onValue(e.target.value); onFile(null) }} /></label><label className="mt-3">Cargar imagen<input type="file" accept={Object.keys(fileTypes).join(',')} onChange={e => onFile(e.target.files?.[0] || null)}/></label>{file && <button className="text-sm text-brand mt-1" type="button" onClick={() => onFile(null)}>Quitar archivo seleccionado</button>}<p className="text-xs text-slate-400 mt-2">JPG, PNG, WebP, GIF o AVIF. Hasta 8 MB.</p></div></div>
}

function EditableRows({ rows, fields, onChange, addLabel }) {
  function update(index, key, value) { onChange(rows.map((row, i) => i === index ? { ...row, [key]: value } : row)) }
  return <div className="space-y-2">{rows.map((row, index) => <div className="admin-fields-row" key={index}>{fields.map(([key, label]) => <label key={key}>{label}<input value={row[key]} onChange={e => update(index, key, e.target.value)} /></label>)}<button className="icon-button self-end" type="button" aria-label={`Quitar fila ${index + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== index))}><Trash2 size={17}/></button></div>)}<button type="button" className="secondary-button" onClick={() => onChange([...rows, Object.fromEntries(fields.map(([key]) => [key, '']))])}><Plus size={16}/>{addLabel}</button></div>
}

function SourceEditor({ source, index, change, remove }) {
  return <section className="admin-source"><div className="section-heading mb-3"><h3>Versión {index + 1}</h3><button type="button" className="icon-button" aria-label={`Quitar versión ${index + 1}`} onClick={remove}><Trash2 size={17}/></button></div><div className="admin-fields-row"><label>Nombre de la versión<input value={source.label} placeholder="Ej. WEB-DL" onChange={e => change('label', e.target.value)}/></label><label>Enlace de la ficha original<input value={source.source_url} placeholder="https://..." onChange={e => change('source_url', e.target.value)}/></label></div><h4 className="mt-5 mb-2 font-semibold">Temporadas</h4><EditableRows rows={source.seasons} fields={[[ 'label','Temporada o episodio'],['url','Enlace (opcional)']]} onChange={value => change('seasons', value)} addLabel="Añadir temporada"/><h4 className="mt-5 mb-2 font-semibold">Información técnica</h4><EditableRows rows={source.technical} fields={[[ 'label','Dato'],['value','Valor']]} onChange={value => change('technical', value)} addLabel="Añadir dato técnico"/><label className="mt-4">Información adicional<textarea rows={2} value={source.technical_text} onChange={e => change('technical_text', e.target.value)}/></label></section>
}

function serialize(draft) {
  const title = draft.title.trim()
  const genre = draft.genre.trim()
  if (!title || !genre) throw new Error('Escribe el título y el género.')
  const position = Number(draft.position)
  if (draft.position === '' || !Number.isInteger(position) || position < -2147483648 || position > 2147483647) throw new Error('La posición debe ser un número entero válido.')
  function checkedUrl(value, name, artwork = false) {
    const input = value.trim()
    if (!input) return ''
    const result = artwork ? imageUrl(input) : externalUrl(input)
    if (!result) throw new Error(`${name} debe ser un enlace válido.`)
    return result
  }
  const sources = draft.sources.map(source => ({
    label: source.label.trim(), source_url: checkedUrl(source.source_url, 'El enlace de la ficha'), technical_text: source.technical_text.trim(),
    seasons: source.seasons.filter(season => season.label.trim() || season.url.trim()).map(season => {
      if (!season.label.trim()) throw new Error('Cada temporada necesita un nombre.')
      const url = checkedUrl(season.url, 'El enlace de la temporada')
      return url ? { label: season.label.trim(), url } : season.label.trim()
    }),
    technical: Object.fromEntries(source.technical.filter(row => row.label.trim()).map(row => [row.label.trim(), row.value.trim()])),
  }))
  return { title, type: draft.type, genre, position, sources, featured: draft.featured, description: draft.description.trim(), summary: draft.summary.trim(), tagline: draft.tagline.trim(), note: draft.note.trim(), poster: checkedUrl(draft.poster, 'La carátula', true) || '/canal.jpg', backdrop: checkedUrl(draft.backdrop, 'La imagen de fondo', true) }
}

function Editor({ item, position, session, onSaved }) {
  const [draft, setDraft] = useState(() => draftFrom(item, position))
  const [posterFile, setPosterFile] = useState(null)
  const [backdropFile, setBackdropFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const navigate = useNavigate()
  const change = (key, value) => setDraft(previous => ({ ...previous, [key]: value }))
  const sourceChange = (index, key, value) => setDraft(previous => ({ ...previous, sources: previous.sources.map((source, i) => i === index ? { ...source, [key]: value } : source) }))

  async function submit(event) {
    event.preventDefault()
    if (saving.current) return
    saving.current = true; setBusy(true); setError('')
    const uploaded = []
    let catalogSaved = false
    let writeAttempted = false
    let id
    try {
      const payload = serialize({ ...draft, poster: posterFile ? '' : draft.poster, backdrop: backdropFile ? '' : draft.backdrop })
      id = item?.id || `${normalize(payload.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 65) || 'serie'}-${crypto.randomUUID().slice(0, 8)}`
      for (const [key, file] of [['poster', posterFile], ['backdrop', backdropFile]]) {
        if (!file) continue
        const extension = fileTypes[file.type]
        if (!extension || file.size > 8 * 1024 * 1024) throw new Error('Selecciona una imagen admitida de hasta 8 MB.')
        const path = `${session.user.id}/${id}/${key}-${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { cacheControl: '31536000', contentType: file.type })
        if (uploadError) throw uploadError
        uploaded.push(path)
        payload[key] = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
      }
      const query = item ? supabase.from('catalog').update(payload).eq('id', id) : supabase.from('catalog').insert({ id, ...payload })
      writeAttempted = true
      const { data, error: saveError } = await query.select('*').single()
      if (saveError) throw saveError
      catalogSaved = true
      onSaved(data)
      navigate('/admin', { replace: true })
    } catch (failure) {
      if (!catalogSaved && uploaded.length) {
        let removable = uploaded
        if (writeAttempted) {
          const { data, error: checkError } = await supabase.from('catalog').select('poster,backdrop').eq('id', id).maybeSingle()
          removable = checkError ? [] : uploaded.filter(path => ![data?.poster, data?.backdrop].some(url => url?.endsWith(path)))
        }
        if (removable.length) await supabase.storage.from(bucket).remove(removable)
      }
      setError(failure.message || 'No se pudo guardar. Intenta otra vez.')
    } finally { saving.current = false; setBusy(false) }
  }
  return <div className="content-wrap page-content admin-page"><Link to="/admin" className="back-link"><ArrowLeft size={18}/> Volver al panel</Link><div className="page-intro"><span className="eyebrow text-brand"><ShieldCheck size={16}/> ADMINISTRACIÓN</span><h1>{item ? 'Editar contenido' : 'Agregar serie'}</h1><p>{item ? item.title : 'Completa la ficha de un nuevo título.'}</p></div><form className="admin-editor" onSubmit={submit}><fieldset disabled={busy}><section className="detail-panel"><h2>Información de la serie</h2><div className="admin-fields-row mt-4"><label>Título<input required maxLength={200} value={draft.title} onChange={e=>change('title',e.target.value)}/></label><label>Tipo<select value={draft.type} onChange={e=>change('type',e.target.value)}><option value="serie">Serie</option><option value="pelicula">Película</option></select></label><label>Género<input required value={draft.genre} onChange={e=>change('genre',e.target.value)} list="catalog-genres"/><datalist id="catalog-genres">{['Animación','Anime','Acción real','Animación para adultos','Drama','Comedia'].map(g=><option key={g} value={g}/>)}</datalist></label></div><label className="mt-4">Sinopsis<textarea rows={5} value={draft.description} onChange={e=>change('description',e.target.value)}/></label><label className="mt-4">Resumen corto<textarea rows={2} value={draft.summary} onChange={e=>change('summary',e.target.value)}/></label><div className="admin-fields-row mt-4"><label>Frase destacada<input value={draft.tagline} onChange={e=>change('tagline',e.target.value)}/></label><label>Posición en el catálogo<input type="number" required value={draft.position} onChange={e=>change('position',e.target.value)}/></label></div><label className="mt-4">Nota<textarea rows={2} value={draft.note} onChange={e=>change('note',e.target.value)}/></label><label className="admin-check mt-4"><input type="checkbox" checked={draft.featured} onChange={e=>change('featured',e.target.checked)}/> Destacar en la portada</label></section><section className="detail-panel"><h2>Imágenes</h2><div className="admin-artwork-grid mt-4"><ArtworkField label="Carátula" value={draft.poster} file={posterFile} onValue={value=>change('poster',value)} onFile={setPosterFile}/><ArtworkField label="Imagen de fondo" value={draft.backdrop} file={backdropFile} onValue={value=>change('backdrop',value)} onFile={setBackdropFile}/></div></section><section className="detail-panel"><h2>Temporadas y versiones</h2><p className="text-sm text-slate-400 mt-2 mb-4">Añade temporadas, enlaces autorizados y datos técnicos de cada versión.</p>{draft.sources.map((source,index)=><SourceEditor key={index} source={source} index={index} change={(key,value)=>sourceChange(index,key,value)} remove={()=>change('sources',draft.sources.filter((_,i)=>i!==index))}/>)}<button type="button" className="secondary-button" onClick={()=>change('sources',[...draft.sources,emptySource()])}><Plus size={17}/> Añadir versión</button></section><div className="admin-save">{error && <p role="alert" className="notice">{error}</p>}<Link to="/admin" className="secondary-button">Cancelar</Link><button className="primary-button" type="submit" disabled={busy}><Save size={18}/>{busy ? 'Guardando...' : 'Guardar contenido'}</button></div></fieldset></form></div>
}

export function AdminEditor({ items, catalogReady, session, onSaved }) {
  const { id } = useParams()
  const item = id ? items.find(entry => entry.id === id) : null
  if (!catalogReady) return <div className="empty-state">Cargando catálogo...</div>
  if (id && !item) return <div className="empty-state"><h1>Contenido no encontrado</h1><Link to="/admin" className="primary-button">Volver al panel</Link></div>
  const position = Math.min(0, ...items.map(entry => entry.position)) - 1
  return <Editor key={id || 'new'} item={item} position={position} session={session} onSaved={onSaved}/>
}
