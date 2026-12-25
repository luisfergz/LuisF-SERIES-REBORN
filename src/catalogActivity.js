import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

const endpoint = '/.netlify/functions/catalog-activity'
const cooldown = 30 * 60 * 1000
const recent = new Map()

// One visit and one download click per title per tab in a 30-minute window.
export async function recordActivity(id, action) {
  const key = `catalog:${action}:${id}`
  const now = Date.now()
  let last = recent.get(key) || 0
  try { last = Math.max(last, Number(sessionStorage.getItem(key)) || 0) } catch { /* Private browsing */ }
  if (now - last < cooldown) return
  recent.set(key, now)
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (action === 'addedAt') {
      const { data } = await supabase.auth.getSession()
      if (!data.session) throw new Error()
      headers.Authorization = `Bearer ${data.session.access_token}`
    }
    const response = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify({ id, action }), keepalive: true,
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error()
    const record = await response.json()
    try { sessionStorage.setItem(key, String(now)) } catch { /* Use the in-memory cooldown. */ }
    return record
  } catch {
    // A counter outage must never prevent navigation or opening a download link.
    recent.delete(key)
  }
}

export function useCatalogActivity(items, pathname) {
  const [totals, setTotals] = useState({})
  useEffect(() => {
    if (pathname.startsWith('/series/') || pathname.startsWith('/peliculas/')) return
    let active = true
    let inFlight = false
    async function refresh() {
      if (document.hidden || inFlight) return
      inFlight = true
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        if (!response.ok) return
        const data = await response.json()
        if (active) setTotals(data)
      } catch { /* Keep the last available ranking. */ }
      finally { inFlight = false }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [pathname])

  return useMemo(() => items.map(item => {
    const count = totals[item.id]
    return { ...item, views: count?.views || 0, downloads: count?.downloads || 0,
      addedAt: count?.addedAt || item.addedAt || Date.parse(item.created_at) || 0 }
  }), [items, totals])
}
