<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ChevronDown, Compass, Layers } from 'lucide-vue-next'
import type { CategoryItem } from '@/types/api'
import { formatCount } from '@/utils/format'

const props = defineProps<{
  categories: CategoryItem[]
  activeCategoryId: string
}>()

const emit = defineEmits<{
  selectCategory: [id: string]
}>()

/** 记录加载失败的图标键，自动回退到字母占位 */
const failedIcons = reactive<Record<string, boolean>>({})

function markIconFailed(key: string): void {
  failedIcons[key] = true
}

const isTopLevel = (cat: CategoryItem): boolean => !cat.parent_id || cat.parent_id === '0'

/** 一级大分类列表 */
const parentCategories = computed(() => props.categories.filter(isTopLevel))

/** 二级小分类（板块）列表 */
const allSubCategories = computed(() => props.categories.filter((c) => !isTopLevel(c)))

/** 当前选中的分类对象（可能是大类，也可能是小类） */
const selectedCategory = computed(
  () => props.categories.find((c) => c.id === props.activeCategoryId) ?? null,
)

/** 当前高亮的一级大分类（若选中了某个小类，自动归属到其父大类） */
const activeParent = computed<CategoryItem | null>(() => {
  if (!selectedCategory.value) return null
  if (isTopLevel(selectedCategory.value)) return selectedCategory.value
  return props.categories.find((c) => c.id === selectedCategory.value?.parent_id) ?? null
})

/** 是否展开暂无帖子的冷启动板块 */
const showEmptyBoards = ref(false)

/** 右子栏展示的二级板块列表：选「全部」时按帖子数排全站板块；选大类时展示该大类下属板块 */
const rightSubCategories = computed(() => {
  if (!activeParent.value) {
    return [...allSubCategories.value].sort(
      (a, b) => (b.wallpaper_count ?? 0) - (a.wallpaper_count ?? 0),
    )
  }
  return allSubCategories.value.filter((c) => c.parent_id === activeParent.value?.id)
})

const populatedSubCategories = computed(() =>
  rightSubCategories.value.filter(
    (c) => (c.wallpaper_count ?? 0) > 0 || c.id === props.activeCategoryId,
  ),
)

const emptySubCategories = computed(() =>
  rightSubCategories.value.filter(
    (c) => (c.wallpaper_count ?? 0) === 0 && c.id !== props.activeCategoryId,
  ),
)

