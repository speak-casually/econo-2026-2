import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

test('Supabase env가 비면 변수 이름을 담은 에러를 던진다', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
  await expect(import('./supabase')).rejects.toThrow('VITE_SUPABASE_ANON_KEY')
})
