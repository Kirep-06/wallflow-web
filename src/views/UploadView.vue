<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Hash,
  ImagePlus,
  Loader2,
  Wand2,
  X,
} from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import { authService } from '@/services/auth'
import { USE_MOCK } from '@/services/config'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { AllowedImageMime, TagItem } from '@/types/api'
import {
  formatBytes,
  formatOrientation,
  inspectLocalImage,
  type LocalImageInspection,
} from '@/utils/format'

const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFile = ref<File | null>(null)
const previewUrl = ref('')
const inspection = ref<LocalImageInspection | null>(null)
const dragging = ref(false)
const generatingSample = ref(false)

const title = ref('')
const description = ref('')
const categoryId = ref('')
const tags = ref<string[]>([])
const tagInput = ref('')
const tagInputError = ref('')
const tagSuggestions = ref<TagItem[]>([])
const showSuggestions = ref(false)

const formError = ref('')
const uploadStage = ref<'idle' | 'token' | 'uploading' | 'publishing'>('idle')
const uploadPercent = ref(0)

let debounceTimer: number | null = null

const isSubmitting = computed(() => uploadStage.value !== 'idle')
const hasFileErrors = computed(() => Boolean(inspection.value && inspection.value.errors.length > 0))
const canSubmit = computed(() => {
  return (
    Boolean(selectedFile.value) &&
    !hasFileErrors.value &&
    title.value.trim().length >= 1 &&
    title.value.trim().length <= 80 &&
    Boolean(categoryId.value) &&
    !isSubmitting.value
  )
})

const stageLabel = computed(() => {
  switch (uploadStage.value) {
    case 'token':
      return '正在申请直传凭证...'
    case 'uploading':
      return `上传图片中 ${uploadPercent.value}%`
    case 'publishing':
      return '服务端核验图片并发布中...'
    default:
      return ''
  }
})

function revokePreview(): void {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
}

async function applySelectedFile(file: File): Promise<void> {
  formError.value = ''
  revokePreview()
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  inspection.value = await inspectLocalImage(file, 'wallpaper')

  if (!title.value.trim()) {
    const baseName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 80)
    if (baseName) title.value = baseName
  }
}

function onFileChange(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    void applySelectedFile(file)
  }
  input.value = ''
}

function onDrop(e: DragEvent): void {
  dragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) {
    void applySelectedFile(file)
  }
}

function clearFile(): void {
  if (isSubmitting.value) return
  revokePreview()
  selectedFile.value = null
  inspection.value = null
}

/** 演示模式便捷生成一张真实 3840x2160 4K Canvas 图片供快速体验完整投稿流程 */
async function generateDemo4KFile(): Promise<void> {
  if (generatingSample.value || isSubmitting.value) return
  generatingSample.value = true
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 3840
    canvas.height = 2160
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 3840, 2160)
      grad.addColorStop(0, '#090F24')
      grad.addColorStop(0.5, '#17143A')
      grad.addColorStop(1, '#082032')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 3840, 2160)

      const orb1 = ctx.createRadialGradient(1250, 860, 40, 1250, 860, 980)
      orb1.addColorStop(0, 'rgba(56, 189, 248, 0.55)')
      orb1.addColorStop(1, 'rgba(56, 189, 248, 0)')
      ctx.fillStyle = orb1
      ctx.fillRect(0, 0, 3840, 2160)

      const orb2 = ctx.createRadialGradient(2680, 1320, 60, 2680, 1320, 1080)
      orb2.addColorStop(0, 'rgba(192, 132, 252, 0.45)')
      orb2.addColorStop(1, 'rgba(192, 132, 252, 0)')
      ctx.fillStyle = orb2
      ctx.fillRect(0, 0, 3840, 2160)

      // 细腻山脉剪影
      ctx.fillStyle = '#070A12'
      ctx.beginPath()
      ctx.moveTo(0, 2160)
      ctx.lineTo(0, 1620)
      ctx.lineTo(760, 1280)
      ctx.lineTo(1480, 1520)
      ctx.lineTo(2240, 1140)
      ctx.lineTo(3020, 1460)
      ctx.lineTo(3840, 1240)
      ctx.lineTo(3840, 2160)
      ctx.closePath()
      ctx.fill()
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.9),
    )
    if (blob) {
      const sampleFile = new File([blob], '星夜极光山谷 4K 示例.webp', { type: 'image/webp' })
      await applySelectedFile(sampleFile)
      if (!categoryId.value) categoryId.value = '2'
      if (tags.value.length === 0) tags.value = ['4k', '星空', '暗黑系']
      toast.info('已生成 3840×2160 4K 示例图，可直接点击发布体验完整流程')
    }
  } finally {
    generatingSample.value = false
  }
}

