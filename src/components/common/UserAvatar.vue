<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src?: string
    name: string
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
    ring?: boolean
  }>(),
  {
    src: '',
    size: 'md',
    ring: false,
  },
)

const loadError = ref(false)

watch(
  () => props.src,
  () => {
    loadError.value = false
  },
)

const normalizedSrc = computed(() => {
  const raw = props.src?.trim() ?? ''
  if (!raw) return ''
  // 屏蔽已知失效的默认占位头像路径，直接渲染暗房首字母头像以消除 404/ORB 闪烁
  if (/\/avatars\/default\.(png|jpe?g|webp)(\?.*)?$/i.test(raw)) return ''
  return raw
})

const showImage = computed(() => Boolean(normalizedSrc.value) && !loadError.value)

const initial = computed(() => {
  const clean = props.name.trim()
  if (!clean) return 'W'
  return clean.charAt(0).toUpperCase()
})

/** 暗房低饱和中性色调池（克制区分创作者，不抢画作色彩） */
const TONES = [
  'bg-zinc-800 text-zinc-100 border-white/[0.14]',
  'bg-stone-800 text-stone-100 border-stone-400/20',
  'bg-neutral-800 text-neutral-100 border-white/[0.14]',
  'bg-[#1C1F24] text-zinc-100 border-white/[0.14]',
  'bg-[#211E1C] text-stone-100 border-amber-200/15',
  'bg-[#1B2120] text-zinc-100 border-emerald-200/15',
]

const toneClass = computed(() => {
  const str = props.name || 'W'
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return TONES[hash % TONES.length]
})

const sizeClass = computed(() => {
  switch (props.size) {
    case 'xs':
      return 'h-6 w-6 text-[11px]'
    case 'sm':
      return 'h-8 w-8 text-xs'
    case 'md':
      return 'h-10 w-10 text-sm'
    case 'lg':
      return 'h-14 w-14 text-lg'
    case 'xl':
      return 'h-20 w-20 sm:h-24 sm:w-24 text-2xl sm:text-3xl'
  }
})
</script>

<template>
  <div
    class="relative shrink-0 overflow-hidden rounded-full select-none flex items-center justify-center font-medium border"
    :class="[
      sizeClass,
      ring ? 'ring-2 ring-white/15' : '',
      !showImage ? toneClass : 'bg-surface-elevated border-white/[0.1]',
    ]"
  >
    <img
      v-if="showImage"
      :src="normalizedSrc"
      :alt="name"
      class="h-full w-full object-cover"
      loading="lazy"
      decoding="async"
      @error="loadError = true"
    />
    <span v-else class="leading-none">{{ initial }}</span>
  </div>
</template>
