import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, CircleHelp, Clapperboard, ExternalLink, Film, Flag, House, ListFilter, LogIn, LogOut, Menu, Pencil, Play, Search, ShieldCheck, Sparkles, Tv, UserRound, X, Youtube } from 'lucide-react'
import initialCatalog from './data/catalog.json'
import { supabase } from './supabase'
import { saveProfile, signUpWithPhoto, useProfilePhoto } from './profilePhoto'
import ProfilePhoto, { UserAvatar } from './components/ProfilePhoto'
import PosterCard from './components/PosterCard'
import AdSlot, { NativeAd } from './components/AdSlot'
import { AddTitleLink, AdminCatalog, AdminEditor, AdminGate } from './components/Admin'
import { eligibleItems, selection, byPopularity, newestFirst } from './siteSections'
import { recordActivity, useCatalogActivity } from './catalogActivity'
import { useSiteSections } from './useSiteSections'
import SectionEditor from './components/SectionEditor'
import SeasonCards from './components/SeasonCards'
import { downloadSections } from './seasonEntries'
import { catalogSources } from './catalogSources'
import { sourceType, technicalRows } from './technicalInfo'
import ArtworkCredits from './components/ArtworkCredits'
import MarkdownContent from './components/MarkdownContent'
import { artworkUrl } from './artwork'

const legacy = 'https://luisfergz4858.wixsite.com/luisf-series'
const youtube = 'https://www.youtube.com/@LuisF-Series'
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const readList = () => { try { const value = JSON.parse(localStorage.getItem('luisf-reborn-list') || '[]'); return Array.isArray(value) ? value : [] } catch { return [] } }
const initialAuthType = new URLSearchParams(window.location.hash.slice(1)).get('type')

function Logo() {
  return <Link to="/" className="logo" aria-label="LuisFSeries Plus, inicio"><img src="/canal.jpg" alt="" /><span>LuisF<span className="text-brand">Series</span><small>PLUS</small></span></Link>
}

function Header({ sections, session, isAdmin, signOut, photo }) {
  const navigation = [['/', sections.home.label, House], ['/series', sections.series.label, Tv], ['/peliculas', sections.movies.label, Film], ['/novedades', sections.new.label, Sparkles], ['/mi-lista', 'Mi lista', Bookmark]]
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => { setOpen(false) }, [location.pathname])
  function submit(event) { event.preventDefault(); if (search.trim()) navigate(`/buscar?q=${encodeURIComponent(search.trim())}`); setOpen(false) }

  return <header className="header"><div className="header-inner"><Logo />
    <nav className="desktop-nav" aria-label="Navegación principal">{navigation.map(([path, name]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{name}</NavLink>)}{isAdmin && <NavLink to="/admin" className={({ isActive }) => isActive ? 'nav-link active admin-nav-link' : 'nav-link admin-nav-link'}><ShieldCheck size={16}/> Administrar</NavLink>}</nav>
    <form className="header-search" onSubmit={submit}><Search size={17} /><input aria-label="Buscar series y películas" placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} /></form>
    {session ? <><Link className="account-button" to="/perfil" aria-label="Mi cuenta"><UserAvatar small src={photo.src}/><span className="account-name hidden xl:inline">{session.user.user_metadata?.username || 'Mi cuenta'}</span></Link><button className="icon-button header-signout" onClick={signOut} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18}/></button></> : <Link className="account-button" to="/login" aria-label="Iniciar sesión"><UserRound size={18} /><span className="hidden xl:inline">Iniciar sesión</span></Link>}
    <button className="mobile-menu" aria-expanded={open} aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button></div>
    {open && <nav className="mobile-nav" aria-label="Navegación móvil"><form onSubmit={submit} className="mobile-search"><Search size={18} /><input placeholder="Buscar en el catálogo" aria-label="Buscar en el catálogo" value={search} onChange={e => setSearch(e.target.value)} /></form>{navigation.map(([path, name, Icon]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => isActive ? 'active' : ''}><Icon size={19} />{name}</NavLink>)}{isAdmin && <NavLink to="/admin"><ShieldCheck size={19}/> Administrar catálogo</NavLink>}<Link to="/ayuda"><CircleHelp size={19} /> Ayuda</Link>{session && <button className="flex items-center gap-3 px-3 py-2" onClick={signOut}><LogOut size={19}/> Cerrar sesión</button>}</nav>}
  </header>
}

