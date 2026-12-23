import { supabase } from './supabase'

export const artworkLabels = {
  poster: 'Portada', backdrop: 'Fondo', season: 'Temporada', gallery: 'Imagen del álbum',
}
const artworkOrder = { poster: 0, backdrop: 1, season: 2, gallery: 3 }

export function attachedArtwork(draft) {
  const images = [
    { url: draft.poster, kind: 'poster', label: artworkLabels.poster },
    { url: draft.backdrop, kind: 'backdrop', label: artworkLabels.backdrop },
    ...draft.sources.flatMap(source => source.seasons.map(season => ({
      url: season.poster, kind: 'season', label: season.label || artworkLabels.season,
    }))),
  ]
  return images.filter(image => image.url && image.url !== '/canal.jpg')
}

export function mergeArtwork(...groups) {
  const images = new Map()
  for (const group of groups) {
    for (const image of group) {
      const previous = images.get(image.url)
      images.set(image.url, {
        ...previous, ...image,
        viewer_url: image.viewer_url || previous?.viewer_url || '',
        label: image.label || previous?.label || artworkLabels[image.kind],
      })
    }
  }
  return [...images.values()]
}

export function sortAlbumArtwork(images) {
  return [...images].sort((a, b) => artworkOrder[a.kind] - artworkOrder[b.kind] || a.label.localeCompare(b.label, 'es', { numeric: true }))
}

export async function readCatalogAlbum(catalogId) {
  const { data, error } = await supabase.from('catalog_artwork')
    .select('url,viewer_url,kind,origin_url,credit,created_at').eq('catalog_id', catalogId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function registerCatalogArtwork(catalogId, entry) {
  const byOrigin = () => supabase.from('catalog_artwork')
    .select('url,viewer_url,kind,origin_url,credit').eq('catalog_id', catalogId).eq('origin_url', entry.origin_url).maybeSingle()
  if (entry.origin_url) {
    const { data: existing, error } = await byOrigin()
    if (error) throw error
    if (existing) return existing
  }
  const { error } = await supabase.from('catalog_artwork').upsert({
    catalog_id: catalogId, url: entry.url, viewer_url: entry.viewer_url, kind: entry.kind,
    origin_url: entry.origin_url || '', credit: entry.credit || {},
  }, { onConflict: 'catalog_id,url', ignoreDuplicates: true })
  if (error && entry.origin_url) {
    const { data: existing } = await byOrigin()
    if (existing) return existing
  }
  if (error) throw error
  return entry
}

export function detachArtwork(draft, url) {
  return {
    ...draft,
    poster: draft.poster === url ? '/canal.jpg' : draft.poster,
    backdrop: draft.backdrop === url ? '' : draft.backdrop,
    sources: draft.sources.map(source => ({
      ...source,
      seasons: source.seasons.map(season => season.poster === url ? { ...season, poster: '' } : season),
    })),
  }
}

export async function removeCatalogArtwork(catalogId, url, { removeReferences, expectedSources = null, normalizedSources = null }) {
  const { data, error } = await supabase.rpc('remove_catalog_artwork', {
    p_catalog_id: catalogId, p_url: url, p_remove_references: removeReferences,
    p_expected_sources: expectedSources, p_normalized_sources: normalizedSources,
  }).single()
  if (error) throw error
  return data
}
