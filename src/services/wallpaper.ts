import { http, requestData } from '@/api/http'
import { mockEngine } from '@/mocks/mockEngine'
import type {
  ApiEnvelope,
  CategoryItem,
  CategoryList,
  CreateWallpaperRequest,
  CursorPageParams,
  HotFeedResult,
  ListWallpapersParams,
  PageData,
  TagItem,
  TagList,
  WallpaperDetail,
  WallpaperSummary,
} from '@/types/api'
import { USE_MOCK } from './config'

function cleanQuery(obj: Record<string, string | number | undefined>): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') {
      out[k] = v
    }
  }
  return out
}

export const wallpaperService = {
  async listCategories(): Promise<CategoryItem[]> {
    if (USE_MOCK) return mockEngine.listCategories()
    const res = await requestData<CategoryList>({
      url: '/api/v1/categories',
      method: 'GET',
    })
    return res.items
  },

  async listTags(params?: { q?: string; limit?: number }): Promise<TagItem[]> {
    if (USE_MOCK) return mockEngine.listTags(params)
    const res = await requestData<TagList>({
      url: '/api/v1/tags',
      method: 'GET',
      params: cleanQuery({ q: params?.q, limit: params?.limit }),
    })
    return res.items
  },

  listWallpapers(params?: ListWallpapersParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return mockEngine.listWallpapers(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/wallpapers',
      method: 'GET',
      params: cleanQuery({
        cursor: params?.cursor,
        limit: params?.limit,
        category_id: params?.category_id,
        tag_id: params?.tag_id,
      }),
    })
  },

  async listHotFeed(
    params?: CursorPageParams & { ifNoneMatch?: string; forceBump?: boolean },
  ): Promise<HotFeedResult> {
    if (USE_MOCK) return mockEngine.listHotFeed(params)
    const headers: Record<string, string> = {}
    if (!params?.cursor && params?.ifNoneMatch) {
      headers['If-None-Match'] = params.ifNoneMatch
    }
    const res = await http.get<ApiEnvelope<PageData<WallpaperSummary>>>('/api/v1/feed/hot', {
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
      headers,
      validateStatus: (s) => (s >= 200 && s < 300) || s === 304,
    })
    if (res.status === 304) {
      return { notModified: true }
    }
    const etag = typeof res.headers.etag === 'string' ? res.headers.etag : ''
    return {
      notModified: false,
      page: res.data.data,
      etag,
    }
  },

  listFollowingFeed(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    if (USE_MOCK) return mockEngine.listFollowingFeed(params)
    return requestData<PageData<WallpaperSummary>>({
      url: '/api/v1/feed/following',
      method: 'GET',
      params: cleanQuery({ cursor: params?.cursor, limit: params?.limit }),
    })
  },

  getWallpaperDetail(id: string): Promise<WallpaperDetail> {
    if (USE_MOCK) return mockEngine.getWallpaperDetail(id)
    return requestData<WallpaperDetail>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}`,
      method: 'GET',
    })
  },

  createWallpaper(payload: CreateWallpaperRequest): Promise<WallpaperDetail> {
    if (USE_MOCK) return mockEngine.createWallpaper(payload)
    return requestData<WallpaperDetail>({
      url: '/api/v1/wallpapers',
      method: 'POST',
      data: payload,
    })
  },

  async deleteWallpaper(id: string): Promise<void> {
    if (USE_MOCK) return mockEngine.deleteWallpaper(id)
    await requestData<null>({
      url: `/api/v1/wallpapers/${encodeURIComponent(id)}`,
      method: 'DELETE',
    })
  },
}
