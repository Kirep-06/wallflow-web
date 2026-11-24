<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUp, Hash, ImagePlus, LayoutGrid, LayoutList, SlidersHorizontal, X } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommunityFeed from '@/components/wallpaper/CommunityFeed.vue'
import CommunityHotSidebar from '@/components/wallpaper/CommunityHotSidebar.vue'
import CommunityLeftSidebar from '@/components/wallpaper/CommunityLeftSidebar.vue'
import WallpaperGrid from '@/components/wallpaper/WallpaperGrid.vue'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'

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

/** 单维互斥筛选状态：categoryId 与 tagId 最多仅一个非空 */
const activeCategoryId = ref('')
const activeTagId = ref('')
const tagsPanelOpen = ref(false)

/** 视图模式：默认社区帖子流（feed），支持切回瀑布流图墙（grid） */
const VIEW_MODE_KEY = 'wallflow_discover_view'
const savedView = typeof window !== 'undefined' ? window.localStorage.getItem(VIEW_MODE_KEY) : null
const viewMode = ref<'feed' | 'grid'>(savedView === 'grid' ? 'grid' : 'feed')

function setViewMode(mode: 'feed' | 'grid'): void {
  viewMode.value = mode
  try {
    window.localStorage.setItem(VIEW_MODE_KEY, mode)
  } catch {
    // 忽略无痕模式存储限制
  }
}

const activeCategoryName = computed(
  () => feedStore.categories.find((c) => c.id === activeCategoryId.value)?.name ?? '',
)
const activeTagName = computed(
  () => feedStore.hotTags.find((t) => t.id === activeTagId.value)?.name ?? '',
)
const hasActiveFilter = computed(() => Boolean(activeCategoryId.value || activeTagId.value))

function syncFilterFromRoute(): void {
  const cat = typeof route.query.category_id === 'string' ? route.query.category_id.trim() : ''
  const tag = typeof route.query.tag_id === 'string' ? route.query.tag_id.trim() : ''
  // 单维互斥保护：若 URL 同时携带两者，优先 category_id
  if (cat) {
    activeCategoryId.value = cat
    activeTagId.value = ''
  } else if (tag) {
    activeCategoryId.value = ''
    activeTagId.value = tag
  } else {
    activeCategoryId.value = ''
    activeTagId.value = ''
  }
}

