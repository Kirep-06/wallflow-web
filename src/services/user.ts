import { cleanQuery, requestData } from '@/api/http'
import type {
  CursorPageParams,
  FollowActionResult,
  FollowUserItem,
  PageData,
  PublicUserProfile,
  WallpaperSummary,
} from '@/types/api'
import { loadMockEngine, USE_MOCK } from './config'

export const userService = {
  async getUserPublicProfile(id: string): Promise<PublicUserProfile> {
    if (USE_MOCK) return (await loadMockEngine()).getUserPublicProfile(id)
    return requestData<PublicUserProfile>({
      url: `/api/v1/users/${encodeURIComponent(id)}`,
      method: 'GET',
    })
  },

  async listUserWallpapers(
    id: string,
    params?: CursorPageParams,
  ): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return (await loadMockEngine()).listUserWallpapers(id, params)
    return requestData<PageData<WallpaperSummary>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/wallpapers`,
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  async followUser(id: string): Promise<FollowActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).followUser(id)
    return requestData<FollowActionResult>({
      url: `/api/v1/users/${encodeURIComponent(id)}/follow`,
      method: 'POST',
    })
  },

  async unfollowUser(id: string): Promise<FollowActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).unfollowUser(id)
    return requestData<FollowActionResult>({
      url: `/api/v1/users/${encodeURIComponent(id)}/follow`,
      method: 'DELETE',
    })
  },

  async listUserFollowing(
    id: string,
    params?: CursorPageParams,
  ): Promise<PageData<FollowUserItem>> {
    if (USE_MOCK) return (await loadMockEngine()).listUserFollowing(id, params)
    return requestData<PageData<FollowUserItem>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/following`,
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  async listUserFollowers(
    id: string,
    params?: CursorPageParams,
  ): Promise<PageData<FollowUserItem>> {
    if (USE_MOCK) return (await loadMockEngine()).listUserFollowers(id, params)
    return requestData<PageData<FollowUserItem>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/followers`,
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },
}
