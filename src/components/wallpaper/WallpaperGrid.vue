<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import type { WallpaperSummary } from '@/types/api'
import { clampWaterfallHeightRatio } from '@/utils/format'
import WallpaperCard from './WallpaperCard.vue'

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
    endText: '已经到底啦，去发现更多高清壁纸吧',
  },
)

const emit = defineEmits<{
  loadMore: []
  updateItem: [id: string, patch: Partial<WallpaperSummary>]
  unliked: [id: string]
  unfavorited: [id: string]
}>()

const containerRef = ref<HTMLElement | null>(null)
const columnCount = ref(4)

function updateColumnCount(width: number): void {
  if (width >= 1240) {
    columnCount.value = 4
  } else if (width >= 880) {
    columnCount.value = 3
  } else if (width >= 540) {
    columnCount.value = 2
  } else {
    columnCount.value = 1
  }
}

let resizeObserver: ResizeObserver | null = null
let resizeRafId: number | null = null

onMounted(() => {
  if (containerRef.value) {
    updateColumnCount(containerRef.value.clientWidth)
    resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (!width) return
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId)
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null
        updateColumnCount(width)
      })
    })
    resizeObserver.observe(containerRef.value)
  } else {
    updateColumnCount(window.innerWidth)
  }
})

onUnmounted(() => {
  if (resizeRafId !== null) cancelAnimationFrame(resizeRafId)
  resizeObserver?.disconnect()
})

interface IndexedEntry {
  item: WallpaperSummary
  index: number
}

/**
 * 稳定最短列分配：
 * 1. 首行严格自左向右展示（热门榜 #1 #2 #3 #4 排在最上方）；
 * 2. 翻页追加数据时，已有卡片所在列完全固定，零跳动。
 */
const columns = computed<IndexedEntry[][]>(() => {
  const count = Math.max(1, columnCount.value)
  const cols: IndexedEntry[][] = Array.from({ length: count }, () => [])
  const heights = new Array<number>(count).fill(0)

  props.items.forEach((item, index) => {
    let shortest = 0
    for (let c = 1; c < count; c++) {
      if (heights[c]! < heights[shortest]!) {
        shortest = c
      }
    }
    cols[shortest]!.push({ item, index })
    const ratio = clampWaterfallHeightRatio(item.width, item.height)
    heights[shortest] = heights[shortest]! + ratio + 0.08
  })

  return cols
})

const skeletonRatios = [
  '16 / 9',
  '3 / 4',
  '16 / 10',
  '1 / 1',
  '9 / 16',
  '16 / 9',
  '16 / 9',
  '4 / 5',
  '21 / 9',
  '16 / 9',
  '3 / 4',
  '16 / 9',
]

const skeletonColumns = computed<string[][]>(() => {
  const count = Math.max(1, columnCount.value)
  const cols: string[][] = Array.from({ length: count }, () => [])
  skeletonRatios.forEach((ratio, idx) => {
    cols[idx % count]!.push(ratio)
  })
  return cols
})
</script>

<template>
  <div ref="containerRef" class="w-full">
    <!-- 首次加载骨架屏 -->
    <div
      v-if="loading && items.length === 0"
      class="grid gap-4"
      :style="{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }"
    >
      <div v-for="(col, colIdx) in skeletonColumns" :key="colIdx" class="flex flex-col gap-4">
        <div
          v-for="(ratio, idx) in col"
          :key="idx"
          class="w-full rounded-lg skeleton-shimmer border border-white/[0.04]"
          :style="{ aspectRatio: ratio }"
        />
      </div>
    </div>

    <!-- 瀑布流内容 -->
    <template v-else-if="items.length > 0">
      <div
        class="grid gap-4 items-start"
        :style="{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }"
      >
        <div v-for="(col, colIdx) in columns" :key="colIdx" class="flex flex-col gap-4 min-w-0">
          <WallpaperCard
            v-for="entry in col"
            :key="entry.item.id"
            :item="entry.item"
            :rank="showRank ? entry.index + 1 : undefined"
            @update="(id, patch) => emit('updateItem', id, patch)"
            @unliked="(id) => emit('unliked', id)"
            @unfavorited="(id) => emit('unfavorited', id)"
          />
        </div>
      </div>

      <!-- 底部加载更多 / 收尾提示 -->
      <div class="mt-10 mb-4 flex justify-center">
        <button
          v-if="hasMore"
          type="button"
          :disabled="loadingMore"
          class="inline-flex items-center gap-2 h-9 rounded-md border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-medium text-ink hover:bg-white/[0.09] hover:border-white/20 transition-colors cursor-pointer disabled:opacity-60"
          @click="emit('loadMore')"
        >
          <Loader2 v-if="loadingMore" class="h-4 w-4 animate-spin text-ink-muted" />
          <span>{{ loadingMore ? '正在加载更多...' : '加载更多壁纸' }}</span>
        </button>

        <div v-else class="flex items-center gap-3 text-xs text-ink-subtle">
          <span class="h-px w-8 bg-white/[0.08]" />
          <span>{{ endText }}</span>
          <span class="h-px w-8 bg-white/[0.08]" />
        </div>
      </div>
    </template>
  </div>
</template>
