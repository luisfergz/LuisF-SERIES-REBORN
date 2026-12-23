import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, CircleHelp, Clapperboard, ExternalLink, Film, Flag, House, ListFilter, LogIn, LogOut, Menu, Pencil, Play, Plus, Search, ShieldCheck, Sparkles, Tv, UserRound, X, Youtube } from 'lucide-react'
import initialCatalog from './data/catalog.json'
import { supabase } from './supabase'
import PosterCard from './components/PosterCard'
import AdSlot from './components/AdSlot'
import { AdminCatalog, AdminEditor, AdminGate, externalUrl } from './components/Admin'
import SeasonCards from './components/SeasonCards'
import ArtworkCredits from './components/ArtworkCredits'
import MarkdownContent from './components/MarkdownContent'
import { artworkUrl } from './artwork'

const legacy = 'https://luisfergz4858.wixsite.com/luisf-series'
const youtube = 'https://www.youtube.com/@LuisF-Series'
const navigation = [['/', 'Inicio', House], ['/series', 'Series', Tv], ['/peliculas', 'Películas', Film], ['/novedades', 'Novedades', Sparkles], ['/mi-lista', 'Mi lista', Bookmark]]
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const readList = () => { try { const value = JSON.parse(localStorage.getItem('luisf-reborn-list') || '[]'); return Array.isArray(value) ? value : [] } catch { return [] } }
const initialAuthType = new URLSearchParams(window.location.hash.slice(1)).get('type')

function Logo() {
  return <Link to="/" className="logo" aria-label="LuisFSeries Plus, inicio"><img src="/canal.jpg" alt="" /><span>LuisF<span className="text-brand">Series</span><small>PLUS</small></span></Link>
}

function avatarUrl(value) {
  const url = externalUrl(value)
  return url.startsWith('https://') ? url : ''
}

function UserAvatar({ url, small = false }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  const src = avatarUrl(url)
  if (src && !failed) return <img src={src} className={small ? 'account-avatar' : 'profile-avatar'} alt="Avatar de usuario" onError={() => setFailed(true)} />
  return small ? <UserRound size={18}/> : <span className="profile-avatar-fallback"><UserRound size={34}/></span>
}

function Header({ session, isAdmin, signOut }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => { setOpen(false) }, [location.pathname])
  function submit(event) { event.preventDefault(); if (search.trim()) navigate(`/buscar?q=${encodeURIComponent(search.trim())}`); setOpen(false) }

  return <header className="header"><div className="header-inner"><Logo />
    <nav className="desktop-nav" aria-label="Navegación principal">{navigation.map(([path, name]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{name}</NavLink>)}{isAdmin && <NavLink to="/admin" className={({ isActive }) => isActive ? 'nav-link active admin-nav-link' : 'nav-link admin-nav-link'}><ShieldCheck size={16}/> Administrar</NavLink>}</nav>
    <form className="header-search" onSubmit={submit}><Search size={17} /><input aria-label="Buscar series y películas" placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} /></form>
    {session ? <><Link className="account-button" to="/perfil" aria-label="Mi cuenta"><UserAvatar small url={session.user.user_metadata?.avatar_url}/><span className="account-name hidden xl:inline">{session.user.user_metadata?.username || 'Mi cuenta'}</span></Link><button className="icon-button header-signout" onClick={signOut} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18}/></button></> : <Link className="account-button" to="/login" aria-label="Iniciar sesión"><UserRound size={18} /><span className="hidden xl:inline">Iniciar sesión</span></Link>}
    <button className="mobile-menu" aria-expanded={open} aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button></div>
    {open && <nav className="mobile-nav" aria-label="Navegación móvil"><form onSubmit={submit} className="mobile-search"><Search size={18} /><input placeholder="Buscar en el catálogo" aria-label="Buscar en el catálogo" value={search} onChange={e => setSearch(e.target.value)} /></form>{navigation.map(([path, name, Icon]) => <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => isActive ? 'active' : ''}><Icon size={19} />{name}</NavLink>)}{isAdmin && <NavLink to="/admin"><ShieldCheck size={19}/> Administrar catálogo</NavLink>}<Link to="/ayuda"><CircleHelp size={19} /> Ayuda</Link>{session && <button className="flex items-center gap-3 px-3 py-2" onClick={signOut}><LogOut size={19}/> Cerrar sesión</button>}</nav>}
  </header>
}

