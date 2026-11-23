import { requestData, uploadFileDirect } from '@/api/http'
import type {
  AuthResult,
  LoginRequest,
  PatchProfileRequest,
  RegisterRequest,
  UploadTokenRequest,
  UploadTokenResult,
  UserProfile,
} from '@/types/api'
import { loadMockEngine, USE_MOCK } from './config'

export const authService = {
  async login(payload: LoginRequest): Promise<AuthResult> {
    if (USE_MOCK) return (await loadMockEngine()).login(payload)
    return requestData<AuthResult>({
      url: '/api/v1/auth/login',
      method: 'POST',
      data: payload,
    })
  },

  async register(payload: RegisterRequest): Promise<AuthResult> {
    if (USE_MOCK) return (await loadMockEngine()).register(payload)
    return requestData<AuthResult>({
      url: '/api/v1/auth/register',
      method: 'POST',
      data: payload,
    })
  },

  async logout(): Promise<void> {
    if (USE_MOCK) return (await loadMockEngine()).logout()
    await requestData<null>({
      url: '/api/v1/auth/logout',
      method: 'POST',
    })
  },

  async getMe(): Promise<UserProfile> {
    if (USE_MOCK) return (await loadMockEngine()).getMe()
    return requestData<UserProfile>({
      url: '/api/v1/users/me',
      method: 'GET',
    })
  },

  async patchMe(payload: PatchProfileRequest): Promise<UserProfile> {
    if (USE_MOCK) return (await loadMockEngine()).patchMe(payload)
    return requestData<UserProfile>({
      url: '/api/v1/users/me',
      method: 'PATCH',
      data: payload,
    })
  },

  async createUploadToken(payload: UploadTokenRequest): Promise<UploadTokenResult> {
    if (USE_MOCK) return (await loadMockEngine()).createUploadToken(payload)
    return requestData<UploadTokenResult>({
      url: '/api/v1/uploads/token',
      method: 'POST',
      data: payload,
    })
  },

  async uploadAssetFile(params: {
    tokenResult: UploadTokenResult
    file: File
    width?: number
    height?: number
    onProgress?: (percent: number) => void
  }): Promise<void> {
    if (USE_MOCK) {
      return (await loadMockEngine()).simulateDirectUpload({
        objectKey: params.tokenResult.object_key,
        file: params.file,
        width: params.width ?? 3840,
        height: params.height ?? 2160,
        onProgress: params.onProgress,
      })
    }
    return uploadFileDirect({
      uploadUrl: params.tokenResult.upload_url,
      uploadToken: params.tokenResult.upload_token,
      objectKey: params.tokenResult.object_key,
      file: params.file,
      onProgress: params.onProgress,
    })
  },
}
