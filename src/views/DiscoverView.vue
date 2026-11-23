<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Hash, RotateCcw, Sparkles } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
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

/** 单维互斥筛选状态：categoryId 与 tagId 最多仅一个非空 */
const activeCategoryId = ref('')
const activeTagId = ref('')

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
    toast.error(getFriendlyErrorMessage(err))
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
      toast.warning('分页游标已失效，正在为您重新加载')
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
  <section class="gallery-container py-6 sm:py-8">
    <!-- 顶部极简标题与筛选胶囊 -->
    <div class="space-y-4 mb-6 sm:mb-7">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <Sparkles class="h-4 w-4 text-sky-400" />
            <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F5F8]">
              发现精选壁纸
            </h1>
          </div>
          <p class="mt-1 text-xs sm:text-sm text-[#9AA4B2]">
            汇集 4K 超清横屏、竖屏与带鱼屏原图，探索创作者最新灵感
          </p>
        </div>

        <button
          v-if="hasActiveFilter"
          type="button"
          class="inline-flex items-center gap-1.5 h-8 rounded-full border border-sky-400/30 bg-sky-400/10 px-3 text-xs font-medium text-sky-300 hover:bg-sky-400/15 transition cursor-pointer"
          @click="resetFilters"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          <span>
            重置筛选
            <template v-if="activeCategoryName">（{{ activeCategoryName }}）</template>
            <template v-else-if="activeTagName">（#{{ activeTagName }}）</template>
          </span>
        </button>
      </div>

      <!-- 10 个预置分类胶囊栏 -->
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          class="shrink-0 h-9 rounded-full px-4 text-sm font-medium transition-all cursor-pointer"
          :class="
            !activeCategoryId && !activeTagId
              ? 'bg-[#F3F5F8] text-[#0B0D10] shadow-sm'
              : 'bg-white/[0.04] text-[#9AA4B2] border border-white/[0.07] hover:bg-white/[0.08] hover:text-white'
          "
          @click="selectCategory('')"
        >
          全部
        </button>
        <button
          v-for="cat in feedStore.categories"
          :key="cat.id"
          type="button"
          class="shrink-0 h-9 rounded-full px-4 text-sm font-medium transition-all cursor-pointer"
          :class="
            activeCategoryId === cat.id
              ? 'bg-[#F3F5F8] text-[#0B0D10] shadow-sm'
              : 'bg-white/[0.04] text-[#9AA4B2] border border-white/[0.07] hover:bg-white/[0.08] hover:text-white'
          "
          @click="selectCategory(cat.id)"
        >
          {{ cat.name }}
        </button>
      </div>

      <!-- 热门标签单维互斥筛选栏 -->
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span class="shrink-0 inline-flex items-center gap-1 text-xs text-[#647082] mr-1">
          <Hash class="h-3.5 w-3.5" />
          <span>热门标签</span>
        </span>
        <button
          v-for="tag in feedStore.hotTags"
          :key="tag.id"
          type="button"
          class="shrink-0 h-7 rounded-lg px-2.5 text-xs font-medium transition-all cursor-pointer"
          :class="
            activeTagId === tag.id
              ? 'bg-sky-400/18 text-sky-300 border border-sky-400/45'
              : 'bg-[#12151B] text-[#8A95A5] border border-white/[0.06] hover:border-white/[0.15] hover:text-[#E5E9F0]'
          "
          @click="selectTag(tag.id)"
        >
          #{{ tag.name }}
        </button>
      </div>
    </div>

    <!-- 空态 -->
    <EmptyState
      v-if="!loading && items.length === 0"
      title="当前筛选下暂无壁纸"
      description="换一个分类或标签试试，或者重置筛选浏览全站最新高清壁纸。"
    >
      <template #action>
        <button
          type="button"
          class="h-9 rounded-full bg-[#F3F5F8] px-5 text-sm font-medium text-[#0B0D10] hover:bg-white transition cursor-pointer"
          @click="resetFilters"
        >
          查看全部壁纸
        </button>
      </template>
    </EmptyState>

    <!-- 瀑布流 -->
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
  </section>
</template>
