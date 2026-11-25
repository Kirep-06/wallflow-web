<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUp, Flame, Hash, Search, X } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import CommunityFeed from '@/components/wallpaper/CommunityFeed.vue'
import CommunityHotSidebar from '@/components/wallpaper/CommunityHotSidebar.vue'
import CommunityLeftSidebar from '@/components/wallpaper/CommunityLeftSidebar.vue'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { TagItem, WallpaperSummary } from '@/types/api'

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

/** 当前选中的标签 ID（空串表示全站最新流） */
const activeTagId = ref('')
/** 记住通过搜索选中的非榜首标签，便于顶部横幅与右侧栏展示标签名 */
const selectedTagCache = ref<TagItem | null>(null)
/** 本地快速检索：关键词 + 画幅方向 */
const searchKeyword = ref('')
const orientationFilter = ref<0 | 1 | 2>(0) // 0=全部 1=横图 2=竖图

const hasLocalFilter = computed(
  () => Boolean(searchKeyword.value.trim()) || orientationFilter.value !== 0,
)

const filteredItems = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  return items.value.filter((item) => {
    if (orientationFilter.value === 1 && item.orientation !== 1) return false
    if (orientationFilter.value === 2 && item.orientation !== 2) return false
    if (kw) {
      const tagText = (item.tags ?? []).map((t) => t.name).join(' ')
      const hay = `${item.title} ${item.description ?? ''} ${item.author.nickname} ${tagText}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

/** 移动端发现抽屉（标签 / 热榜） */
const mobileDrawer = ref<'tags' | 'hot' | null>(null)

function handleSelectTagMobile(tag: TagItem | null): void {
  selectTag(tag)
  mobileDrawer.value = null
}

function resetLocalFilters(): void {
  searchKeyword.value = ''
  orientationFilter.value = 0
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

function syncFilterFromRoute(): void {
  activeTagId.value =
    typeof route.query.tag_id === 'string' ? route.query.tag_id.trim() : ''
  if (!activeTagId.value) {
    selectedTagCache.value = null
  }
}

async function fetchFirstPage(): Promise<void> {
  loading.value = true
  loadError.value = ''
  nextCursor.value = ''
  try {
    const page = await wallpaperService.listWallpapers({
      limit: 16,
      tag_id: activeTagId.value || undefined,
    })
    items.value = page.items
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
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
      limit: 16,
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
  if (activeTagId.value === nextId) return
  selectedTagCache.value = tag
  const query: Record<string, string> = {}
  if (nextId) query.tag_id = nextId
  void router.replace({ path: '/', query })
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
}

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch(
  () => route.query.tag_id,
  () => {
    syncFilterFromRoute()
    void fetchFirstPage()
  },
)

watch(
  () => authStore.sessionVersion,
  () => {
    void fetchFirstPage()
  },
)

onMounted(async () => {
  syncFilterFromRoute()
  await Promise.all([feedStore.ensureMetaLoaded(), fetchFirstPage()])
})
</script>

<template>
  <section class="gallery-container py-4 sm:py-5">
    <h1 class="sr-only">发现插画与图片社区</h1>

    <!-- 移动端/中小屏横向热门标签条 + 标签/热榜抽屉入口 -->
    <div class="mb-4 space-y-2.5 border-b border-white/[0.06] pb-3 lg:hidden">
      <div class="relative">
        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar pr-8">
          <button
            type="button"
            class="shrink-0 h-8 rounded-md px-3 text-sm font-medium transition-colors cursor-pointer"
            :class="
              !activeTagId
                ? 'bg-ink text-canvas'
                : 'text-ink-muted hover:text-ink hover:bg-white/[0.05]'
            "
            @click="selectTag(null)"
          >
            全部最新
          </button>
          <button
            v-for="tag in feedStore.hotTags.slice(0, 12)"
            :key="tag.id"
            type="button"
            class="shrink-0 h-8 rounded-md px-3 text-sm font-medium transition-colors cursor-pointer"
            :class="
              activeTagId === tag.id
                ? 'bg-ink text-canvas'
                : 'text-ink-muted hover:text-ink hover:bg-white/[0.05]'
            "
            @click="selectTag(tag)"
          >
            #{{ tag.name }}
          </button>
        </div>
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-canvas via-canvas/85 to-transparent"
        />
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-3 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
          @click="mobileDrawer = 'tags'"
        >
          <Hash class="h-3.5 w-3.5" />
          <span>{{ activeTag ? `标签：#${activeTag.name}` : '探索更多标签' }}</span>
        </button>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-surface px-3 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
          @click="mobileDrawer = 'hot'"
        >
          <Flame class="h-3.5 w-3.5 text-amber-300" />
          <span>近期热榜</span>
        </button>
      </div>
    </div>

    <!-- 三栏社区布局（左：热门标签与搜索 | 中：最新流/标签流 | 右：TopN 热榜） -->
    <div
      class="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_264px] xl:grid-cols-[272px_minmax(0,1fr)_304px] gap-5 xl:gap-6 items-start"
    >
      <!-- 左侧：热门标签导航（桌面端吸顶） -->
      <div class="hidden lg:flex lg:flex-col lg:sticky lg:top-[72px] h-[calc(100vh-92px)] gap-2.5">
        <CommunityLeftSidebar
          :tags="feedStore.hotTags"
          :active-tag-id="activeTagId"
          @select-tag="selectTag"
        />
        <div class="shrink-0 px-1.5 flex items-center justify-between text-[11px] text-ink-subtle">
          <span>柔风画廊 · 标签驱动原图社区</span>
          <button
            type="button"
            class="inline-flex items-center gap-1 hover:text-ink transition-colors cursor-pointer"
            @click="scrollToTop"
          >
            <ArrowUp class="h-3 w-3" />
            <span>顶部</span>
          </button>
        </div>
      </div>

      <!-- 中间：纯净社区帖子流 -->
      <div class="min-w-0">
        <!-- 轻量本地检索与画幅筛选条 -->
        <div
          class="mb-4 flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-surface px-3.5 py-2.5"
        >
          <div class="relative flex-1 min-w-0">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle"
            />
            <input
              v-model="searchKeyword"
              type="search"
              aria-label="搜索作品标题、创作者或标签"
              placeholder="搜索作品标题、创作者或标签..."
              class="w-full h-8 rounded-lg border border-white/[0.07] bg-canvas/80 pl-8 pr-8 text-xs text-ink placeholder:text-ink-subtle focus:border-white/25 focus:outline-none transition-colors"
            />
            <button
              v-if="searchKeyword"
              type="button"
              aria-label="清空搜索词"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
              @click="searchKeyword = ''"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              :aria-pressed="orientationFilter === 1"
              class="h-7 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer shrink-0"
              :class="
                orientationFilter === 1
                  ? 'border-white/25 bg-ink text-canvas'
                  : 'border-white/[0.08] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.07]'
              "
              @click="orientationFilter = orientationFilter === 1 ? 0 : 1"
            >
              横图
            </button>
            <button
              type="button"
              :aria-pressed="orientationFilter === 2"
              class="h-7 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer shrink-0"
              :class="
                orientationFilter === 2
                  ? 'border-white/25 bg-ink text-canvas'
                  : 'border-white/[0.08] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.07]'
              "
              @click="orientationFilter = orientationFilter === 2 ? 0 : 2"
            >
              竖图
            </button>
          </div>
        </div>

        <!-- 当前标签筛选状态条 -->
        <div
          v-if="activeTagId && activeTag"
          class="mb-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-surface px-4 py-2.5 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0 text-ink">
            <Hash class="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span class="truncate font-medium">
              正在查看标签：#{{ activeTag.name }}
            </span>
          </div>
          <button
            type="button"
            class="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-xs text-ink-muted hover:text-ink hover:bg-white/[0.09] transition-colors cursor-pointer"
            @click="selectTag(null)"
          >
            <X class="h-3 w-3" />
            <span>返回全部最新</span>
          </button>
        </div>

        <!-- 加载失败态 -->
        <EmptyState
          v-if="!loading && loadError && items.length === 0"
          title="作品加载失败"
          :description="loadError"
        >
          <template #action>
            <button
              type="button"
              class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
              @click="fetchFirstPage"
            >
              重新加载
            </button>
          </template>
        </EmptyState>

        <!-- 空态 -->
        <EmptyState
          v-else-if="!loading && items.length === 0"
          :title="activeTagId ? '该标签下暂无作品' : '暂无作品'"
          :description="
            activeTagId
              ? '换一个热门标签看看，或者去发布带有该标签的第一条作品。'
              : '成为第一位创作者，上传你的第一组原图作品吧。'
          "
        >
          <template #action>
            <button
              type="button"
              class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
              @click="activeTagId ? selectTag(null) : router.push('/upload')"
            >
              {{ activeTagId ? '查看全部最新' : '去投稿' }}
            </button>
          </template>
        </EmptyState>

        <!-- 筛选无匹配结果态 -->
        <EmptyState
          v-else-if="!loading && items.length > 0 && filteredItems.length === 0"
          title="没有匹配的作品"
          description="试试放宽关键词或横竖图筛选条件。"
        >
          <template #action>
            <button
              type="button"
              class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
              @click="resetLocalFilters"
            >
              重置筛选条件
            </button>
          </template>
        </EmptyState>

        <!-- 社区帖子流 -->
        <CommunityFeed
          v-else
          :items="filteredItems"
          :loading="loading"
          :loading-more="loadingMore"
          :has-more="hasMore && !hasLocalFilter"
          :end-text="activeTagId ? '已展示该标签下的全部作品' : '已展示全部最新作品'"
          @load-more="handleLoadMore"
          @update-item="handleUpdateItem"
        />
      </div>

      <!-- 右侧：全站 / 标签 TopN 热榜（桌面端吸顶且可独立滚动） -->
      <CommunityHotSidebar
        class="hidden lg:flex lg:sticky lg:top-[72px]"
        :active-tag="activeTag"
      />
    </div>

    <!-- 移动端底部抽屉：热门标签 / 近期热榜 -->
    <Teleport to="body">
      <div
        v-if="mobileDrawer"
        role="dialog"
        aria-modal="true"
        :aria-label="mobileDrawer === 'tags' ? '探索标签' : '近期热榜'"
        class="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-xs lg:hidden"
        @click.self="mobileDrawer = null"
      >
        <div
          class="flex flex-col max-h-[82vh] rounded-t-2xl border-t border-white/[0.1] bg-canvas p-4 gap-3"
        >
          <div class="flex items-center justify-between gap-3 shrink-0">
            <h2 class="text-sm font-semibold text-ink">
              {{ mobileDrawer === 'tags' ? '探索热门标签' : '近期热榜' }}
            </h2>
            <button
              type="button"
              aria-label="关闭抽屉"
              class="flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.1] bg-surface text-ink-muted hover:text-ink cursor-pointer"
              @click="mobileDrawer = null"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
            <CommunityLeftSidebar
              v-if="mobileDrawer === 'tags'"
              :tags="feedStore.hotTags"
              :active-tag-id="activeTagId"
              @select-tag="handleSelectTagMobile"
            />
            <CommunityHotSidebar
              v-else
              class="flex-1 min-h-0"
              :active-tag="activeTag"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>