function Footer({ sections }) {
  return <footer className="footer"><div className="footer-inner"><div><Logo /><p className="mt-4 text-slate-400 max-w-sm">Todas tus series favoritas, clásicos inolvidables y grandes aventuras en un mismo lugar.</p></div><div className="footer-links"><Link to="/series">{sections.series.label}</Link><Link to="/peliculas">{sections.movies.label}</Link><Link to="/ayuda">Ayuda y reportes</Link><a href={`${legacy}/blog`} target="_blank" rel="noreferrer">Blog original <ExternalLink size={13} /></a></div><div><a className="social-link" href={youtube} target="_blank" rel="noreferrer"><Youtube size={21} /> LuisF-Series</a><p className="mt-3 text-xs text-slate-500">© {new Date().getFullYear()} LuisFSeries Plus</p></div></div></footer>
}

function Hero({ slides, tag, saved, toggle }) {
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const item = slides[current % Math.max(slides.length, 1)]
  useEffect(() => { if (slides.length < 2 || paused) return; const timer = setInterval(() => setCurrent(index => (index + 1) % slides.length), 9000); return () => clearInterval(timer) }, [slides.length, paused])
  if (!item) return <div className="empty-state">El catálogo estará disponible próximamente.</div>
  const path = `/${item.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`
  return <section className="hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false) }}>
    <img className="hero-art" src={artworkUrl(item.backdrop || item.poster)} alt="" fetchPriority="high"/><div className="hero-overlay" />
    <div className="hero-content"><div className="eyebrow"><span className="live-dot" /> {tag && `${tag.toUpperCase()} · `}{item.genre.toUpperCase()}</div><h1>{item.title}</h1><p className="hero-tagline">{item.tagline}</p>{item.summary ? <p className="hero-description">{item.summary}</p> : <MarkdownContent className="hero-description" text={item.description}/>} <div className="flex flex-wrap items-center gap-3 mt-7"><Link className="primary-button" to={path}><Play size={19} fill="currentColor" /> {item.type === 'pelicula' ? 'Ver película' : 'Ver serie'}</Link><button className="secondary-button" onClick={() => toggle(item.id)}>{saved.includes(item.id) ? <Check size={19} /> : <Bookmark size={19} />}{saved.includes(item.id) ? 'En mi lista' : 'Mi lista'}</button></div></div>
    {slides.length > 1 && <div className="hero-controls"><span className="hero-count">{current % slides.length + 1} / {slides.length}</span><button onClick={() => setCurrent((current + slides.length - 1) % slides.length)} aria-label="Anterior"><ChevronLeft size={20} /></button><div className="hero-dots">{slides.map((slide, index) => <button key={slide.id} aria-label={`Mostrar ${slide.title}`} aria-pressed={current % slides.length === index} className={current % slides.length === index ? 'selected' : ''} onClick={() => setCurrent(index)} />)}</div><button onClick={() => setCurrent((current + 1) % slides.length)} aria-label="Siguiente"><ChevronRight size={20} /></button></div>}
  </section>
}

function Row({ title, subtitle, source, items, saved, toggle, more = '/series' }) {
  if (!items.length && !['views', 'downloads', 'recentMovies'].includes(source)) return null
  return <section className="content-section">
    <div className="section-heading">
      <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      {items.length > 0 && <Link to={more} className="see-all">Ver todo <ArrowRight size={16} /></Link>}
    </div>
    {items.length ? <div className="poster-grid">
      {items.slice(0, 6).map(item => <PosterCard key={item.id} item={item} saved={saved.includes(item.id)} onToggle={toggle} />)}
    </div> : <p className="row-empty">{source === 'recentMovies' ? 'Aquí aparecerán las próximas películas que se agreguen.' : 'El ranking aparecerá cuando haya actividad.'}</p>}
  </section>
}

