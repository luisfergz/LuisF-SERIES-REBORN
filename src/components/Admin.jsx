import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Library, House, Tv, Film, Sparkles, ArrowLeft, CheckCircle2, ExternalLink, Eye, ImagePlus, Images, LoaderCircle, Pencil, Plus, Save, Search, ShieldCheck, SquarePen, Trash2, TriangleAlert, Upload, X } from 'lucide-react'
import { pages } from '../siteSections'
import { supabase } from '../supabase'
import { artworkTypes, imageFileFromLink, importArtwork, uploadArtwork } from '../imgbb'
import { imgbbAlbumUrl } from '../imgbbUrls'
import { attachedArtwork, detachArtwork, mergeArtwork, readCatalogAlbum, registerCatalogArtwork, removeCatalogArtwork, sortAlbumArtwork } from '../catalogArtwork'
import { changeTechnical, serializeTechnical, movieHeading, sourceType, technicalRows, technicalSections } from '../technicalInfo'
import { seasonEntries } from '../seasonEntries'
import { catalogSources } from '../catalogSources'
import { buildArtworkPatch, buildMetadataPatch, selectedArtwork } from '../metadataImport'
import MarkdownContent from './MarkdownContent'
import MetadataImport from './MetadataImport'
import FanartSearch from './FanartSearch'
import { GoogleImageLink, GoogleImagePaste, googleImageSearch } from './GoogleImageControls'
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const emptySource = () => ({ label: '', source_url: '', seasons: [], technical: [], technical_text: '' })

export function externalUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '' } catch { return '' }
}

function imageUrl(value) {
  return value.startsWith('/') && !value.startsWith('//') ? value : externalUrl(value)
}

const draftKey = field => field === 'technical' ? 'sources' : field

