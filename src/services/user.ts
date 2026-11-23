import { requestData } from '@/api/http'
import { mockEngine } from '@/mocks/mockEngine'
import type {
  CursorPageParams,
  FollowActionResult,
  FollowUserItem,
  PageData,
  PublicUserProfile,
  WallpaperSummary,
} from '@/types/api'
import { USE_MOCK } from './config'

export const userService = {
  getUserPublicProfile(id: string): Promise<PublicUserProfile> {
    if (USE_MOCK) return mockEngine.getUserPublicProfile(id)
    return requestData<PublicUserProfile>({
      url: `/api/v1/users/${encodeURIComponent(id)}`,
      method: 'GET',
    })
  },

  listUserWallpapers(id: string, params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return mockEngine.listUserWallpapers(id, params)
    return requestData<PageData<WallpaperSummary>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/wallpapers`,
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },

  followUser(id: string): Promise<FollowActionResult> {
    if (USE_MOCK) return mockEngine.followUser(id)
    return requestData<FollowActionResult>({
      url: `/api/v1/users/${encodeURIComponent(id)}/follow`,
      method: 'POST',
    })
  },

  unfollowUser(id: string): Promise<FollowActionResult> {
    if (USE_MOCK) return mockEngine.unfollowUser(id)
    return requestData<FollowActionResult>({
      url: `/api/v1/users/${encodeURIComponent(id)}/follow`,
      method: 'DELETE',
    })
  },

  listUserFollowing(id: string, params?: CursorPageParams): Promise<PageData<FollowUserItem>> {
    if (USE_MOCK) return mockEngine.listUserFollowing(id, params)
    return requestData<PageData<FollowUserItem>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/following`,
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },

  listUserFollowers(id: string, params?: CursorPageParams): Promise<PageData<FollowUserItem>> {
    if (USE_MOCK) return mockEngine.listUserFollowers(id, params)
    return requestData<PageData<FollowUserItem>>({
      url: `/api/v1/users/${encodeURIComponent(id)}/followers`,
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },
}
