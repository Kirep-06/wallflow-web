<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ChevronRight, FileText, Flame } from 'lucide-vue-next'
import { wallpaperService } from '@/services/wallpaper'
import { useFeedStore } from '@/stores/feed'
import type { WallpaperSummary } from '@/types/api'
import { formatCount } from '@/utils/format'

const feedStore = useFeedStore()
const loading = ref(false)

/** 取热门榜 Top 15，支持侧栏独立滚动浏览 */
const topItems = computed(() => feedStore.hotItems.slice(0, 15))
const topOne = computed(() => topItems.value[0] ?? null)
const restItems = computed(() => topItems.value.slice(1))

function calcHeat(item: WallpaperSummary): string {
  if (typeof item.hot_score === 'number' && item.hot_score >= 0) {
    return formatCount(item.hot_score)
  }
  const score =
    item.download_count * 12 + item.like_count * 18 + item.fav_count * 15 + item.comment_count * 10 + 36
  return formatCount(score)
}

function rankColor(rank: number): string {
  if (rank === 2) return 'text-zinc-200 font-bold'
  if (rank === 3) return 'text-orange-400 font-bold'
  return 'text-ink-subtle font-medium'
}

async function ensureHotLoaded(): Promise<void> {
  if (feedStore.hotItems.length > 0) return
  loading.value = true
  try {
    const res = await wallpaperService.listHotFeed({
      limit: 16,
      ifNoneMatch: feedStore.hotEtag || undefined,
    })
    if (!res.notModified) {
      feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    }
  } catch {
    // 侧栏热榜降级静默处理，不阻断主帖子流
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void ensureHotLoaded()
})
</script>

<template>
  <aside
    class="rounded-2xl border border-white/[0.07] bg-surface flex flex-col max-h-[calc(100vh-92px)] overflow-hidden"
  >
    <!-- 顶部标题胶囊 + 完整榜单入口 -->
    <div class="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
      <div
        class="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-ink"
      >
        <FileText class="h-3.5 w-3.5 text-ink-muted" />
        <span>帖子榜 · 近期热度</span>
      </div>

      <RouterLink
        to="/hot"
        class="inline-flex items-center gap-0.5 text-xs text-ink-subtle hover:text-ink transition-colors"
      >
        <span>完整榜</span>
        <ChevronRight class="h-3.5 w-3.5" />
      </RouterLink>
    </div>

    <!-- 可独立滚动的榜单内容 -->
    <div class="overflow-y-auto px-4 pb-4 flex-1">
      <!-- 骨架态 -->
      <div v-if="loading && topItems.length === 0" class="space-y-3">
        <div class="h-28 w-full rounded-xl skeleton-shimmer" />
        <div v-for="n in 6" :key="n" class="h-9 w-full rounded-lg skeleton-shimmer" />
      </div>

      <!-- 空态 -->
      <p v-else-if="topItems.length === 0" class="py-8 text-center text-xs text-ink-subtle">
        暂无热门榜单数据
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
          />
          <div
            class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent"
          />

          <!-- 左上角 Top 1 书签徽章 -->
          <span
            class="absolute top-0 left-3 inline-flex h-7 w-6 items-center justify-center bg-ink text-canvas text-xs font-bold shadow"
            style="clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)"
          >
            1
          </span>

          <!-- 底部标题与热度 -->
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
            <!-- 排名 -->
            <span
              class="w-5 shrink-0 text-center text-xs tabular-nums"
              :class="rankColor(idx + 2)"
            >
              {{ idx + 2 }}
            </span>

            <!-- 第 2、3 名附带圆角小缩略图（完全还原参考图层级） -->
            <img
              v-if="idx < 2"
              :src="item.thumb_url"
              :alt="item.title"
              loading="lazy"
              class="h-9 w-14 shrink-0 rounded-lg border border-white/[0.08] object-cover bg-[#070709]"
            />

            <!-- 标题 -->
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

            <!-- 热度 -->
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
  </aside>
</template>