function draftFrom(item, position, initialType = 'serie') {
  return {
    title: item?.title || '', type: item?.type || initialType, genre: item?.genre || 'Animación',
    description: item?.description || '', summary: item?.summary || '', tagline: item?.tagline || '',
    poster: item?.poster || '', backdrop: item?.backdrop || '', image_album: item?.image_album || '', featured: item?.featured || false,
    position: item?.position ?? position, note: item?.note || '',
    sources: catalogSources(item).map(source => ({
      ...(source.kind === 'pelicula' && { kind: 'pelicula' }),
      label: source.label || '', source_url: source.source_url || '', technical_text: source.technical_text || '',
      seasons: seasonEntries(source),
      technical: Object.entries(source.technical || {}).map(([label, value]) => ({ label, value: String(value ?? '') })),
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

const sectionIcons = { home: House, series: Tv, movies: Film, new: Sparkles }

export function AdminTabs({ onNavigate }) {
  return <nav className="admin-tabs" aria-label="Apartados de administración">
    <NavLink to="/admin" end onClick={onNavigate}><Library size={17}/> Catálogo</NavLink>
    {Object.entries(pages).map(([key, page]) => {
      const Icon = sectionIcons[key]
      return <NavLink key={key} to={`/admin/apartados/${page.slug}`} onClick={onNavigate}><Icon size={17}/> {page.name}</NavLink>
    })}
  </nav>
}

export function AddTitleLink({ mode, className = '', onClick }) {
  if (mode !== 'movies' && mode !== 'series') return null
  const movie = mode === 'movies'
  return <Link to={movie ? '/admin/nueva?tipo=pelicula' : '/admin/nueva'} className={`primary-button ${className}`} onClick={onClick}>
    <Plus size={18}/> {movie ? 'Agregar película' : 'Agregar serie'}
  </Link>
}

export function AdminCatalog({ items, catalogReady }) {
  const [search, setSearch] = useState('')
  const filtered = items.filter(item => normalize(`${item.title} ${item.genre}`).includes(normalize(search.trim())))
  return <div className="content-wrap page-content admin-page">
    <AdminTabs/>
    <div className="admin-heading"><div className="page-intro mb-0"><span className="eyebrow text-brand"><ShieldCheck size={16} /> ADMINISTRACIÓN</span><h1>Gestionar catálogo</h1><p>Agrega series y películas y actualiza sus datos, imágenes y temporadas.</p></div><Link to="/admin/nueva" className="primary-button"><Plus size={20} /> Agregar contenido</Link></div>
    <section className="detail-panel mt-7"><div className="catalog-toolbar mt-0"><div className="catalog-search"><Search size={19}/><input aria-label="Buscar contenido" placeholder="Buscar serie o género" value={search} onChange={e => setSearch(e.target.value)} /></div><span className="text-sm text-slate-400">{filtered.length} títulos</span></div>
      {!catalogReady && <p className="text-slate-400">Cargando catálogo...</p>}
      <div className="admin-list">{filtered.map(item => <article key={item.id} className="admin-row"><img src={item.poster || '/canal.jpg'} alt="" loading="lazy"/><div className="min-w-0 flex-1"><h3>{item.title}</h3><p>{item.genre} · {item.type === 'serie' ? 'Serie' : 'Película'}{item.featured ? ' · Destacada' : ''}</p></div><Link className="icon-button" title="Ver ficha" aria-label={`Ver ${item.title}`} to={`/${item.type === 'serie' ? 'series' : 'peliculas'}/${item.id}`}><ExternalLink size={17}/></Link><Link className="secondary-button" aria-label={`Editar ${item.title}`} to={`/admin/editar/${item.id}`}><Pencil size={16}/> <span>Editar</span></Link></article>)}</div>
      {catalogReady && !filtered.length && <p className="text-slate-400 py-5">No hay títulos que coincidan.</p>}
    </section>
  </div>
}

function UploadControl({ label, kind, uploads, onValue, children }) {
  const input = useRef(null)
  const enabled = Boolean(uploads.title.trim())
  const multiple = kind === 'gallery'
  return <>
    <input ref={input} type="file" accept={artworkTypes} multiple={multiple} className="hidden" aria-label={`${multiple ? 'Archivos' : 'Archivo'} de ${label}`} onChange={event => {
      const files = Array.from(event.target.files || [])
      event.target.value = ''
      if (files.length) uploads.upload(files, kind, onValue)
    }}/>
    <div className="artwork-upload-actions">
      <button type="button" className="editor-upload-button" disabled={!enabled} onClick={() => input.current?.click()}><Upload size={16}/> {multiple ? 'Subir imágenes' : 'Subir imagen'}</button>
      {children}
    </div>
    <p className="editor-hint">{enabled ? `${multiple ? 'Selecciona uno o varios archivos. ' : ''}JPG, PNG, WebP o AVIF. Optimización automática a WebP.` : 'Escribe primero el título para habilitar su álbum.'}</p>
  </>
}

function AlbumImage({ image }) {
  return <img src={imageUrl(image.url) || '/canal.jpg'} alt={image.label} loading="lazy" decoding="async" onError={event => {
    if (!event.currentTarget.src.endsWith('/canal.jpg')) event.currentTarget.src = '/canal.jpg'
  }}/>
}

function AlbumPicker({ images, current, onSelect, loading }) {
  if (!images.length) return null
  return <details className="album-picker">
    <summary><Images size={16}/> {loading ? 'Elegir del álbum' : `Elegir del álbum (${images.length})`}</summary>
    <div className="album-picker-grid">{images.map(image => <button type="button" key={image.url} className={`album-picker-item ${image.url === current ? 'selected' : ''}`} onClick={() => onSelect(image.url)} aria-label={`Usar imagen: ${image.label}`}>
      <AlbumImage image={image}/><span>{image.label}</span>
    </button>)}</div>
  </details>
}

function AlbumUploadStatus({ record, uploads }) {
  if (!record) return null
  if (!uploads.existing) return <div className="album-upload-status verified" role="status"><CheckCircle2 size={17}/><span>Imagen lista para el álbum al crear el contenido.</span></div>
  if (record.albumSaved) return <div className="album-upload-status verified" role="status"><CheckCircle2 size={17}/><span>Imagen guardada en el álbum de este título</span></div>
  return <div className="album-upload-status" role="status">
    <p>Imagen subida a ImgBB. Está pendiente de incorporarse al álbum.</p>
    <button type="button" className="editor-upload-button" onClick={() => uploads.retry(record)}>Reintentar guardado</button>
  </div>
}

function ArtworkField({ label, value, kind = 'season', seasonName, onValue, uploads }) {
  const [fanartOpen, setFanartOpen] = useState(false)
  const [googleOpen, setGoogleOpen] = useState(false)
  const uploaded = uploads.records[value]
  return <div className="artwork-field">
    <div className={`artwork-preview ${kind === 'backdrop' ? 'wide' : ''}`}>
      {imageUrl(value) ? <img src={imageUrl(value)} alt={`Vista previa de ${label}`} onError={e => { if (!e.currentTarget.src.endsWith('/canal.jpg')) e.currentTarget.src = '/canal.jpg' }}/> : <ImagePlus size={30}/>}
    </div>
    <div className="flex-1 min-w-0">
      <label>{label}<input value={value} placeholder="https://i.ibb.co/..." onChange={e => onValue(e.target.value)} /></label>
      <UploadControl label={label} kind={kind} uploads={uploads} onValue={onValue}>
        <button type="button" className="editor-upload-button" disabled={!uploads.title.trim()}
          onClick={() => setFanartOpen(true)}><Search size={16}/> Buscar en Fanart.tv</button>
        <GoogleImageLink href={!uploads.busy && uploads.title.trim() ? googleImageSearch(uploads.title, kind, uploads.type, seasonName) : ''} onClick={() => setGoogleOpen(true)}/>
      </UploadControl>
      {googleOpen && <GoogleImagePaste disabled={uploads.busy} onUpload={file => uploads.upload([file], kind, onValue)}
        onImportUrl={url => uploads.uploadLink(url, kind, onValue)}/>}
      <AlbumUploadStatus record={uploaded} uploads={uploads}/>
      <AlbumPicker images={uploads.images} current={value} onSelect={onValue} loading={uploads.albumLoading}/>
    </div>
    {fanartOpen && <FanartSearch title={uploads.title} type={uploads.type} kind={kind} label={label} seasonName={seasonName}
      currentOrigin={uploads.images.find(image => image.url === value)?.origin_url || ''} onClose={() => setFanartOpen(false)}
      onSelect={image => { setFanartOpen(false); uploads.import(image, kind, onValue) }}
      onUpload={file => { setFanartOpen(false); uploads.upload([file], kind, onValue) }}
      onImportUrl={url => { setFanartOpen(false); setGoogleOpen(true); uploads.uploadLink(url, kind, onValue) }}/>}
  </div>
}

function AlbumSummary({ images, loading }) {
  return <div className="album-summary">
    <div className="album-summary-count"><Images size={19}/><strong>{loading ? 'Cargando álbum…' : `${images.length} ${images.length === 1 ? 'imagen' : 'imágenes'}`}</strong></div>
    {images.length > 0 && <div className="album-summary-thumbnails">{images.slice(0, 5).map(image => <AlbumImage key={image.url} image={image}/>)}</div>}
  </div>
}

function AlbumField({ uploads }) {
  const [pendingRemoval, setPendingRemoval] = useState(null)
  return <div className="album-gallery">
    <div className="album-gallery-heading"><div><h3>{uploads.title || 'Nuevo contenido'}</h3><p>{uploads.albumLoading ? 'Cargando imágenes del álbum…' : `${uploads.images.length} ${uploads.images.length === 1 ? 'imagen' : 'imágenes'} en el álbum`}</p></div><div className="album-gallery-upload"><UploadControl label="álbum" kind="gallery" uploads={uploads}/></div></div>
    {uploads.albumError && <div className="editor-error"><p>No se pudieron cargar todas las imágenes del álbum.</p><button type="button" className="editor-upload-button" onClick={uploads.reload}>Reintentar</button></div>}
    {uploads.images.length ? <div className="album-gallery-grid">{uploads.images.map(image => <article key={image.url} className="album-gallery-item">
      <a href={image.viewer_url || imageUrl(image.url)} target="_blank" rel="noreferrer" aria-label={`Abrir imagen: ${image.label}`}><AlbumImage image={image}/></a>
      <div><span title={image.label}>{image.label}</span><span className="album-item-actions">
        <a className="album-image-link" href={imageUrl(image.url)} target="_blank" rel="noreferrer" aria-label={`Abrir enlace directo: ${image.label}`}><ExternalLink size={15}/></a>
        <button type="button" className="album-image-delete" title="Eliminar del álbum" aria-label={`Eliminar del álbum: ${image.label}`} disabled={uploads.albumLoading} onClick={() => setPendingRemoval({ image, usages: uploads.usage(image.url) })}><Trash2 size={16}/></button>
      </span></div>
      {image.credit?.provider && externalUrl(image.credit.sourceUrl) && <p className="album-image-credit"><a href={externalUrl(image.credit.sourceUrl)} target="_blank" rel="noreferrer">{image.credit.provider} <ExternalLink size={10} className="inline"/></a></p>}
      {uploads.records[image.url]?.albumSaved === false && uploads.existing && <AlbumUploadStatus record={uploads.records[image.url]} uploads={uploads}/>}
    </article>)}</div> : <p className="album-empty"><ImagePlus size={27}/> El álbum se llenará automáticamente con las imágenes del título.</p>}
    {pendingRemoval && <DeleteArtworkDialog usages={pendingRemoval.usages}
      onCancel={() => setPendingRemoval(null)}
      onConfirm={() => {
        uploads.remove(pendingRemoval.image.url, pendingRemoval.usages.length > 0)
        setPendingRemoval(null)
      }}/>}
  </div>
}

const emptyEntry = () => ({ label: '', group: '', poster: '', url: '', anchor: '' })

function SeasonEditor({ seasons, onChange, uploads, movie, related }) {
  const filmUploads = title => ({ ...uploads, type: 'pelicula', title: title.trim() || uploads.title })
  const update = (index, key, value) => onChange(seasons.map((season, i) => i === index ? { ...season, [key]: value } : season))
  return <div className="space-y-3">
    {seasons.map((season, index) => <article className="admin-season-edit" key={index}>
      <div className="admin-fields-row">
        <label>{movie ? 'Título de la película' : 'Temporada o episodio'}
          <input value={season.label} placeholder={movie ? 'Nombre de la película' : 'Ej. Temporada 1'} onChange={e => update(index, 'label', e.target.value)}/>
        </label>
        <label>Grupo o versión (opcional)
          <input value={season.group} placeholder={movie ? 'Ej. Versión extendida' : 'Ej. Temporadas 1080p'} onChange={e => update(index, 'group', e.target.value)}/>
        </label>
        {(!related || seasons.length > 1) && <button className="icon-button self-end" type="button" aria-label={`Quitar ${movie ? 'enlace' : 'temporada'} ${index + 1}`}
          onClick={() => onChange(seasons.filter((_, i) => i !== index))}><Trash2 size={17}/></button>}
      </div>
      <label className="mt-3">{movie ? 'Enlace de descarga (opcional)' : 'Enlace (opcional)'}
        <input value={season.url} placeholder="https://…" onChange={e => update(index, 'url', e.target.value)}/>
      </label>
      <div className="mt-3"><ArtworkField label={movie ? 'Carátula de película' : 'Carátula de temporada'} seasonName={season.label}
        value={season.poster} onValue={value => update(index, 'poster', value)} kind={movie ? 'poster' : 'season'} uploads={movie ? filmUploads(season.label) : uploads}/></div>
    </article>)}
    <button className="secondary-button" type="button" onClick={() => onChange([...seasons, emptyEntry()])}>
      <Plus size={16}/> {movie ? 'Añadir versión de la película' : 'Añadir temporada'}
    </button>
  </div>
}

function TechnicalFields({ source, type, change }) {
  const fields = technicalRows(source, type, true)
  return <div className="technical-editor">
    <h4>{sourceType(type, source) === 'pelicula' ? movieHeading(source) : source.label === 'Especiales' ? 'Especiales' : 'Temporadas'}</h4>
    <p className="editor-hint">Completa solo los datos que quieras mostrar en la ficha.</p>
    <div className="technical-inputs">{fields.map(({ label, value, example }) =>
      <label key={label}>{label}
        <input type="text" placeholder={example ? `Ej. ${example}` : ''} value={value}
          onChange={event => change('technical', changeTechnical(source.technical, label, event.target.value))}/>
      </label>
    )}</div>
    <label className="mt-4">Información adicional<textarea rows={2} value={source.technical_text} onChange={e => change('technical_text', e.target.value)}/></label>
  </div>
}

function SourceEditor({ source, type, technicalOnly, index, multiple, change, remove, uploads }) {
  const movie = sourceType(type, source) === 'pelicula'
  const related = source.kind === 'pelicula'
  const name = related ? source.seasons[0]?.label || 'Película de la serie'
    : technicalOnly && type === 'serie' && index === 0 ? 'Temporadas'
    : source.label && source.label !== 'Ficha original' ? source.label : `Versión ${index + 1}`

  return <section className="admin-source">
    {(multiple || related) && <div className="section-heading mb-3">
      <h3>{name}</h3>
      {!technicalOnly && <button type="button" className="icon-button" aria-label={`Quitar ${name}`} onClick={remove}><Trash2 size={17}/></button>}
    </div>}
    {!technicalOnly && <>
      <h4 className="mb-2 font-semibold">{movie ? 'Película' : 'Temporadas'}</h4>
      <SeasonEditor movie={movie} related={related} seasons={source.seasons} onChange={value => change('seasons', value)} uploads={uploads}/>
      <h4 className="mt-5 mb-2 font-semibold">Información técnica</h4>
    </>}
    <TechnicalFields type={type} source={source} change={change}/>
  </section>
}

function SourceFields({ value, type, onChange, uploads, technicalOnly }) {
  const needsSeries = type === 'serie' && value.every(source => source.kind === 'pelicula')
  const list = needsSeries || !value.length ? [emptySource(), ...value] : value
  function patch(index, key, next) {
    onChange(list.map((entry, i) => i === index ? { ...entry, [key]: next } : entry))
  }
  function addMovie() {
    onChange([...list, { ...emptySource(), kind: 'pelicula', seasons: [emptyEntry()] }])
  }
  return <>
    {list.map((source, index) => <SourceEditor key={index} source={source} type={type} technicalOnly={technicalOnly}
      index={index} multiple={list.length > 1} uploads={uploads} change={(key, next) => patch(index, key, next)}
      remove={() => onChange(list.filter((_, i) => i !== index))}/>)}
    {!technicalOnly && <div className="flex flex-wrap gap-3">
      <button type="button" className="secondary-button" onClick={() => onChange([...list, emptySource()])}><Plus size={16}/> Añadir versión</button>
      {type === 'serie' && <button type="button" className="primary-button" onClick={addMovie}><Film size={16}/> Agregar película</button>}
    </div>}
  </>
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
      if (!value.trim()) return ''
      const album = imgbbAlbumUrl(value)
      if (!album) throw new Error('Pega el enlace de un álbum de ImgBB válido.')
      return album
    }
    case 'poster':
      return checkedUrl(value, 'La carátula', true) || '/canal.jpg'
    case 'backdrop':
      return checkedUrl(value, 'La imagen de fondo', true)
    case 'sources':
      if (value.some(source => source.kind === 'pelicula' && !source.seasons.some(entry => entry.label.trim()))) {
        throw new Error('Escribe el título de cada película de la serie.')
      }
      return value.map(source => ({
        ...(source.kind === 'pelicula' && { kind: 'pelicula' }),
        label: source.label.trim(),
        source_url: checkedUrl(source.source_url, 'El enlace de la ficha'),
        technical_text: source.technical_text.trim(),
        seasons: source.seasons.filter(season => season.label.trim() || season.url.trim() || season.poster.trim() || season.group.trim()).map(season => {
          if (!season.label.trim()) throw new Error(source.kind === 'pelicula' ? 'Escribe el título de la película.' : 'Cada temporada necesita un nombre.')
          return {
            label: season.label.trim(), group: season.group.trim(), anchor: season.anchor || '',
            url: checkedUrl(season.url, 'El enlace de la temporada'),
            poster: checkedUrl(season.poster, 'La carátula de temporada', true),
          }
        }),
        technical: serializeTechnical(source.technical),
      })).filter(source => source.seasons.length || source.technical_text || Object.keys(source.technical).length || source.source_url || source.label)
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
  gallery: { label: 'Álbum de imágenes' },
  image_album: { label: 'Álbum original de ImgBB (opcional)' },
  poster: { label: 'Imagen de portada' },
  backdrop: { label: 'Imagen de fondo' },
  sources: { label: 'Temporadas y versiones' },
  technical: { label: 'Información técnica' },
}

function EditorPanel({ title, children }) {
  return <section className="content-editor-panel"><h2>{title}</h2>{children}</section>
}

function editorLabel(field, type) {
  return field === 'sources' && type === 'pelicula' ? 'Descargas y versiones' : fields[field].label
}

function EditorRow({ field, type, children, stacked = false, onEdit, action = 'Cambiar' }) {
  const label = editorLabel(field, type)
  return <div className={`content-editor-row ${stacked ? 'stacked' : ''}`}>
    <h3>{label}</h3>
    <div className="content-editor-value">{children ?? <span className="editor-muted">Sin definir</span>}</div>
    <button type="button" className="editor-change" onClick={() => onEdit(field)} aria-label={field === 'gallery' ? 'Ver álbum de imágenes' : `Cambiar ${label.toLowerCase()}`}>{action}</button>
  </div>
}

function ArtworkSummary({ value, label, wide = false }) {
  if (!imageUrl(value)) return <span className="editor-muted">Sin imagen</span>
  return <div className="editor-artwork-summary">
    <img className={wide ? 'wide' : ''} src={imageUrl(value)} alt={label} loading="lazy" decoding="async" />
    <span>{value}</span>
  </div>
}

function TechnicalSummary({ type, sources }) {
  const groups = technicalSections(type, sources)
  if (!groups.length) return <span className="editor-muted">Sin datos técnicos. Abre el editor para completar la plantilla.</span>
  return <div className="technical-summary">{groups.map(({ source, rows, extra }, i) => <div key={i}>
    <strong>{sourceType(type, source) === 'pelicula' ? movieHeading(source) : source.label === 'Especiales' ? 'Especiales' : 'Temporadas'}{source.kind === 'pelicula' && source.seasons[0]?.label && source.seasons[0].label !== movieHeading(source) && ` · ${source.seasons[0].label}`}</strong>
    {rows.map(row => <p key={row.label}>{row.label}: {row.value}</p>)}
    {extra && <p>{extra}</p>}
    {!rows.length && !extra && <p>Información técnica pendiente.</p>}
  </div>)}</div>
}

function SourceSummary({ sources, type }) {
  if (!sources.length) return <span className="editor-muted">{type === 'pelicula' ? 'Sin descargas añadidas' : 'Sin temporadas ni versiones añadidas'}</span>
  return <div className="editor-source-list">{sources.map((source, index) => <div key={index}>
    <div className="editor-source-summary">
      {sources.length > 1 && source.kind !== 'pelicula' && <strong>{source.label && source.label !== 'Ficha original' ? source.label : `Versión ${index + 1}`}</strong>}
      <span>{type === 'pelicula' ? `${source.seasons.length} ${source.seasons.length === 1 ? 'enlace' : 'enlaces'}`
        : source.kind === 'pelicula' ? 'Película de la serie' : `${source.seasons.length} ${source.seasons.length === 1 ? 'temporada' : 'temporadas'}`}</span>
    </div>
    <div className="editor-season-summary">{source.seasons.map((season, i) => <span key={i} title={season.group || undefined}>{season.label}</span>)}</div>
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

function ModalField({ type, field, value, onChange, uploads }) {
  const config = fields[field]
  if (field === 'gallery') return <AlbumField uploads={uploads}/>
  if (field === 'description') return <DescriptionEditor value={value} onChange={onChange}/>
  if (field === 'type') return <label>Tipo<select value={value} onChange={e => onChange(e.target.value)}><option value="serie">Serie</option><option value="pelicula">Película</option></select></label>
  if (field === 'featured') return <label className="admin-check"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} /> Mostrar este título en la portada</label>
  if (field === 'image_album') return <>
    <label>Enlace del álbum original (opcional)<input value={value} placeholder="https://ibb.co/album/..." onChange={e => onChange(e.target.value)} /></label>
    {imgbbAlbumUrl(value) && <a className="editor-upload-button" href={imgbbAlbumUrl(value)} target="_blank" rel="noreferrer"><ExternalLink size={16}/> Abrir álbum original</a>}
  </>
  if (field === 'poster' || field === 'backdrop') return <ArtworkField label={config.label} value={value} kind={field} onValue={onChange} uploads={uploads}/>
  if (field === 'sources' || field === 'technical') {
    return <SourceFields value={value} onChange={onChange} type={type} technicalOnly={field === 'technical'} uploads={uploads}/>
  }
  if (field === 'position') return <label>{config.label}<input type="number" required value={value} onChange={e => onChange(e.target.value)} /></label>
  if (field === 'genre') return <label>Género<input required value={value} list="catalog-editor-genres" onChange={e => onChange(e.target.value)}/><datalist id="catalog-editor-genres">{['Animación', 'Anime', 'Acción real', 'Animación para adultos', 'Drama', 'Comedia'].map(genre => <option key={genre} value={genre}/>)}</datalist></label>
  if (config.multiline) return <label>{config.label}<textarea value={value} rows={4} onChange={e => onChange(e.target.value)}/></label>
  return <label>{config.label}{config.required ? ' *' : ''}<input required={config.required} maxLength={config.maxLength} value={value} onChange={e => onChange(e.target.value)}/></label>
}

export function DiscardDialog({ onContinue, onDiscard }) {
  const ref = useRef(null)
  const headingId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  return <dialog ref={ref} className="discard-dialog" role="alertdialog" aria-labelledby={headingId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onContinue() }}>
    <div className="discard-dialog-content">
      <div className="discard-dialog-heading">
        <span className="discard-icon"><TriangleAlert size={23}/></span>
        <div><h2 id={headingId}>Cambios sin guardar</h2><p id={descriptionId}>Si cierras este apartado, perderás los cambios que todavía no has guardado.</p></div>
        <button type="button" className="editor-dialog-close" aria-label="Cerrar aviso" onClick={onContinue}><X size={19}/></button>
      </div>
      <div className="discard-dialog-actions">
        <button type="button" className="editor-save" onClick={onContinue}>Seguir editando</button>
        <button type="button" className="discard-button" onClick={onDiscard}><Trash2 size={16}/> Descartar cambios</button>
      </div>
    </div>
  </dialog>
}

function DeleteArtworkDialog({ usages, onCancel, onConfirm }) {
  const ref = useRef(null)
  const headingId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  return <dialog ref={ref} className="discard-dialog" role="alertdialog" aria-labelledby={headingId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onCancel() }}>
    <div className="discard-dialog-content">
      <div className="discard-dialog-heading">
        <span className="discard-icon"><TriangleAlert size={23}/></span>
        <div><h2 id={headingId}>Eliminar imagen</h2><p id={descriptionId}>
          {usages.length > 0 ? `Esta imagen se utiliza en ${usages.join(', ')}. Si la eliminas, también se retirará de esos campos de la ficha. ` : 'La imagen se quitará del álbum de este título. '}El archivo permanecerá alojado en ImgBB.
        </p></div>
        <button type="button" className="editor-dialog-close" aria-label="Cerrar aviso" onClick={onCancel}><X size={19}/></button>
      </div>
      <div className="discard-dialog-actions">
        <button type="button" className="editor-save" onClick={onCancel} autoFocus>Cancelar</button>
        <button type="button" className="discard-button" onClick={onConfirm}><Trash2 size={16}/> Eliminar del álbum</button>
      </div>
    </div>
  </dialog>
}

function EditDialog({ type, modal, onChange, onClose, onSave, error, busy, activity, unchanged, uploads }) {
  const ref = useRef(null)
  const titleId = useId()
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  const gallery = modal.field === 'gallery'
  const wide = ['description', 'sources', 'technical', 'poster', 'backdrop', 'gallery'].includes(modal.field)
  function requestClose() {
    if (busy) return
    if (unchanged || gallery) onClose()
    else setConfirmDiscard(true)
  }
  return <dialog ref={ref} className={`content-edit-dialog ${wide ? 'wide' : ''}`} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); requestClose() }}>
    <form onSubmit={gallery ? event => event.preventDefault() : onSave} className="content-edit-form">
      <header className="content-edit-dialog-heading"><h2 id={titleId}>{gallery ? 'Álbum de imágenes' : `Cambiar ${editorLabel(modal.field, type).toLowerCase()}`}</h2><button type="button" aria-label="Cerrar ventana" className="editor-dialog-close" onClick={requestClose} disabled={busy}><X size={20}/></button></header>
      <div className="content-edit-dialog-body">
        <fieldset disabled={busy}><ModalField type={type} field={modal.field} value={modal.value} onChange={onChange} uploads={uploads}/></fieldset>
        {error && <p role="alert" className="editor-error">{error}</p>}
        {busy && <p role="status" className="editor-progress"><LoaderCircle className="animate-spin" size={17}/>{activity}</p>}
      </div>
      <footer className="content-edit-dialog-footer">
        <button type="button" className="editor-cancel" onClick={requestClose} disabled={busy}>{gallery ? 'Cerrar' : 'Cancelar'}</button>
        {!gallery && <button type="submit" className="editor-save" disabled={busy || unchanged}><Save size={16}/> Guardar cambios</button>}
      </footer>
    </form>
    {confirmDiscard && <DiscardDialog onContinue={() => setConfirmDiscard(false)} onDiscard={onClose}/>}
  </dialog>
}

function Editor({ item, position, initialType, onSaved }) {
  const [draft, setDraft] = useState(() => draftFrom(item, position, initialType))
  const [modal, setModal] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [activity, setActivity] = useState('')
  const [error, setError] = useState('')
  const [records, setRecords] = useState({})
  const [storedArtwork, setStoredArtwork] = useState([])
  const [albumError, setAlbumError] = useState(false)
  const [albumLoading, setAlbumLoading] = useState(Boolean(item?.id))
  const running = useRef(false)
  const newCatalogId = useRef('')
  const navigate = useNavigate()
  const itemId = item?.id

  useEffect(() => {
    if (!itemId) return
    let active = true
    readCatalogAlbum(itemId).then(images => {
      if (active) {
        setStoredArtwork(previous => mergeArtwork(previous, images))
        setAlbumError(false)
      }
    }).catch(() => { if (active) setAlbumError(true) })
      .finally(() => { if (active) setAlbumLoading(false) })
    return () => { active = false }
  }, [itemId])

  const albumUrl = imgbbAlbumUrl(draft.image_album)
  const images = sortAlbumArtwork(mergeArtwork(Object.values(records).reverse(), storedArtwork, attachedArtwork(draft)))
  function open(field) {
    setError('')
    setModal({ field, value: field === 'gallery' ? null : structuredClone(draft[draftKey(field)]) })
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

  async function persistArtwork(record) {
    if (!itemId || record.albumSaved) return record
    try {
      const registered = { ...record, ...await registerCatalogArtwork(itemId, record), albumSaved: true }
      setRecords(previous => {
        const next = { ...previous }
        if (record.url !== registered.url) delete next[record.url]
        return { ...next, [registered.url]: registered }
      })
      return registered
    } catch {
      throw new Error('La imagen se subió a ImgBB, pero no pudo guardarse en el álbum. Puedes reintentar su guardado sin volver a subirla.')
    }
  }

  async function availableImports() {
    const available = new Map(Object.values(records).filter(record => record.origin_url).map(record => [record.origin_url, record]))
    if (itemId) {
      const album = await readCatalogAlbum(itemId)
      for (const entry of album) {
        if (entry.origin_url) available.set(entry.origin_url, { ...entry, albumSaved: true })
      }
    }
    return available
  }

  async function importIntoAlbum(image, kind, title, available) {
    let record = available.get(image.url)
    if (!record) {
      const result = await importArtwork(image, { title, kind, catalogId: itemId || '' })
      record = { url: result.url, viewer_url: result.viewerUrl, kind, albumSaved: result.albumSaved,
        origin_url: result.originUrl, credit: result.credit }
      setRecords(previous => ({ ...previous, [record.url]: record }))
    }
    const registered = await persistArtwork(record)
    available.set(image.url, registered)
    return registered
  }

  async function saveArtworkFile(file, kind, applyValue) {
    const result = await uploadArtwork(file, { title: draft.title, kind, catalogId: itemId || '' })
    const record = { url: result.url, viewer_url: result.viewerUrl, kind, albumSaved: result.albumSaved }
    setRecords(previous => ({ ...previous, [record.url]: record }))
    applyValue?.(record.url)
    await persistArtwork(record)
  }

  const uploads = {
    title: draft.title, type: draft.type, busy, records, images, existing: Boolean(itemId), albumError, albumLoading,
    import(image, kind, applyValue) {
      return run('Importando imagen de Fanart.tv…', async () => {
        const record = await importIntoAlbum(image, kind, draft.title, await availableImports())
        applyValue(record.url)
      })
    },
    uploadLink(url, kind, applyValue) {
      return run('Obteniendo imagen del enlace…', async () => {
        const file = await imageFileFromLink(url)
        setActivity('Optimizando y guardando imagen en el álbum…')
        await saveArtworkFile(file, kind, applyValue)
      })
    },
    upload(files, kind, applyValue) {
      return run('Preparando imágenes…', async () => {
        const failures = []
        for (const [index, file] of files.entries()) {
          setActivity(files.length === 1 ? 'Optimizando y guardando imagen en el álbum…' : `Subiendo imagen ${index + 1} de ${files.length}…`)
          try {
            await saveArtworkFile(file, kind, applyValue)
          } catch (failure) {
            if (files.length === 1) throw failure
            failures.push(`${file.name} — ${failure.message || 'No se pudo subir.'}`)
          }
        }
        if (failures.length) throw new Error(`Se completaron ${files.length - failures.length} de ${files.length} imágenes.\n${failures.join('\n')}`)
      })
    },
    usage(url) {
      return [...new Set(attachedArtwork(draft).filter(image => image.url === url).map(image => image.label))]
    },
    remove(url, removeReferences) {
      return run('Eliminando imagen del álbum…', async () => {
        if (itemId) {
          const options = { removeReferences }
          const legacySeasons = item.sources?.some(source => source.seasons?.some(season => typeof season === 'string' || season.poster == null))
          if (legacySeasons && attachedArtwork(draft).some(image => image.url === url && image.kind === 'season')) {
            options.expectedSources = item.sources
            options.normalizedSources = item.sources.map(source => ({ ...source, seasons: seasonEntries(source) }))
          }
          const data = await removeCatalogArtwork(itemId, url, options)
          setDraft(draftFrom(data, position))
          onSaved(data)
        } else {
          setDraft(previous => detachArtwork(previous, url))
        }
        setStoredArtwork(previous => previous.filter(image => image.url !== url))
        setRecords(previous => {
          const next = { ...previous }
          delete next[url]
          return next
        })
      })
    },
    retry(record) {
      return run('Guardando imagen en el álbum…', () => persistArtwork(record))
    },
    reload() {
      return run('Cargando álbum…', async () => {
        const entries = await readCatalogAlbum(itemId)
        setStoredArtwork(entries)
        setAlbumError(false)
      })
    },
  }

  function saveModal(event) {
    event.preventDefault()
    return run('Guardando cambios…', async () => {
      const field = draftKey(modal.field)
      const value = modal.value
      const candidate = { ...draft, [field]: value }
      const serialized = serializeField(field, value)
      if (item) {
        const toRegister = attachedArtwork(candidate).filter(image => records[image.url] && !records[image.url].albumSaved)
        for (const image of mergeArtwork(toRegister)) await persistArtwork(records[image.url])
        const { data, error: saveError } = await supabase.from('catalog').update({ [field]: serialized }).eq('id', item.id).select('*').single()
        if (saveError) throw saveError
        const nextDraft = draftFrom(data, position)
        setStoredArtwork(previous => mergeArtwork(previous, attachedArtwork(nextDraft)))
        setDraft(nextDraft)
        onSaved(data)
      } else {
        setDraft(field === 'sources' ? candidate : { ...candidate, [field]: serialized })
      }
      close()
    })
  }

  function applyMetadata(metadata, selected, imageSelections) {
    return run('Importando datos…', async () => {
      let current = draft
      if (itemId) {
        const { data, error: readError } = await supabase.from('catalog').select('*').eq('id', itemId).single()
        if (readError) throw readError
        current = draftFrom(data, position)
      }
      let changes = buildMetadataPatch(current, metadata, selected)
      const target = { ...current, ...changes }
      const choices = selectedArtwork(metadata, selected, target.type, imageSelections)
      if (choices.length) {
        const available = await availableImports()
        const uploaded = []
        const failures = []
        for (const [index, choice] of choices.entries()) {
          setActivity(`Importando imagen ${index + 1} de ${choices.length}…`)
          try {
            const registered = await importIntoAlbum(choice.image, choice.kind, target.title || metadata.title, available)
            uploaded.push({ ...choice, url: registered.url })
          } catch (failure) {
            failures.push(`${choice.label} — ${failure.message || 'No se pudo importar.'}`)
          }
        }
        if (failures.length) throw new Error(`Se completaron ${choices.length - failures.length} de ${choices.length} imágenes. Puedes reintentar la importación.\n${failures.join('\n')}`)
        if (itemId) {
          // Reload the ficha after the remote uploads so that edits made in
          // another session during the import are included in the merge.
          const { data, error: readError } = await supabase.from('catalog').select('*').eq('id', itemId).single()
          if (readError) throw readError
          current = draftFrom(data, position)
          changes = buildMetadataPatch(current, metadata, selected)
        }
        const updated = { ...current, ...changes }
        if (updated.type !== 'serie' && uploaded.some(image => image.kind === 'season')) {
          throw new Error('El tipo del contenido cambió durante la importación. Revisa la ficha y vuelve a intentarlo.')
        }
        Object.assign(changes, buildArtworkPatch(updated, uploaded))
      }
      if (!Object.keys(changes).length) throw new Error('Los datos seleccionados ya coinciden con la ficha.')
      const serialized = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, serializeField(key, value)]))
      if (itemId) {
        const { data, error: saveError } = await supabase.from('catalog').update(serialized).eq('id', itemId).select('*').single()
        if (saveError) throw saveError
        const nextDraft = draftFrom(data, position)
        setStoredArtwork(previous => mergeArtwork(previous, attachedArtwork(nextDraft)))
        setDraft(nextDraft)
        onSaved(data)
      } else {
        setDraft({ ...current, ...changes })
      }
      setImportOpen(false)
    })
  }

  function create() {
    return run('Creando contenido…', async () => {
      const payload = Object.fromEntries(Object.entries(draft).map(([field, value]) => [field, serializeField(field, value)]))
      if (!newCatalogId.current) {
        const slug = normalize(payload.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 65) || 'contenido'
        newCatalogId.current = `${slug}-${crypto.randomUUID().slice(0, 8)}`
      }
      const id = newCatalogId.current
      const artwork = Object.values(records).map(({ url, viewer_url, kind, origin_url, credit }) => ({ url, viewer_url, kind, origin_url, credit }))
      let { data, error: saveError } = await supabase.rpc('create_catalog_with_artwork', { p_item: { id, ...payload }, p_artwork: artwork }).single()
      if (saveError) {
        // If the response was interrupted after commit, retrying must not
        // create a second title or album.
        const existing = await supabase.from('catalog').select('*').eq('id', id).maybeSingle()
        if (!existing.data) throw saveError
        data = existing.data
      }
      await onSaved(data, true)
      navigate('/admin', { replace: true })
    })
  }

  return <div className="content-wrap page-content admin-page content-editor">
    <Link to="/admin" className="editor-back"><ArrowLeft size={17}/> Volver al panel</Link>
    <div className="content-editor-heading"><span className="editor-heading-icon"><SquarePen size={22}/></span><div><h1>{item ? 'Editar contenido' : draft.type === 'pelicula' ? 'Agregar película' : 'Agregar contenido'}</h1>{item && <p>{draft.title}</p>}</div>{item && <Link to={`/${draft.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`} className="editor-view-link"><ExternalLink size={16}/> Ver ficha</Link>}</div>

    <EditorPanel title="Información general">
      <div className="metadata-import-bar">
        <button type="button" className="editor-upload-button" disabled={busy} onClick={() => { setError(''); setImportOpen(true) }}><Search size={17}/> Importar desde IMDb</button>
      </div>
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
      <EditorRow field="gallery" stacked onEdit={open} action="Ver álbum"><AlbumSummary images={images} loading={albumLoading}/></EditorRow>
      <EditorRow field="image_album" stacked onEdit={open}>{albumUrl ? <a className="editor-album-link" href={albumUrl} target="_blank" rel="noreferrer">{albumUrl} <ExternalLink size={14}/></a> : undefined}</EditorRow>
      <EditorRow field="poster" stacked onEdit={open}><ArtworkSummary value={draft.poster} label="Imagen de portada"/></EditorRow>
      <EditorRow field="backdrop" stacked onEdit={open}><ArtworkSummary value={draft.backdrop} label="Imagen de fondo" wide/></EditorRow>
    </EditorPanel>

    <EditorPanel title={editorLabel('sources', draft.type)}>
      <EditorRow field="sources" type={draft.type} stacked onEdit={open}><SourceSummary type={draft.type} sources={draft.sources}/></EditorRow>
      <EditorRow field="technical" stacked onEdit={open}>
        <TechnicalSummary type={draft.type} sources={draft.sources}/>
      </EditorRow>
    </EditorPanel>

    {!item && <div className="content-editor-create">
      {error && !modal && <p className="editor-error" role="alert">{error}</p>}
      <Link className="editor-cancel" to="/admin">Cancelar</Link>
      <button className="editor-save" type="button" onClick={create} disabled={busy}><Save size={16}/> {busy ? activity : 'Crear contenido'}</button>
    </div>}
    {modal && <EditDialog type={draft.type} key={modal.field} modal={modal} onChange={setModalValue} onClose={close} onSave={saveModal} error={error} busy={busy} activity={activity} unchanged={JSON.stringify(modal.value) === JSON.stringify(draft[draftKey(modal.field)])} uploads={uploads}/>}
    {importOpen && <MetadataImport draft={draft} existing={Boolean(itemId)} busy={busy} activity={activity} error={error}
      onApply={applyMetadata} onClose={() => { setImportOpen(false); setError('') }}/>}
  </div>
}

export function AdminEditor({ items, catalogReady, onSaved }) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const initialType = !id && params.get('tipo') === 'pelicula' ? 'pelicula' : 'serie'
  const item = id ? items.find(entry => entry.id === id) : null
  if (!catalogReady) return <div className="empty-state">Cargando catálogo...</div>
  if (id && !item) return <div className="empty-state"><h1>Contenido no encontrado</h1><Link to="/admin" className="primary-button">Volver al panel</Link></div>
  const position = Math.min(0, ...items.map(entry => entry.position)) - 1
  return <Editor key={id || `new-${initialType}`} initialType={initialType} item={item} position={position} onSaved={onSaved}/>
}
