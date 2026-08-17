import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'
import { createClient } from '@supabase/supabase-js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
try {
  process.loadEnvFile?.(path.join(projectRoot, '.env.local'))
} catch {
  // Environment variables may already be supplied by the shell or CI.
}

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceRoleKey) {
  throw new Error('缺少 SUPABASE_URL/VITE_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY，无法导入资料。')
}

const client = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
const seed = JSON.parse(await readFile(path.join(projectRoot, '.generated', 'supabase-seed.json'), 'utf8'))

async function upsertInBatches(table, rows, onConflict = 'id') {
  for (let start = 0; start < rows.length; start += 100) {
    const batch = rows.slice(start, start + 100)
    const { error } = await client.from(table).upsert(batch, { onConflict })
    if (error) throw new Error(`${table} 导入失败：${error.message}`)
  }
  console.log(`${table}: ${rows.length} rows`)
}

await upsertInBatches('tracks', seed.tracks)
await upsertInBatches('learning_stages', seed.learning_stages)
await upsertInBatches('knowledge_points', seed.knowledge_points)
await upsertInBatches('questions', seed.questions)
console.log('Supabase 内容导入完成。')
