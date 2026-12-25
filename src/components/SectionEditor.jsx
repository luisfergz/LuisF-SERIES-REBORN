import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Image, Layers, ListOrdered, Plus, RotateCcw, Save, Search, ShieldCheck, Type, X } from 'lucide-react'
import { defaults, eligibleItems, pages, rowSources, rowDestinations, defaultDestination, sectionProblem, selection } from '../siteSections'
import { artworkUrl } from '../artwork'
import { AddTitleLink, AdminTabs, DiscardDialog } from './Admin'

function move(list, index, step) {
  const copy = [...list]
  const [item] = copy.splice(index, 1)
  copy.splice(index + step, 0, item)
  return copy
}

function OrderButtons({ index, list, name, onChange, remove }) {
  return <div className="section-actions">
    <button type="button" aria-label={`Subir ${name}`} disabled={!index} onClick={() => onChange(move(list, index, -1))}><ArrowUp size={16}/></button>
    <button type="button" aria-label={`Bajar ${name}`} disabled={index === list.length - 1} onClick={() => onChange(move(list, index, 1))}><ArrowDown size={16}/></button>
    <button type="button" aria-label={`Quitar ${name}`} onClick={remove}><X size={16}/></button>
  </div>
}

function TextField({ label, value, onChange, max = 90, optional, multiline }) {
  const Field = multiline ? 'textarea' : 'input'
  return <label className="section-field">{label}
    <Field rows={multiline ? 3 : undefined} maxLength={max} required={!optional} value={value} onChange={e => onChange(e.target.value)}/>
  </label>
}

function ItemName({ item, id }) {
  if (!item) return <span className="text-amber-300">Título no disponible ({id})</span>
  return <>
    <img className="section-thumb" loading="lazy" src={artworkUrl(item.poster) || '/canal.jpg'} alt=""/>
    <span>{item.title}<small>{item.type === 'serie' ? 'Serie' : 'Película'} · {item.genre}</small></span>
  </>
}