async function fetchFirstPage(): Promise<void> {
  loading.value = true
  loadError.value = ''
  nextCursor.value = ''
  try {
    const page = await wallpaperService.listWallpapers({
      limit: 16,
      category_id: activeCategoryId.value || undefined,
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
      category_id: activeCategoryId.value || undefined,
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

function selectCategory(id: string): void {
  if (activeCategoryId.value === id && !activeTagId.value) return
  const query = id ? { category_id: id } : {}
  void router.replace({ path: '/', query })
}

function selectTag(id: string): void {
  const nextId = activeTagId.value === id ? '' : id
  const query = nextId ? { tag_id: nextId } : {}
  void router.replace({ path: '/', query })
}

function resetFilters(): void {
  if (!hasActiveFilter.value) return
  void router.replace({ path: '/', query: {} })
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
}

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch(
  () => [route.query.category_id, route.query.tag_id],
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
    <h1 class="sr-only">发现精选壁纸</h1>

    <!-- 顶部横向筛选条（图墙模式全端展示；帖子模式仅中小屏展示，桌面端由左侧栏承载） -->
    <div
      class="mb-5 space-y-2.5"
      :class="viewMode === 'feed' ? 'lg:hidden' : ''"
    >
      <div class="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
        <!-- 分类横向流 -->
        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          <button
            type="button"
            class="shrink-0 h-8 rounded-md px-3 text-sm font-medium transition-colors cursor-pointer"
            :class="
              !activeCategoryId && !activeTagId
                ? 'bg-ink text-canvas'
                : 'text-ink-muted hover:text-ink hover:bg-white/[0.05]'
            "
            @click="selectCategory('')"
          >
            全部
          </button>
          <button
            v-for="cat in feedStore.categories"
            :key="cat.id"
            type="button"
            class="shrink-0 h-8 rounded-md px-3 text-sm font-medium transition-colors cursor-pointer"
            :class="
              activeCategoryId === cat.id
                ? 'bg-ink text-canvas'
                : 'text-ink-muted hover:text-ink hover:bg-white/[0.05]'
            "
            @click="selectCategory(cat.id)"
          >
            {{ cat.name }}
          </button>
        </div>

        <!-- 右侧：标签筛选开关与视图切换 -->
        <div class="flex shrink-0 items-center gap-1.5">
          <button
            v-if="hasActiveFilter"
            type="button"
            class="inline-flex items-center gap-1 h-8 rounded-md border border-white/[0.12] bg-white/[0.06] px-2.5 text-xs font-medium text-ink hover:bg-white/[0.1] transition-colors cursor-pointer"
            @click="resetFilters"
          >
            <span class="max-w-[96px] truncate">
              {{ activeTagName ? `#${activeTagName}` : activeCategoryName }}
            </span>
            <X class="h-3.5 w-3.5 text-ink-muted" />
          </button>

          <button
            type="button"
            :aria-expanded="tagsPanelOpen"
            class="inline-flex items-center gap-1.5 h-8 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer"
            :class="
              tagsPanelOpen || activeTagId
                ? 'border-white/25 bg-white/[0.09] text-ink'
                : 'border-white/[0.08] bg-white/[0.03] text-ink-muted hover:text-ink hover:border-white/20'
            "
            @click="tagsPanelOpen = !tagsPanelOpen"
          >
            <SlidersHorizontal class="h-3.5 w-3.5" />
            <span>标签</span>
          </button>

          <!-- 视图模式切换：社区帖子流 / 画廊瀑布流 -->
          <div
            class="inline-flex items-center h-8 rounded-md border border-white/[0.08] bg-white/[0.03] p-0.5"
            role="group"
            aria-label="切换浏览模式"
          >
            <button
              type="button"
              title="社区帖子模式"
              class="inline-flex items-center gap-1 h-7 rounded px-2 text-xs font-medium transition-colors cursor-pointer"
              :class="
                viewMode === 'feed'
                  ? 'bg-ink text-canvas'
                  : 'text-ink-muted hover:text-ink'
              "
              @click="setViewMode('feed')"
            >
              <LayoutList class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">帖子</span>
            </button>
            <button
              type="button"
              title="画廊图墙模式"
              class="inline-flex items-center gap-1 h-7 rounded px-2 text-xs font-medium transition-colors cursor-pointer"
              :class="
                viewMode === 'grid'
                  ? 'bg-ink text-canvas'
                  : 'text-ink-muted hover:text-ink'
              "
              @click="setViewMode('grid')"
            >
              <LayoutGrid class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">图墙</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 渐进展开：热门标签条 -->
      <div
        v-if="tagsPanelOpen || activeTagId"
        class="flex flex-wrap items-center gap-1.5 pt-0.5"
      >
        <span class="inline-flex items-center gap-1 text-xs text-ink-subtle mr-1">
          <Hash class="h-3.5 w-3.5" />
          <span>按标签筛选（单选）</span>
        </span>
        <button
          v-for="tag in feedStore.hotTags"
          :key="tag.id"
          type="button"
          class="h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer"
          :class="
            activeTagId === tag.id
              ? 'bg-ink text-canvas'
              : 'bg-surface text-ink-muted border border-white/[0.07] hover:border-white/20 hover:text-ink'
          "
          @click="selectTag(tag.id)"
        >
          #{{ tag.name }}
        </button>
      </div>
    </div>

    <!-- 模式 A：三栏壁纸社区布局（左：分类|标签双栏 | 中：帖子流 | 右：TopN 热榜） -->
    <div
      v-if="viewMode === 'feed'"
      class="grid grid-cols-1 lg:grid-cols-[316px_minmax(0,1fr)_252px] xl:grid-cols-[356px_minmax(0,1fr)_296px] gap-5 xl:gap-6 items-start"
    >
      <!-- 左侧：分类 & 热门标签双分栏通到底（桌面端吸顶） -->
      <div class="hidden lg:flex lg:flex-col lg:sticky lg:top-[72px] h-[calc(100vh-92px)] gap-2.5">
        <CommunityLeftSidebar
          :categories="feedStore.categories"
          :hot-tags="feedStore.hotTags"
          :active-category-id="activeCategoryId"
          :active-tag-id="activeTagId"
          @select-category="selectCategory"
          @select-tag="selectTag"
          @reset="resetFilters"
        />
        <div class="shrink-0 px-1.5 flex items-center justify-between text-[11px] text-ink-subtle">
          <span>WallFlow · 4K 原图社区</span>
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

      <!-- 中间：发帖引导 + 当前筛选状态 + 社区帖子流 -->
      <div class="min-w-0 space-y-4">
        <!-- 桌面端顶部轻量控制行：当前筛选 + 视图模式切换 -->
        <div class="hidden lg:flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-sm font-semibold text-ink">
              {{
                activeTagName
                  ? `#${activeTagName}`
                  : activeCategoryName
                    ? activeCategoryName
                    : '社区动态'
              }}
            </span>
            <button
              v-if="hasActiveFilter"
              type="button"
              class="inline-flex items-center gap-1 h-6 rounded-full border border-white/[0.12] bg-white/[0.06] px-2 text-[11px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
              @click="resetFilters"
            >
              <span>清除筛选</span>
              <X class="h-3 w-3" />
            </button>
          </div>

          <div
            class="inline-flex items-center h-8 rounded-lg border border-white/[0.08] bg-surface p-0.5"
            role="group"
            aria-label="切换浏览模式"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 h-7 rounded-md px-2.5 text-xs font-medium bg-ink text-canvas cursor-pointer"
              @click="setViewMode('feed')"
            >
              <LayoutList class="h-3.5 w-3.5" />
              <span>帖子</span>
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 h-7 rounded-md px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
              @click="setViewMode('grid')"
            >
              <LayoutGrid class="h-3.5 w-3.5" />
              <span>图墙</span>
            </button>
          </div>
        </div>

        <!-- 社区发帖快捷入口 -->
        <RouterLink
          to="/upload"
          class="group flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-surface px-4 py-3 sm:px-5 sm:py-3.5 hover:border-white/[0.14] hover:bg-surface-elevated transition-colors"
        >
          <div class="flex items-center gap-3 min-w-0">
            <UserAvatar
              :src="authStore.user?.avatar_url"
              :name="authStore.user?.nickname || '我'"
              size="sm"
            />
            <span
              class="text-sm text-ink-subtle group-hover:text-ink-muted transition-colors truncate"
            >
              分享你珍藏的高清壁纸，配一句心情发条帖子...
            </span>
          </div>
          <span
            class="shrink-0 inline-flex items-center gap-1.5 h-8 rounded-full bg-ink px-3.5 text-xs font-semibold text-canvas group-hover:bg-white transition-colors"
          >
            <ImagePlus class="h-3.5 w-3.5" />
            <span>发帖</span>
          </span>
        </RouterLink>

        <!-- 加载失败态 -->
        <EmptyState
          v-if="!loading && loadError && items.length === 0"
          title="壁纸加载失败"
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
          title="当前筛选下暂无帖子"
          description="换一个分类或标签试试，或者直接发布第一条壁纸帖子。"
        >
          <template #action>
            <button
              type="button"
              class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
              @click="resetFilters"
            >
              查看全部帖子
            </button>
          </template>
        </EmptyState>

        <!-- 社区帖子流 -->
        <CommunityFeed
          v-else
          :items="items"
          :loading="loading"
          :loading-more="loadingMore"
          :has-more="hasMore"
          end-text="已展示当前筛选下的全部社区帖子"
          @load-more="handleLoadMore"
          @update-item="handleUpdateItem"
        />
      </div>

      <!-- 右侧：TopN 帖子热榜（桌面端吸顶且可独立滚动） -->
      <CommunityHotSidebar class="hidden lg:flex lg:sticky lg:top-[72px]" />
    </div>

    <!-- 模式 B：全宽画廊瀑布流图墙 -->
    <template v-else>
      <EmptyState
        v-if="!loading && loadError && items.length === 0"
        title="壁纸加载失败"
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

      <EmptyState
        v-else-if="!loading && items.length === 0"
        title="当前筛选下暂无壁纸"
        description="换一个分类或标签试试，或者查看全站全部壁纸。"
      >
        <template #action>
          <button
            type="button"
            class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
            @click="resetFilters"
          >
            查看全部壁纸
          </button>
        </template>
      </EmptyState>

      <WallpaperGrid
        v-else
        :items="items"
        :loading="loading"
        :loading-more="loadingMore"
        :has-more="hasMore"
        end-text="已展示当前筛选下的全部壁纸"
        @load-more="handleLoadMore"
        @update-item="handleUpdateItem"
      />
    </template>
  </section>
</template>
