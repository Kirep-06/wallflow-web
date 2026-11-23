<script setup lang="ts">
import { ImageOff } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    title: string
    description?: string
    compact?: boolean
  }>(),
  {
    description: '',
    compact: false,
  },
)
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center rounded-2xl border border-white/[0.06] bg-[#12151B]/60 px-6"
    :class="compact ? 'py-12' : 'py-20 sm:py-24'"
  >
    <div
      class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.04] border border-white/[0.08] text-[#9AA4B2]"
    >
      <slot name="icon">
        <ImageOff class="h-6 w-6" />
      </slot>
    </div>
    <h3 class="text-base sm:text-lg font-semibold text-[#F3F5F8]">{{ title }}</h3>
    <p v-if="description" class="mt-2 max-w-md text-sm leading-relaxed text-[#9AA4B2]">
      {{ description }}
    </p>
    <div v-if="$slots.action" class="mt-6 flex flex-wrap items-center justify-center gap-3">
      <slot name="action" />
    </div>
  </div>
</template>
