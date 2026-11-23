<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-vue-next'
import { useToastStore, type ToastMessage } from '@/stores/toast'

const toastStore = useToastStore()

function handleAction(item: ToastMessage): void {
  const fn = item.action?.onClick
  toastStore.dismiss(item.id)
  if (fn) void fn()
}
</script>

<template>
  <Teleport to="body">
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      class="pointer-events-none fixed top-16 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4"
    >
      <TransitionGroup
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 -translate-y-2 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 -translate-y-2 scale-95"
      >
        <div
          v-for="item in toastStore.items"
          :key="item.id"
          class="pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-2xl bg-surface-elevated text-ink"
          :class="{
            'border-emerald-500/30': item.type === 'success',
            'border-white/[0.14]': item.type === 'info',
            'border-amber-400/35': item.type === 'warning',
            'border-rose-500/40': item.type === 'error',
          }"
        >
          <CheckCircle2 v-if="item.type === 'success'" class="h-4 w-4 shrink-0 text-emerald-400" />
          <Info v-else-if="item.type === 'info'" class="h-4 w-4 shrink-0 text-ink-muted" />
          <TriangleAlert v-else-if="item.type === 'warning'" class="h-4 w-4 shrink-0 text-amber-400" />
          <AlertCircle v-else class="h-4 w-4 shrink-0 text-rose-400" />
          <span class="leading-snug">{{ item.text }}</span>
          <button
            v-if="item.action"
            type="button"
            class="ml-1 shrink-0 rounded px-2 py-0.5 text-xs font-medium bg-ink text-canvas hover:bg-white transition-colors cursor-pointer"
            @click="handleAction(item)"
          >
            {{ item.action.label }}
          </button>
          <button
            type="button"
            aria-label="关闭提示"
            class="ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
            @click="toastStore.dismiss(item.id)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
