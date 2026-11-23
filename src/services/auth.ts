import { requestData, uploadFileDirect } from '@/api/http'
import { mockEngine } from '@/mocks/mockEngine'
import type {
  AuthResult,
  LoginRequest,
  PatchProfileRequest,
  RegisterRequest,
  UploadTokenRequest,
  UploadTokenResult,
  UserProfile,
} from '@/types/api'
import { USE_MOCK } from './config'

export const authService = {
  login(payload: LoginRequest): Promise<AuthResult> {
    if (USE_MOCK) return mockEngine.login(payload)
    return requestData<AuthResult>({
      url: '/api/v1/auth/login',
      method: 'POST',
      data: payload,
    })
  },

  register(payload: RegisterRequest): Promise<AuthResult> {
    if (USE_MOCK) return mockEngine.register(payload)
    return requestData<AuthResult>({
      url: '/api/v1/auth/register',
      method: 'POST',
      data: payload,
    })
  },

  async logout(): Promise<void> {
    if (USE_MOCK) return mockEngine.logout()
    await requestData<null>({
      url: '/api/v1/auth/logout',
      method: 'POST',
    })
  },

  getMe(): Promise<UserProfile> {
    if (USE_MOCK) return mockEngine.getMe()
    return requestData<UserProfile>({
      url: '/api/v1/users/me',
      method: 'GET',
    })
  },

  patchMe(payload: PatchProfileRequest): Promise<UserProfile> {
    if (USE_MOCK) return mockEngine.patchMe(payload)
    return requestData<UserProfile>({
      url: '/api/v1/users/me',
      method: 'PATCH',
      data: payload,
    })
  },

  createUploadToken(payload: UploadTokenRequest): Promise<UploadTokenResult> {
    if (USE_MOCK) return mockEngine.createUploadToken(payload)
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
      return mockEngine.simulateDirectUpload({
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
