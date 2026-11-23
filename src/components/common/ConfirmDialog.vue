<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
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

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && props.open && !props.loading) {
    emit('cancel')
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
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
          class="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#141820] p-6 shadow-2xl"
          role="dialog"
          aria-modal="true"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                :class="danger ? 'bg-rose-500/15 text-rose-400' : 'bg-sky-500/15 text-sky-400'"
              >
                <AlertTriangle class="h-5 w-5" />
              </div>
              <h3 class="text-base font-semibold text-[#F3F5F8]">{{ title }}</h3>
            </div>
            <button
              type="button"
              :disabled="loading"
              class="rounded-lg p-1 text-[#9AA4B2] hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
              @click="emit('cancel')"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
          <p v-if="description" class="mt-3 text-sm leading-relaxed text-[#9AA4B2]">
            {{ description }}
          </p>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              :disabled="loading"
              class="h-9 rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 text-sm text-[#D8DEE9] hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-50"
              @click="emit('cancel')"
            >
              {{ cancelText }}
            </button>
            <button
              type="button"
              :disabled="loading"
              class="h-9 rounded-lg px-4 text-sm font-medium transition cursor-pointer disabled:opacity-50"
              :class="
                danger
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-sky-400 text-[#0B0D10] hover:bg-sky-300'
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
