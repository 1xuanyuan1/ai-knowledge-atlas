import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null

let userPromise: Promise<User> | null = null

export async function ensureAnonymousUser(): Promise<User> {
  if (!supabase) {
    throw new Error('尚未配置 Supabase，请在 .env.local 中设置项目 URL 和匿名密钥。')
  }

  if (!userPromise) {
    userPromise = (async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      if (sessionData.session?.user) return sessionData.session.user

      const { data, error } = await supabase.auth.signInAnonymously()
      if (error) {
        throw new Error(`匿名登录失败，请在 Supabase Auth 中启用 Anonymous Sign-Ins：${error.message}`)
      }
      if (!data.user) throw new Error('Supabase 未返回匿名用户。')
      return data.user
    })().catch((error) => {
      userPromise = null
      throw error
    })
  }

  return userPromise
}
