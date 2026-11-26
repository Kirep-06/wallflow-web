<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

defineOptions({ name: 'DiscoverView' })
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, Flame, Hash, Sparkles, X } from 'lucide-vue-next'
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
const orientationFilter = ref<0 | 1 | 2>(0)
const selectedTagCache = ref<TagItem | null>(null)
const hotShelfLoading = ref(false)
const tagStripRef = ref<HTMLElement | null>(null)
const hotShelfRef = ref<HTMLElement | null>(null)

function scrollHorizontal(el: HTMLElement | null, delta: number): void {
  el?.scrollBy({ left: delta, behavior: 'smooth' })
}

/** Pixiv 风格浅粉彩标签胶囊色板（文字均满足 WCAG AA ≥ 4.5:1） */
const TAG_PILL_STYLES = [
  'bg-[#EAF5FF] text-[#0065B3] hover:bg-[#D8EEFF]',
  'bg-[#FFF0F3] text-[#BD2044] hover:bg-[#FFE0E8]',
  'bg-[#ECFDF5] text-[#0B6E49] hover:bg-[#D7F7E8]',
  'bg-[#F4F0FF] text-[#5B35B0] hover:bg-[#E9E0FF]',
  'bg-[#FFF6E6] text-[#9A5500] hover:bg-[#FFEBCC]',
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
  let list = items.value
  if (orientationFilter.value !== 0) {
    list = list.filter((item) => item.orientation === orientationFilter.value)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return list
  return list.filter((item) => {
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
  () => [route.name, route.query.tag_id, route.query.q],
  () => {
    if (route.name !== 'discover') return
    const prevTag = activeTagId.value
    const prevQ = searchQuery.value
    syncFromRoute()
    if (activeTagId.value !== prevTag || searchQuery.value !== prevQ) {
      void fetchFirstPage()
    }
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
    <!-- 1. Pixiv 标志性顶部横向彩色标签条（带渐隐与桌面端顺滑滚动按钮） -->
    <div class="border-b border-line bg-white">
      <div class="gallery-container py-3">
        <div class="relative flex items-center">
          <button
            type="button"
            aria-label="向左滚动标签"
            class="hidden lg:inline-flex mr-1.5 h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
            @click="scrollHorizontal(tagStripRef, -320)"
          >
            <ChevronLeft class="h-4 w-4" />
          </button>

          <div class="relative min-w-0 flex-1">
            <div
              ref="tagStripRef"
              class="flex items-center gap-2 overflow-x-auto no-scrollbar pr-8"
            >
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
            <div
              aria-hidden="true"
              class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent"
            />
          </div>

          <button
            type="button"
            aria-label="向右滚动标签"
            class="hidden lg:inline-flex ml-1.5 h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
            @click="scrollHorizontal(tagStripRef, 320)"
          >
            <ChevronRight class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>

    <div class="gallery-container pt-6 space-y-10">
      <h1 v-if="isHomeOverview" class="sr-only">WallFlow · 发现精选插画与高清壁纸</h1>

      <!-- 2. 首页概览态：Pixiv 风格「排行榜」横向精选横排 -->
      <section v-if="isHomeOverview && (hotShelfLoading || hotTopTen.length > 0)" class="space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <Flame class="h-5 w-5 text-amber-500" />
            <h2 class="text-lg font-extrabold tracking-tight text-ink">排行榜 · 近期热门</h2>
          </div>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="向左滚动热门榜单"
              class="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
              @click="scrollHorizontal(hotShelfRef, -440)"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="向右滚动热门榜单"
              class="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
              @click="scrollHorizontal(hotShelfRef, 440)"
            >
              <ChevronRight class="h-4 w-4" />
            </button>
            <RouterLink
              to="/hot"
              class="inline-flex min-h-10 items-center gap-0.5 rounded-full px-2.5 text-xs font-bold text-ink-muted hover:bg-surface hover:text-accent transition-colors"
            >
              <span>查看完整榜单</span>
              <ChevronRight class="h-4 w-4" />
            </RouterLink>
          </div>
        </div>

        <div
          v-if="hotShelfLoading && hotTopTen.length === 0"
          class="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2"
        >
          <div v-for="n in 6" :key="n" class="w-[156px] sm:w-[192px] shrink-0 space-y-2">
            <div class="aspect-square w-full rounded-lg skeleton-shimmer" />
            <div class="h-4 w-4/5 rounded skeleton-shimmer" />
            <div class="h-3 w-1/2 rounded skeleton-shimmer" />
          </div>
        </div>

        <div v-else class="relative">
          <div
            ref="hotShelfRef"
            class="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2 pr-6"
          >
            <div
              v-for="(item, idx) in hotTopTen"
              :key="item.id"
              class="w-[156px] sm:w-[192px] shrink-0"
            >
              <PixivArtworkCard
                :item="item"
                :rank="idx + 1"
                @update="handleUpdateItem"
              />
            </div>
          </div>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent"
          />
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
        <div class="space-y-1">
          <h1 class="text-xl font-extrabold tracking-tight text-ink">
            搜索 “{{ searchQuery }}” 的结果
          </h1>
          <p class="text-xs text-ink-subtle tabular-nums">
            已在当前加载的 {{ items.length }} 件作品中匹配到 {{ displayItems.length }} 件
            <span v-if="hasMore">，可点击下方继续加载更多作品以扩大匹配范围</span>
          </p>
        </div>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1 rounded-full bg-surface px-3.5 text-xs font-bold text-ink-muted hover:text-ink transition-colors cursor-pointer"
          @click="clearSearch"
        >
          <X class="h-3.5 w-3.5" />
          <span>清除搜索</span>
        </button>
      </div>

      <!-- 5. 主作品网格区 -->
      <section class="space-y-4">
        <div v-if="isHomeOverview" class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <Sparkles class="h-5 w-5 text-accent" />
            <h2 class="text-lg font-extrabold tracking-tight text-ink">最新作品</h2>
          </div>

          <div class="flex items-center gap-3">
            <div class="inline-flex rounded-full bg-surface p-0.5" role="group" aria-label="按画幅筛选">
              <button
                v-for="opt in [
                  { value: 0 as const, label: '全部画幅' },
                  { value: 1 as const, label: '横屏' },
                  { value: 2 as const, label: '竖屏' },
                ]"
                :key="opt.value"
                type="button"
                class="h-8 rounded-full px-3 text-xs font-bold transition-colors cursor-pointer"
                :class="
                  orientationFilter === opt.value
                    ? 'bg-white text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                "
                @click="orientationFilter = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
            <span class="hidden md:inline text-xs text-ink-subtle">按发布时间倒序 · 原图无损展示</span>
          </div>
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
          :has-more="hasMore"
          :show-rank="Boolean(activeTag && tagSort === 'hot')"
          :end-text="activeTag ? '已展示该标签下的全部作品' : '已展示全部最新作品'"
          @load-more="handleLoadMore"
          @update-item="handleUpdateItem"
        />
      </section>
    </div>
  </section>
</template>
