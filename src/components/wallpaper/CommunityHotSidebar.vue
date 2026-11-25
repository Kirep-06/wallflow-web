<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ChevronRight, FileText, Flame, Hash } from 'lucide-vue-next'
import { wallpaperService } from '@/services/wallpaper'
import { useFeedStore } from '@/stores/feed'
import type { TagItem, WallpaperSummary } from '@/types/api'
import { formatCount, formatHotScore } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    activeTag?: TagItem | null
  }>(),
  {
    activeTag: null,
  },
)

const feedStore = useFeedStore()
const loading = ref(false)
const loadError = ref(false)
const tagHotItems = ref<WallpaperSummary[]>([])

function calcHeatValue(item: WallpaperSummary): number {
  if (typeof item.hot_score === 'number' && item.hot_score > 0) {
    return item.hot_score
  }
  return item.download_count * 12 + item.like_count * 18 + item.fav_count * 15 + item.comment_count * 10 + 36
}

function calcHeat(item: WallpaperSummary): string {
  if (typeof item.hot_score === 'number' && item.hot_score > 0) {
    return formatHotScore(item.hot_score)
  }
  return formatCount(calcHeatValue(item))
}

/** 选中具体标签时展示该标签 Top10，否则展示全站 Top10 */
const topItems = computed(() => {
  const source = props.activeTag ? tagHotItems.value : feedStore.hotItems
  return [...source].sort((a, b) => calcHeatValue(b) - calcHeatValue(a)).slice(0, 10)
})
const topOne = computed(() => topItems.value[0] ?? null)
const restItems = computed(() => topItems.value.slice(1))

function rankColor(rank: number): string {
  if (rank === 2) return 'text-zinc-200 font-bold'
  if (rank === 3) return 'text-orange-400 font-bold'
  return 'text-ink-subtle font-medium'
}

function coverFocusClass(item: WallpaperSummary): string {
  return item.orientation === 2 ? 'object-[50%_22%]' : 'object-center'
}

