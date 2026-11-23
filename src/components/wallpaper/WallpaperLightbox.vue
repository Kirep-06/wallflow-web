<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Download, Maximize2, Minimize2, X } from 'lucide-vue-next'

const props = defineProps<{
  open: boolean
  src: string
  title: string
  resolution: string
}>()

const emit = defineEmits<{
  close: []
  download: []
}>()

const zoomActual = ref(false)

watch(
  () => props.open,
  (val) => {
    if (!val) zoomActual.value = false
    document.body.style.overflow = val ? 'hidden' : ''
  },
)

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && props.open) {
    emit('close')
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  document.body.style.overflow = ''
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
        class="fixed inset-0 z-50 flex flex-col bg-[#05070A]/96 backdrop-blur-xl"
        @click.self="emit('close')"
      >
        <!-- 顶栏 -->
        <div class="flex h-14 shrink-0 items-center justify-between px-4 sm:px-6 border-b border-white/[0.06]">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-[#F3F5F8]">{{ title }}</p>
            <p class="text-xs tabular-nums text-[#647082]">{{ resolution }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs text-[#D8DEE9] hover:bg-white/[0.1] transition cursor-pointer"
              @click="zoomActual = !zoomActual"
            >
              <Minimize2 v-if="zoomActual" class="h-3.5 w-3.5" />
              <Maximize2 v-else class="h-3.5 w-3.5" />
              <span>{{ zoomActual ? '适应屏幕' : '放大查看' }}</span>
            </button>
            <button
              type="button"
              class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-400 px-3 text-xs font-medium text-[#0B0D10] hover:bg-sky-300 transition cursor-pointer"
              @click="emit('download')"
            >
              <Download class="h-3.5 w-3.5" />
              <span>下载原图</span>
            </button>
            <button
              type="button"
              aria-label="关闭灯箱"
              class="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.05] text-[#D8DEE9] hover:bg-white/[0.12] transition cursor-pointer"
              @click="emit('close')"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
        </div>

        <!-- 大图画布 -->
        <div
          class="flex-1 overflow-auto flex items-center justify-center p-4 sm:p-8"
          @click.self="emit('close')"
        >
          <img
            :src="src"
            :alt="title"
            class="rounded-lg shadow-2xl transition-all duration-200 select-none"
            :class="
              zoomActual
                ? 'max-w-none w-[140%] sm:w-[125%] cursor-zoom-out'
                : 'max-h-full max-w-full object-contain cursor-zoom-in'
            "
            @click="zoomActual = !zoomActual"
          />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
