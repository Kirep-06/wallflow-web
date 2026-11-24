<script setup lang="ts">
import { reactive } from 'vue'
import { Flame, Hash, RotateCcw } from 'lucide-vue-next'
import type { CategoryItem, TagItem } from '@/types/api'

defineProps<{
  categories: CategoryItem[]
  hotTags: TagItem[]
  activeCategoryId: string
  activeTagId: string
}>()

const emit = defineEmits<{
  selectCategory: [id: string]
  selectTag: [id: string]
  reset: []
}>()

/** 记录加载失败的图标键，自动回退到字母/#占位 */
const failedIcons = reactive<Record<string, boolean>>({})

function markIconFailed(key: string): void {
  failedIcons[key] = true
}

const CATEGORY_TONES = [
  'bg-zinc-800 text-zinc-200 border-white/[0.12]',
  'bg-stone-800 text-stone-200 border-stone-400/20',
  'bg-[#1C1F24] text-zinc-200 border-white/[0.12]',
  'bg-[#211E1C] text-stone-200 border-amber-200/15',
  'bg-[#1B2120] text-zinc-200 border-emerald-200/15',
]

function categoryTone(index: number): string {
  return CATEGORY_TONES[index % CATEGORY_TONES.length] ?? CATEGORY_TONES[0]!
}

function rankClass(index: number): string {
  if (index === 0) return 'text-amber-400 font-bold'
  if (index === 1) return 'text-zinc-200 font-bold'
  if (index === 2) return 'text-orange-400 font-bold'
  return 'text-ink-subtle font-medium'
}
</script>

<template>
  <aside
    class="rounded-2xl border border-white/[0.07] bg-surface h-[calc(100vh-92px)] max-h-[760px] overflow-hidden grid grid-cols-[124px_minmax(0,1fr)] xl:grid-cols-[136px_minmax(0,1fr)]"
  >
    <!-- 左子栏：分类导航（独立滚动） -->
    <div
      class="border-r border-white/[0.06] bg-white/[0.015] overflow-y-auto no-scrollbar p-2.5 space-y-1.5"
    >
      <!-- 顶部“全部 / 热门”高亮胶囊 -->
      <button
        type="button"
        class="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-[13px] font-semibold transition-colors cursor-pointer"
        :class="
          !activeCategoryId && !activeTagId
            ? 'bg-white/[0.1] border border-white/[0.14] text-ink shadow-sm'
            : 'border border-transparent text-ink-muted hover:text-ink hover:bg-white/[0.05]'
        "
        @click="emit('selectCategory', '')"
      >
        <span
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06]"
        >
          <Flame class="h-3.5 w-3.5 text-amber-300" />
        </span>
        <span class="truncate">全部</span>
      </button>

      <!-- 分类列表 -->
      <div class="pt-1 space-y-0.5">
        <button
          v-for="(cat, idx) in categories"
          :key="cat.id"
          type="button"
          class="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-[13px] font-medium transition-colors cursor-pointer"
          :class="
            activeCategoryId === cat.id
              ? 'bg-white/[0.09] border border-white/[0.12] text-ink'
              : 'border border-transparent text-ink-muted hover:text-ink hover:bg-white/[0.04]'
          "
          @click="emit('selectCategory', cat.id)"
        >
          <img
            v-if="cat.icon_url && !failedIcons[`cat-${cat.id}`]"
            :src="cat.icon_url"
            :alt="cat.name"
            loading="lazy"
            class="h-6 w-6 shrink-0 rounded-full border border-white/[0.12] object-cover"
            @error="markIconFailed(`cat-${cat.id}`)"
          />
          <span
            v-else
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold"
            :class="categoryTone(idx)"
          >
            {{ cat.name.slice(0, 1) }}
          </span>
          <span class="truncate">{{ cat.name }}</span>
        </button>
      </div>
    </div>

    <!-- 右子栏：大家都在逛（热门标签榜，独立滚动） -->
    <div class="flex flex-col min-w-0 overflow-hidden">
      <!-- 固定标题头 -->
      <div class="px-3.5 pt-3.5 pb-2.5 shrink-0">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-[15px] font-bold text-ink tracking-tight truncate">大家都在逛</h2>
          <button
            v-if="activeCategoryId || activeTagId"
            type="button"
            class="shrink-0 inline-flex items-center gap-0.5 text-[11px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
            @click="emit('reset')"
          >
            <RotateCcw class="h-3 w-3" />
            <span>重置</span>
          </button>
        </div>
        <p class="text-[11px] text-ink-subtle mt-0.5 truncate">按近期热度排 · 热门标签</p>
      </div>

      <!-- 标签滚动列表 -->
      <div class="overflow-y-auto px-2.5 pb-3 space-y-1 flex-1">
        <button
          v-for="(tag, idx) in hotTags"
          :key="tag.id"
          type="button"
          class="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors cursor-pointer"
          :class="
            activeTagId === tag.id
              ? 'bg-white/[0.09] border border-white/[0.12]'
              : 'border border-transparent hover:bg-white/[0.04]'
          "
          @click="emit('selectTag', tag.id)"
        >
          <span class="w-4 shrink-0 text-center text-xs tabular-nums" :class="rankClass(idx)">
            {{ idx + 1 }}
          </span>

          <img
            v-if="tag.icon_url && !failedIcons[`tag-${tag.id}`]"
            :src="tag.icon_url"
            :alt="tag.name"
            loading="lazy"
            class="h-9 w-9 shrink-0 rounded-xl border border-white/[0.09] object-cover"
            @error="markIconFailed(`tag-${tag.id}`)"
          />
          <span
            v-else
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-canvas text-ink-muted"
          >
            <Hash class="h-4 w-4" />
          </span>

          <div class="min-w-0 flex-1">
            <p
              class="truncate text-[13px] font-medium leading-tight"
              :class="activeTagId === tag.id ? 'text-white' : 'text-ink'"
            >
              {{ tag.name }}
            </p>
            <p class="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
              共 {{ tag.use_count }} 帖
            </p>
          </div>
        </button>
      </div>
    </div>
  </aside>
</template>
