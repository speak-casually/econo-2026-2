interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_KAKAO_JS_KEY: string
  // Optional until every environment sets it; the 권한 허용 button says so when it is missing.
  readonly VITE_KAKAO_REST_API_KEY?: string
}

// Every character in the app's source, injected by vite.config.ts.
declare const __APP_GLYPHS__: string
