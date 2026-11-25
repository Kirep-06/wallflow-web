<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import type { WallpaperSummary } from '@/types/api'
import PixivArtworkCard from './PixivArtworkCard.vue'

withDefaults(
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

    <!-- 底部加载更多 -->
    <div v-if="!loading && items.length > 0" class="mt-10 flex justify-center">
      <button
        v-if="hasMore"
        type="button"
        :disabled="loadingMore"
        class="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-surface hover:bg-surface-hover px-8 text-sm font-bold text-ink transition-colors cursor-pointer disabled:opacity-60"
        @click="emit('loadMore')"
      >
        <Loader2 v-if="loadingMore" class="h-4 w-4 animate-spin text-accent" />
        <span>{{ loadingMore ? '加载中...' : '查看更多作品' }}</span>
      </button>
      <p v-else class="text-xs text-ink-subtle">{{ endText }}</p>
    </div>
  </div>
</template>
