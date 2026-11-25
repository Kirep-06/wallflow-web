<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Download, Eye, EyeOff, Maximize2, Minimize2, X } from 'lucide-vue-next'

const props = defineProps<{
  open: boolean
  src: string
  title: string
  resolution: string
  currentIndex?: number
  total?: number
}>()

const emit = defineEmits<{
  close: []
  download: []
  prev: []
  next: []
}>()

const dialogRef = ref<HTMLElement | null>(null)
const zoomActual = ref(false)
const chromeHidden = ref(false)
const panX = ref(0)
const panY = ref(0)
const dragging = ref(false)
const movedDuringDrag = ref(false)

let previousActiveElement: HTMLElement | null = null
let dragStartX = 0
let dragStartY = 0
let originPanX = 0
let originPanY = 0

function resetView(): void {
  zoomActual.value = false
  chromeHidden.value = false
  panX.value = 0
  panY.value = 0
  dragging.value = false
}

function toggleZoom(): void {
  zoomActual.value = !zoomActual.value
  panX.value = 0
  panY.value = 0
}

function handlePointerDown(e: PointerEvent): void {
  if (!zoomActual.value) return
  dragging.value = true
  movedDuringDrag.value = false
  dragStartX = e.clientX
  dragStartY = e.clientY
  originPanX = panX.value
  originPanY = panY.value
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function handlePointerMove(e: PointerEvent): void {
  if (!dragging.value) return
  const dx = e.clientX - dragStartX
  const dy = e.clientY - dragStartY
  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
    movedDuringDrag.value = true
  }
  panX.value = originPanX + dx
  panY.value = originPanY + dy
}

function handlePointerUp(e: PointerEvent): void {
  if (!dragging.value) return
  dragging.value = false
  const el = e.currentTarget as HTMLElement
  if (el.hasPointerCapture(e.pointerId)) {
    el.releasePointerCapture(e.pointerId)
  }
}

function handleImageClick(): void {
  if (movedDuringDrag.value) {
    movedDuringDrag.value = false
    return
  }
  toggleZoom()
}

watch(
  () => props.open,
  async (val) => {
    if (val) {
      previousActiveElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
      document.body.style.overflow = 'hidden'
      await nextTick()
      dialogRef.value?.focus()
    } else {
      resetView()
      document.body.style.overflow = ''
      previousActiveElement?.focus?.()
      previousActiveElement = null
    }
  },
  { immediate: true },
)

watch(
  () => [props.src, props.currentIndex],
  () => {
    zoomActual.value = false
    panX.value = 0
    panY.value = 0
    dragging.value = false
  },
)

function closeLightbox(): void {
  resetView()
  emit('close')
}

function onKeyDown(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeLightbox()
  } else if (e.key === 'Tab' && dialogRef.value) {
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
  } else if (e.key === 'h' || e.key === 'H') {
    e.preventDefault()
    chromeHidden.value = !chromeHidden.value
  } else if (e.key === 'ArrowLeft' && (props.total ?? 1) > 1) {
    e.preventDefault()
    emit('prev')
  } else if (e.key === 'ArrowRight' && (props.total ?? 1) > 1) {
    e.preventDefault()
    emit('next')
  }
}