function Home({ items, saved, toggle, sections }) {
  const { home } = sections
  const rows = home.rows.filter(row => row.visible)
  const renderRow = (row, index) => <Row key={index} {...row} items={selection(items, row)} saved={saved} toggle={toggle} />
  const { help } = home
  return <><Hero slides={selection(items, home)} tag={home.source === 'popular' && home.tag === 'Destacada' ? 'En portada' : home.tag} saved={saved} toggle={toggle} /><div className="content-wrap home-content">
    <AdSlot />
    {rows.slice(0, 3).map(renderRow)}
    <NativeAd />
    {rows.slice(3).map(renderRow)}
    {help.visible && <div className="help-strip"><div className="help-icon"><CircleHelp size={25} /></div><div><h3>{help.title}</h3><p>{help.description}</p></div><Link to="/ayuda" className="secondary-button">{help.button} <ArrowRight size={17} /></Link></div>}
  </div></>
}

function CatalogPage({ items, saved, toggle, mode, isAdmin, sections }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') || ''
  const genre = params.get('genre') || 'Todos'
  const page = sections[mode]
  const recent = mode === 'new' && page.source !== 'manual'
  const sort = params.get('sort') || (recent ? 'recent' : 'catalog')
  const ranked = sort === 'views' || sort === 'downloads'
  const tag = page?.tag ?? 'LUISFSERIES PLUS'
  const available = ranked && mode === 'new' ? items : page ? selection(eligibleItems(items, mode), page)
    : mode === 'list' ? items.filter(item => saved.includes(item.id)) : items
  const genres = ['Todos', ...new Set(available.map(item => item.genre))]
  const visible = available.filter(item =>
    (!ranked || item[sort] > 0) && (genre === 'Todos' || item.genre === genre)
    && normalize(`${item.title} ${item.genre} ${item.description}`).includes(normalize(query)))
  if (ranked) visible.sort(byPopularity(sort))
  else if (sort === 'recent') visible.sort(newestFirst)
  else if (sort === 'az') visible.sort((a, b) => a.title.localeCompare(b.title, 'es'))
  else if (sort === 'za') visible.sort((a, b) => b.title.localeCompare(a.title, 'es'))
  else if (page?.source !== 'manual') visible.sort((a, b) => a.position - b.position)
  function update(key, value) { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }) }
  const title = ranked && mode === 'new' ? (sort === 'views' ? 'Lo más visto' : 'Lo más descargado') : page?.title ?? { list: 'Mi lista', search: 'Buscar' }[mode]
  const desc = ranked && mode === 'new' ? (sort === 'views' ? 'Según las visitas a las fichas.' : 'Según los clics en los enlaces de descarga.') : page?.description ?? { list: 'Guarda tus títulos favoritos y vuelve a ellos en cualquier momento.', search: 'Encuentra lo que quieres ver.' }[mode]
  const posters = visible.map(item => <PosterCard key={item.id} item={item} saved={saved.includes(item.id)} onToggle={toggle} />)
  if (['series', 'movies', 'new'].includes(mode) && posters.length >= 18) {
    posters.splice(12, 0, <NativeAd key="catalog-native" />)
  }
  return <div className="content-wrap page-content"><div className="page-intro">{tag && <span className="eyebrow"><span className="live-dot" /> {tag.toUpperCase()}</span>}<h1>{title}</h1>{desc && <p>{desc}</p>}{isAdmin && <AddTitleLink mode={mode} className="mt-4"/>}</div>{visible.length > 0 && <AdSlot zone="catalog" key={mode} />}<div className="catalog-toolbar"><div className="catalog-search"><Search size={19} /><input aria-label="Buscar título" placeholder="Buscar por título..." value={query} onChange={e => update('q', e.target.value)} />{query && <button aria-label="Limpiar búsqueda" onClick={() => update('q', '')}><X size={17} /></button>}</div><div className="sort-control"><ListFilter size={18} /><select value={sort} onChange={e => update('sort', e.target.value)} aria-label="Ordenar catálogo"><option value="catalog">{page?.source === 'manual' ? 'Orden seleccionado' : 'Orden del catálogo'}</option><option value="recent">Más recientes</option><option value="views">Más vistos</option><option value="downloads">Más descargados</option><option value="az">A-Z</option><option value="za">Z-A</option></select></div></div><div className="filter-row">{genres.map(g => <button key={g} className={`filter-chip ${genre === g ? 'active' : ''}`} onClick={() => update('genre', g)}>{g}</button>)}</div><p className="result-count">{visible.length} {visible.length === 1 ? 'título' : 'títulos'}</p>{visible.length ? <div className="poster-grid">
    {posters}
  </div> : <div className="empty-state"><Clapperboard size={42} /><h2>{mode === 'list' ? 'Tu lista está vacía' : 'No hay títulos disponibles'}</h2><p>{ranked ? 'Todavía no hay actividad que coincida con los filtros.' : mode === 'movies' ? 'Visita la sección de películas del sitio original.' : 'Prueba con otra búsqueda o explora el catálogo de series.'}</p>{!ranked && mode === 'movies' ? <a href={`${legacy}/películas`} target="_blank" rel="noreferrer" className="primary-button">Mis películas <ExternalLink size={16} /></a> : <Link to="/series" className="primary-button">Explorar series</Link>}</div>}</div>
}