function addTag(raw: string): void {
  tagInputError.value = ''
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return
  if (tags.value.length >= 5) {
    tagInputError.value = '最多添加 5 个标签'
    return
  }
  if (/[\s,，]/.test(normalized)) {
    tagInputError.value = '单个标签不能包含空格或逗号'
    return
  }
  if (normalized.length > 24) {
    tagInputError.value = '单个标签不能超过 24 字符'
    return
  }
  if (tags.value.includes(normalized)) {
    tagInputError.value = '该标签已添加'
    return
  }
  tags.value.push(normalized)
  tagInput.value = ''
  showSuggestions.value = false
}

function removeTag(name: string): void {
  tags.value = tags.value.filter((t) => t !== name)
  tagInputError.value = ''
}

function onTagKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault()
    addTag(tagInput.value)
  } else if (e.key === 'Backspace' && !tagInput.value && tags.value.length > 0) {
    tags.value.pop()
  }
}

watch(tagInput, (val) => {
  tagInputError.value = ''
  if (debounceTimer) window.clearTimeout(debounceTimer)
  const q = val.trim()
  if (!q) {
    tagSuggestions.value = []
    return
  }
  debounceTimer = window.setTimeout(async () => {
    try {
      const list = await wallpaperService.listTags({ q, limit: 10 })
      tagSuggestions.value = list.filter((t) => !tags.value.includes(t.name.toLowerCase()))
      showSuggestions.value = tagSuggestions.value.length > 0
    } catch {
      tagSuggestions.value = []
    }
  }, 250)
})

async function handlePublish(): Promise<void> {
  if (!canSubmit.value || !selectedFile.value || !inspection.value) return
  formError.value = ''
  uploadPercent.value = 0

  try {
    // Step 1: 申请直传凭证
    uploadStage.value = 'token'
    const tokenResult = await authService.createUploadToken({
      scene: 'wallpaper',
      content_type: selectedFile.value.type as AllowedImageMime,
      file_size: selectedFile.value.size,
    })

    // Step 2: 裸客户端直传（绝不走带 Bearer 头的业务 Axios）
    uploadStage.value = 'uploading'
    await authService.uploadAssetFile({
      tokenResult,
      file: selectedFile.value,
      width: inspection.value.width,
      height: inspection.value.height,
      onProgress: (pct) => {
        uploadPercent.value = pct
      },
    })

    // Step 3: 提交业务元数据（不传宽高/体积/MIME，由服务端权威计算）
    uploadStage.value = 'publishing'
    const created = await wallpaperService.createWallpaper({
      title: title.value.trim(),
      description: description.value.trim() || undefined,
      category_id: categoryId.value,
      tags: tags.value.length > 0 ? tags.value : undefined,
      object_key: tokenResult.object_key,
    })

    feedStore.resetHotCache()
    void authStore.refreshProfile()
    toast.success('壁纸发布成功！')
    void router.push(`/wallpapers/${created.id}`)
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.WALLPAPER_DUPLICATE) {
      formError.value = '该壁纸已发布，请勿重复提交'
    } else if (err instanceof ApiError && err.code === ErrorCode.CATEGORY_OR_TAG_INVALID) {
      formError.value = err.message || '分类或标签不合法，请检查后重试'
    } else {
      formError.value = getFriendlyErrorMessage(err)
    }
    toast.error(formError.value)
  } finally {
    uploadStage.value = 'idle'
  }
}

onMounted(async () => {
  await feedStore.ensureMetaLoaded()
})

onUnmounted(() => {
  revokePreview()
  if (debounceTimer) window.clearTimeout(debounceTimer)
})
</script>

