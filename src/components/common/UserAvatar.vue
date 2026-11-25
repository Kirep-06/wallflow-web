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

/** 亮色画廊柔和低饱和色板（浅底深字，兼顾辨识度与 ≥6:1 对比度） */
const TONES = [
  'bg-[#E8F3FC] text-[#0B4F82] border-[#CBE4F8]',
  'bg-[#FDECEF] text-[#8E1D39] border-[#F9D0D9]',
  'bg-[#E7F6F0] text-[#0F5D40] border-[#C5E9DA]',
  'bg-[#F1ECFD] text-[#4C2899] border-[#DDD2FA]',
  'bg-[#FDF3E3] text-[#7D4500] border-[#F8DFB8]',
  'bg-[#EEF2F6] text-[#334155] border-[#DCE3EC]',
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
      ring ? 'ring-2 ring-line' : '',
      !showImage ? toneClass : 'bg-surface border-line',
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
