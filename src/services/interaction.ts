import { requestData } from '@/api/http'
import { mockEngine } from '@/mocks/mockEngine'
import type {
  CommentItem,
  CursorPageParams,
  FavoriteActionResult,
  LikeActionResult,
  PageData,
  WallpaperSummary,
} from '@/types/api'
import { USE_MOCK } from './config'

export const interactionService = {
  likeWallpaper(id: string): Promise<LikeActionResult> {
    if (USE_MOCK) return mockEngine.likeWallpaper(id)
    return requestData<LikeActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/like`,
      method: 'POST',
    })
  },

  unlikeWallpaper(id: string): Promise<LikeActionResult> {
    if (USE_MOCK) return mockEngine.unlikeWallpaper(id)
    return requestData<LikeActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/like`,
      method: 'DELETE',
    })
  },

  favoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    if (USE_MOCK) return mockEngine.favoriteWallpaper(id)
    return requestData<FavoriteActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/favorite`,
      method: 'POST',
    })
  },

  unfavoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    if (USE_MOCK) return mockEngine.unfavoriteWallpaper(id)
    return requestData<FavoriteActionResult>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}/favorite`,
      method: 'DELETE',
    })
  },

  /** fire-and-forget 上报原图下载，绝不阻断浏览器 CDN 下载 */
  recordDownload(id: string): void {
    const task = USE_MOCK
      ? mockEngine.recordDownload(id)
      : requestData<null>({
          url: `/api/v1/wallpapers/${encodeURIComponent(id)}/download`,
          method: 'POST',
        })
    void task.catch(() => {
      // 上报失败静默忽略
    })
  },

  listMyFavorites(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return mockEngine.listMyFavorites(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/users/me/favorites',
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },

  listMyLikes(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return mockEngine.listMyLikes(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/users/me/likes',
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },

  listComments(wallpaperId: string, params?: CursorPageParams): Promise<PageData<CommentItem>> {
    if (USE_MOCK) return mockEngine.listComments(wallpaperId, params)
    return requestData<PageData<CommentItem>>({
      url: `/api/v1/wallpapers/${encodeURIComponent(wallpaperId)}/comments`,
      method: 'GET',
      params: params?.cursor ? { cursor: params.cursor, limit: params.limit } : { limit: params?.limit },
    })
  },

  createComment(wallpaperId: string, content: string): Promise<CommentItem> {
    if (USE_MOCK) return mockEngine.createComment(wallpaperId, content)
    return requestData<CommentItem>({
      url: `/api/v1/wallpapers/${encodeURIComponent(wallpaperId)}/comments`,
      method: 'POST',
      data: { content },
    })
  },

  async deleteComment(commentId: string): Promise<void> {
    if (USE_MOCK) return mockEngine.deleteComment(commentId)
    await requestData<null>({
      url: `/api/v1/comments/${encodeURIComponent(commentId)}`,
      method: 'DELETE',
    })
  },
}
