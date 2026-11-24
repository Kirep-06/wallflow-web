<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { AlertTriangle, X } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description?: string
    confirmText?: string
    cancelText?: string
    danger?: boolean
    loading?: boolean
  }>(),
  {
    description: '',
    confirmText: '确认',
    cancelText: '取消',
    danger: false,
    loading: false,
  },
)

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const dialogRef = ref<HTMLElement | null>(null)
let previousActiveElement: HTMLElement | null = null

watch(
  () => props.open,
  async (val) => {
    if (val) {
      previousActiveElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      dialogRef.value?.focus()
    } else {
      previousActiveElement?.focus?.()
      previousActiveElement = null
    }
  },
)

function onKeyDown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape' && !props.loading) {
    e.preventDefault()
    emit('cancel')
    return
  }
  if (e.key === 'Tab' && dialogRef.value) {
    const focusables = dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    if (focusables.length === 0) return
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.value)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

onMounted(() => document.addEventListener('keydown', onKeyDown, true))
onUnmounted(() => {
  document.removeEventListener('keydown', onKeyDown, true)
  previousActiveElement?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-120 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        @click.self="!loading && emit('cancel')"
      >
        <div
          ref="dialogRef"
          tabindex="-1"
          class="w-full max-w-sm rounded-xl border border-white/[0.1] bg-surface-elevated p-6 shadow-2xl outline-none"
          role="dialog"
          aria-modal="true"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-3">
              <div
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                :class="danger ? 'bg-rose-500/15 text-rose-400' : 'bg-white/[0.08] text-ink'"
              >
                <AlertTriangle class="h-4.5 w-4.5" />
              </div>
              <h3 class="text-base font-semibold text-ink">{{ title }}</h3>
            </div>
            <button
              type="button"
              aria-label="关闭弹窗"
              :disabled="loading"
              class="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors cursor-pointer"
              @click="emit('cancel')"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
          <p v-if="description" class="mt-3 text-sm leading-relaxed text-ink-muted">
            {{ description }}
          </p>
          <div class="mt-6 flex items-center justify-end gap-2">
            <button
              type="button"
              :disabled="loading"
              class="h-9 rounded-md border border-white/[0.1] bg-white/[0.04] px-4 text-sm text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer disabled:opacity-50"
              @click="emit('cancel')"
            >
              {{ cancelText }}
            </button>
            <button
              type="button"
              :disabled="loading"
              class="h-9 rounded-md px-4 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              :class="
                danger
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-ink text-canvas hover:bg-white'
              "
              @click="emit('confirm')"
            >
              {{ loading ? '处理中...' : confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