function TechnicalInfo({ type, sources, seasonTitle }) {
  const groups = sources.map(source => ({
    source, rows: technicalRows(source, type), extra: source.technical_text?.trim(),
  })).filter(group => group.rows.length || group.extra)
  if (!groups.length) return null
  const multipleMovies = sources.filter(source => source.kind === 'pelicula').length > 1
  return <section className="detail-panel technical-info">
    <h3 className="mb-3 text-lg font-bold">Información técnica</h3>
    {groups.map(({ source, rows, extra }, index) => {
      const movie = sourceType(type, source) === 'pelicula'
      const title = movie ? multipleMovies && source.seasons[0]?.label : source.label
      const heading = movie ? 'Película' : title === 'Especiales' ? title : seasonTitle
      const suffix = title && title !== 'Ficha original' && title !== heading ? ` · ${title}` : ''
      return <div key={index}>
        {type === 'serie' && (groups.length > 1 || source.kind === 'pelicula') && <h4 className="mb-2 font-semibold text-slate-200">{heading}{suffix}</h4>}
        {rows.length > 0 && <dl className="technical-grid">{rows.map(({ label, value }) => <div key={label}>
          <dt>{label}</dt><dd>{value.trim()}</dd>
        </div>)}</dl>}
        {extra && <p className="mt-5 text-slate-300 whitespace-pre-line">{extra}</p>}
      </div>
    })}
  </section>
}

