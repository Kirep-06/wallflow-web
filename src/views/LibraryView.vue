<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bookmark, Heart } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import WallpaperGrid from '@/components/wallpaper/WallpaperGrid.vue'
import { interactionService } from '@/services/interaction'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'

type LibraryTab = 'favorites' | 'likes'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToastStore()

const activeTab = computed<LibraryTab>(() => (route.query.tab === 'likes' ? 'likes' : 'favorites'))

const items = ref<WallpaperSummary[]>([])
const nextCursor = ref('')
const hasMore = ref(false)
const loading = ref(true)
const loadingMore = ref(false)

async function fetchList(): Promise<void> {
  loading.value = true
  nextCursor.value = ''
  try {
    const page =
      activeTab.value === 'favorites'
        ? await interactionService.listMyFavorites({ limit: 16 })
        : await interactionService.listMyLikes({ limit: 16 })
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
    const page =
      activeTab.value === 'favorites'
        ? await interactionService.listMyFavorites({ cursor: nextCursor.value, limit: 16 })
        : await interactionService.listMyLikes({ cursor: nextCursor.value, limit: 16 })
    const seen = new Set(items.value.map((w) => w.id))
    for (const w of page.items) {
      if (!seen.has(w.id)) {
        items.value.push(w)
        seen.add(w.id)
      }
    }
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

function switchTab(tab: LibraryTab): void {
  if (activeTab.value === tab) return
  void router.replace({ path: '/me/library', query: tab === 'likes' ? { tab: 'likes' } : {} })
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
}

/** 规范：在「我的收藏」取消收藏，或在「我赞过的」取消点赞后移出列表并提供撤销 */
function handleUnfavorited(id: string): void {
  if (activeTab.value !== 'favorites') return
  const index = items.value.findIndex((w) => w.id === id)
  if (index === -1) return
  const removed = items.value[index]!
  items.value = items.value.filter((w) => w.id !== id)
  toast.info('已从我的收藏移除', {
    label: '撤销',
    onClick: async () => {
      try {
        await interactionService.favoriteWallpaper(id)
        if (activeTab.value === 'favorites' && !items.value.some((w) => w.id === id)) {
          const restored: WallpaperSummary = {
            ...removed,
            is_favorited: true,
            fav_count: removed.fav_count + 1,
          }
          const copy = [...items.value]
          copy.splice(Math.min(index, copy.length), 0, restored)
          items.value = copy
        }
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err))
      }
    },
  })
}

function handleUnliked(id: string): void {
  if (activeTab.value !== 'likes') return
  const index = items.value.findIndex((w) => w.id === id)
  if (index === -1) return
  const removed = items.value[index]!
  items.value = items.value.filter((w) => w.id !== id)
  toast.info('已取消点赞', {
    label: '撤销',
    onClick: async () => {
      try {
        await interactionService.likeWallpaper(id)
        if (activeTab.value === 'likes' && !items.value.some((w) => w.id === id)) {
          const restored: WallpaperSummary = {
            ...removed,
            is_liked: true,
            like_count: removed.like_count + 1,
          }
          const copy = [...items.value]
          copy.splice(Math.min(index, copy.length), 0, restored)
          items.value = copy
        }
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err))
      }
    },
  })
}

watch(activeTab, () => void fetchList())
watch(
  () => authStore.sessionVersion,
  () => {
    if (authStore.isAuthenticated) void fetchList()
  },
)

onMounted(() => void fetchList())
</script>

<template>
  <section class="gallery-container py-5 sm:py-7">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
      <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
        收藏与赞过
      </h1>

      <!-- Tab 切换 -->
      <div
        role="tablist"
        aria-label="个人壁纸库分类"
        class="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'favorites'"
          class="inline-flex items-center gap-1.5 h-8 rounded-md px-3.5 text-sm font-medium transition-colors cursor-pointer"
          :class="
            activeTab === 'favorites'
              ? 'bg-ink text-canvas'
              : 'text-ink-muted hover:text-ink'
          "
          @click="switchTab('favorites')"
        >
          <Bookmark class="h-3.5 w-3.5" />
          <span>我的收藏</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'likes'"
          class="inline-flex items-center gap-1.5 h-8 rounded-md px-3.5 text-sm font-medium transition-colors cursor-pointer"
          :class="
            activeTab === 'likes'
              ? 'bg-ink text-canvas'
              : 'text-ink-muted hover:text-ink'
          "
          @click="switchTab('likes')"
        >
          <Heart class="h-3.5 w-3.5" />
          <span>我赞过的</span>
        </button>
      </div>
    </div>

    <EmptyState
      v-if="!loading && items.length === 0"
      :title="activeTab === 'favorites' ? '你的收藏夹还是空的' : '还没有赞过的壁纸'"
      :description="
        activeTab === 'favorites'
          ? '浏览画廊时点击收藏图标，喜欢的壁纸会整理在这里。'
          : '给喜欢的作品点个赞，所有赞过的壁纸都会汇总在这里。'
      "
    >
      <template #icon>
        <Bookmark v-if="activeTab === 'favorites'" class="h-5 w-5 text-ink-muted" />
        <Heart v-else class="h-5 w-5 text-ink-muted" />
      </template>
      <template #action>
        <RouterLink
          to="/"
          class="inline-flex items-center h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors"
        >
          去发现页逛逛
        </RouterLink>
      </template>
    </EmptyState>

    <WallpaperGrid
      v-else
      :items="items"
      :loading="loading"
      :loading-more="loadingMore"
      :has-more="hasMore"
      :end-text="activeTab === 'favorites' ? '已展示全部收藏壁纸' : '已展示全部赞过的壁纸'"
      @load-more="handleLoadMore"
      @update-item="handleUpdateItem"
      @unfavorited="handleUnfavorited"
      @unliked="handleUnliked"
    />
  </section>
</template>
