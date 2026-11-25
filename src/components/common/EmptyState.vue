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
    class="flex flex-col items-center justify-center text-center rounded-2xl border border-line bg-[#FAFAFA] px-6"
    :class="compact ? 'py-12' : 'py-16 sm:py-20'"
  >
    <div
      class="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white border border-line text-ink-subtle shadow-xs"
    >
      <slot name="icon">
        <ImageOff class="h-5 w-5" />
      </slot>
    </div>
    <h3 class="text-base sm:text-lg font-bold text-ink">{{ title }}</h3>
    <p v-if="description" class="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
      {{ description }}
    </p>
    <div v-if="$slots.action" class="mt-6 flex flex-wrap items-center justify-center gap-3">
      <slot name="action" />
    </div>
  </div>
</template>