function Detail({ items, saved, toggle, isAdmin, catalogReady }) {
  const { id } = useParams()
  const item = items.find(entry => entry.id === id)
  const itemId = item?.id
  useEffect(() => {
    if (catalogReady && itemId) recordActivity(itemId, 'views')
  }, [catalogReady, itemId])
  if (!item && !catalogReady) return <div className="empty-state">Cargando contenido...</div>
  if (!item) return <div className="content-wrap page-content empty-state"><h1>Título no encontrado</h1><Link to="/series" className="primary-button">Volver al catálogo</Link></div>
  const sources = catalogSources(item)
  const { sections: cards, seasonTitle, movieTitle } = downloadSections(item.type, sources)
  const seriesHeading = movieTitle
    ? cards.length > 1 ? `${seasonTitle} y ${movieTitle.toLowerCase()}` : movieTitle
    : `${seasonTitle} y datos de la serie`
  const hasContent = cards.length || sources.some(source => source.technical_text?.trim() || technicalRows(source, item.type).length)
  const noteContent = item.note?.trim() ? <>
    <h3 className="mb-3 text-lg font-bold">Nota</h3>
    <p className="text-slate-300 whitespace-pre-line">{item.note}</p>
  </> : null
  return <div className="detail-page">
    <div className="detail-backdrop"><img src={artworkUrl(item.backdrop || item.poster)} alt="" decoding="async"/></div>
    <div className="content-wrap detail-content">
      <Link to={item.type === 'pelicula' ? '/peliculas' : '/series'} className="back-link"><ArrowLeft size={18}/> Volver al catálogo</Link>
      <div className="detail-header"><img className="detail-poster" src={artworkUrl(item.poster)} alt={`Carátula de ${item.title}`} fetchPriority="high"/><div>
        <span className="eyebrow"><span className="live-dot"/> {item.genre.toUpperCase()}</span><h1>{item.title}</h1>
        {item.tagline && <p className="text-brand font-semibold mb-3">{item.tagline}</p>}
        <MarkdownContent className="detail-synopsis" text={item.description}/>
        <div className="flex flex-wrap gap-3 mt-6">
          <button className="secondary-button" onClick={()=>toggle(item.id)}>{saved.includes(item.id) ? <Check size={18}/> : <Bookmark size={18}/>} {saved.includes(item.id) ? 'En mi lista' : 'Añadir a mi lista'}</button>
          <Link className="secondary-button" to={`/ayuda?serie=${encodeURIComponent(item.id)}`}><Flag size={17}/> Reportar</Link>
          {isAdmin && <Link className="secondary-button" to={`/admin/editar/${item.id}`}><Pencil size={17}/> Editar ficha</Link>}
        </div></div></div>
      <div className="detail-main"><div><h2>{item.type === 'pelicula' ? 'Datos de la película' : seriesHeading}</h2>
        {!hasContent && <p className="detail-panel text-slate-400">{item.type === 'pelicula' ? 'Aún no se han añadido datos.' : 'Aún no se han añadido temporadas.'}</p>}
        {cards.map((section, index) => <section key={index} className="detail-panel season-panel">
          <div className="section-heading"><h3>{section.title || seasonTitle}</h3></div>
          <SeasonCards source={section} itemId={item.id} seriesPoster={item.poster}/>
        </section>)}
        {noteContent && <section className="detail-panel">{noteContent}</section>}
        <TechnicalInfo type={item.type} sources={sources} seasonTitle={seasonTitle}/>
        <ArtworkCredits item={item}/>
      </div><div><AdSlot zone="detail"/><div className="detail-panel mt-4"><h3 className="font-bold mb-2">Reproductor recomendado</h3><p className="text-sm text-slate-400">Reproduce tus series con VLC.</p><a href="https://www.videolan.org/vlc/" target="_blank" rel="noreferrer" className="see-all mt-4">Visitar VLC <ExternalLink size={16}/></a></div></div></div>
    </div></div>
}

function Profile({ session, isAdmin, signOut, photo }) {
  const [username, setUsername] = useState(session.user.user_metadata?.username || '')
  const [avatar, setAvatar] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault(); setFeedback(''); setBusy(true)
    try {
      await saveProfile(session.user, username.trim(), avatar?.trim() ?? null)
      setAvatar(null)
      setFeedback('Perfil actualizado correctamente.')
    } catch (error) { setFeedback(error.message || 'No se pudo actualizar el perfil.') } finally { setBusy(false) }
  }
  return <div className="account-page"><div className="form-panel"><div className="flex items-center gap-4"><div className="min-w-0"><h1>{session.user.user_metadata?.username || 'Tu cuenta'}</h1><p className="text-slate-400 break-all text-sm">{session.user.email}</p>{isAdmin && <p className="eyebrow text-brand mt-2"><ShieldCheck size={16}/> Administrador</p>}</div></div>
    <form onSubmit={save} className="space-y-4 mt-6">
      <label>Nombre de usuario<input maxLength={32} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Tu nombre de usuario" autoComplete="nickname"/></label>
      <ProfilePhoto value={avatar ?? photo.src} onChange={setAvatar} processing={processing} onProcessing={setProcessing} disabled={busy || photo.loading}/>
      {photo.loading && <p role="status" className="text-sm text-slate-400">Cargando foto de perfil…</p>}
      {photo.error && avatar === null && <p role="alert" className="notice">{photo.error}</p>}
      <button type="submit" className="primary-button w-full" disabled={busy || processing || photo.loading}>{busy ? 'Guardando...' : 'Guardar perfil'}</button>
      {feedback && <p role="status" className="notice">{feedback}</p>}
    </form>
    <div className="flex flex-col gap-3 mt-5">{isAdmin && <Link to="/admin" className="primary-button"><ShieldCheck size={18}/> Administrar catálogo</Link>}<Link to="/mi-lista" className="secondary-button">Ver mi lista</Link><Link to="/update-password" className="secondary-button">Establecer o cambiar contraseña</Link><button className="secondary-button" onClick={signOut}><LogOut size={17}/> Cerrar sesión</button></div></div></div>
}

