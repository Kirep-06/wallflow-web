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

/** 规范：在「我的收藏」取消收藏，或在「我赞过的」取消点赞后直接移除对应卡片 */
function handleUnfavorited(id: string): void {
  if (activeTab.value === 'favorites') {
    items.value = items.value.filter((w) => w.id !== id)
    toast.info('已从我的收藏中移除')
  }
}

function handleUnliked(id: string): void {
  if (activeTab.value === 'likes') {
    items.value = items.value.filter((w) => w.id !== id)
    toast.info('已取消点赞并移出列表')
  }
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
  <section class="gallery-container py-6 sm:py-8">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F5F8]">
          收藏与赞过
        </h1>
        <p class="mt-1 text-xs sm:text-sm text-[#9AA4B2]">
          随时回味你珍藏与点赞过的 4K 高清壁纸，在卡片上取消互动后将即时移出列表
        </p>
      </div>

      <!-- Tab 切换胶囊 -->
      <div class="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#12151B] p-1">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-8 rounded-full px-4 text-sm font-medium transition cursor-pointer"
          :class="
            activeTab === 'favorites'
              ? 'bg-amber-400/18 text-amber-300 border border-amber-400/35'
              : 'text-[#9AA4B2] hover:text-white border border-transparent'
          "
          @click="switchTab('favorites')"
        >
          <Bookmark class="h-3.5 w-3.5" />
          <span>我的收藏</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-8 rounded-full px-4 text-sm font-medium transition cursor-pointer"
          :class="
            activeTab === 'likes'
              ? 'bg-rose-500/18 text-rose-300 border border-rose-400/35'
              : 'text-[#9AA4B2] hover:text-white border border-transparent'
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
          ? '浏览发现页或热门榜时，点击卡片右上角收藏图标即可把喜欢的壁纸收入囊中。'
          : '给打动你的作品点个红心，所有赞过的壁纸都会汇总在这里。'
      "
    >
      <template #icon>
        <Bookmark v-if="activeTab === 'favorites'" class="h-6 w-6 text-amber-400" />
        <Heart v-else class="h-6 w-6 text-rose-400" />
      </template>
      <template #action>
        <RouterLink
          to="/"
          class="inline-flex items-center h-10 rounded-full bg-[#F3F5F8] px-6 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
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
