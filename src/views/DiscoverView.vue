<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronRight, Flame, Hash, Sparkles, X } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import PixivArtworkCard from '@/components/wallpaper/PixivArtworkCard.vue'
import PixivArtworkGrid from '@/components/wallpaper/PixivArtworkGrid.vue'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { TagItem, WallpaperSummary } from '@/types/api'
import { formatCount } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const items = ref<WallpaperSummary[]>([])
const nextCursor = ref('')
const hasMore = ref(false)
const loading = ref(true)
const loadingMore = ref(false)
const loadError = ref('')

const activeTagId = ref('')
const searchQuery = ref('')
const tagSort = ref<'latest' | 'hot'>('latest')
const selectedTagCache = ref<TagItem | null>(null)
const hotShelfLoading = ref(false)

/** Pixiv 风格浅粉彩标签胶囊色板 */
const TAG_PILL_STYLES = [
  'bg-[#EAF5FF] text-[#0073C7] hover:bg-[#D8EEFF]',
  'bg-[#FFF0F3] text-[#C8284B] hover:bg-[#FFE0E8]',
  'bg-[#ECFDF5] text-[#0D7A52] hover:bg-[#D7F7E8]',
  'bg-[#F4F0FF] text-[#6039B8] hover:bg-[#E9E0FF]',
  'bg-[#FFF6E6] text-[#A85F00] hover:bg-[#FFEBCC]',
  'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]',
]

function tagPillClass(idx: number, isActive: boolean): string {
  if (isActive) return 'bg-accent text-white shadow-xs'
  return TAG_PILL_STYLES[idx % TAG_PILL_STYLES.length]!
}

const activeTag = computed<TagItem | null>(() => {
  if (!activeTagId.value) return null
  const inHot = feedStore.hotTags.find((t) => t.id === activeTagId.value)
  if (inHot) return inHot
  if (selectedTagCache.value?.id === activeTagId.value) return selectedTagCache.value
  for (const item of items.value) {
    const found = item.tags?.find((t) => t.id === activeTagId.value)
    if (found) return found
  }
  return { id: activeTagId.value, name: `标签 #${activeTagId.value}`, use_count: 0 }
})

const isHomeOverview = computed(() => !activeTagId.value && !searchQuery.value)
const hotTopTen = computed(() => feedStore.hotItems.slice(0, 10))

const displayItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return items.value
  return items.value.filter((item) => {
    const tagText = (item.tags ?? []).map((t) => t.name).join(' ')
    const hay = `${item.title} ${item.description ?? ''} ${item.author.nickname} ${tagText}`.toLowerCase()
    return hay.includes(q)
  })
})

function syncFromRoute(): void {
  const nextTag = typeof route.query.tag_id === 'string' ? route.query.tag_id.trim() : ''
  const nextQ = typeof route.query.q === 'string' ? route.query.q.trim() : ''
  if (nextTag !== activeTagId.value) {
    tagSort.value = 'latest'
  }
  activeTagId.value = nextTag
  searchQuery.value = nextQ
  if (!nextTag) selectedTagCache.value = null
}

async function ensureHotShelf(): Promise<void> {
  if (feedStore.hotItems.length > 0) return
  hotShelfLoading.value = true
  try {
    const res = await wallpaperService.listHotFeed({
      limit: 16,
      ifNoneMatch: feedStore.hotEtag || undefined,
    })
    if (!res.notModified) {
      feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    }
  } catch {
    // 热榜横排失败不阻断主最新流
  } finally {
    hotShelfLoading.value = false
  }
}

async function fetchFirstPage(): Promise<void> {
  loading.value = true
  loadError.value = ''
  nextCursor.value = ''
  try {
    if (activeTagId.value && tagSort.value === 'hot') {
      const page = await wallpaperService.listTagHot(activeTagId.value, 30)
      items.value = page.items
      nextCursor.value = ''
      hasMore.value = false
    } else {
      const page = await wallpaperService.listWallpapers({
        limit: 24,
        tag_id: activeTagId.value || undefined,
      })
      items.value = page.items
      nextCursor.value = page.next_cursor
      hasMore.value = page.has_more
    }
  } catch (err) {
    const msg = getFriendlyErrorMessage(err)
    loadError.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
  }
}

