<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Compass, Hash, Search, X } from 'lucide-vue-next'
import { wallpaperService } from '@/services/wallpaper'
import type { TagItem } from '@/types/api'
import { formatCount } from '@/utils/format'

const props = defineProps<{
  tags: TagItem[]
  activeTagId: string
}>()

const emit = defineEmits<{
  selectTag: [tag: TagItem | null]
}>()

const searchQuery = ref('')
const searchResults = ref<TagItem[]>([])
const searching = ref(false)
const failedIcons = reactive<Record<string, boolean>>({})

let searchTimer: ReturnType<typeof setTimeout> | null = null

function markIconFailed(id: string): void {
  failedIcons[id] = true
}

watch(searchQuery, (raw) => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = raw.trim()
  if (!q) {
    searchResults.value = []
    searching.value = false
    return
  }
  searching.value = true
  searchTimer = setTimeout(async () => {
    try {
      searchResults.value = await wallpaperService.listTags({ q, limit: 30 })
    } catch {
      searchResults.value = props.tags.filter((t) =>
        t.name.toLowerCase().includes(q.toLowerCase()),
      )
    } finally {
      searching.value = false
    }
  }, 180)
})

const displayTags = computed(() => (searchQuery.value.trim() ? searchResults.value : props.tags))

function rankClass(index: number): string {
  if (index === 0) return 'text-amber-400 font-bold'
  if (index === 1) return 'text-zinc-200 font-bold'
  if (index === 2) return 'text-orange-400 font-bold'
  return 'text-ink-subtle font-medium'
}
</script>

<template>
  <aside
    class="flex-1 min-h-0 rounded-2xl border border-white/[0.07] bg-surface overflow-hidden flex flex-col"
  >
    <!-- 顶部：全部最新 + 标签搜索框 -->
    <div class="p-3 border-b border-white/[0.06] space-y-2.5 shrink-0">
      <button
        type="button"
        class="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors cursor-pointer"
        :class="
          !activeTagId
            ? 'bg-white/[0.1] border border-white/[0.14] text-ink shadow-sm'
            : 'border border-transparent text-ink-muted hover:text-ink hover:bg-white/[0.05]'
        "
        @click="emit('selectTag', null)"
      >
        <span
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06]"
        >
          <Compass class="h-3.5 w-3.5 text-ink" />
        </span>
        <span class="truncate">全部最新</span>
      </button>

      <div class="relative">
        <Search
          class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle"
        />
        <input
          v-model="searchQuery"
          type="search"
          aria-label="搜索标签"
          placeholder="搜索标签..."
          class="w-full h-8 rounded-lg border border-white/[0.08] bg-canvas/80 pl-8 pr-7 text-xs text-ink placeholder:text-ink-subtle focus:border-white/25 focus:outline-none transition-colors"
        />
        <button
          v-if="searchQuery"
          type="button"
          aria-label="清空标签搜索"
          class="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
          @click="searchQuery = ''"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <!-- 标题头 -->
    <div class="px-3.5 pt-3 pb-2 flex items-baseline justify-between gap-2 shrink-0">
      <h2 class="text-[14px] font-bold text-ink tracking-tight">
        {{ searchQuery.trim() ? '标签搜索结果' : '热门标签' }}
      </h2>
      <span class="text-[11px] text-ink-subtle tabular-nums">
        {{ searching ? '检索中...' : `${displayTags.length} 个` }}
      </span>
    </div>

    <!-- 标签滚动列表 -->
    <div class="overflow-y-auto px-2.5 pb-3 space-y-1 flex-1">
      <button
        v-for="(tag, idx) in displayTags"
        :key="tag.id"
        type="button"
        class="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer"
        :class="
          activeTagId === tag.id
            ? 'bg-white/[0.1] border border-white/[0.14]'
            : 'border border-transparent hover:bg-white/[0.04]'
        "
        @click="emit('selectTag', tag)"
      >
        <span
          v-if="!searchQuery.trim()"
          class="w-4 shrink-0 text-center text-xs tabular-nums"
          :class="rankClass(idx)"
        >
          {{ idx + 1 }}
        </span>

        <img
          v-if="tag.icon_url && !failedIcons[tag.id]"
          :src="tag.icon_url"
          :alt="tag.name"
          loading="lazy"
          class="h-7 w-7 shrink-0 rounded-lg border border-white/[0.1] object-cover"
          @error="markIconFailed(tag.id)"
        />
        <span
          v-else
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-ink-muted"
        >
          <Hash class="h-3.5 w-3.5" />
        </span>

        <div class="min-w-0 flex-1">
          <p
            class="truncate text-[13px] font-medium leading-tight"
            :class="activeTagId === tag.id ? 'text-white' : 'text-ink'"
          >
            #{{ tag.name }}
          </p>
        </div>

        <span class="shrink-0 text-[11px] text-ink-subtle tabular-nums">
          {{ formatCount(tag.use_count) }}
        </span>
      </button>

      <p
        v-if="!searching && displayTags.length === 0"
        class="py-8 text-center text-xs text-ink-subtle"
      >
        {{ searchQuery.trim() ? '未找到匹配标签' : '暂无标签，发帖时可自由创建' }}
      </p>
    </div>
  </aside>
</template>
