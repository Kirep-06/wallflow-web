<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowUpLeft,
  CheckCircle2,
  CloudUpload,
  Hash,
  ImagePlus,
  Loader2,
  Plus,
  X,
} from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import { authService } from '@/services/auth'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { AllowedImageMime } from '@/types/api'
import { formatBytes, inspectLocalImage, type LocalImageInspection } from '@/utils/format'

const MAX_IMAGES = 9
const MAX_TAGS = 10

interface DraftImage {
  uid: string
  file: File
  previewUrl: string
  inspection: LocalImageInspection
}

const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const fileInputRef = ref<HTMLInputElement | null>(null)
const draftImages = ref<DraftImage[]>([])
const dragging = ref(false)

const title = ref('')
const description = ref('')
const tags = ref<string[]>([])
const tagInput = ref('')
const tagError = ref('')

const formError = ref('')
const uploadStage = ref<'idle' | 'uploading' | 'publishing'>('idle')
const currentUploadIndex = ref(0)
const currentUploadPercent = ref(0)

const isSubmitting = computed(() => uploadStage.value !== 'idle')
const hasInvalidImages = computed(() =>
  draftImages.value.some((img) => img.inspection.errors.length > 0),
)
const remainingSlots = computed(() => Math.max(0, MAX_IMAGES - draftImages.value.length))

const suggestedTags = computed(() => {
  const chosen = new Set(tags.value)
  return feedStore.hotTags.filter((t) => !chosen.has(t.name)).slice(0, 12)
})

const canSubmit = computed(() => {
  return (
    draftImages.value.length >= 1 &&
    draftImages.value.length <= MAX_IMAGES &&
    !hasInvalidImages.value &&
    title.value.trim().length >= 1 &&
    title.value.trim().length <= 80 &&
    !isSubmitting.value
  )
})

const stageLabel = computed(() => {
  if (uploadStage.value === 'uploading') {
    return `正在上传第 ${currentUploadIndex.value} / ${draftImages.value.length} 张（${currentUploadPercent.value}%）`
  }
  if (uploadStage.value === 'publishing') {
    return '服务端核验图片并发布帖子中...'
  }
  return ''
})

function addTag(raw: string): void {
  tagError.value = ''
  const cleaned = raw.trim().replace(/^#+/, '').toLowerCase()
  if (!cleaned) return
  if (tags.value.length >= MAX_TAGS) {
    tagError.value = `最多添加 ${MAX_TAGS} 个标签`
    return
  }
  if (cleaned.length > 24) {
    tagError.value = '单个标签长度不能超过 24 个字符'
    return
  }
  if (/[\s,，]/.test(cleaned)) {
    tagError.value = '标签不能包含空格或逗号'
    return
  }
  if (tags.value.includes(cleaned)) {
    tagInput.value = ''
    return
  }
  tags.value.push(cleaned)
  tagInput.value = ''
}

function handleTagKeydown(e: KeyboardEvent): void {
  if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
    e.preventDefault()
    addTag(tagInput.value)
  } else if (e.key === 'Backspace' && !tagInput.value && tags.value.length > 0) {
    tags.value.pop()
  }
}

function removeTag(name: string): void {
  tags.value = tags.value.filter((t) => t !== name)
}

async function addFiles(fileList: FileList | File[]): Promise<void> {
  formError.value = ''
  const files = Array.from(fileList)
  if (files.length === 0) return

  const available = remainingSlots.value
  if (available <= 0) {
    toast.warning(`单条帖子最多上传 ${MAX_IMAGES} 张图片`)
    return
  }

  const picked = files.slice(0, available)
  if (files.length > available) {
    toast.warning(`已选取前 ${available} 张，单帖上限 ${MAX_IMAGES} 张`)
  }

  for (const file of picked) {
    const inspection = await inspectLocalImage(file, 'wallpaper')
    const previewUrl = URL.createObjectURL(file)
    draftImages.value.push({
      uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl,
      inspection,
    })

    if (!title.value.trim()) {
      const baseName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 80)
      if (baseName) title.value = baseName
    }
  }
}

