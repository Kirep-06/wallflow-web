/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_USE_MOCK?: string
  readonly VITE_ANALYTICS_PROVIDER?: string
  readonly VITE_ANALYTICS_ID?: string
  readonly VITE_ANALYTICS_CK?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
