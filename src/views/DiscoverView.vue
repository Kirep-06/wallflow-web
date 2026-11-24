<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUp, Hash, X } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import CommunityFeed from '@/components/wallpaper/CommunityFeed.vue'
import CommunityHotSidebar from '@/components/wallpaper/CommunityHotSidebar.vue'
import CommunityLeftSidebar from '@/components/wallpaper/CommunityLeftSidebar.vue'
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

/** 当前选中的大分类或小分类 ID（空串表示全站全部） */
const activeCategoryId = ref('')
/** 当前选中的标签 ID（从详情页 #tag 跳转传入） */
const activeTagId = ref('')

const parentCategories = computed(() =>
  feedStore.categories.filter((c) => !c.parent_id || c.parent_id === '0'),
)

const activeCategory = computed(
  () => feedStore.categories.find((c) => c.id === activeCategoryId.value) ?? null,
)

const activeTag = computed(
  () => feedStore.tags.find((t) => t.id === activeTagId.value) ?? null,
)

const activeChildCount = computed(() => {
  if (!activeCategory.value) return 0
  return feedStore.categories.filter((c) => c.parent_id === activeCategory.value?.id).length
})

function syncFilterFromRoute(): void {
  activeCategoryId.value =
    typeof route.query.category_id === 'string' ? route.query.category_id.trim() : ''
  activeTagId.value =
    typeof route.query.tag_id === 'string' ? route.query.tag_id.trim() : ''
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
  const query: Record<string, string> = {}
  if (id) query.category_id = id
  void router.replace({ path: '/', query })
}

function clearTagFilter(): void {
  if (!activeTagId.value) return
  const query: Record<string, string> = {}
  if (activeCategoryId.value) query.category_id = activeCategoryId.value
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
    <h1 class="sr-only">发现精选壁纸社区</h1>

    <!-- 移动端/中小屏横向大分类条（桌面端由左侧双分栏承载） -->
    <div class="mb-4 flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-white/[0.06] pb-3 lg:hidden">
      <button
        type="button"
        class="shrink-0 h-8 rounded-md px-3 text-sm font-medium transition-colors cursor-pointer"
        :class="
          !activeCategoryId
            ? 'bg-ink text-canvas'
            : 'text-ink-muted hover:text-ink hover:bg-white/[0.05]'
        "
        @click="selectCategory('')"
      >
        全部
      </button>
      <button
        v-for="cat in parentCategories"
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

    <!-- 三栏壁纸社区布局（左：大类|小类双分栏 | 中：纯净帖子流 | 右：模块介绍+专属TopN热榜） -->
    <div
      class="grid grid-cols-1 lg:grid-cols-[316px_minmax(0,1fr)_264px] xl:grid-cols-[356px_minmax(0,1fr)_304px] gap-5 xl:gap-6 items-start"
    >
      <!-- 左侧：大分类与小分类双分栏通到底（桌面端吸顶） -->
      <div class="hidden lg:flex lg:flex-col lg:sticky lg:top-[72px] h-[calc(100vh-92px)] gap-2.5">
        <CommunityLeftSidebar
          :categories="feedStore.categories"
          :active-category-id="activeCategoryId"
          @select-category="selectCategory"
        />
        <div class="shrink-0 px-1.5 flex items-center justify-between text-[11px] text-ink-subtle">
          <span>柔风壁纸 · 4K 原图社区</span>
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
        <!-- 标签筛选状态条 -->
        <div
          v-if="activeTagId"
          class="mb-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-surface px-4 py-2.5 text-xs"
        >
          <div class="flex items-center gap-2 min-w-0 text-ink">
            <Hash class="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span class="truncate font-medium">
              正在查看标签：{{ activeTag?.name ?? `标签 #${activeTagId}` }}
            </span>
          </div>
          <button
            type="button"
            class="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-xs text-ink-muted hover:text-ink hover:bg-white/[0.09] transition-colors cursor-pointer"
            @click="clearTagFilter"
          >
            <X class="h-3 w-3" />
            <span>清除筛选</span>
          </button>
        </div>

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
          title="当前板块暂无帖子"
          description="换一个大类或小板块看看，或者去发布该板块的第一条壁纸帖子。"
        >
          <template #action>
            <button
              type="button"
              class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
              @click="selectCategory('')"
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
          end-text="已展示当前板块下的全部社区帖子"
          @load-more="handleLoadMore"
          @update-item="handleUpdateItem"
        />
      </div>

      <!-- 右侧：模块介绍 + 模块专属 TopN 热榜（桌面端吸顶且可独立滚动） -->
      <CommunityHotSidebar
        class="hidden lg:flex lg:sticky lg:top-[72px]"
        :active-category="activeCategory"
        :child-count="activeChildCount"
      />
    </div>
  </section>
</template>