function onFileChange(e: Event): void {
  const input = e.target as HTMLInputElement
  if (input.files && input.files.length > 0) {
    void addFiles(input.files)
  }
  input.value = ''
}

function onDrop(e: DragEvent): void {
  dragging.value = false
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    void addFiles(e.dataTransfer.files)
  }
}

function removeImage(uid: string): void {
  if (isSubmitting.value) return
  const idx = draftImages.value.findIndex((img) => img.uid === uid)
  if (idx === -1) return
  const [removed] = draftImages.value.splice(idx, 1)
  if (removed) URL.revokeObjectURL(removed.previewUrl)
}

function setAsCover(uid: string): void {
  if (isSubmitting.value) return
  const idx = draftImages.value.findIndex((img) => img.uid === uid)
  if (idx <= 0) return
  const [item] = draftImages.value.splice(idx, 1)
  if (item) draftImages.value.unshift(item)
}

async function handleSubmit(): Promise<void> {
  if (tagInput.value.trim()) {
    addTag(tagInput.value)
  }
  if (!canSubmit.value) return
  formError.value = ''

  try {
    uploadStage.value = 'uploading'
    const uploadedKeys: string[] = []

    for (let i = 0; i < draftImages.value.length; i++) {
      const item = draftImages.value[i]!
      currentUploadIndex.value = i + 1
      currentUploadPercent.value = 0

      const tokenRes = await authService.createUploadToken({
        scene: 'wallpaper',
        content_type: item.file.type as AllowedImageMime,
        file_size: item.file.size,
      })

      await authService.uploadAssetFile({
        tokenResult: tokenRes,
        file: item.file,
        width: item.inspection.width,
        height: item.inspection.height,
        onProgress: (pct: number) => {
          currentUploadPercent.value = pct
        },
      })

      uploadedKeys.push(tokenRes.object_key)
    }

    uploadStage.value = 'publishing'
    const created = await wallpaperService.createWallpaper({
      title: title.value.trim(),
      description: description.value.trim() || undefined,
      tags: tags.value.length > 0 ? tags.value : undefined,
      object_keys: uploadedKeys,
    })

    feedStore.resetHotCache()
    void feedStore.refreshHotTags()
    void authStore.refreshProfile()
    toast.success(`发布成功，共上传 ${uploadedKeys.length} 张作品`)
    void router.replace(`/wallpapers/${created.id}`)
  } catch (err) {
    formError.value = getFriendlyErrorMessage(err)
    toast.error(formError.value)
  } finally {
    uploadStage.value = 'idle'
    currentUploadIndex.value = 0
    currentUploadPercent.value = 0
  }
}

onMounted(async () => {
  await feedStore.ensureMetaLoaded()
})

onUnmounted(() => {
  for (const img of draftImages.value) {
    URL.revokeObjectURL(img.previewUrl)
  }
})
</script>