async function ensureGlobalHotLoaded(): Promise<void> {
  if (feedStore.hotItems.length > 0) return
  loading.value = true
  loadError.value = false
  try {
    const res = await wallpaperService.listHotFeed({
      limit: 16,
      ifNoneMatch: feedStore.hotEtag || undefined,
    })
    if (!res.notModified) {
      feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    }
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function loadTagHot(tagId: string): Promise<void> {
  loading.value = true
  loadError.value = false
  try {
    const page = await wallpaperService.listTagHot(tagId, 10)
    tagHotItems.value = page.items
  } catch {
    tagHotItems.value = []
    loadError.value = true
  } finally {
    loading.value = false
  }
}

function handleRetryHot(): void {
  if (props.activeTag?.id) {
    void loadTagHot(props.activeTag.id)
  } else {
    void ensureGlobalHotLoaded()
  }
}

watch(
  () => props.activeTag?.id ?? '',
  (tagId) => {
    if (tagId) {
      void loadTagHot(tagId)
    } else {
      void ensureGlobalHotLoaded()
    }
  },
)

onMounted(() => {
  if (props.activeTag?.id) {
    void loadTagHot(props.activeTag.id)
  } else {
    void ensureGlobalHotLoaded()
  }
})
</script>

<template>
  <aside
    class="flex flex-col gap-3.5 max-h-[calc(100vh-92px)] overflow-y-auto no-scrollbar"
  >
    <!-- 1. 选中标签时展示轻量标签概览 -->
    <div
      v-if="activeTag"
      class="shrink-0 rounded-2xl border border-white/[0.07] bg-surface p-4 space-y-2"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 class="inline-flex items-center gap-1.5 text-[15px] font-bold text-ink tracking-tight truncate">
          <Hash class="h-4 w-4 text-ink-muted shrink-0" />
          <span class="truncate">{{ activeTag.name }}</span>
        </h2>
        <span class="shrink-0 text-xs text-ink-subtle tabular-nums">
          {{ formatCount(activeTag.use_count) }} 作品
        </span>
      </div>
      <p class="text-xs leading-relaxed text-ink-muted">
        当前浏览 #{{ activeTag.name }} 标签下的最新投稿与热门作品。
      </p>
    </div>

    <!-- 2. TopN 热榜卡片（全站或当前标签专属） -->
    <div
      class="rounded-2xl border border-white/[0.07] bg-surface flex flex-col min-h-0 overflow-hidden"
    >
      <div class="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <div
          class="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-ink truncate"
        >
          <FileText class="h-3.5 w-3.5 text-ink-muted shrink-0" />
          <span class="truncate">
            {{ activeTag ? `#${activeTag.name} · 热门榜` : '作品榜 · 近期热度' }}
          </span>
        </div>

        <RouterLink
          v-if="!activeTag"
          to="/hot"
          class="shrink-0 inline-flex items-center gap-0.5 text-xs text-ink-subtle hover:text-ink transition-colors"
        >
          <span>完整榜</span>
          <ChevronRight class="h-3.5 w-3.5" />
        </RouterLink>
      </div>

      <div class="overflow-y-auto px-4 pb-4 flex-1">
        <!-- 骨架态 -->
        <div v-if="loading && topItems.length === 0" class="space-y-3">
          <div class="h-28 w-full rounded-xl skeleton-shimmer" />
          <div v-for="n in 5" :key="n" class="h-9 w-full rounded-lg skeleton-shimmer" />
        </div>

        <!-- 失败态 -->
        <div v-else-if="loadError && topItems.length === 0" class="py-8 text-center space-y-2.5">
          <p class="text-xs text-ink-subtle">热榜加载失败</p>
          <button
            type="button"
            class="inline-flex h-7 items-center rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-xs text-ink hover:bg-white/[0.09] transition-colors cursor-pointer"
            @click="handleRetryHot"
          >
            重试
          </button>
        </div>

        <!-- 空态 -->
        <p v-else-if="topItems.length === 0" class="py-8 text-center text-xs text-ink-subtle">
          暂无热门作品
        </p>

        <!-- TopN 列表 -->
        <div v-else class="space-y-1">
          <!-- 第 1 名：大图封面卡片 -->
          <RouterLink
            v-if="topOne"
            :to="`/wallpapers/${topOne.id}`"
            class="group relative block h-32 w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#070709] mb-2"
          >
            <img
              :src="topOne.thumb_url"
              :alt="topOne.title"
              loading="lazy"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              :class="coverFocusClass(topOne)"
            />
            <div
              class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent"
            />

            <span
              class="absolute top-0 left-3 inline-flex h-7 w-6 items-center justify-center bg-black/85 border-x border-b border-amber-300/40 text-amber-300 text-xs font-bold shadow-md"
              style="clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)"
            >
              1
            </span>

            <div class="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
              <div class="flex items-baseline gap-2 min-w-0">
                <span class="text-lg font-extrabold italic leading-none text-white">1</span>
                <span class="truncate text-sm font-semibold text-white">
                  {{ topOne.title }}
                </span>
              </div>
              <span
                class="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-white/90 tabular-nums"
              >
                <Flame class="h-3.5 w-3.5 text-amber-300" />
                <span>{{ calcHeat(topOne) }}</span>
              </span>
            </div>
          </RouterLink>

          <!-- 第 2 ~ N 名 -->
          <div class="divide-y divide-white/[0.05]">
            <RouterLink
              v-for="(item, idx) in restItems"
              :key="item.id"
              :to="`/wallpapers/${item.id}`"
              class="group flex items-center gap-2.5 py-2.5 hover:bg-white/[0.03] -mx-2 px-2 rounded-lg transition-colors"
            >
              <span
                class="w-5 shrink-0 text-center text-xs tabular-nums"
                :class="rankColor(idx + 2)"
              >
                {{ idx + 2 }}
              </span>

              <img
                v-if="idx < 2"
                :src="item.thumb_url"
                :alt="item.title"
                loading="lazy"
                class="h-9 w-14 shrink-0 rounded-lg border border-white/[0.08] object-cover bg-[#070709]"
                :class="coverFocusClass(item)"
              />

              <span
                class="min-w-0 flex-1 truncate text-[13px] transition-colors"
                :class="
                  idx < 2
                    ? 'font-medium text-ink group-hover:text-white'
                    : 'text-ink-muted group-hover:text-ink'
                "
              >
                {{ item.title }}
              </span>

              <span
                class="shrink-0 inline-flex items-center gap-1 text-xs text-ink-subtle tabular-nums"
              >
                <Flame class="h-3 w-3 opacity-75" />
                <span>{{ calcHeat(item) }}</span>
              </span>
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>