onMounted(() => document.addEventListener('keydown', onKeyDown, true))
onUnmounted(() => {
  document.removeEventListener('keydown', onKeyDown, true)
  document.body.style.overflow = ''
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
        ref="dialogRef"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        :aria-label="`全屏检视：${title}`"
        class="fixed inset-0 z-50 flex flex-col bg-[#050506] outline-none"
        @click.self="closeLightbox"
      >
        <!-- 顶栏（纯净模式下隐藏） -->
        <div
          v-if="!chromeHidden"
          class="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6 border-b border-white/10 bg-[#09090B]/95 text-white"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-white">{{ title }}</p>
            <p class="text-xs tabular-nums text-white/70">
              <span v-if="(total ?? 1) > 1" class="mr-2 font-semibold text-white">
                {{ (currentIndex ?? 0) + 1 }} / {{ total }}
              </span>
              {{ resolution }}
              <span v-if="zoomActual" class="ml-1.5 text-white/80">· 100% 原图（拖拽平移 · Esc 退出）</span>
              <span v-else class="hidden md:inline ml-2 text-white/60">· H 纯净 · Esc 退出</span>
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              :title="zoomActual ? '适应屏幕' : '查看 1:1 原始像素'"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 sm:px-3 text-xs font-medium text-white hover:bg-white/20 transition-colors cursor-pointer"
              @click="toggleZoom"
            >
              <Minimize2 v-if="zoomActual" class="h-3.5 w-3.5" />
              <Maximize2 v-else class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">{{ zoomActual ? '适应屏幕' : '1:1 原图' }}</span>
            </button>
            <button
              type="button"
              title="隐藏顶栏进入纯净黑屏（快捷键 H）"
              aria-label="纯净黑屏模式"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-medium text-white/85 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
              @click="chromeHidden = true"
            >
              <EyeOff class="h-3.5 w-3.5" />
              <span class="hidden md:inline">纯净</span>
            </button>
            <button
              type="button"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[#111111] hover:bg-white/90 transition-colors cursor-pointer"
              @click="emit('download')"
            >
              <Download class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">下载原图</span>
            </button>
            <button
              type="button"
              aria-label="关闭灯箱"
              class="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
              @click="closeLightbox"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
        </div>

        <!-- 纯净模式浮动恢复按钮 -->
        <button
          v-else
          type="button"
          aria-label="显示工具栏"
          title="显示工具栏（快捷键 H）"
          class="fixed top-4 right-4 z-50 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-black/80 px-3 text-xs font-medium text-white/90 hover:text-white hover:bg-black transition-colors cursor-pointer"
          @click="chromeHidden = false"
        >
          <Eye class="h-3.5 w-3.5" />
          <span>显示工具栏</span>
        </button>

        <!-- 大图画布（1:1 真实像素 + 指针拖拽平移） -->
        <div
          class="flex-1 overflow-hidden flex items-center justify-center select-none"
          :class="[
            chromeHidden ? 'p-0' : 'p-4 sm:p-8',
            zoomActual ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : '',
          ]"
          :style="zoomActual ? { touchAction: 'none' } : undefined"
          @click.self="closeLightbox"
          @pointerdown="handlePointerDown"
          @pointermove="handlePointerMove"
          @pointerup="handlePointerUp"
          @pointercancel="handlePointerUp"
        >
          <img
            :src="src"
            :alt="title"
            draggable="false"
            class="select-none"
            :class="
              zoomActual
                ? 'max-w-none max-h-none w-auto h-auto'
                : 'max-h-full max-w-full object-contain rounded cursor-zoom-in'
            "
            :style="
              zoomActual
                ? { transform: `translate3d(${panX}px, ${panY}px, 0)` }
                : undefined
            "
            @click="handleImageClick"
          />

          <!-- 多图左右切换按钮 -->
          <button
            v-if="(total ?? 1) > 1 && !zoomActual"
            type="button"
            aria-label="上一张"
            class="fixed left-4 top-1/2 -translate-y-1/2 z-10 h-11 w-11 rounded-full border border-white/15 bg-black/70 text-white hover:bg-black flex items-center justify-center transition-colors cursor-pointer"
            @click.stop="emit('prev')"
          >
            <ChevronLeft class="h-5 w-5" />
          </button>
          <button
            v-if="(total ?? 1) > 1 && !zoomActual"
            type="button"
            aria-label="下一张"
            class="fixed right-4 top-1/2 -translate-y-1/2 z-10 h-11 w-11 rounded-full border border-white/15 bg-black/70 text-white hover:bg-black flex items-center justify-center transition-colors cursor-pointer"
            @click.stop="emit('next')"
          >
            <ChevronRight class="h-5 w-5" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
