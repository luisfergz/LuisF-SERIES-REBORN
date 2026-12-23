export function parseImdbId(value) {
  if (typeof value !== 'string' || value.length > 2048) return ''
  const input = value.trim()
  if (/^tt\d{7,12}$/i.test(input)) return input.toLowerCase()
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`)
    if (!['https:', 'http:'].includes(url.protocol) ||
      !['imdb.com', 'www.imdb.com', 'm.imdb.com'].includes(url.hostname) ||
      url.username || url.password) return ''
    return url.pathname.match(/(?:^|\/)title\/(tt\d{7,12})(?:\/|$)/i)?.[1].toLowerCase() || ''
  } catch {
    return ''
  }
}
