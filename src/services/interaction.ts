import { cleanQuery, requestData } from '@/api/http'
import type {
  CommentItem,
  CursorPageParams,
  FavoriteActionResult,
  LikeActionResult,
  PageData,
  WallpaperSummary,
} from '@/types/api'
import { loadMockEngine, USE_MOCK } from './config'

export const interactionService = {
  async likeWallpaper(id: string): Promise<LikeActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).likeWallpaper(id)
    return requestData<LikeActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/like`,
      method: 'POST',
    })
  },

  async unlikeWallpaper(id: string): Promise<LikeActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).unlikeWallpaper(id)
    return requestData<LikeActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/like`,
      method: 'DELETE',
    })
  },

  async favoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).favoriteWallpaper(id)
    return requestData<FavoriteActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/favorite`,
      method: 'POST',
    })
  },

  async unfavoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    if (USE_MOCK) return (await loadMockEngine()).unfavoriteWallpaper(id)
    return requestData<FavoriteActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/favorite`,
      method: 'DELETE',
    })
  },

  /** fire-and-forget 上报原图下载，绝不阻断浏览器 CDN 下载 */
  recordDownload(id: string): void {
    const task = USE_MOCK
      ? loadMockEngine().then((m) => m.recordDownload(id))
      : requestData<null>({
          url: `/api/v1/wallpapers/${encodeURIComponent(id)}/download`,
          method: 'POST',
        })
    void task.catch(() => {
      // 上报失败静默忽略
    })
  },

  async listMyFavorites(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return (await loadMockEngine()).listMyFavorites(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/users/me/favorites',
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  async listMyLikes(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return (await loadMockEngine()).listMyLikes(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/users/me/likes',
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  async listComments(
    wallpaperId: string,
    params?: CursorPageParams,
  ): Promise<PageData<CommentItem>> {
    if (USE_MOCK) return (await loadMockEngine()).listComments(wallpaperId, params)
    return requestData<PageData<CommentItem>>({
      url: `/api/v1/wallpapers/${encodeURIComponent(wallpaperId)}/comments`,
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  async createComment(wallpaperId: string, content: string): Promise<CommentItem> {
    if (USE_MOCK) return (await loadMockEngine()).createComment(wallpaperId, content)
    return requestData<CommentItem>({
      url: `/api/v1/wallpapers/${encodeURIComponent(wallpaperId)}/comments`,
      method: 'POST',
      data: { content },
    })
  },

  async deleteComment(commentId: string): Promise<void> {
    if (USE_MOCK) return (await loadMockEngine()).deleteComment(commentId)
    await requestData<null>({
      url: `/api/v1/comments/${encodeURIComponent(commentId)}`,
      method: 'DELETE',
    })
  },
}
