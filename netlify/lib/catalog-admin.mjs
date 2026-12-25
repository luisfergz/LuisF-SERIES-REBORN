import { createClient } from '@supabase/supabase-js'

// Public client settings for deployments without runtime overrides.
const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://ssveotgarmzacudmtvio.supabase.co'
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_FcesX3Sc__EhXk4t5Pgz3A_PucZ2539'

export function publicCatalog() {
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function authenticate(request) {
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return json({ error: 'Inicia sesión.' }, 401)
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: { user }, error } = await client.auth.getUser(token)
  if (error || !user) return json({ error: 'La sesión no es válida.' }, 401)
  const { data: admin, error: roleError } = await client.from('catalog_admins').select('user_id').eq('user_id', user.id).maybeSingle()
  if (roleError) return json({ error: 'No se pudieron comprobar los permisos.' }, 503)
  if (!admin) return json({ error: 'Se requieren permisos de administrador.' }, 403)
  return client
}
