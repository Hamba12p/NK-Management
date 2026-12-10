import { spawnSync } from 'node:child_process'

// No URL or host override: these helpers cannot address the hosted database.
export function sql(database, query, { allowFailure = false } = {}) {
  if (!/^nk_r02_[a-z0-9_]+$/.test(database) && database !== 'postgres') throw new Error('Disposable database name required')
  const env = { ...process.env, PGCONNECT_TIMEOUT: '5' }
  for (const key of Object.keys(env)) {
    if (key.startsWith('PG') && key !== 'PGCONNECT_TIMEOUT') delete env[key]
  }
  const result = spawnSync('psql', ['-X', '-w', '-q', '-t', '-A', '-h', '127.0.0.1', '-p', '55439', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1'], {
    input: query, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, timeout: 60000, env, windowsHide: true,
  })
  if (result.status !== 0 && !allowFailure) throw new Error(result.stderr || result.error?.message || 'Local SQL failed')
  return result
}
