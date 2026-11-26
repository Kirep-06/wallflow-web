<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RefreshCw } from 'lucide-vue-next'
import { wallpaperService } from '@/services/wallpaper'
import { useFeedStore } from '@/stores/feed'
import type { WallpaperSummary } from '@/types/api'

export interface ShowcaseArtwork {
  id: string
  title: string
  authorName: string
  imageUrl: string
}

const props = defineProps<{
  variant: 'login' | 'register'
  subtitle: string
  pinnedArtwork?: ShowcaseArtwork
}>()

const feedStore = useFeedStore()

const candidates = ref<ShowcaseArtwork[]>(props.pinnedArtwork ? [props.pinnedArtwork] : [])
const activeIndex = ref(0)
const imgLoaded = ref(false)
const imgError = ref(false)

const activeWork = computed<ShowcaseArtwork | null>(
  () => candidates.value[activeIndex.value] ?? null,
)

const displaySrc = computed(() => activeWork.value?.imageUrl ?? '')

function toShowcaseArtwork(item: WallpaperSummary): ShowcaseArtwork {
  return {
    id: item.id,
    title: item.title,
    authorName: item.author.nickname,
    imageUrl: item.thumb_url,
  }
}

function pickCandidates(list: WallpaperSummary[]): ShowcaseArtwork[] {
  const valid = list.filter((item) => Boolean(item.thumb_url))
  const portraits = valid.filter((item) => item.orientation === 2 || item.height > item.width)
  const pool = portraits.length >= 2 ? portraits : valid
  return pool.slice(0, 8).map(toShowcaseArtwork)
}

function applyCandidates(picked: ShowcaseArtwork[]): void {
  if (props.pinnedArtwork) {
    const rest = picked.filter((item) => item.id !== props.pinnedArtwork!.id)
    candidates.value = [props.pinnedArtwork, ...rest]
    activeIndex.value = 0
    return
  }
  candidates.value = picked
  activeIndex.value = picked.length > 1 && props.variant === 'register' ? 1 : 0
}

function nextArtwork(): void {
  if (candidates.value.length <= 1) return
  imgLoaded.value = false
  imgError.value = false
  activeIndex.value = (activeIndex.value + 1) % candidates.value.length
}

async function loadShowcase(): Promise<void> {
  if (feedStore.hotItems.length > 0) {
    const picked = pickCandidates(feedStore.hotItems)
    if (picked.length > 0) {
      applyCandidates(picked)
      return
    }
  }

  try {
    const hot = await wallpaperService.listHotFeed({ limit: 12 })
    if (!hot.notModified && hot.page.items.length > 0) {
      const picked = pickCandidates(hot.page.items)
      if (picked.length > 0) {
        applyCandidates(picked)
        return
      }
    }
  } catch {
    // 热榜不可用时静默回退最新流
  }

  try {
    const latest = await wallpaperService.listWallpapers({ limit: 12 })
    const picked = pickCandidates(latest.items)
    if (picked.length > 0) {
      applyCandidates(picked)
    }
  } catch {
    // 无图时使用内置渐变底板兜底
  }
}

watch(displaySrc, () => {
  imgLoaded.value = false
  imgError.value = false
})

onMounted(() => {
  void loadShowcase()
})
</script>

<template>
  <div
    class="group relative hidden md:flex md:col-span-5 flex-col justify-between p-7 overflow-hidden bg-gradient-to-br from-[#0D1B2E] via-[#102A49] to-[#081322]"
  >
    <!-- 柔和氛围光晕（图片加载前或无图时的优雅兜底） -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-accent/25 blur-3xl"
    />
    <div
      aria-hidden="true"
      class="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#38BDF8]/15 blur-3xl"
    />

    <!-- 站内精选壁纸背景 -->
    <img
      v-if="displaySrc && !imgError"
      :key="displaySrc"
      :src="displaySrc"
      :alt="activeWork?.title || 'WallFlow 精选作品'"
      class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
      :class="imgLoaded ? 'opacity-100' : 'opacity-0'"
      @load="imgLoaded = true"
      @error="imgError = true"
    />

    <!-- 底部渐进暗角保证文案高对比度可读 -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15"
    />

    <!-- 顶部栏：品牌标识 + 换一张 -->
    <div class="relative z-10 flex items-center justify-between gap-2">
      <span
        class="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-xs"
      >
        社区精选作品
      </span>

      <button
        v-if="candidates.length > 1"
        type="button"
        title="换一张精选作品"
        aria-label="换一张精选作品"
        class="flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white/85 backdrop-blur-xs opacity-75 group-hover:opacity-100 hover:bg-black/60 hover:text-white transition-all cursor-pointer"
        @click="nextArtwork"
      >
        <RefreshCw class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- 底部：品牌介绍 + 当前作品画师署名 -->
    <div class="relative z-10 space-y-3">
      <div class="space-y-1.5">
        <p class="text-lg font-extrabold tracking-tight text-white">WallFlow</p>
        <p class="text-xs leading-relaxed text-white/85">
          {{ subtitle }}
        </p>
      </div>

      <RouterLink
        v-if="activeWork && !imgError"
        :to="`/wallpapers/${activeWork.id}`"
        class="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-black/40 px-2.5 py-1.5 text-[11px] text-white/85 backdrop-blur-xs hover:bg-black/60 hover:text-white transition-colors"
      >
        <span class="truncate font-semibold">{{ activeWork.title }}</span>
        <span class="shrink-0 text-white/60">·</span>
        <span class="shrink-0 truncate max-w-[110px] text-white/75">{{ activeWork.authorName }}</span>
      </RouterLink>
    </div>
  </div>
</template>