function Footer() {
  return <footer className="footer"><div className="footer-inner"><div><Logo /><p className="mt-4 text-slate-400 max-w-sm">Todas tus series favoritas, clásicos inolvidables y grandes aventuras en un mismo lugar.</p></div><div className="footer-links"><Link to="/series">Series</Link><Link to="/peliculas">Películas</Link><Link to="/ayuda">Ayuda y reportes</Link><a href={`${legacy}/blog`} target="_blank" rel="noreferrer">Blog original <ExternalLink size={13} /></a></div><div><a className="social-link" href={youtube} target="_blank" rel="noreferrer"><Youtube size={21} /> LuisF-Series</a><p className="mt-3 text-xs text-slate-500">© {new Date().getFullYear()} LuisFSeries Plus</p></div></div></footer>
}

function Hero({ items, saved, toggle }) {
  const featured = items.filter(item => item.featured && item.backdrop)
  const slides = featured.length ? featured : items.slice(0, 3)
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const item = slides[current % Math.max(slides.length, 1)]
  useEffect(() => { if (slides.length < 2 || paused) return; const timer = setInterval(() => setCurrent(index => (index + 1) % slides.length), 9000); return () => clearInterval(timer) }, [slides.length, paused])
  if (!item) return <div className="empty-state">El catálogo estará disponible próximamente.</div>
  const path = `/${item.type === 'pelicula' ? 'peliculas' : 'series'}/${item.id}`
  return <section className="hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false) }}>
    <img className="hero-art" src={artworkUrl(item.backdrop || item.poster)} alt="" fetchPriority="high"/><div className="hero-overlay" />
    <div className="hero-content"><div className="eyebrow"><span className="live-dot" /> DESTACADA · {item.genre.toUpperCase()}</div><h1>{item.title}</h1><p className="hero-tagline">{item.tagline}</p>{item.summary ? <p className="hero-description">{item.summary}</p> : <MarkdownContent className="hero-description" text={item.description}/>} <div className="flex flex-wrap items-center gap-3 mt-7"><Link className="primary-button" to={path}><Play size={19} fill="currentColor" /> {item.type === 'pelicula' ? 'Ver película' : 'Ver serie'}</Link><button className="secondary-button" onClick={() => toggle(item.id)}>{saved.includes(item.id) ? <Check size={19} /> : <Bookmark size={19} />}{saved.includes(item.id) ? 'En mi lista' : 'Mi lista'}</button></div></div>
    {slides.length > 1 && <div className="hero-controls"><button onClick={() => setCurrent((current + slides.length - 1) % slides.length)} aria-label="Anterior"><ChevronLeft size={20} /></button><div className="hero-dots">{slides.map((slide, index) => <button key={slide.id} aria-label={`Mostrar ${slide.title}`} aria-pressed={current % slides.length === index} className={current % slides.length === index ? 'selected' : ''} onClick={() => setCurrent(index)} />)}</div><button onClick={() => setCurrent((current + 1) % slides.length)} aria-label="Siguiente"><ChevronRight size={20} /></button></div>}
  </section>
}

function Row({ title, subtitle, items, saved, toggle, more = '/series' }) {
  if (!items.length) return null
  return <section className="content-section"><div className="section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><Link to={more} className="see-all">Ver todo <ArrowRight size={16} /></Link></div><div className="poster-grid">{items.slice(0, 6).map(item => <PosterCard key={item.id} item={item} saved={saved.includes(item.id)} onToggle={toggle} />)}</div></section>
}

function Home({ items, saved, toggle }) {
  const series = items.filter(item => item.type === 'serie')
  return <><Hero items={items} saved={saved} toggle={toggle} /><div className="content-wrap home-content"><AdSlot /><Row title="Últimas series" subtitle="Tus series favoritas, de vuelta en el catálogo." items={series} saved={saved} toggle={toggle} /><Row title="Películas populares" items={items.filter(item => item.type === 'pelicula')} saved={saved} toggle={toggle} more="/peliculas" /><Row title="Clásicos que no pasan de moda" items={series.filter(item => ['rgsw', 'ctcd1', 'jy', 'c4tdg', 'ivz', 'drb4ll', 'knd-1', 'lmdr'].includes(item.id))} saved={saved} toggle={toggle} /><AdSlot zone="catalog" desktopOnly /><Row title="Anime" items={series.filter(item => item.genre === 'Anime')} saved={saved} toggle={toggle} /><div className="help-strip"><div className="help-icon"><CircleHelp size={25} /></div><div><h3>¿Necesitas ayuda?</h3><p>Consulta el reproductor recomendado y reporta enlaces que no funcionan.</p></div><Link to="/ayuda" className="secondary-button">Ir a ayuda <ArrowRight size={17} /></Link></div></div></>
}

