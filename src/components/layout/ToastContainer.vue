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
          class="pointer-events-auto flex items-center gap-2.5 rounded-full border px-4 py-2.5 text-sm shadow-[0_8px_28px_rgba(0,0,0,0.12)] bg-white text-ink"
          :class="{
            'border-emerald-200': item.type === 'success',
            'border-line': item.type === 'info',
            'border-amber-200': item.type === 'warning',
            'border-rose-200': item.type === 'error',
          }"
        >
          <CheckCircle2 v-if="item.type === 'success'" class="h-4 w-4 shrink-0 text-emerald-500" />
          <Info v-else-if="item.type === 'info'" class="h-4 w-4 shrink-0 text-accent" />
          <TriangleAlert v-else-if="item.type === 'warning'" class="h-4 w-4 shrink-0 text-amber-500" />
          <AlertCircle v-else class="h-4 w-4 shrink-0 text-rose-500" />
          <span class="leading-snug font-medium">{{ item.text }}</span>
          <button
            v-if="item.action"
            type="button"
            class="ml-1 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold bg-accent text-white hover:bg-accent-hover transition-colors cursor-pointer"
            @click="handleAction(item)"
          >
            {{ item.action.label }}
          </button>
          <button
            type="button"
            aria-label="关闭提示"
            class="ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-ink hover:bg-surface transition-colors cursor-pointer"
            @click="toastStore.dismiss(item.id)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
