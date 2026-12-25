import { useEffect, useState } from 'react'
import { defaults, pages, updatedHome } from './siteSections'
import { supabase } from './supabase'

const endpoint = '/.netlify/functions/site-sections'

async function requestSections(options) {
  const response = await fetch(endpoint, { ...options, cache: 'no-store', signal: AbortSignal.timeout(15000) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error || 'No se pudieron consultar los apartados.')
  return data
}

export function useSiteSections() {
  const [entries, setEntries] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    requestSections().then(data => {
      if (active) setEntries(data)
    }).catch(() => { if (active) setEntries(false) })
    return () => { active = false }
  }, [attempt])

  async function publish(page, value) {
    const { data } = await supabase.auth.getSession()
    if (!data.session) throw new Error('Inicia sesión de nuevo para guardar.')
    const entry = await requestSections({
      method: 'PUT',
      headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page, value, version: entries[page].version }),
    })
    setEntries(current => ({ ...current, [page]: entry }))
  }

  const sections = Object.fromEntries(Object.keys(pages).map(key => [key, entries?.[key]?.value ?? defaults[key]]))
  sections.home = updatedHome(sections.home)
  return { sections, publish, ready: Boolean(entries), error: entries === false, retry() { setEntries(null); setAttempt(n => n + 1) } }
}
