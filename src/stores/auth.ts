import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { ACCESS_TOKEN_KEY, bindTokenBridge, REFRESH_TOKEN_KEY } from '@/api/http'
import { authService } from '@/services/auth'
import { loadMockEngine, USE_MOCK } from '@/services/config'
import type { LoginRequest, PatchProfileRequest, RegisterRequest, TokenPair, UserProfile } from '@/types/api'

const DEMO_GUEST_FLAG = 'wf_demo_guest'

function safeStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 忽略隐私模式存储限制
  }
}

function safeStorageRemove(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // 忽略隐私模式存储限制
  }
}

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(safeStorageGet(ACCESS_TOKEN_KEY))
  const refreshToken = ref<string | null>(safeStorageGet(REFRESH_TOKEN_KEY))
  const user = ref<UserProfile | null>(null)
  const hydrated = ref(false)
  /** 每次登录/登出/切换演示态自增，驱动各视图自动清空 hotEtag 并刷新互动态 */
  const sessionVersion = ref(0)

  const isAuthenticated = computed(() => Boolean(user.value && accessToken.value))

  function persistTokens(tokens: TokenPair): void {
    accessToken.value = tokens.access_token
    refreshToken.value = tokens.refresh_token
    safeStorageSet(ACCESS_TOKEN_KEY, tokens.access_token)
    safeStorageSet(REFRESH_TOKEN_KEY, tokens.refresh_token)
  }

  function clearSession(): void {
    accessToken.value = null
    refreshToken.value = null
    user.value = null
    safeStorageRemove(ACCESS_TOKEN_KEY)
    safeStorageRemove(REFRESH_TOKEN_KEY)
    if (USE_MOCK) {
      void loadMockEngine().then((m) => m.setCurrentUserByToken(null))
    }
    sessionVersion.value += 1
  }

  // 绑定 Axios Token 桥接
  bindTokenBridge({
    getAccessToken: () => accessToken.value,
    getRefreshToken: () => refreshToken.value,
    setTokens: (tokens) => persistTokens(tokens),
    onAuthExpired: () => clearSession(),
  })

  async function hydrate(): Promise<void> {
    if (hydrated.value) return

    if (USE_MOCK) {
      const mockEngine = await loadMockEngine()
      // 演示模式下首次打开默认以已登录演示态进入，若用户曾手动切换游客态则保持游客态
      const isGuest = safeStorageGet(DEMO_GUEST_FLAG) === '1'
      if (isGuest) {
        mockEngine.setDemoSession(false)
        accessToken.value = null
        refreshToken.value = null
        user.value = null
      } else {
        const stored = accessToken.value
        if (stored) {
          mockEngine.setCurrentUserByToken(stored)
          try {
            user.value = await authService.getMe()
          } catch {
            const demoUser = mockEngine.setDemoSession(true)
            if (demoUser) {
              persistTokens({
                access_token: `mock_access_${demoUser.id}`,
                refresh_token: `mock_refresh_${demoUser.id}.demo`,
                token_type: 'Bearer',
                expires_in: 7200,
              })
              user.value = demoUser
            }
          }
        } else {
          const demoUser = mockEngine.setDemoSession(true)
          if (demoUser) {
            persistTokens({
              access_token: `mock_access_${demoUser.id}`,
              refresh_token: `mock_refresh_${demoUser.id}.demo`,
              token_type: 'Bearer',
              expires_in: 7200,
            })
            user.value = demoUser
          }
        }
      }
      hydrated.value = true
      return
    }

    if (accessToken.value) {
      try {
        user.value = await authService.getMe()
      } catch {
        clearSession()
      }
    }
    hydrated.value = true
  }

  async function login(payload: LoginRequest): Promise<UserProfile> {
    const result = await authService.login(payload)
    persistTokens(result)
    user.value = result.user
    safeStorageRemove(DEMO_GUEST_FLAG)
    sessionVersion.value += 1
    return result.user
  }

  async function register(payload: RegisterRequest): Promise<UserProfile> {
    const result = await authService.register(payload)
    persistTokens(result)
    user.value = result.user
    safeStorageRemove(DEMO_GUEST_FLAG)
    sessionVersion.value += 1
    return result.user
  }

  async function logout(): Promise<void> {
    try {
      if (accessToken.value) {
        await authService.logout()
      }
    } catch {
      // 无论服务端会话是否已失效，本地均强制清态
    } finally {
      safeStorageSet(DEMO_GUEST_FLAG, '1')
      clearSession()
    }
  }

  async function refreshProfile(): Promise<void> {
    if (!accessToken.value) return
    try {
      user.value = await authService.getMe()
    } catch {
      // 忽略静默刷新失败
    }
  }

  async function updateProfile(payload: PatchProfileRequest): Promise<UserProfile> {
    const updated = await authService.patchMe(payload)
    user.value = updated
    return updated
  }

  /** 一键切换「游客态 / 已登录演示态」，仅演示模式下生效 */
  async function toggleDemoAuth(): Promise<boolean> {
    if (!USE_MOCK) return isAuthenticated.value
    if (isAuthenticated.value) {
      safeStorageSet(DEMO_GUEST_FLAG, '1')
      clearSession()
      return false
    }
    const mockEngine = await loadMockEngine()
    const demoUser = mockEngine.setDemoSession(true)
    if (demoUser) {
      safeStorageRemove(DEMO_GUEST_FLAG)
      persistTokens({
        access_token: `mock_access_${demoUser.id}`,
        refresh_token: `mock_refresh_${demoUser.id}.demo`,
        token_type: 'Bearer',
        expires_in: 7200,
      })
      user.value = demoUser
      sessionVersion.value += 1
      return true
    }
    return false
  }

  return {
    accessToken,
    refreshToken,
    user,
    hydrated,
    sessionVersion,
    isAuthenticated,
    hydrate,
    login,
    register,
    logout,
    refreshProfile,
    updateProfile,
    toggleDemoAuth,
    clearSession,
  }
})