const visibleSubCategories = computed(() => {
  if (populatedSubCategories.value.length === 0 || showEmptyBoards.value) {
    return rightSubCategories.value
  }
  return populatedSubCategories.value
})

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
    class="flex-1 min-h-0 rounded-2xl border border-white/[0.07] bg-surface overflow-hidden grid grid-cols-[136px_minmax(0,1fr)] xl:grid-cols-[148px_minmax(0,1fr)]"
  >
    <!-- 左子栏：全部 + 一级大分类（独立滚动） -->
    <div
      class="border-r border-white/[0.06] bg-white/[0.015] overflow-y-auto no-scrollbar p-2.5 space-y-1.5"
    >
      <button
        type="button"
        class="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-[13px] font-semibold transition-colors cursor-pointer"
        :class="
          !activeCategoryId
            ? 'bg-white/[0.1] border border-white/[0.14] text-ink shadow-sm'
            : 'border border-transparent text-ink-muted hover:text-ink hover:bg-white/[0.05]'
        "
        @click="emit('selectCategory', '')"
      >
        <span
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06]"
        >
          <Compass class="h-3.5 w-3.5 text-ink" />
        </span>
        <span class="truncate">全部</span>
      </button>

      <div class="pt-1 border-t border-white/[0.06] space-y-0.5">
        <button
          v-for="(cat, idx) in parentCategories"
          :key="cat.id"
          type="button"
          class="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-[13px] font-medium transition-colors cursor-pointer"
          :class="
            activeParent?.id === cat.id
              ? 'bg-white/[0.1] border border-white/[0.14] text-ink shadow-sm'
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

    <!-- 右子栏：大家都在逛（选全部时） / 当前大类下属二级小分类（独立滚动） -->
    <div class="flex flex-col min-w-0 overflow-hidden">
      <!-- 固定标题头 -->
      <div class="px-3.5 pt-3.5 pb-2.5 shrink-0">
        <template v-if="activeParent">
          <div class="flex items-baseline justify-between gap-2">
            <h2 class="text-[15px] font-bold text-ink tracking-tight truncate">
              {{ activeParent.name }}
            </h2>
            <span class="shrink-0 text-[11px] text-ink-subtle tabular-nums">
              {{ rightSubCategories.length }} 个板块
            </span>
          </div>
          <p v-if="activeParent.description" class="text-[11px] text-ink-subtle mt-0.5 truncate">
            {{ activeParent.description }}
          </p>
        </template>
        <template v-else>
          <h2 class="text-[15px] font-bold text-ink tracking-tight">大家都在逛</h2>
          <p class="text-[11px] text-ink-subtle mt-0.5">精选作品板块 · 按壁纸热度排</p>
        </template>
      </div>

      <!-- 板块滚动列表 -->
      <div class="overflow-y-auto px-2.5 pb-3 space-y-1 flex-1">
        <!-- 选中大分类时，首行提供「全部 XXX（大类）」入口 -->
        <button
          v-if="activeParent"
          type="button"
          class="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors cursor-pointer"
          :class="
            activeCategoryId === activeParent.id
              ? 'bg-white/[0.1] border border-white/[0.14]'
              : 'border border-transparent hover:bg-white/[0.04]'
          "
          @click="emit('selectCategory', activeParent.id)"
        >
          <img
            v-if="activeParent.icon_url && !failedIcons[`parent-all-${activeParent.id}`]"
            :src="activeParent.icon_url"
            :alt="activeParent.name"
            class="h-9 w-9 shrink-0 rounded-xl border border-white/[0.1] object-cover"
            @error="markIconFailed(`parent-all-${activeParent.id}`)"
          />
          <span
            v-else
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-ink"
          >
            <Layers class="h-4 w-4" />
          </span>

          <div class="min-w-0 flex-1">
            <p class="truncate text-[13px] font-semibold text-ink leading-tight">
              全部{{ activeParent.name }}
            </p>
            <p class="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
              大类 · {{ formatCount(activeParent.wallpaper_count ?? 0) }} 帖
            </p>
          </div>
        </button>

        <!-- 二级小分类（板块）列表 -->
        <button
          v-for="(sub, idx) in visibleSubCategories"
          :key="sub.id"
          type="button"
          class="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors cursor-pointer"
          :class="
            activeCategoryId === sub.id
              ? 'bg-white/[0.1] border border-white/[0.14]'
              : 'border border-transparent hover:bg-white/[0.04]'
          "
          @click="emit('selectCategory', sub.id)"
        >
          <span
            v-if="!activeParent"
            class="w-4 shrink-0 text-center text-xs tabular-nums"
            :class="rankClass(idx)"
          >
            {{ idx + 1 }}
          </span>

          <img
            v-if="sub.icon_url && !failedIcons[`sub-${sub.id}`]"
            :src="sub.icon_url"
            :alt="sub.name"
            loading="lazy"
            class="h-9 w-9 shrink-0 rounded-xl border border-white/[0.09] object-cover"
            @error="markIconFailed(`sub-${sub.id}`)"
          />
          <span
            v-else
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold"
            :class="categoryTone(idx + 1)"
          >
            {{ sub.name.slice(0, 1) }}
          </span>

          <div class="min-w-0 flex-1">
            <p
              class="truncate text-[13px] font-medium leading-tight"
              :class="activeCategoryId === sub.id ? 'text-white' : 'text-ink'"
            >
              {{ sub.name }}
            </p>
            <p class="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
              <template v-if="(sub.weekly_new_count ?? 0) > 0">
                本周 +{{ formatCount(sub.weekly_new_count ?? 0) }} ·
              </template>
              共 {{ formatCount(sub.wallpaper_count ?? 0) }} 帖
            </p>
          </div>
        </button>

        <!-- 折叠暂无帖子的冷启动空板块 -->
        <button
          v-if="emptySubCategories.length > 0 && populatedSubCategories.length > 0"
          type="button"
          class="mt-1 w-full flex items-center justify-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px] text-ink-subtle hover:text-ink hover:bg-white/[0.05] transition-colors cursor-pointer"
          @click="showEmptyBoards = !showEmptyBoards"
        >
          <span>
            {{
              showEmptyBoards
                ? '收起暂无帖板块'
                : `展开 ${emptySubCategories.length} 个暂无帖板块`
            }}
          </span>
          <ChevronDown
            class="h-3.5 w-3.5 transition-transform"
            :class="showEmptyBoards ? 'rotate-180' : ''"
          />
        </button>

        <p
          v-if="rightSubCategories.length === 0"
          class="py-8 text-center text-xs text-ink-subtle"
        >
          该大类下暂无细分板块
        </p>
      </div>
    </div>
  </aside>
</template>