<template>
  <section class="gallery-container py-5 sm:py-8">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
      <div class="flex flex-wrap items-baseline gap-3">
        <h1 class="text-lg sm:text-xl font-medium tracking-tight text-ink">
          投稿壁纸
        </h1>
        <span class="text-xs text-ink-subtle tabular-nums">
          JPG / PNG / WebP · ≤ 20 MB · ≥ 1280×480
        </span>
      </div>

      <button
        v-if="USE_MOCK"
        type="button"
        :disabled="generatingSample || isSubmitting"
        class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-ink hover:bg-white/[0.1] transition-colors cursor-pointer disabled:opacity-50"
        @click="generateDemo4KFile"
      >
        <Loader2 v-if="generatingSample" class="h-3.5 w-3.5 animate-spin" />
        <Wand2 v-else class="h-3.5 w-3.5 text-ink-muted" />
        <span>生成 4K 示例图试投</span>
      </button>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- 左侧：拖拽选图与本地 4K / 分辨率预检 -->
      <div class="lg:col-span-7 space-y-4">
        <input
          ref="fileInputRef"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="hidden"
          @change="onFileChange"
        />

        <!-- 未选图拖拽面板（支持键盘激活） -->
        <div
          v-if="!selectedFile"
          role="button"
          tabindex="0"
          aria-label="选择或拖拽壁纸原图"
          class="group relative flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-20 sm:py-28 text-center transition-colors cursor-pointer"
          :class="
            dragging
              ? 'border-ink bg-white/[0.06]'
              : 'border-white/[0.16] bg-surface/70 hover:border-white/30 hover:bg-surface'
          "
          @click="fileInputRef?.click()"
          @keydown.enter.prevent="fileInputRef?.click()"
          @keydown.space.prevent="fileInputRef?.click()"
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <div
            class="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.05] border border-white/[0.09] text-ink-muted group-hover:text-ink transition-colors"
          >
            <ImagePlus class="h-6 w-6" />
          </div>
          <p class="text-base font-medium text-ink">拖拽壁纸原图到此处，或点击选择文件</p>
          <p class="mt-2 text-xs text-ink-muted">
            推荐 3840×2160（4K）或 2160×3840 竖屏原图，自动识别 4K 与画幅方向
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-2 text-[11px] text-ink-subtle">
            <span class="rounded bg-white/[0.04] px-2.5 py-1 border border-white/[0.06]">JPG / PNG / WebP</span>
            <span class="rounded bg-white/[0.04] px-2.5 py-1 border border-white/[0.06]">≤ 20 MB</span>
            <span class="rounded bg-white/[0.04] px-2.5 py-1 border border-white/[0.06]">宽高比 ≤ 4:1</span>
          </div>
        </div>

        <!-- 已选图预览 + 本地检测结果 -->
        <div v-else class="overflow-hidden rounded-xl border border-white/[0.08] bg-surface">
          <div class="relative bg-[#050506] flex items-center justify-center p-4 min-h-[300px]">
            <img
              :src="previewUrl"
              alt="待上传壁纸预览"
              class="max-h-[460px] w-auto max-w-full rounded-lg object-contain shadow-xl"
            />
            <button
              type="button"
              :disabled="isSubmitting"
              class="absolute top-3 right-3 inline-flex items-center gap-1 h-8 rounded-md bg-black/80 border border-white/15 px-3 text-xs text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
              @click="clearFile"
            >
              <X class="h-3.5 w-3.5" />
              <span>更换图片</span>
            </button>

            <div v-if="inspection?.is4k" class="absolute top-3 left-3">
              <span
                class="inline-flex items-center rounded border border-white/15 bg-black/80 px-2 py-0.5 text-[11px] font-semibold tracking-wider text-amber-300"
              >
                4K
              </span>
            </div>
          </div>

          <!-- 本地检测报告 -->
          <div v-if="inspection" class="border-t border-white/[0.07] p-4 sm:p-5 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-sm font-medium">
                <CheckCircle2
                  v-if="!hasFileErrors"
                  class="h-4 w-4 text-emerald-400 shrink-0"
                />
                <AlertCircle v-else class="h-4 w-4 text-rose-400 shrink-0" />
                <span :class="hasFileErrors ? 'text-rose-300' : 'text-emerald-300'">
                  {{ hasFileErrors ? '图片未通过校验，请重新选择' : '图片校验通过' }}
                </span>
              </div>
              <span class="text-xs text-ink-subtle truncate max-w-[220px]">
                {{ selectedFile.name }}
              </span>
            </div>

            <dl class="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-white/[0.06] pt-3 text-xs">
              <div>
                <dt class="text-ink-subtle">分辨率</dt>
                <dd class="mt-1 font-medium tabular-nums text-ink">
                  {{ inspection.width }} × {{ inspection.height }}
                </dd>
              </div>
              <div>
                <dt class="text-ink-subtle">画幅</dt>
                <dd class="mt-1 font-medium text-ink">
                  {{ formatOrientation(inspection.orientation) }}
                </dd>
              </div>
              <div>
                <dt class="text-ink-subtle">体积</dt>
                <dd class="mt-1 font-medium tabular-nums text-ink">
                  {{ formatBytes(selectedFile.size) }}
                </dd>
              </div>
              <div>
                <dt class="text-ink-subtle">规格</dt>
                <dd
                  class="mt-1 font-medium"
                  :class="inspection.is4k ? 'text-amber-300' : 'text-ink-muted'"
                >
                  {{ inspection.is4k ? '4K 超清' : '标准高清' }}
                </dd>
              </div>
            </dl>

            <ul
              v-if="hasFileErrors"
              class="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 space-y-1"
            >
              <li v-for="(errMsg, idx) in inspection.errors" :key="idx">• {{ errMsg }}</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- 右侧：作品元数据表单 -->
      <form
        class="lg:col-span-5 rounded-xl border border-white/[0.08] bg-surface p-5 sm:p-6 space-y-5"
        @submit.prevent="handlePublish"
      >
        <!-- 标题 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="wp-title" class="text-sm font-medium text-ink-muted">
              壁纸标题 <span class="text-rose-400">*</span>
            </label>
            <span class="text-xs tabular-nums text-ink-subtle">{{ title.trim().length }} / 80</span>
          </div>
          <input
            id="wp-title"
            v-model="title"
            type="text"
            maxlength="80"
            :disabled="isSubmitting"
            placeholder="例如：雨夜高架桥 4K"
            class="w-full h-10 rounded-lg border border-white/[0.1] bg-canvas px-3.5 text-sm text-ink placeholder-ink-subtle focus:border-white/35 transition-colors"
          />
        </div>

        <!-- 简介 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="wp-desc" class="text-sm font-medium text-ink-muted">作品简介</label>
            <span class="text-xs tabular-nums text-ink-subtle">{{ description.length }} / 500</span>
          </div>
          <textarea
            id="wp-desc"
            v-model="description"
            rows="3"
            maxlength="500"
            :disabled="isSubmitting"
            placeholder="介绍创作灵感、适用屏幕比例或色彩特点（选填）"
            class="w-full resize-none rounded-lg border border-white/[0.1] bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder-ink-subtle focus:border-white/35 transition-colors"
          />
        </div>

        <!-- 分类单选 -->
        <div>
          <span id="wp-cat-label" class="block text-sm font-medium text-ink-muted mb-2">
            选择分类 <span class="text-rose-400">*</span>
          </span>
          <div
            role="radiogroup"
            aria-labelledby="wp-cat-label"
            class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5"
          >
            <button
              v-for="cat in feedStore.categories"
              :key="cat.id"
              type="button"
              role="radio"
              :aria-checked="categoryId === cat.id"
              :disabled="isSubmitting"
              class="h-9 rounded-lg border px-3 text-xs font-medium text-left transition-colors cursor-pointer disabled:opacity-50"
              :class="
                categoryId === cat.id
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-white/[0.08] bg-canvas text-ink-muted hover:border-white/20 hover:text-ink'
              "
              @click="categoryId = cat.id"
            >
              {{ cat.name }}
            </button>
          </div>
        </div>

        <!-- 标签输入（联想 + 最多 5 个胶囊） -->
        <div class="relative">
          <div class="flex items-center justify-between mb-1.5">
            <label for="wp-tags" class="text-sm font-medium text-ink-muted">标签（最多 5 个）</label>
            <span class="text-xs tabular-nums text-ink-subtle">{{ tags.length }} / 5</span>
          </div>

          <div
            class="min-h-11 rounded-lg border border-white/[0.1] bg-canvas px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 focus-within:border-white/35 transition-colors"
          >
            <span
              v-for="tag in tags"
              :key="tag"
              class="inline-flex items-center gap-0.5 rounded-md bg-white/[0.09] border border-white/[0.14] pl-2 pr-0.5 py-0.5 text-xs text-ink"
            >
              #{{ tag }}
              <button
                type="button"
                :aria-label="`移除标签 ${tag}`"
                class="inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
                :disabled="isSubmitting"
                @click="removeTag(tag)"
              >
                <X class="h-3 w-3" />
              </button>
            </span>
            <input
              v-if="tags.length < 5"
              id="wp-tags"
              v-model="tagInput"
              type="text"
              maxlength="24"
              :disabled="isSubmitting"
              placeholder="输入标签后回车添加..."
              class="min-w-[130px] flex-1 bg-transparent text-xs text-ink placeholder-ink-subtle focus:outline-none py-1"
              @keydown="onTagKeydown"
              @focus="showSuggestions = tagSuggestions.length > 0"
              @blur="showSuggestions = false"
            />
          </div>

          <!-- 联想下拉 -->
          <div
            v-if="showSuggestions && tagSuggestions.length > 0"
            class="absolute left-0 right-0 z-20 mt-1.5 max-h-44 overflow-auto rounded-lg border border-white/[0.1] bg-surface-elevated p-1 shadow-2xl"
          >
            <button
              v-for="item in tagSuggestions"
              :key="item.id"
              type="button"
              class="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
              @mousedown.prevent="addTag(item.name)"
            >
              <span>#{{ item.name }}</span>
              <span class="text-[11px] tabular-nums text-ink-subtle">{{ item.use_count }} 次使用</span>
            </button>
          </div>

          <p v-if="tagInputError" class="mt-1.5 text-xs text-rose-400">{{ tagInputError }}</p>

          <!-- 常用热门标签快捷点选 -->
          <div v-if="tags.length < 5 && feedStore.hotTags.length > 0" class="mt-2.5 flex flex-wrap gap-1.5">
            <span class="inline-flex items-center text-[11px] text-ink-subtle mr-0.5">
              <Hash class="h-3 w-3 mr-0.5" />推荐：
            </span>
            <button
              v-for="ht in feedStore.hotTags.slice(0, 8)"
              :key="ht.id"
              type="button"
              :disabled="tags.includes(ht.name.toLowerCase()) || isSubmitting"
              class="rounded border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[11px] text-ink-muted hover:border-white/20 hover:text-ink transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default"
              @click="addTag(ht.name)"
            >
              + {{ ht.name }}
            </button>
          </div>
        </div>

        <!-- 表单错误 -->
        <div
          v-if="formError"
          class="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {{ formError }}
        </div>

        <!-- 上传进度条 -->
        <div
          v-if="isSubmitting"
          class="rounded-lg border border-white/[0.12] bg-surface p-3.5 space-y-2"
        >
          <div class="flex items-center justify-between text-xs text-ink">
            <span class="inline-flex items-center gap-1.5">
              <Loader2 class="h-3.5 w-3.5 animate-spin text-ink-muted" />
              {{ stageLabel }}
            </span>
            <span class="tabular-nums font-medium">{{ uploadPercent }}%</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              class="h-full rounded-full bg-ink transition-[width] duration-200"
              :style="{ width: `${uploadStage === 'publishing' ? 100 : uploadPercent}%` }"
            />
          </div>
        </div>

        <!-- 提交按钮 -->
        <button
          type="submit"
          :disabled="!canSubmit"
          class="w-full h-11 rounded-lg bg-ink text-canvas text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
          <CloudUpload v-else class="h-4 w-4" />
          <span>{{ isSubmitting ? stageLabel : '上传并发布壁纸' }}</span>
        </button>
      </form>
    </div>
  </section>
</template>
