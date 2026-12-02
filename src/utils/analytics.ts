const DISABLE_STORAGE_KEY = 'wf_analytics_disabled'

type AnalyticsProvider = '51la' | 'baidu'

declare global {
  interface Window {
    LA?: {
      init: (options: {
        id: string
        ck: string
        autoTrack?: boolean
        hashMode?: boolean
      }) => void
    }
    _hmt?: Array<unknown[]>
  }
}

let activeProvider: AnalyticsProvider | null = null
let initialized = false

function syncNoTrackFlagFromUrl(): void {
  const params = new URLSearchParams(window.location.search)
  const flag = params.get('notrack')
  if (flag !== '1' && flag !== '0') return

  try {
    if (flag === '1') {
      localStorage.setItem(DISABLE_STORAGE_KEY, '1')
    } else {
      localStorage.removeItem(DISABLE_STORAGE_KEY)
    }
  } catch {
    // 隐私模式禁用 storage 时静默忽略
  }

  params.delete('notrack')
  const nextQuery = params.toString()
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
  window.history.replaceState(window.history.state, '', nextUrl)
}

export function isAnalyticsDisabled(): boolean {
  if (import.meta.env.DEV) return true
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return true
  try {
    return localStorage.getItem(DISABLE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function resolveProvider(raw?: string): AnalyticsProvider | null {
  const normalized = (raw ?? '').trim().toLowerCase()
  if (normalized === '' || normalized === '51la') return '51la'
  if (normalized === 'baidu') return 'baidu'
  return null
}

function injectScript(src: string, attrs?: Record<string, string>, onLoad?: () => void): void {
  const script = document.createElement('script')
  script.src = src
  script.async = true
  script.charset = 'UTF-8'
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      script.setAttribute(k, v)
    }
  }
  if (onLoad) {
    script.onload = onLoad
  }
  script.onerror = () => {
    // 被广告拦截器拦截或网络异常时静默降级
  }
  document.head.appendChild(script)
}

export function initAnalytics(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  syncNoTrackFlagFromUrl()

  const id = (import.meta.env.VITE_ANALYTICS_ID ?? '').trim()
  if (!id || isAnalyticsDisabled()) return

  const provider = resolveProvider(import.meta.env.VITE_ANALYTICS_PROVIDER)
  if (!provider) return

  activeProvider = provider

  if (provider === '51la') {
    const ck = (import.meta.env.VITE_ANALYTICS_CK ?? '').trim() || id
    injectScript('https://sdk.51.la/js-sdk-pro.min.js', { id: 'LA_COLLECT' }, () => {
      window.LA?.init({
        id,
        ck,
        autoTrack: false,
        hashMode: false,
      })
    })
    return
  }

  // 百度统计：关闭自动首屏统计，统一由 router.afterEach 上报避免重复计数
  window._hmt = window._hmt ?? []
  window._hmt.push(['_setAutoPageview', false])
  injectScript(`https://hm.baidu.com/hm.js?${encodeURIComponent(id)}`)
}

export function trackPageView(fullPath: string): void {
  if (activeProvider !== 'baidu') return
  window._hmt?.push(['_trackPageview', fullPath])
}
