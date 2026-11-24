<script setup lang="ts">
import { computed, ref } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import CommunityPostCard from '@/components/wallpaper/CommunityPostCard.vue'
import WallpaperLightbox from '@/components/wallpaper/WallpaperLightbox.vue'
import { interactionService } from '@/services/interaction'
import { wallpaperService } from '@/services/wallpaper'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperImageItem, WallpaperSummary } from '@/types/api'

withDefaults(
  defineProps<{
    items: WallpaperSummary[]
    loading?: boolean
    loadingMore?: boolean
    hasMore?: boolean
    endText?: string
    showRank?: boolean
  }>(),
  {
    loading: false,
    loadingMore: false,
    hasMore: false,
    endText: '已经到底啦，去发一条你的壁纸帖子吧',
    showRank: false,
  },
)

const emit = defineEmits<{
  loadMore: []
  updateItem: [id: string, patch: Partial<WallpaperSummary>]
}>()

const feedStore = useFeedStore()
const toast = useToastStore()

const previewItem = ref<WallpaperSummary | null>(null)
const previewImages = ref<WallpaperImageItem[]>([])
const previewIndex = ref(0)

const activePreviewImage = computed(() => previewImages.value[previewIndex.value] ?? null)
const previewSrc = computed(
  () => activePreviewImage.value?.raw_url || activePreviewImage.value?.thumb_url || previewItem.value?.thumb_url || '',
)
const previewResolution = computed(() => {
  const img = activePreviewImage.value
  if (img) return `${img.width} × ${img.height}`
  return previewItem.value ? `${previewItem.value.width} × ${previewItem.value.height}` : ''
})

async function handlePreview(item: WallpaperSummary, index: number): Promise<void> {
  previewItem.value = item
  if (item.images && item.images.length > 0) {
    previewImages.value = item.images
  } else {
    previewImages.value = [
      {
        id: item.id,
        sort_no: 0,
        thumb_url: item.thumb_url,
        raw_url: item.thumb_url,
        width: item.width,
        height: item.height,
        orientation: item.orientation,
        is_4k: item.is_4k,
        size_bytes: 0,
        mime: 'image/webp',
      },
    ]
  }
  previewIndex.value = Math.max(0, Math.min(index, previewImages.value.length - 1))

  // 若列表未携带 raw_url，异步拉取详情补全原图地址
  if (!activePreviewImage.value?.raw_url || activePreviewImage.value.raw_url === activePreviewImage.value.thumb_url) {
    try {
      const detail = await wallpaperService.getWallpaperDetail(item.id)
      if (previewItem.value?.id === item.id && detail.images && detail.images.length > 0) {
        previewImages.value = detail.images
      }
    } catch {
      // 保持缩略图可读
    }
  }
}

function handlePrev(): void {
  if (previewImages.value.length <= 1) return
  previewIndex.value = (previewIndex.value - 1 + previewImages.value.length) % previewImages.value.length
}

function handleNext(): void {
  if (previewImages.value.length <= 1) return
  previewIndex.value = (previewIndex.value + 1) % previewImages.value.length
}

function handleLightboxDownload(): void {
  if (!previewItem.value || !previewSrc.value) return
  const item = previewItem.value
  const img = activePreviewImage.value
  const mime = img?.mime || 'image/webp'
  const ext = mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp'
  const w = img?.width ?? item.width
  const h = img?.height ?? item.height

  const link = document.createElement('a')
  link.href = previewSrc.value
  link.download = `${item.title}-${previewIndex.value + 1}-${w}x${h}.${ext}`
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  interactionService.recordDownload(item.id)
  const nextCount = item.download_count + 1
  emit('updateItem', item.id, { download_count: nextCount })
  feedStore.syncHotItem(item.id, { download_count: nextCount })
  toast.success('原图下载已开始')
}
</script>

<template>
  <div class="w-full space-y-5">
    <!-- 骨架屏 -->
    <template v-if="loading && items.length === 0">
      <div
        v-for="n in 3"
        :key="n"
        class="rounded-2xl border border-white/[0.07] bg-surface p-5 sm:p-6 space-y-4"
      >
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="h-12 w-12 rounded-full skeleton-shimmer" />
            <div class="space-y-2">
              <div class="h-4 w-32 rounded skeleton-shimmer" />
              <div class="h-3 w-48 rounded skeleton-shimmer" />
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <div class="h-10 w-10 rounded-full skeleton-shimmer" />
            <div class="h-10 w-10 rounded-full skeleton-shimmer" />
            <div class="h-10 w-10 rounded-full skeleton-shimmer" />
          </div>
        </div>
        <div class="h-5 w-52 rounded skeleton-shimmer" />
        <div class="h-72 w-64 rounded-xl skeleton-shimmer" />
        <div class="flex items-center justify-between pt-2">
          <div class="h-8 w-36 rounded-full skeleton-shimmer" />
          <div class="h-8 w-24 rounded-full skeleton-shimmer" />
        </div>
      </div>
    </template>

    <!-- 帖子列表 -->
    <template v-else>
      <CommunityPostCard
        v-for="(item, index) in items"
        :key="item.id"
        :item="item"
        :rank="showRank ? index + 1 : undefined"
        @update-item="(id, patch) => emit('updateItem', id, patch)"
        @preview="handlePreview"
      />

      <!-- 底部加载更多 / 到底提示 -->
      <div class="pt-2 pb-6 flex justify-center">
        <button
          v-if="hasMore"
          type="button"
          :disabled="loadingMore"
          class="inline-flex items-center gap-2 h-9 rounded-full border border-white/[0.1] bg-surface px-5 text-xs font-medium text-ink hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-60"
          @click="emit('loadMore')"
        >
          <Loader2 v-if="loadingMore" class="h-3.5 w-3.5 animate-spin" />
          <span>{{ loadingMore ? '正在加载更多帖子...' : '加载更多社区帖子' }}</span>
        </button>
        <p v-else-if="items.length > 0" class="text-xs text-ink-subtle">
          {{ endText }}
        </p>
      </div>
    </template>

    <!-- 全屏灯箱预览（支持多图左右切换） -->
    <WallpaperLightbox
      v-if="previewItem"
      :open="Boolean(previewItem)"
      :src="previewSrc"
      :title="previewItem.title"
      :resolution="previewResolution"
      :current-index="previewIndex"
      :total="previewImages.length"
      @close="previewItem = null"
      @download="handleLightboxDownload"
      @prev="handlePrev"
      @next="handleNext"
    />
  </div>
</template>