const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function Picker({ config, items, sources, limit, update, recent = false }) {
  const [query, setQuery] = useState('')
  const manual = config.source === 'manual'
  const selected = selection(items, recent && !manual ? { source: 'recent' } : config).slice(0, limit)
  const search = normalize(query.trim())
  const selectedIds = new Set(config.ids)
  const candidates = manual ? items.filter(item => !selectedIds.has(item.id) && normalize(item.title).includes(search)) : []
  const changeIds = ids => update({ ids })
  const byId = manual && new Map(items.map(item => [item.id, item]))

  return <div className="section-picker">
    <label className="section-field">Selección de títulos
      <select value={config.source} onChange={e => update({ source: e.target.value, ...(config.more && defaultDestination[e.target.value] ? { more: defaultDestination[e.target.value] } : {}) })}>
        {Object.entries(sources).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        <option value="manual">Elegir y ordenar manualmente</option>
      </select>
    </label>
    {manual ? <>
      <div className="section-line"><strong>Orden de aparición · {config.ids.length} / {limit}</strong>
        {config.ids.length > 0 && <button type="button" className="section-link" onClick={() => changeIds([])}>Vaciar selección</button>}
      </div>
      {config.ids.length > 0 && <ol className="section-choices">
        {config.ids.map((id, index) => <li key={id}>
          <span className="section-rank">{index + 1}</span>
          <ItemName item={byId.get(id)} id={id}/>
          <OrderButtons index={index} list={config.ids} name={byId.get(id)?.title || id}
            onChange={changeIds} remove={() => changeIds(config.ids.filter(entry => entry !== id))}/>
        </li>)}
      </ol>}
      {config.ids.length < limit && <div className="section-candidates">
        <label><Search size={17}/><input type="search" placeholder="Buscar en el catálogo…" aria-label="Buscar para agregar" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <div>
          {candidates.map(item => <button key={item.id} type="button" aria-label={`Añadir ${item.title}`} onClick={() => { changeIds([...config.ids, item.id]); setQuery('') }}>
            <ItemName item={item}/><Plus size={17}/>
          </button>)}
          {!candidates.length && <p className="section-hint">No hay más títulos que coincidan.</p>}
        </div>
      </div>}
    </> : <>
      <p className="section-hint">Se actualiza con el catálogo. {selected.length ? `Se mostrarán ${selected.length} títulos.` : 'Aún no hay títulos para mostrar.'}</p>
      {selected.length > 0 && <div className="section-sample">{selected.slice(0, 6).map(item =>
        <img key={item.id} src={artworkUrl(item.poster) || '/canal.jpg'} alt={item.title} title={item.title}/>
      )}</div>}
      {selected.length > 0 && !config.ids.length && <button type="button" className="section-link" onClick={() => update({ source: 'manual', ids: selected.map(item => item.id) })}>Editar esta selección</button>}
    </>}
  </div>
}

function HomeRows({ rows, items, onChange }) {
  const [open, setOpen] = useState(null)
  function patch(index, changes) {
    onChange(rows.map((row, i) => index === i ? { ...row, ...changes } : row))
  }
  function add() {
    setOpen(rows.length)
    onChange([...rows, { title: 'Nueva fila', subtitle: '', visible: true, more: '/series', source: 'series', ids: [] }])
  }

  return <div className="section-rows">
    {rows.map((row, i) => <div key={i} className="section-row-edit">
      <div className="section-line">
        <button type="button" className="section-row-name" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
          <ChevronDown size={17}/> {row.title || 'Sin título'}
        </button>
        <button type="button" className="section-link" onClick={() => patch(i, { visible: !row.visible })}>
          {row.visible ? <Eye size={16}/> : <EyeOff size={16}/>}{row.visible ? 'Visible' : 'Oculta'}
        </button>
        <OrderButtons index={i} list={rows} name={row.title} onChange={next => { setOpen(null); onChange(next) }}
          remove={() => { setOpen(null); onChange(rows.filter((_, n) => n !== i)) }}/>
      </div>
      {open === i && <div className="section-fields">
        <TextField label="Título de la fila" value={row.title} onChange={title => patch(i, { title })}/>
        <TextField label="Subtítulo" optional max={200} value={row.subtitle} onChange={subtitle => patch(i, { subtitle })}/>
        <label className="section-field">Destino de «Ver todo»
          <select value={row.more} onChange={e => patch(i, { more: e.target.value })}>
            {Object.entries(rowDestinations).map(([path, name]) => <option key={path} value={path}>{name}</option>)}
          </select>
        </label>
        <Picker config={row} items={items} sources={rowSources} limit={6} update={changes => patch(i, changes)}/>
      </div>}
    </div>)}
    <button type="button" disabled={rows.length >= 12} onClick={add} className="secondary-button"><Plus size={17}/> Añadir fila</button>
  </div>
}

function Panel({ icon: Icon, title, children }) {
  return <section className="section-box">
    <h2><Icon size={18}/>{title}</h2>
    <div className="section-fields">{children}</div>
  </section>
}

function PageForm({ page, site, items }) {
  const navigate = useNavigate()
  const config = site.sections[page]
  const [draft, setDraft] = useState(config)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [discard, setDiscard] = useState(null)
  const home = page === 'home'
  const changed = JSON.stringify(config) !== JSON.stringify(draft)
  const { name, path } = pages[page]

  useEffect(() => {
    if (!changed) return
    function warn(event) { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  function change(patch) {
    setDraft(previous => ({ ...previous, ...patch }))
    setError('')
    setMessage('')
  }

  function guardNavigation(event) {
    if ((!changed && !busy) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (!busy) setDiscard(event.currentTarget.pathname + event.currentTarget.search)
  }

  async function submit(event) {
    event.preventDefault()
    if (!changed || busy) return
    const problem = sectionProblem(page, draft)
    if (problem) { setError(problem); return }
    setBusy(true)
    try {
      await site.publish(page, draft)
      setMessage(`Cambios publicados en ${name}.`)
    } catch (err) {
      setError(err.message || 'No se pudo guardar el apartado.')
    } finally { setBusy(false) }
  }

  return <form className="section-form" onSubmit={submit} onKeyDown={e => {
    if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) e.preventDefault()
  }}>
    <AdminTabs onNavigate={guardNavigation}/>
    <div className="admin-heading">
      <div className="page-intro mb-0">
        <span className="eyebrow text-brand"><ShieldCheck size={16}/> ADMINISTRACIÓN</span>
        <h1>Editar {name}</h1>
        <p>{home ? 'Personaliza la portada, las filas de títulos y el bloque de ayuda.' : 'Personaliza el encabezado y elige qué títulos aparecen en este apartado.'}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <AddTitleLink mode={page} onClick={guardNavigation}/>
        <Link to={path} target="_blank" rel="noreferrer" className="secondary-button"><Eye size={17}/> Ver página</Link>
      </div>
    </div>

    <fieldset disabled={busy}>
      <Panel icon={Type} title={home ? 'Menú y portada' : 'Menú y encabezado'}>
        <div className="section-columns">
          <TextField label="Nombre en el menú" max={20} value={draft.label} onChange={label => change({ label })}/>
          <TextField label={home ? 'Etiqueta de portada' : 'Etiqueta sobre el título'} optional max={50} value={draft.tag} onChange={tag => change({ tag })}/>
        </div>
        {!home && <>
          <TextField label="Título de la página" value={draft.title} onChange={title => change({ title })}/>
          <TextField label="Descripción" optional multiline max={350} value={draft.description} onChange={description => change({ description })}/>
        </>}
      </Panel>
      <Panel icon={home ? Image : ListOrdered} title={home ? 'Carrusel de portada' : 'Contenido y orden'}>
        {home && draft.source === 'popular' && <p className="section-hint">La portada automática muestra los seis títulos con más visitas. Si faltan visitas, se completa con destacadas y títulos recientes. Si los seis son del mismo tipo, se añade el primero del otro tipo disponible.</p>}
        <Picker config={draft} recent={page === 'new'} items={eligibleItems(items, page)} limit={home ? 20 : 500}
          sources={home ? { popular: 'Automática · Más vistos (mínimo 6)', featured: 'Automática · Destacadas con fondo' } : page === 'new' ? { catalog: 'Automática · Series y películas más recientes' } : { catalog: 'Automática · Orden del catálogo' }} update={change}/>
      </Panel>
      {home && <>
        <Panel icon={Layers} title="Filas de Inicio">
          <p className="section-hint">Abre una fila para editarla. Puedes mostrar hasta seis títulos por fila y cambiar el orden con las flechas.</p>
          <HomeRows rows={draft.rows} items={items} onChange={rows => change({ rows })}/>
        </Panel>
        <Panel icon={Type} title="Ayuda al pie de Inicio">
          <label className="admin-check"><input type="checkbox" checked={draft.help.visible}
            onChange={e => change({ help: { ...draft.help, visible: e.target.checked } })}/> Mostrar bloque de ayuda</label>
          {draft.help.visible && <>
            <TextField label="Título de ayuda" value={draft.help.title} onChange={title => change({ help: { ...draft.help, title } })}/>
            <TextField label="Descripción de ayuda" optional max={350} multiline value={draft.help.description} onChange={description => change({ help: { ...draft.help, description } })}/>
            <TextField label="Texto del botón" max={40} value={draft.help.button} onChange={button => change({ help: { ...draft.help, button } })}/>
          </>}
        </Panel>
      </>}
    </fieldset>
    <div className="section-save">
      <div aria-live="polite">{error ? <span role="alert" className="text-red-300">{error}</span> : message || (changed ? 'Cambios sin guardar' : name)}</div>
      <button type="button" className="section-link" disabled={busy} onClick={() => {
        if (window.confirm(`¿Restablecer los valores originales de ${name}? Para publicarlos, guarda los cambios.`)) change(defaults[page])
      }}><RotateCcw size={15}/> Restablecer</button>
      {changed && <button className="secondary-button" type="button" disabled={busy} onClick={() => setDiscard('undo')}>Cancelar</button>}
      <button className="primary-button" type="submit" disabled={!changed || busy}><Save size={17}/> {busy ? 'Guardando…' : 'Guardar cambios'}</button>
    </div>
    {discard && <DiscardDialog onContinue={() => setDiscard(null)} onDiscard={() => {
      setDiscard(null)
      if (discard === 'undo') change(config)
      else { change(config); navigate(discard) }
    }}/>}
  </form>
}

export default function SectionEditor({ items, site, catalogReady }) {
  const { slug } = useParams()
  const page = Object.keys(pages).find(key => pages[key].slug === slug)
  if (!page) return <Navigate to="/admin" replace/>
  return <div className="content-wrap page-content admin-page">
    {site.ready && catalogReady ? <PageForm key={page} page={page} site={site} items={items}/> : <>
      <AdminTabs/>
      <div className="empty-state">{site.error ? <>
        <p>No se pudieron cargar los apartados.</p>
        <button className="secondary-button" onClick={site.retry}>Reintentar</button>
      </> : <p>Cargando el apartado…</p>}</div>
    </>}
  </div>
}