function CatalogPage({ items, saved, toggle, mode, isAdmin }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') || ''
  const genre = params.get('genre') || 'Todos'
  const sort = params.get('sort') || 'catalog'
  const available = items.filter(item => mode === 'list' ? saved.includes(item.id) : mode === 'series' ? item.type === 'serie' : mode === 'movies' ? item.type === 'pelicula' : true)
  const genres = ['Todos', ...new Set(available.map(item => item.genre))]
  const visible = available.filter(item => (genre === 'Todos' || item.genre === genre) && normalize(`${item.title} ${item.genre} ${item.description}`).includes(normalize(query))).sort((a, b) => sort === 'az' ? a.title.localeCompare(b.title, 'es') : sort === 'za' ? b.title.localeCompare(a.title, 'es') : a.position - b.position)
  function update(key, value) { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }) }
  const title = { series: 'Todas las series', movies: 'Películas', list: 'Mi lista', search: 'Buscar', new: 'Novedades' }[mode]
  const desc = { series: 'Encuentra tus clásicos, animación, anime y más.', movies: 'Explora el catálogo de películas.', list: 'Guarda tus títulos favoritos y vuelve a ellos en cualquier momento.', search: 'Encuentra lo que quieres ver.', new: 'Descubre lo último que se ha incorporado al catálogo.' }[mode]
  return <div className="content-wrap page-content"><div className="page-intro"><span className="eyebrow"><span className="live-dot" /> LUISFSERIES PLUS</span><h1>{title}</h1><p>{desc}</p>{isAdmin && mode === 'series' && <Link to="/admin/nueva" className="primary-button mt-4"><Plus size={18}/> Agregar serie</Link>}</div><AdSlot zone="catalog" /><div className="catalog-toolbar"><div className="catalog-search"><Search size={19} /><input aria-label="Buscar título" placeholder="Buscar por título..." value={query} onChange={e => update('q', e.target.value)} />{query && <button aria-label="Limpiar búsqueda" onClick={() => update('q', '')}><X size={17} /></button>}</div><div className="sort-control"><ListFilter size={18} /><select value={sort} onChange={e => update('sort', e.target.value)} aria-label="Ordenar catálogo"><option value="catalog">Orden del catálogo</option><option value="az">A-Z</option><option value="za">Z-A</option></select></div></div><div className="filter-row">{genres.map(g => <button key={g} className={`filter-chip ${genre === g ? 'active' : ''}`} onClick={() => update('genre', g)}>{g}</button>)}</div><p className="result-count">{visible.length} {visible.length === 1 ? 'título' : 'títulos'}</p>{visible.length ? <div className="poster-grid">{visible.map(item => <PosterCard key={item.id} item={item} saved={saved.includes(item.id)} onToggle={toggle} />)}</div> : <div className="empty-state"><Clapperboard size={42} /><h2>{mode === 'list' ? 'Tu lista está vacía' : 'No hay títulos disponibles'}</h2><p>{mode === 'movies' ? 'Visita la sección de películas del sitio original.' : 'Prueba con otra búsqueda o explora el catálogo de series.'}</p>{mode === 'movies' ? <a href={`${legacy}/películas`} target="_blank" rel="noreferrer" className="primary-button">Mis películas <ExternalLink size={16} /></a> : <Link to="/series" className="primary-button">Explorar series</Link>}</div>}</div>
}

