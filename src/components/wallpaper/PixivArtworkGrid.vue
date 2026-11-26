<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import type { WallpaperSummary } from '@/types/api'
import PixivArtworkCard from './PixivArtworkCard.vue'

const props = withDefaults(
  defineProps<{
    items: WallpaperSummary[]
    loading?: boolean
    loadingMore?: boolean
    hasMore?: boolean
    showRank?: boolean
    endText?: string
  }>(),
  {
    loading: false,
    loadingMore: false,
    hasMore: false,
    showRank: false,
    endText: '已展示全部作品',
  },
)

const emit = defineEmits<{
  loadMore: []
  updateItem: [id: string, patch: Partial<WallpaperSummary>]
  unliked: [id: string]
}>()

const sentinelRef = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
let lastCountBeforeLoad = 0

function triggerLoadMore(): void {
  if (!props.hasMore || props.loading || props.loadingMore) return
  lastCountBeforeLoad = props.items.length
  emit('loadMore')
}

function checkSentinelVisible(): void {
  const el = sentinelRef.value
  if (!el || !props.hasMore || props.loading || props.loadingMore) return
  const rect = el.getBoundingClientRect()
  if (rect.top <= window.innerHeight + 420) {
    triggerLoadMore()
  }
}

function setupObserver(): void {
  observer?.disconnect()
  observer = null
  if (typeof IntersectionObserver === 'undefined' || !sentinelRef.value) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        triggerLoadMore()
      }
    },
    { rootMargin: '0px 0px 420px 0px' },
  )
  observer.observe(sentinelRef.value)
}

watch(sentinelRef, () => {
  setupObserver()
})

watch(
  () => props.loadingMore,
  async (now, prev) => {
    if (prev && !now && props.hasMore && props.items.length > lastCountBeforeLoad) {
      await nextTick()
      checkSentinelVisible()
    }
  },
)

onMounted(() => {
  setupObserver()
})

onUnmounted(() => {
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <div>
    <!-- 骨架屏 -->
    <div
      v-if="loading && items.length === 0"
      class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-6"
    >
      <div v-for="n in 18" :key="n" class="space-y-2">
        <div class="aspect-square w-full rounded-lg skeleton-shimmer" />
        <div class="h-4 w-4/5 rounded skeleton-shimmer" />
        <div class="flex items-center gap-1.5">
          <div class="h-5 w-5 rounded-full skeleton-shimmer" />
          <div class="h-3 w-1/2 rounded skeleton-shimmer" />
        </div>
      </div>
    </div>

    <!-- Pixiv 标准等宽方格画廊 -->
    <div
      v-else
      class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-6"
    >
      <PixivArtworkCard
        v-for="(item, index) in items"
        :key="item.id"
        :item="item"
        :rank="showRank ? index + 1 : undefined"
        @update="(id, patch) => emit('updateItem', id, patch)"
        @unliked="(id) => emit('unliked', id)"
      />
    </div>

    <!-- 底部自动无限滚动哨兵 -->
    <div v-if="!loading && items.length > 0" class="mt-10 flex justify-center min-h-10 items-center">
      <div
        v-if="hasMore"
        ref="sentinelRef"
        class="flex items-center justify-center gap-2 py-2 text-xs text-ink-subtle"
      >
        <template v-if="loadingMore">
          <Loader2 class="h-4 w-4 animate-spin text-accent" />
          <span>正在加载更多作品...</span>
        </template>
        <button
          v-else
          type="button"
          class="text-xs text-ink-subtle hover:text-ink transition-colors cursor-pointer"
          @click="triggerLoadMore"
        >
          下滑自动加载更多
        </button>
      </div>
      <p v-else class="text-xs text-ink-subtle">{{ endText }}</p>
    </div>
  </div>
</template>
