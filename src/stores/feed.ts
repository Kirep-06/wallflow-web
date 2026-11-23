import { ref } from 'vue'
import { defineStore } from 'pinia'
import { wallpaperService } from '@/services/wallpaper'
import type { CategoryItem, TagItem, WallpaperSummary } from '@/types/api'

export const useFeedStore = defineStore('feed', () => {
  const categories = ref<CategoryItem[]>([])
  const hotTags = ref<TagItem[]>([])
  const metaLoaded = ref(false)

  // M7 热门榜 Top 100 ETag / 304 显式托管状态
  const hotItems = ref<WallpaperSummary[]>([])
  const hotEtag = ref('')
  const hotNextCursor = ref('')
  const hotHasMore = ref(true)
  const hotLastFetchedAt = ref(0)

  async function ensureMetaLoaded(): Promise<void> {
    if (metaLoaded.value) return
    const [cats, tags] = await Promise.all([
      wallpaperService.listCategories(),
      wallpaperService.listTags({ limit: 18 }),
    ])
    categories.value = cats
    hotTags.value = tags
    metaLoaded.value = true
  }

  function resetHotCache(): void {
    hotItems.value = []
    hotEtag.value = ''
    hotNextCursor.value = ''
    hotHasMore.value = true
    hotLastFetchedAt.value = 0
  }

  function setHotFirstPage(items: WallpaperSummary[], nextCursor: string, hasMore: boolean, etag: string): void {
    hotItems.value = items
    hotNextCursor.value = nextCursor
    hotHasMore.value = hasMore
    hotEtag.value = etag
    hotLastFetchedAt.value = Date.now()
  }

  /** 翻页按 wallpaper.id 去重追加（兼容 5 分钟跨榜边界重复） */
  function appendHotPage(items: WallpaperSummary[], nextCursor: string, hasMore: boolean): void {
    const seen = new Set(hotItems.value.map((w) => w.id))
    for (const item of items) {
      if (!seen.has(item.id)) {
        hotItems.value.push(item)
        seen.add(item.id)
      }
    }
    hotNextCursor.value = nextCursor
    hotHasMore.value = hasMore
  }

  /** 同步热门榜缓存中单张壁纸的点赞/收藏/下载计数，保障返回 Tab 态一致 */
  function syncHotItem(id: string, patch: Partial<WallpaperSummary>): void {
    const target = hotItems.value.find((w) => w.id === id)
    if (target) {
      Object.assign(target, patch)
    }
  }

  return {
    categories,
    hotTags,
    metaLoaded,
    hotItems,
    hotEtag,
    hotNextCursor,
    hotHasMore,
    hotLastFetchedAt,
    ensureMetaLoaded,
    resetHotCache,
    setHotFirstPage,
    appendHotPage,
    syncHotItem,
  }
})