<template>
  <section class="gallery-container py-6 sm:py-8 max-w-5xl mx-auto">
    <!-- 顶部标题 -->
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.06] pb-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-ink">发布图片作品</h1>
        <p class="mt-1 text-xs sm:text-sm text-ink-muted">
          支持单帖一次上传 1~{{ MAX_IMAGES }} 张任意比例静态图（JPG / PNG / WebP，单张 ≤ 20 MB），首张将作为帖子封面。
        </p>
      </div>
      <span class="text-xs text-ink-subtle tabular-nums">
        已选 {{ draftImages.length }} / {{ MAX_IMAGES }} 张
      </span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_380px] gap-6 items-start">
      <!-- 左侧：多图拖拽上传与九宫格预览 -->
      <div class="space-y-4">
        <button
          v-if="remainingSlots > 0"
          type="button"
          class="w-full rounded-2xl border border-dashed transition-colors p-6 sm:p-8 text-center cursor-pointer"
          :class="
            dragging
              ? 'border-white/50 bg-white/[0.06]'
              : 'border-white/[0.14] bg-surface hover:border-white/30 hover:bg-surface-elevated'
          "
          @dragover.prevent="dragging = true"
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
          @click="fileInputRef?.click()"
        >
          <span
            class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.1] bg-canvas text-ink-muted"
          >
            <ImagePlus class="h-5 w-5" />
          </span>
          <span class="block text-sm font-medium text-ink">
            {{ draftImages.length === 0 ? '点击或拖拽图片到此处上传' : `继续添加图片（还可添加 ${remainingSlots} 张）` }}
          </span>
          <span class="mt-1 block text-xs text-ink-subtle">
            不限宽高比（分辨率 ≥ 100×100），支持批量多选原图直传七牛云
          </span>
        </button>

        <!-- 已选多图网格预览 -->
        <div v-if="draftImages.length > 0" class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div
            v-for="(img, idx) in draftImages"
            :key="img.uid"
            class="group relative overflow-hidden rounded-xl border bg-surface"
            :class="
              img.inspection.errors.length > 0
                ? 'border-rose-500/50'
                : idx === 0
                  ? 'border-white/30'
                  : 'border-white/[0.08]'
            "
          >
            <div class="aspect-4/3 bg-[#070709] overflow-hidden">
              <img :src="img.previewUrl" :alt="img.file.name" class="h-full w-full object-cover" />
            </div>

            <span
              class="absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
              :class="
                idx === 0
                  ? 'bg-ink text-canvas'
                  : 'bg-black/75 border border-white/15 text-white/85'
              "
            >
              {{ idx === 0 ? '封面' : `#${idx + 1}` }}
            </span>

            <button
              type="button"
              :disabled="isSubmitting"
              title="移除此图"
              class="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/80 border border-white/15 flex items-center justify-center text-white/85 hover:bg-rose-500 hover:border-rose-400 transition-colors cursor-pointer disabled:opacity-40"
              @click="removeImage(img.uid)"
            >
              <X class="h-3.5 w-3.5" />
            </button>

            <div class="p-2.5 space-y-1">
              <div class="flex items-center justify-between gap-1 text-[11px]">
                <span class="tabular-nums text-ink-muted truncate">
                  {{ img.inspection.width }}×{{ img.inspection.height }}
                </span>
              </div>

              <div class="flex items-center justify-between gap-1 text-[11px] text-ink-subtle">
                <span class="tabular-nums">{{ formatBytes(img.file.size) }}</span>
                <button
                  v-if="idx > 0 && !isSubmitting"
                  type="button"
                  class="inline-flex items-center gap-0.5 text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  @click="setAsCover(img.uid)"
                >
                  <ArrowUpLeft class="h-3 w-3" />
                  <span>设封面</span>
                </button>
              </div>

              <p
                v-if="img.inspection.errors.length > 0"
                class="flex items-start gap-1 text-[11px] text-rose-400 leading-snug pt-0.5"
              >
                <AlertCircle class="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{{ img.inspection.errors[0] }}</span>
              </p>
              <p
                v-else
                class="flex items-center gap-1 text-[11px] text-emerald-400/90 pt-0.5"
              >
                <CheckCircle2 class="h-3 w-3 shrink-0" />
                <span>校验通过</span>
              </p>
            </div>
          </div>
        </div>

        <input
          ref="fileInputRef"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          class="hidden"
          @change="onFileChange"
        />
      </div>

      <!-- 右侧：帖子信息与标签表单 -->
      <form
        class="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4 lg:sticky lg:top-20"
        @submit.prevent="handleSubmit"
      >
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="wp-title" class="text-xs font-medium text-ink-muted">作品标题 *</label>
            <span class="text-[11px] tabular-nums text-ink-subtle">{{ title.trim().length }} / 80</span>
          </div>
          <input
            id="wp-title"
            v-model="title"
            required
            maxlength="80"
            placeholder="给这组作品起个标题..."
            class="w-full h-9 rounded-lg border border-white/[0.1] bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-white/30"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="wp-desc" class="text-xs font-medium text-ink-muted">作品描述（可选）</label>
            <span class="text-[11px] tabular-nums text-ink-subtle">{{ description.trim().length }} / 500</span>
          </div>
          <textarea
            id="wp-desc"
            v-model="description"
            rows="3"
            maxlength="500"
            placeholder="写点画师出处、创作灵感或说明，将直接展示在首页帖子卡片上..."
            class="w-full rounded-lg border border-white/[0.1] bg-canvas px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-subtle focus:outline-none focus:border-white/30 resize-none"
          />
        </div>

        <!-- 标签输入（Pixiv 风格，最多 10 个，支持自由输入 + 热门点选） -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label for="wp-tags" class="text-xs font-medium text-ink-muted">标签（可选，最多 {{ MAX_TAGS }} 个）</label>
            <span class="text-[11px] tabular-nums text-ink-subtle">{{ tags.length }} / {{ MAX_TAGS }}</span>
          </div>

          <div class="flex items-center gap-1.5">
            <div class="relative flex-1 min-w-0">
              <Hash class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle" />
              <input
                id="wp-tags"
                v-model="tagInput"
                type="text"
                maxlength="24"
                :disabled="tags.length >= MAX_TAGS || isSubmitting"
                placeholder="输入标签后按回车添加..."
                class="w-full h-9 rounded-lg border border-white/[0.1] bg-canvas pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:border-white/30 disabled:opacity-50"
                @keydown="handleTagKeydown"
              />
            </div>
            <button
              type="button"
              :disabled="!tagInput.trim() || tags.length >= MAX_TAGS || isSubmitting"
              class="h-9 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-ink hover:bg-white/[0.09] transition-colors cursor-pointer disabled:opacity-40"
              @click="addTag(tagInput)"
            >
              添加
            </button>
          </div>

          <p v-if="tagError" class="text-[11px] text-rose-400">{{ tagError }}</p>

          <!-- 已添加标签 -->
          <div v-if="tags.length > 0" class="flex flex-wrap gap-1.5 pt-0.5">
            <span
              v-for="tag in tags"
              :key="tag"
              class="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.07] px-2 py-1 text-xs text-ink"
            >
              <span>#{{ tag }}</span>
              <button
                type="button"
                :aria-label="`移除标签 ${tag}`"
                class="text-ink-subtle hover:text-white cursor-pointer"
                @click="removeTag(tag)"
              >
                <X class="h-3 w-3" />
              </button>
            </span>
          </div>

          <!-- 热门标签快速点选 -->
          <div v-if="suggestedTags.length > 0 && tags.length < MAX_TAGS" class="space-y-1.5 pt-1">
            <p class="text-[11px] text-ink-subtle">热门标签推荐（点击添加）</p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="tag in suggestedTags"
                :key="tag.id"
                type="button"
                :disabled="isSubmitting"
                class="inline-flex items-center gap-0.5 rounded-md border border-white/[0.08] bg-canvas px-2 py-0.5 text-[11px] text-ink-muted hover:text-ink hover:border-white/20 transition-colors cursor-pointer"
                @click="addTag(tag.name)"
              >
                <Plus class="h-2.5 w-2.5" />
                <span>{{ tag.name }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 上传进度条 -->
        <div v-if="isSubmitting" class="space-y-1.5 pt-1">
          <div class="flex items-center justify-between text-xs text-ink-muted">
            <span class="inline-flex items-center gap-1.5">
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              <span>{{ stageLabel }}</span>
            </span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              class="h-full bg-ink transition-all duration-200"
              :style="{ width: `${uploadStage === 'publishing' ? 100 : currentUploadPercent}%` }"
            />
          </div>
        </div>

        <p v-if="formError" class="text-xs text-rose-400">
          {{ formError }}
        </p>

        <button
          type="submit"
          :disabled="!canSubmit"
          class="w-full h-10 rounded-lg bg-ink text-canvas font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
          <CloudUpload v-else class="h-4 w-4" />
          <span>
            {{ isSubmitting ? '发布中...' : `发布作品（${draftImages.length} 张图片）` }}
          </span>
        </button>
      </form>
    </div>
  </section>
</template>