function Account({ session, isAdmin, authReady, signOut, photo }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [avatar, setAvatar] = useState('')
  const [processing, setProcessing] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const mode = ({'/signup':'signup','/forgot-password':'reset','/update-password':'update'})[location.pathname] || 'login'
  useEffect(() => { setMessage(''); setPassword(''); setAvatar('') }, [location.pathname])
  async function submit(event) {
    event.preventDefault(); if (!supabase) return
    setBusy(true); setMessage('')
    try {
      let response
      if (mode === 'signup') {
        response = await signUpWithPhoto(email, password, username.trim(), avatar.trim())
      }
      else if (mode === 'reset') response = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/update-password` })
      else if (mode === 'update') response = await supabase.auth.updateUser({ password })
      else response = await supabase.auth.signInWithPassword({ email, password })
      if (response.error) throw response.error
      if (mode === 'signup' && !response.data.session) {
        setMessage('Revisa tu correo electrónico para confirmar tu cuenta.' + (response.photoPending ? ' Inicia sesión en este navegador durante las próximas 24 horas para guardar la foto.' : ''))
      }
      else if (mode === 'reset') setMessage('Si la cuenta existe, recibirás un enlace de recuperación.')
      else navigate(location.state?.from?.startsWith('/admin') ? location.state.from : '/perfil', { replace: true })
    } catch (error) { setMessage(error.message || 'No se pudo completar la solicitud. Intenta de nuevo.') } finally { setBusy(false) }
  }
  if (!authReady) return <div className="empty-state">Cargando tu cuenta...</div>
  if (mode === 'update' && !session) return <div className="account-page"><div className="form-panel"><h1>Establecer contraseña</h1><p className="text-slate-400 mb-4">Inicia sesión o solicita un enlace de recuperación para continuar.</p><Link className="primary-button" to="/forgot-password">Recuperar contraseña</Link></div></div>
  if (session && mode !== 'update') return <Profile key={session.user.id} session={session} photo={photo} isAdmin={isAdmin} signOut={signOut}/>
  return <div className="account-page"><div className="form-panel"><LogIn className="text-brand" size={37} /><h1>{{ login: 'Inicia sesión', signup: 'Crea tu cuenta', reset: 'Recupera tu contraseña', update: 'Nueva contraseña' }[mode]}</h1><p className="text-slate-400 mb-5">Accede a tu cuenta de LuisFSeries Plus desde tus dispositivos.</p>{!supabase ? <div className="notice">Las cuentas estarán disponibles al conectar Supabase. Puedes explorar el catálogo y guardar favoritos en este dispositivo.</div> : <form onSubmit={submit} className="space-y-4">{mode === 'signup' && <><label>Nombre de usuario<input maxLength={32} autoComplete="nickname" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Tu nombre de usuario"/></label>
    <ProfilePhoto value={avatar} onChange={setAvatar} processing={processing} onProcessing={setProcessing} disabled={busy || processing}/>
  </>}{mode !== 'update' && <label>Correo electrónico<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>}{mode !== 'reset' && <label>Contraseña<input type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}<button type="submit" className="primary-button w-full justify-center" disabled={busy}>{busy ? 'Procesando...' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Registrarme' : mode === 'update' ? 'Guardar contraseña' : 'Enviar enlace'}</button>{message && <p role="status" className="notice">{message}</p>}</form>}<div className="mt-5 flex flex-wrap justify-between gap-3 text-sm"><Link className="text-brand" to={mode === 'login' ? '/signup' : '/login'} state={location.state}>{mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}</Link>{mode === 'login' && <Link to="/forgot-password" className="text-slate-400" state={location.state}>Olvidé mi contraseña</Link>}</div></div></div>
}

function Help({ items, session }) {
  const [params] = useSearchParams()
  const [title, setTitle] = useState(params.get('serie') || '')
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault(); if (!supabase || !session) return
    setBusy(true); setFeedback('')
    try {
      const { error } = await supabase.from('reports').insert({ user_id: session.user.id, catalog_id: title || null, message: message.trim() })
      if (error) throw error
      setFeedback('Gracias. Tu reporte ha sido enviado.'); setMessage('')
    } catch { setFeedback('No se pudo enviar el reporte. Intenta nuevamente.') } finally { setBusy(false) }
  }
  return <div className="content-wrap page-content"><div className="page-intro"><h1>Ayuda y reportes</h1><p>Información y asistencia del catálogo LuisFSeries Plus.</p></div><div className="help-grid"><section className="detail-panel"><CircleHelp className="text-brand mb-3" size={31} /><h2>Reproductor y tutorial</h2><p className="text-slate-400 mt-2 mb-4">En el sitio original se recomienda utilizar VLC para reproducir las series. El canal LuisF-Series ofrece tutoriales y novedades.</p><div className="flex flex-wrap gap-3"><a className="secondary-button" href="https://www.videolan.org/vlc/" target="_blank" rel="noreferrer">VLC <ExternalLink size={15} /></a><a className="secondary-button" href={youtube} target="_blank" rel="noreferrer"><Youtube size={17} /> Tutoriales</a></div></section><section className="detail-panel"><Flag className="text-brand mb-3" size={30} /><h2>Reportar un enlace erróneo</h2><p className="text-slate-400 mt-2 mb-4">Indica la serie y describe el problema para que pueda revisarse.</p>{!supabase ? <p className="notice">El formulario de reportes se habilitará cuando se conecte Supabase.</p> : !session ? <Link className="primary-button" to="/login">Iniciar sesión para reportar</Link> : <form onSubmit={submit} className="space-y-4"><label>Serie<select value={title} onChange={e => setTitle(e.target.value)}><option value="">Selecciona una serie</option>{items.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label><label>Descripción<textarea required minLength={5} maxLength={2000} rows={5} value={message} onChange={e => setMessage(e.target.value)} /></label><button className="primary-button" disabled={busy}>{busy ? 'Enviando...' : 'Enviar reporte'}</button>{feedback && <p role="status" className="notice">{feedback}</p>}</form>}</section></div></div>
}

export default function App() {
  const [catalog, setItems] = useState(initialCatalog)
  const site = useSiteSections()
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [catalogReady, setCatalogReady] = useState(!supabase)
  const [adminAccess, setAdminAccess] = useState(null)
  const authRedirected = useRef(false)
  const [localSaved, setLocalSaved] = useState(readList)
  const [cloudSaved, setCloudSaved] = useState([])
  const [notice, setNotice] = useState('')
  const pending = useRef(new Set())
  const location = useLocation()
  const items = useCatalogActivity(catalog, location.pathname)
  const navigate = useNavigate()
  const saved = session ? cloudSaved : localSaved
  const roleReady = !session || adminAccess?.userId === session.user.id
  const isAdmin = Boolean(session && roleReady && adminAccess?.allowed)

  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => { localStorage.setItem('luisf-reborn-list', JSON.stringify(localSaved)) }, [localSaved])
  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.from('catalog').select('*').order('position').order('id').then(({ data, error }) => { if (!active) return; if (!error && data) setItems(data); else if (error) setNotice('El catálogo remoto no está disponible. Se muestra la colección local.'); setCatalogReady(true) })
    supabase.auth.getSession().then(({ data }) => { if (active) { setSession(data.session); setAuthReady(true) } })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => { setSession(nextSession); setAuthReady(true) })
    return () => { active = false; subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    if (!session || !supabase) { setAdminAccess(null); return }
    let active = true
    const userId = session.user.id
    supabase.from('catalog_admins').select('user_id').eq('user_id',userId).maybeSingle().then(({ data, error }) => {
      if (active) setAdminAccess({ userId, allowed: !error && Boolean(data) })
    })
    return () => { active = false }
  }, [session?.user.id])
  useEffect(() => {
    if (!session || authRedirected.current || !['invite','recovery'].includes(initialAuthType)) return
    authRedirected.current = true
    if (location.pathname !== '/update-password') navigate('/update-password', { replace:true })
  }, [session, location.pathname, navigate])
  useEffect(() => {
    if (!session || !supabase) { setCloudSaved([]); return }
    let active = true
    const id = session.user.id
    supabase.from('favorites').select('catalog_id').eq('user_id', id).then(({ data, error }) => { if (active) { if (error) setNotice('No se pudo cargar tu lista.'); else setCloudSaved(data.map(row => row.catalog_id)) } })
    return () => { active = false }
  }, [session?.user.id])
  useEffect(() => { if (!notice) return; const timeout = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(timeout) }, [notice])

  async function toggle(id) {
    if (!session || !supabase) { setLocalSaved(list => list.includes(id) ? list.filter(value => value !== id) : [...list, id]); return }
    if (pending.current.has(id)) return
    pending.current.add(id)
    const userId = session.user.id
    const wasSaved = cloudSaved.includes(id)
    try {
      const { error } = wasSaved ? await supabase.from('favorites').delete().eq('user_id', userId).eq('catalog_id', id) : await supabase.from('favorites').upsert({ user_id: userId, catalog_id: id }, { onConflict: 'user_id,catalog_id', ignoreDuplicates: true })
      if (error) throw error
      setCloudSaved(list => wasSaved ? list.filter(value => value !== id) : [...new Set([...list, id])])
    } catch { setNotice('No se pudo guardar el cambio. Intenta nuevamente.') } finally { pending.current.delete(id) }
  }
  async function signOut() { const { error } = await supabase.auth.signOut(); if (error) setNotice('No se pudo cerrar sesión.'); else navigate('/') }
  async function onSaved(item, created = false) {
    const activity = created ? await recordActivity(item.id, 'addedAt') : null
    if (created) item = { ...item, addedAt: activity?.addedAt || Date.now() }
    setItems(previous => [...previous.filter(entry => entry.id !== item.id),item].sort((a,b)=>a.position-b.position || a.id.localeCompare(b.id)))
    setNotice(created && !activity ? 'Ficha guardada. No se pudo registrar la fecha de alta. Se usará el orden del catálogo.' : 'Contenido guardado correctamente.')
  }
  const props = { sections: site.sections, items, saved, toggle, isAdmin, catalogReady }
  const photo = useProfilePhoto(session?.user)
  const gate = { session, authReady, roleReady, isAdmin }
  return <div className="site"><Header sections={site.sections} photo={photo} session={session} isAdmin={isAdmin} signOut={signOut} /><main><Routes><Route path="/" element={<Home {...props} />} /><Route path="/series" element={<CatalogPage {...props} mode="series" />} /><Route path="/peliculas" element={<CatalogPage {...props} mode="movies" />} /><Route path="/novedades" element={<CatalogPage {...props} mode="new" />} /><Route path="/mi-lista" element={<CatalogPage {...props} mode="list" />} /><Route path="/buscar" element={<CatalogPage {...props} mode="search" />} /><Route path="/series/:id" element={<Detail {...props} />} /><Route path="/peliculas/:id" element={<Detail {...props} />} />{['/login', '/signup', '/forgot-password', '/update-password', '/perfil'].map(path => <Route key={path} path={path} element={<Account photo={photo} session={session} isAdmin={isAdmin} authReady={authReady} signOut={signOut} />} />)}<Route path="/admin" element={<AdminGate {...gate}><AdminCatalog items={items} catalogReady={catalogReady}/></AdminGate>}/>
    <Route path="/admin/apartados/:slug" element={<AdminGate {...gate}><SectionEditor items={items} catalogReady={catalogReady} site={site}/></AdminGate>}/>
    <Route path="/admin/nueva" element={<AdminGate {...gate}><AdminEditor items={items} catalogReady={catalogReady} session={session} onSaved={onSaved}/></AdminGate>}/><Route path="/admin/editar/:id" element={<AdminGate {...gate}><AdminEditor items={items} catalogReady={catalogReady} session={session} onSaved={onSaved}/></AdminGate>}/><Route path="/ayuda" element={<Help items={items} session={session} />} /><Route path="*" element={<div className="page-content empty-state"><h1>Página no encontrada</h1><Link className="primary-button" to="/">Volver al inicio</Link></div>} /></Routes></main><Footer sections={site.sections} />{notice && <div role="status" className="toast">{notice}<button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={18} /></button></div>}</div>
}