function Detail({ items, saved, toggle, isAdmin, catalogReady }) {
  const { id } = useParams()
  const item = items.find(entry => entry.id === id)
  if (!item && !catalogReady) return <div className="empty-state">Cargando contenido...</div>
  if (!item) return <div className="content-wrap page-content empty-state"><h1>Título no encontrado</h1><Link to="/series" className="primary-button">Volver al catálogo</Link></div>
  const sources = item.sources || []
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
      <div className="detail-main"><div><h2>{item.type === 'pelicula' ? 'Datos de la película' : 'Temporadas y datos de la serie'}</h2>
        {!sources.length && <p className="detail-panel text-slate-400">{item.type === 'pelicula' ? 'Aún no se han añadido datos.' : 'Aún no se han añadido temporadas.'}</p>}
        {!sources.length && noteContent && <section className="detail-panel">{noteContent}</section>}
        {sources.map((source,index)=>{
          const technical = source.technical || {}
          return <section key={index} className="detail-panel season-panel"><div className="section-heading"><h3>{source.label && source.label !== 'Ficha original' ? source.label : (sources.length>1 ? `Versión ${index+1}` : item.type === 'pelicula' ? (source.seasons?.length ? 'Descargas' : 'Información') : 'Temporadas')}</h3></div>
            {(item.type === 'serie' || source.seasons?.length > 0) && <SeasonCards source={source} seriesPoster={item.poster}/>}
            {index === 0 && noteContent && <section className="mt-6">{noteContent}</section>}
            {Object.keys(technical).length > 0 && <><h3 className="mt-6 mb-3 text-lg font-bold">Información técnica</h3><dl className="technical-grid">{Object.entries(technical).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
            {source.technical_text && <p className="mt-5 text-slate-300">{source.technical_text}</p>}
          </section>
        })}
        <ArtworkCredits item={item}/>
      </div><div><AdSlot zone="detail"/><div className="detail-panel mt-4"><h3 className="font-bold mb-2">Reproductor recomendado</h3><p className="text-sm text-slate-400">Reproduce tus series con VLC.</p><a href="https://www.videolan.org/vlc/" target="_blank" rel="noreferrer" className="see-all mt-4">Visitar VLC <ExternalLink size={16}/></a></div></div></div>
    </div></div>
}

function Profile({ session, isAdmin, signOut }) {
  const [username, setUsername] = useState(session.user.user_metadata?.username || '')
  const [avatar, setAvatar] = useState(session.user.user_metadata?.avatar_url || '')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault(); setFeedback(''); setBusy(true)
    try {
      if (avatar.trim() && !avatarUrl(avatar.trim())) throw new Error('Usa un enlace HTTPS directo de tu avatar.')
      const { error } = await supabase.auth.updateUser({ data: { username: username.trim(), avatar_url: avatarUrl(avatar.trim()) } })
      if (error) throw error
      setFeedback('Perfil actualizado correctamente.')
    } catch (error) { setFeedback(error.message || 'No se pudo actualizar el perfil.') } finally { setBusy(false) }
  }
  return <div className="account-page"><div className="form-panel"><div className="flex items-center gap-4"><UserAvatar url={avatar}/><div className="min-w-0"><h1>{session.user.user_metadata?.username || 'Tu cuenta'}</h1><p className="text-slate-400 break-all text-sm">{session.user.email}</p>{isAdmin && <p className="eyebrow text-brand mt-2"><ShieldCheck size={16}/> Administrador</p>}</div></div>
    <form onSubmit={save} className="space-y-4 mt-6"><label>Nombre de usuario<input maxLength={32} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Tu nombre de usuario" autoComplete="nickname"/></label><label>Avatar<input value={avatar} onChange={e=>setAvatar(e.target.value)} placeholder="https://i.ibb.co/..."/></label><a className="see-all" href="https://imgbb.com/" target="_blank" rel="noreferrer">Subir avatar en ImgBB <ExternalLink size={14}/></a><button type="submit" className="primary-button w-full" disabled={busy}>{busy ? 'Guardando...' : 'Guardar perfil'}</button>{feedback && <p role="status" className="notice">{feedback}</p>}</form>
    <div className="flex flex-col gap-3 mt-5">{isAdmin && <Link to="/admin" className="primary-button"><ShieldCheck size={18}/> Administrar catálogo</Link>}<Link to="/mi-lista" className="secondary-button">Ver mi lista</Link><Link to="/update-password" className="secondary-button">Establecer o cambiar contraseña</Link><button className="secondary-button" onClick={signOut}><LogOut size={17}/> Cerrar sesión</button></div></div></div>
}

function Account({ session, isAdmin, authReady, signOut }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [avatar, setAvatar] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const mode = ({'/signup':'signup','/forgot-password':'reset','/update-password':'update'})[location.pathname] || 'login'
  useEffect(() => { setMessage(''); setPassword('') }, [location.pathname])
  async function submit(event) {
    event.preventDefault(); if (!supabase) return
    setBusy(true); setMessage('')
    try {
      let response
      if (mode === 'signup') {
        if (avatar.trim() && !avatarUrl(avatar.trim())) throw new Error('Usa un enlace HTTPS directo de tu avatar.')
        response = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/login`, data: { username: username.trim(), avatar_url: avatarUrl(avatar.trim()) } } })
      }
      else if (mode === 'reset') response = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/update-password` })
      else if (mode === 'update') response = await supabase.auth.updateUser({ password })
      else response = await supabase.auth.signInWithPassword({ email, password })
      if (response.error) throw response.error
      if (mode === 'signup' && !response.data.session) setMessage('Revisa tu correo electrónico para confirmar tu cuenta.')
      else if (mode === 'reset') setMessage('Si la cuenta existe, recibirás un enlace de recuperación.')
      else navigate(location.state?.from?.startsWith('/admin') ? location.state.from : '/perfil', { replace: true })
    } catch (error) { setMessage(error.message || 'No se pudo completar la solicitud. Intenta de nuevo.') } finally { setBusy(false) }
  }
  if (!authReady) return <div className="empty-state">Cargando tu cuenta...</div>
  if (mode === 'update' && !session) return <div className="account-page"><div className="form-panel"><h1>Establecer contraseña</h1><p className="text-slate-400 mb-4">Inicia sesión o solicita un enlace de recuperación para continuar.</p><Link className="primary-button" to="/forgot-password">Recuperar contraseña</Link></div></div>
  if (session && mode !== 'update') return <Profile key={session.user.id} session={session} isAdmin={isAdmin} signOut={signOut}/>
  return <div className="account-page"><div className="form-panel"><LogIn className="text-brand" size={37} /><h1>{{ login: 'Inicia sesión', signup: 'Crea tu cuenta', reset: 'Recupera tu contraseña', update: 'Nueva contraseña' }[mode]}</h1><p className="text-slate-400 mb-5">Accede a tu cuenta de LuisFSeries Plus desde tus dispositivos.</p>{!supabase ? <div className="notice">Las cuentas estarán disponibles al conectar Supabase. Puedes explorar el catálogo y guardar favoritos en este dispositivo.</div> : <form onSubmit={submit} className="space-y-4">{mode === 'signup' && <><label>Nombre de usuario<input maxLength={32} autoComplete="nickname" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Tu nombre de usuario"/></label><label>Avatar (opcional)<input value={avatar} onChange={e=>setAvatar(e.target.value)} placeholder="https://i.ibb.co/..."/></label><a className="see-all" href="https://imgbb.com/" target="_blank" rel="noreferrer">Subir avatar en ImgBB <ExternalLink size={14}/></a></>}{mode !== 'update' && <label>Correo electrónico<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>}{mode !== 'reset' && <label>Contraseña<input type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}<button type="submit" className="primary-button w-full justify-center" disabled={busy}>{busy ? 'Procesando...' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Registrarme' : mode === 'update' ? 'Guardar contraseña' : 'Enviar enlace'}</button>{message && <p role="status" className="notice">{message}</p>}</form>}<div className="mt-5 flex flex-wrap justify-between gap-3 text-sm"><Link className="text-brand" to={mode === 'login' ? '/signup' : '/login'} state={location.state}>{mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}</Link>{mode === 'login' && <Link to="/forgot-password" className="text-slate-400" state={location.state}>Olvidé mi contraseña</Link>}</div></div></div>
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
  const [items, setItems] = useState(initialCatalog)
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
  function onSaved(item) { setItems(previous => [...previous.filter(entry => entry.id !== item.id),item].sort((a,b)=>a.position-b.position || a.id.localeCompare(b.id))); setNotice('Contenido guardado correctamente.') }
  const props = { items, saved, toggle, isAdmin, catalogReady }
  const gate = { session, authReady, roleReady, isAdmin }
  return <div className="site"><Header session={session} isAdmin={isAdmin} signOut={signOut} /><main><Routes><Route path="/" element={<Home {...props} />} /><Route path="/series" element={<CatalogPage {...props} mode="series" />} /><Route path="/peliculas" element={<CatalogPage {...props} mode="movies" />} /><Route path="/novedades" element={<CatalogPage {...props} mode="new" />} /><Route path="/mi-lista" element={<CatalogPage {...props} mode="list" />} /><Route path="/buscar" element={<CatalogPage {...props} mode="search" />} /><Route path="/series/:id" element={<Detail {...props} />} /><Route path="/peliculas/:id" element={<Detail {...props} />} />{['/login', '/signup', '/forgot-password', '/update-password', '/perfil'].map(path => <Route key={path} path={path} element={<Account session={session} isAdmin={isAdmin} authReady={authReady} signOut={signOut} />} />)}<Route path="/admin" element={<AdminGate {...gate}><AdminCatalog items={items} catalogReady={catalogReady}/></AdminGate>}/><Route path="/admin/nueva" element={<AdminGate {...gate}><AdminEditor items={items} catalogReady={catalogReady} session={session} onSaved={onSaved}/></AdminGate>}/><Route path="/admin/editar/:id" element={<AdminGate {...gate}><AdminEditor items={items} catalogReady={catalogReady} session={session} onSaved={onSaved}/></AdminGate>}/><Route path="/ayuda" element={<Help items={items} session={session} />} /><Route path="*" element={<div className="page-content empty-state"><h1>Página no encontrada</h1><Link className="primary-button" to="/">Volver al inicio</Link></div>} /></Routes></main><Footer />{notice && <div role="status" className="toast">{notice}<button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={18} /></button></div>}</div>
}
