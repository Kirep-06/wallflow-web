import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { ApiEnvelope, TokenPair } from '@/types/api'
import { ApiError, ErrorCode } from './errors'

export const ACCESS_TOKEN_KEY = 'wf_access_token'
export const REFRESH_TOKEN_KEY = 'wf_refresh_token'

const AUTH_SKIP_PATHS = ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/refresh']

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retried?: boolean
}

export interface TokenBridge {
  getAccessToken: () => string | null
  getRefreshToken: () => string | null
  setTokens: (tokens: TokenPair) => void
  onAuthExpired: () => void
}

let tokenBridge: TokenBridge = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: (tokens) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access_token)
    localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token)
  },
  onAuthExpired: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
  },
}

export function bindTokenBridge(bridge: TokenBridge): void {
  tokenBridge = bridge
}

export const http: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

let refreshPromise: Promise<TokenPair> | null = null

async function requestRefreshToken(refreshToken: string): Promise<TokenPair> {
  const res = await http.post<ApiEnvelope<TokenPair>>('/api/v1/auth/refresh', {
    refresh_token: refreshToken,
  })
  const envelope = res.data
  if (!envelope || envelope.code !== 0) {
    throw new ApiError(
      envelope?.code ?? ErrorCode.REFRESH_TOKEN_INVALID,
      envelope?.msg ?? '刷新凭证无效或已过期',
      401,
    )
  }
  return envelope.data
}

http.interceptors.request.use((config) => {
  const url = config.url ?? ''
  const shouldSkipAuth = AUTH_SKIP_PATHS.some((path) => url.endsWith(path))
  if (!shouldSkipAuth) {
    const token = tokenBridge.getAccessToken()
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`)
    }
  }
  return config
})

http.interceptors.response.use(
  (response) => {
    // 304 Not Modified（如热门榜首屏 ETag 协商）原样透传给调用方
    if (response.status === 304) {
      return response
    }
    const body = response.data as ApiEnvelope<unknown> | undefined
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code !== 0) {
        return Promise.reject(new ApiError(body.code, body.msg || '请求失败', response.status))
      }
    }
    return response
  },
  async (error: AxiosError<ApiEnvelope<null>>) => {
    const originalConfig = error.config as RetriableRequestConfig | undefined
    const status = error.response?.status ?? 0
    const envelope = error.response?.data

    // 401（10003）单飞刷新队列
    const url = originalConfig?.url ?? ''
    const isAuthEndpoint = AUTH_SKIP_PATHS.some((path) => url.endsWith(path))
    if (status === 401 && !isAuthEndpoint) {
      if (originalConfig && !originalConfig._retried && tokenBridge.getRefreshToken()) {
        originalConfig._retried = true
        try {
          if (!refreshPromise) {
            const rt = tokenBridge.getRefreshToken()!
            refreshPromise = requestRefreshToken(rt).finally(() => {
              refreshPromise = null
            })
          }
          const nextTokens = await refreshPromise
          tokenBridge.setTokens(nextTokens)
          originalConfig.headers.set('Authorization', `Bearer ${nextTokens.access_token}`)
          return http(originalConfig)
        } catch (refreshErr) {
          tokenBridge.onAuthExpired()
          return Promise.reject(refreshErr)
        }
      }
      // 无可用 refresh_token 或重放仍 401，立即清理失效本地会话
      tokenBridge.onAuthExpired()
    }

    const demoAuthRequired = error.response?.headers?.['x-demo-auth-required'] === '1'
    if (status === 403 && demoAuthRequired) {
      const rawBody = envelope as
        | (ApiEnvelope<null> & { message?: string; unlock_url?: string })
        | undefined
      const msg = rawBody?.msg || rawBody?.message || '当前为演示环境，需要输入访问密钥解锁写权限'
      const unlockBase =
        typeof rawBody?.unlock_url === 'string' && rawBody.unlock_url.startsWith('/')
          ? rawBody.unlock_url
          : '/unlock'
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/unlock')) {
        const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`
        const sep = unlockBase.includes('?') ? '&' : '?'
        window.location.assign(`${unlockBase}${sep}redirect=${encodeURIComponent(currentPath)}`)
      }
      return Promise.reject(new ApiError(ErrorCode.FORBIDDEN, msg, 403))
    }

    if (envelope && typeof envelope.code === 'number') {
      const fallbackMsg = (envelope as { message?: string }).message
      return Promise.reject(
        new ApiError(envelope.code, envelope.msg || fallbackMsg || '请求失败', status),
      )
    }

    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new ApiError(ErrorCode.INTERNAL_ERROR, '请求超时，请检查网络后重试', 408))
    }

    if (!error.response) {
      return Promise.reject(
        new ApiError(ErrorCode.INTERNAL_ERROR, '无法连接服务器，请确认后端服务已启动', 0),
      )
    }

    return Promise.reject(
      new ApiError(ErrorCode.INTERNAL_ERROR, '服务开小差了，请稍后重试', status || 500),
    )
  },
)

/** 过滤空字符串与 undefined，避免向后端透传非法空查询参数 */
export function cleanQuery(
  obj: Record<string, string | number | undefined>,
): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') {
      out[k] = v
    }
  }
  return out
}

/** 解包标准 JSON 信封 { code: 0, msg, data } */
export async function requestData<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await http.request<ApiEnvelope<T>>(config)
  return res.data.data
}

/**
 * 裸上传客户端：严禁复用带 Bearer 拦截器的业务 http 实例直传七牛（防 JWT 泄露与 CORS 异常）
 */
const bareUploadClient = axios.create({ timeout: 120000 })

export async function uploadFileDirect(params: {
  uploadUrl: string
  uploadToken: string
  objectKey: string
  file: File
  onProgress?: (percent: number) => void
}): Promise<void> {
  const formData = new FormData()
  formData.append('token', params.uploadToken)
  formData.append('key', params.objectKey)
  formData.append('file', params.file)

  try {
    await bareUploadClient.post(params.uploadUrl, formData, {
      onUploadProgress: (event) => {
        if (event.total && params.onProgress) {
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100))
          params.onProgress(pct)
        }
      },
    })
  } catch (err) {
    if (axios.isAxiosError<{ error?: string }>(err)) {
      const status = err.response?.status ?? 0
      if (status === 413) {
        throw new ApiError(ErrorCode.UPLOAD_INVALID, '图片体积超过对象存储限制，请压缩后重试', 413)
      }
      if (status === 401) {
        throw new ApiError(ErrorCode.UPLOAD_INVALID, '上传凭证已过期，请重新点击上传', 401)
      }
      const remoteErr = err.response?.data?.error
      throw new ApiError(
        ErrorCode.UPLOAD_INVALID,
        remoteErr ? `图片直传失败：${remoteErr}` : '图片直传失败，请检查网络连接后重试',
        status || 500,
      )
    }
    throw new ApiError(ErrorCode.UPLOAD_INVALID, '图片直传失败，请稍后重试', 500)
  }
}
