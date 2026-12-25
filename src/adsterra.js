const host = import.meta.env.VITE_ADSTERRA_HOST?.trim()
const site = import.meta.env.VITE_ADSTERRA_SITE?.trim()
export const publisherOrigin = site ? 'https://' + site : ''
export const frameOrigin = import.meta.env.VITE_AD_FRAME_ORIGIN?.replace(/\/$/, '')

export function adScript(key, scriptPath) {
  const validPath = /^\/(?:[a-zA-Z0-9._-]+\/)*\{key\}(?:\/[a-zA-Z0-9._-]+)*$/.test(scriptPath || '')
  if (!validPath || !/^[a-zA-Z0-9]{16,80}$/.test(key || '') || !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(host || '')) return ''
  return `https://${host}${scriptPath.replace('{key}', key)}`
}

export const nativeKey = import.meta.env.VITE_ADSTERRA_NATIVE_KEY?.trim()
export const nativeScript = adScript(nativeKey, import.meta.env.VITE_ADSTERRA_NATIVE_SCRIPT_PATH?.trim())
// Netlify's unique deploy host keeps provider cookies separate from the Supabase session.
export const hasFrameOrigin = /^https:\/\/[a-z0-9]+--[a-z0-9-]+\.netlify\.app$/.test(frameOrigin || '') &&
  frameOrigin.endsWith('--' + site) && frameOrigin !== publisherOrigin
