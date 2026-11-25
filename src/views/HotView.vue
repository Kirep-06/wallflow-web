<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

defineOptions({ name: 'HotView' })
import { Flame, RefreshCw } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import PixivArtworkGrid from '@/components/wallpaper/PixivArtworkGrid.vue'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'

const THROTTLE_MS = 60_000

const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const loading = ref(false)
const refreshing = ref(false)
const loadingMore = ref(false)
const updatedBanner = ref(false)
const loadError = ref('')

async function fetchFirstPage(options?: { manual?: boolean }): Promise<void> {
  const hasCache = feedStore.hotItems.length > 0
  loadError.value = ''
  if (options?.manual) {
    refreshing.value = true
  } else if (!hasCache) {
    loading.value = true
  }

  try {
    const res = await wallpaperService.listHotFeed({
      limit: 24,
      ifNoneMatch: feedStore.hotEtag || undefined,
    })

    if (res.notModified) {
      feedStore.hotLastFetchedAt = Date.now()
      if (options?.manual) {
        toast.info('当前已是最新排行榜')
      }
      return
    }

    const scrolledFar = window.scrollY > 420
    feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    if (options?.manual) {
      toast.success('排行榜已刷新')
    } else if (hasCache && scrolledFar) {
      updatedBanner.value = true
    }
  } catch (err) {
    const msg = getFriendlyErrorMessage(err)
    loadError.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function handleLoadMore(): Promise<void> {
  if (loadingMore.value || !feedStore.hotHasMore || !feedStore.hotNextCursor) return
  loadingMore.value = true
  try {
    const res = await wallpaperService.listHotFeed({
      cursor: feedStore.hotNextCursor,
      limit: 24,
    })
    if (!res.notModified) {
      feedStore.appendHotPage(res.page.items, res.page.next_cursor, res.page.has_more)
    }
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.INVALID_CURSOR) {
      toast.warning('排行榜已更新，正在为你加载最新榜单')
      feedStore.resetHotCache()
      void fetchFirstPage()
      return
    }
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

function handleManualRefresh(): void {
  if (refreshing.value) return
  void fetchFirstPage({ manual: true })
}

function scrollToTop(): void {
  updatedBanner.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  feedStore.syncHotItem(id, patch)
}

watch(
  () => authStore.sessionVersion,
  () => {
    feedStore.resetHotCache()
    void fetchFirstPage()
  },
)

onMounted(() => {
  const isStale = Date.now() - feedStore.hotLastFetchedAt >= THROTTLE_MS
  if (feedStore.hotItems.length === 0 || isStale) {
    void fetchFirstPage()
  }
})
</script>

<template>
  <section class="gallery-container py-6 sm:py-8">
    <!-- Pixiv 风格排行榜抬头 -->
    <div class="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
      <div class="flex items-center gap-2.5">
        <Flame class="h-6 w-6 text-amber-500" />
        <div class="flex items-baseline gap-3">
          <h1 class="text-2xl font-extrabold tracking-tight text-ink">排行榜</h1>
          <span class="text-xs font-medium text-ink-subtle">综合热门 Top 100 · 实时互动衰减排序</span>
        </div>
      </div>

      <button
        type="button"
        :disabled="refreshing"
        class="inline-flex items-center gap-1.5 h-9 rounded-full bg-surface hover:bg-surface-hover px-4 text-xs font-bold text-ink transition-colors cursor-pointer disabled:opacity-60"
        @click="handleManualRefresh"
      >
        <RefreshCw class="h-3.5 w-3.5 text-ink-muted" :class="refreshing ? 'animate-spin' : ''" />
        <span>{{ refreshing ? '刷新中...' : '刷新榜单' }}</span>
      </button>
    </div>

    <div
      v-if="updatedBanner"
      class="mb-6 flex items-center justify-between rounded-xl border border-accent/25 bg-[#EAF5FF] px-4 py-2.5 text-sm text-ink"
    >
      <span class="font-medium">新一期排行榜已更新</span>
      <button
        type="button"
        class="rounded-full bg-accent px-4 py-1 text-xs font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
        @click="scrollToTop"
      >
        回到顶部查看
      </button>
    </div>

    <EmptyState
      v-if="!loading && loadError && feedStore.hotItems.length === 0"
      title="排行榜加载失败"
      :description="loadError"
    >
      <template #action>
        <button
          type="button"
          class="h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
          @click="fetchFirstPage()"
        >
          重新加载
        </button>
      </template>
    </EmptyState>

    <EmptyState
      v-else-if="!loading && feedStore.hotItems.length === 0"
      title="排行榜暂无上榜作品"
      description="稍后刷新试试，或前往首页探索更多最新作品。"
    />

    <PixivArtworkGrid
      v-else
      :items="feedStore.hotItems"
      :loading="loading"
      :loading-more="loadingMore"
      :has-more="feedStore.hotHasMore"
      show-rank
      end-text="已展示全部 Top 100 热门作品"
      @load-more="handleLoadMore"
      @update-item="handleUpdateItem"
    />
  </section>
</template>