async function handleLoadMore(): Promise<void> {
  if (loadingMore.value || !hasMore.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await wallpaperService.listWallpapers({
      cursor: nextCursor.value,
      limit: 24,
      tag_id: activeTagId.value || undefined,
    })
    const seen = new Set(items.value.map((w) => w.id))
    for (const wp of page.items) {
      if (!seen.has(wp.id)) {
        items.value.push(wp)
        seen.add(wp.id)
      }
    }
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.INVALID_CURSOR) {
      toast.warning('列表已更新，正在为您重新加载')
      void fetchFirstPage()
      return
    }
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

function selectTag(tag: TagItem | null): void {
  const nextId = tag?.id ?? ''
  if (activeTagId.value === nextId && !searchQuery.value) return
  selectedTagCache.value = tag
  const query: Record<string, string> = {}
  if (nextId) query.tag_id = nextId
  void router.replace({ path: '/', query })
}

function clearSearch(): void {
  void router.replace({ path: '/' })
}

function switchTagSort(mode: 'latest' | 'hot'): void {
  if (tagSort.value === mode) return
  tagSort.value = mode
  void fetchFirstPage()
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
  feedStore.syncHotItem(id, patch)
}

watch(
  () => [route.query.tag_id, route.query.q],
  () => {
    syncFromRoute()
    void fetchFirstPage()
  },
)

watch(
  () => authStore.sessionVersion,
  () => {
    void fetchFirstPage()
    void ensureHotShelf()
  },
)

onMounted(async () => {
  syncFromRoute()
  await Promise.all([feedStore.ensureMetaLoaded(), ensureHotShelf(), fetchFirstPage()])
})
</script>

<template>
  <section class="pb-8">
    <!-- 1. Pixiv 标志性顶部横向彩色标签条 -->
    <div class="border-b border-line bg-white">
      <div class="gallery-container py-3">
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            class="shrink-0 h-9 rounded-lg px-4 text-xs font-bold transition-colors cursor-pointer"
            :class="
              !activeTagId && !searchQuery
                ? 'bg-accent text-white shadow-xs'
                : 'bg-surface text-ink-muted hover:bg-surface-hover hover:text-ink'
            "
            @click="selectTag(null)"
          >
            全部作品
          </button>

          <button
            v-for="(tag, idx) in feedStore.hotTags"
            :key="tag.id"
            type="button"
            class="shrink-0 h-9 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
            :class="tagPillClass(idx, activeTagId === tag.id)"
            @click="selectTag(tag)"
          >
            <span>#{{ tag.name }}</span>
          </button>
        </div>
      </div>
    </div>

    <div class="gallery-container pt-6 space-y-10">
      <!-- 2. 首页概览态：Pixiv 风格「排行榜」横向精选横排 -->
      <section v-if="isHomeOverview && (hotShelfLoading || hotTopTen.length > 0)" class="space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <Flame class="h-5 w-5 text-amber-500" />
            <h2 class="text-lg font-extrabold tracking-tight text-ink">排行榜 · 近期热门</h2>
          </div>
          <RouterLink
            to="/hot"
            class="inline-flex items-center gap-0.5 text-xs font-bold text-ink-muted hover:text-accent transition-colors"
          >
            <span>查看完整榜单</span>
            <ChevronRight class="h-4 w-4" />
          </RouterLink>
        </div>

        <div
          v-if="hotShelfLoading && hotTopTen.length === 0"
          class="flex gap-5 overflow-x-auto no-scrollbar pb-2"
        >
          <div v-for="n in 6" :key="n" class="w-[184px] shrink-0 space-y-2">
            <div class="aspect-square w-full rounded-lg skeleton-shimmer" />
            <div class="h-4 w-4/5 rounded skeleton-shimmer" />
            <div class="h-3 w-1/2 rounded skeleton-shimmer" />
          </div>
        </div>

        <div v-else class="flex gap-5 overflow-x-auto no-scrollbar pb-2">
          <div
            v-for="(item, idx) in hotTopTen"
            :key="item.id"
            class="w-[172px] sm:w-[192px] shrink-0"
          >
            <PixivArtworkCard
              :item="item"
              :rank="idx + 1"
              @update="handleUpdateItem"
            />
          </div>
        </div>
      </section>

      <!-- 3. 选中标签态：Pixiv 风格标签大标题 + 最新/热门切换 -->
      <div
        v-if="activeTag"
        class="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4"
      >
        <div class="flex items-baseline gap-3 min-w-0">
          <h1 class="inline-flex items-center gap-1.5 text-2xl font-extrabold tracking-tight text-ink truncate">
            <Hash class="h-6 w-6 text-accent shrink-0" />
            <span class="truncate">{{ activeTag.name }}</span>
          </h1>
          <span v-if="activeTag.use_count > 0" class="text-sm font-medium text-ink-subtle tabular-nums shrink-0">
            {{ formatCount(activeTag.use_count) }} 作品
          </span>
        </div>

        <div class="flex items-center gap-2">
          <div class="inline-flex rounded-full bg-surface p-1">
            <button
              type="button"
              class="h-8 rounded-full px-4 text-xs font-bold transition-colors cursor-pointer"
              :class="
                tagSort === 'latest'
                  ? 'bg-white text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              "
              @click="switchTagSort('latest')"
            >
              最新
            </button>
            <button
              type="button"
              class="h-8 rounded-full px-4 text-xs font-bold transition-colors cursor-pointer"
              :class="
                tagSort === 'hot'
                  ? 'bg-white text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              "
              @click="switchTagSort('hot')"
            >
              热门
            </button>
          </div>

          <button
            type="button"
            class="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-white px-3 text-xs font-bold text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer"
            @click="selectTag(null)"
          >
            <X class="h-3.5 w-3.5" />
            <span>全部作品</span>
          </button>
        </div>
      </div>

      <!-- 4. 搜索关键词态 -->
      <div
        v-else-if="searchQuery"
        class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
      >
        <h1 class="text-xl font-extrabold tracking-tight text-ink">
          搜索 “{{ searchQuery }}” 的结果
        </h1>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3.5 text-xs font-bold text-ink-muted hover:text-ink transition-colors cursor-pointer"
          @click="clearSearch"
        >
          <X class="h-3.5 w-3.5" />
          <span>清除搜索</span>
        </button>
      </div>

      <!-- 5. 主作品网格区 -->
      <section class="space-y-4">
        <div v-if="isHomeOverview" class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <Sparkles class="h-5 w-5 text-accent" />
            <h1 class="text-lg font-extrabold tracking-tight text-ink">最新作品</h1>
          </div>
          <span class="text-xs text-ink-subtle">按发布时间倒序 · 原图无损展示</span>
        </div>

        <EmptyState
          v-if="!loading && loadError && items.length === 0"
          title="作品加载失败"
          :description="loadError"
        >
          <template #action>
            <button
              type="button"
              class="h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
              @click="fetchFirstPage"
            >
              重新加载
            </button>
          </template>
        </EmptyState>

        <EmptyState
          v-else-if="!loading && displayItems.length === 0"
          :title="activeTag ? `#${activeTag.name} 下暂无作品` : '暂无作品'"
          :description="
            activeTag
              ? '换个热门标签逛逛，或者成为第一个为该标签投稿的画师。'
              : '还没有找到匹配的作品，去投稿你的第一张插画吧。'
          "
        >
          <template #action>
            <button
              type="button"
              class="h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
              @click="activeTag || searchQuery ? selectTag(null) : router.push('/upload')"
            >
              {{ activeTag || searchQuery ? '返回全部作品' : '立即投稿' }}
            </button>
          </template>
        </EmptyState>

        <PixivArtworkGrid
          v-else
          :items="displayItems"
          :loading="loading"
          :loading-more="loadingMore"
          :has-more="hasMore && !searchQuery"
          :show-rank="Boolean(activeTag && tagSort === 'hot')"
          :end-text="activeTag ? '已展示该标签下的全部作品' : '已展示全部最新作品'"
          @load-more="handleLoadMore"
          @update-item="handleUpdateItem"
        />
      </section>
    </div>
  </section>
</template>
