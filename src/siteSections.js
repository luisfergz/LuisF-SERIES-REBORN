export const pages = {
  home: { name: 'Inicio', path: '/', slug: 'inicio' },
  series: { name: 'Series', path: '/series', slug: 'series' },
  movies: { name: 'Películas', path: '/peliculas', slug: 'peliculas' },
  new: { name: 'Novedades', path: '/novedades', slug: 'novedades' },
}

const initialRow = (title, source, subtitle = '') => ({
  title, subtitle, source, ids: [], visible: true, more: source === 'movies' ? '/peliculas' : '/series',
})

export const defaults = {
  home: {
    label: 'Inicio', tag: 'Destacada', source: 'featured', ids: [],
    rows: [
      initialRow('Últimas series', 'series', 'Tus series favoritas, de vuelta en el catálogo.'),
      initialRow('Películas populares', 'movies'),
      initialRow('Clásicos que no pasan de moda', 'classics'),
      initialRow('Anime', 'anime'),
    ],
    help: { title: '¿Necesitas ayuda?', description: 'Consulta el reproductor recomendado y reporta enlaces que no funcionan.', button: 'Ir a ayuda', visible: true },
  },
  series: catalogDefaults('Series', 'Todas las series', 'Encuentra tus clásicos, animación, anime y más.'),
  movies: catalogDefaults('Películas', 'Películas', 'Explora el catálogo de películas.'),
  new: catalogDefaults('Novedades', 'Novedades', 'Descubre lo último que se ha incorporado al catálogo.'),
}

function catalogDefaults(label, title, description) {
  return { label, title, description, tag: 'LuisFSeries Plus', source: 'catalog', ids: [] }
}

export const rowSources = {
  series: 'Series', movies: 'Películas', classics: 'Clásicos', anime: 'Anime', catalog: 'Todo el catálogo',
}
const classics = ['rgsw', 'ctcd1', 'jy', 'c4tdg', 'ivz', 'drb4ll', 'knd-1', 'lmdr']

export function eligibleItems(items, page) {
  if (page === 'series') return items.filter(item => item.type === 'serie')
  if (page === 'movies') return items.filter(item => item.type === 'pelicula')
  return items
}

export function selection(items, config) {
  switch (config.source) {
    case 'manual': {
      const byId = new Map(items.map(item => [item.id, item]))
      return config.ids.map(id => byId.get(id)).filter(Boolean)
    }
    case 'featured': {
      const featured = items.filter(item => item.featured && item.backdrop)
      return featured.length ? featured : items.slice(0, 3)
    }
    case 'classics': return items.filter(item => item.type === 'serie' && classics.includes(item.id))
    case 'anime': return items.filter(item => item.type === 'serie' && item.genre === 'Anime')
    case 'series':
    case 'movies': return eligibleItems(items, config.source)
    default: return items
  }
}

export function sectionProblem(page, value) {
  const validText = (s, max, optional = false) => typeof s === 'string' && s.length <= max && (optional || s.trim())
  function validSelection(block, sources, limit) {
    return [...sources, 'manual'].includes(block.source) && Array.isArray(block.ids)
      && block.ids.length <= limit && new Set(block.ids).size === block.ids.length
      && block.ids.every(id => validText(id, 180)) && (block.source !== 'manual' || block.ids.length > 0)
  }
  if (!value || !validText(value.label, 20) || !validText(value.tag, 50, true)) return 'Revisa el nombre del menú y la etiqueta.'
  if (page !== 'home') {
    if (!validText(value.title, 90) || !validText(value.description, 350, true)) return 'Revisa el título y la descripción.'
    if (!validSelection(value, ['catalog'], 500)) return 'Elige entre 1 y 500 títulos o usa el catálogo automático.'
    return ''
  }
  if (!validSelection(value, ['featured'], 20)) return 'Selecciona entre 1 y 20 títulos para la portada o usa las destacadas.'
  if (!Array.isArray(value.rows) || value.rows.length > 12) return 'Puedes tener hasta 12 filas.'
  for (const [index, row] of value.rows.entries()) {
    if (!row || !validText(row.title, 90) || !validText(row.subtitle, 200, true) || typeof row.visible !== 'boolean'
      || !Object.values(pages).some(p => p.path === row.more && p.path !== '/')
      || !validSelection(row, Object.keys(rowSources), 6)) return `Revisa la fila ${index + 1}. Escribe un título y, si la selección es manual, elige entre 1 y 6 fichas.`
  }
  const help = value.help
  if (!help || typeof help.visible !== 'boolean' || !validText(help.title, 90)
    || !validText(help.description, 350, true) || !validText(help.button, 40)) return 'Revisa el título y el botón de ayuda.'
  return ''
}
