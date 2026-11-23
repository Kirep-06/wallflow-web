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

const showImage = computed(() => Boolean(props.src?.trim()) && !loadError.value)

const initial = computed(() => {
  const clean = props.name.trim()
  if (!clean) return 'W'
  return clean.charAt(0).toUpperCase()
})

const GRADIENTS = [
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-fuchsia-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-blue-600',
  'from-indigo-500 to-purple-600',
  'from-teal-500 to-cyan-600',
]

const gradientClass = computed(() => {
  const str = props.name || 'W'
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return GRADIENTS[hash % GRADIENTS.length]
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
    class="relative shrink-0 overflow-hidden rounded-full select-none flex items-center justify-center font-semibold text-white"
    :class="[
      sizeClass,
      ring ? 'ring-2 ring-white/15' : '',
      !showImage ? `bg-gradient-to-br ${gradientClass}` : 'bg-[#171B23]',
    ]"
  >
    <img
      v-if="showImage"
      :src="src"
      :alt="name"
      class="h-full w-full object-cover"
      loading="lazy"
      @error="loadError = true"
    />
    <span v-else class="leading-none">{{ initial }}</span>
  </div>
</template>
