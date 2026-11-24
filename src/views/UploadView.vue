<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowUpLeft,
  CheckCircle2,
  CloudUpload,
  ImagePlus,
  Loader2,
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
const selectedParentId = ref('')
const selectedChildId = ref('')

const formError = ref('')
const uploadStage = ref<'idle' | 'uploading' | 'publishing'>('idle')
const currentUploadIndex = ref(0)
const currentUploadPercent = ref(0)

const isSubmitting = computed(() => uploadStage.value !== 'idle')
const parentCategories = computed(() =>
  feedStore.categories.filter((c) => !c.parent_id || c.parent_id === '0'),
)
const childCategories = computed(() => {
  if (!selectedParentId.value) return []
  return feedStore.categories.filter((c) => c.parent_id === selectedParentId.value)
})
const finalCategoryId = computed(() => selectedChildId.value || selectedParentId.value)

const hasInvalidImages = computed(() =>
  draftImages.value.some((img) => img.inspection.errors.length > 0),
)
const remainingSlots = computed(() => Math.max(0, MAX_IMAGES - draftImages.value.length))

const canSubmit = computed(() => {
  return (
    draftImages.value.length >= 1 &&
    draftImages.value.length <= MAX_IMAGES &&
    !hasInvalidImages.value &&
    title.value.trim().length >= 1 &&
    title.value.trim().length <= 80 &&
    Boolean(finalCategoryId.value) &&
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

watch(selectedParentId, () => {
  selectedChildId.value = ''
})

async function addFiles(fileList: FileList | File[]): Promise<void> {
  formError.value = ''
  const files = Array.from(fileList)
  if (files.length === 0) return

  const available = remainingSlots.value
  if (available <= 0) {
    toast.warning(`单条帖子最多上传 ${MAX_IMAGES} 张壁纸`)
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
      category_id: finalCategoryId.value,
      object_keys: uploadedKeys,
    })

    feedStore.resetHotCache()
    void authStore.refreshProfile()
    toast.success(`发布成功，共上传 ${uploadedKeys.length} 张壁纸`)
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
  if (!selectedParentId.value && parentCategories.value.length > 0) {
    selectedParentId.value = parentCategories.value[0]!.id
  }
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
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-ink">发布壁纸帖子</h1>
        <p class="mt-1 text-xs sm:text-sm text-ink-muted">
          支持单帖一次上传 1~{{ MAX_IMAGES }} 张高清原图（JPG / PNG / WebP，单张 ≤ 20 MB），首张将作为帖子封面。
        </p>
      </div>
      <span class="text-xs text-ink-subtle tabular-nums">
        已选 {{ draftImages.length }} / {{ MAX_IMAGES }} 张
      </span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_380px] gap-6 items-start">
      <!-- 左侧：多图拖拽上传与九宫格预览 -->
      <div class="space-y-4">
        <!-- 拖拽区（未达上限时显示，使用原生 button 保障键盘可聚焦） -->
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
            {{ draftImages.length === 0 ? '点击或拖拽壁纸到此处上传' : `继续添加壁纸（还可添加 ${remainingSlots} 张）` }}
          </span>
          <span class="mt-1 block text-xs text-ink-subtle">
            长边 ≥ 1280px、短边 ≥ 480px，支持批量多选原图直传七牛云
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

            <!-- 左上角封面/序号标 -->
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

            <!-- 右上角删除按钮 -->
            <button
              type="button"
              :disabled="isSubmitting"
              title="移除此图"
              class="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/80 border border-white/15 flex items-center justify-center text-white/85 hover:bg-rose-500 hover:border-rose-400 transition-colors cursor-pointer disabled:opacity-40"
              @click="removeImage(img.uid)"
            >
              <X class="h-3.5 w-3.5" />
            </button>

            <!-- 底部规格信息 + 设为封面 -->
            <div class="p-2.5 space-y-1">
              <div class="flex items-center justify-between gap-1 text-[11px]">
                <span class="tabular-nums text-ink-muted truncate">
                  {{ img.inspection.width }}×{{ img.inspection.height }}
                </span>
                <span
                  v-if="img.inspection.is4k"
                  class="rounded bg-amber-500/15 border border-amber-400/30 px-1 text-[10px] font-semibold text-amber-300"
                >
                  4K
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

              <!-- 校验状态提示 -->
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
                <span>规格通过</span>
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

      <!-- 右侧：帖子信息表单 -->
      <form
        class="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4 lg:sticky lg:top-20"
        @submit.prevent="handleSubmit"
      >
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="wp-title" class="text-xs font-medium text-ink-muted">帖子标题 *</label>
            <span class="text-[11px] tabular-nums text-ink-subtle">{{ title.trim().length }} / 80</span>
          </div>
          <input
            id="wp-title"
            v-model="title"
            required
            maxlength="80"
            placeholder="给这组壁纸起个标题..."
            class="w-full h-9 rounded-lg border border-white/[0.1] bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-white/30"
          />
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label for="wp-desc" class="text-xs font-medium text-ink-muted">帖子描述（可选）</label>
            <span class="text-[11px] tabular-nums text-ink-subtle">{{ description.trim().length }} / 500</span>
          </div>
          <textarea
            id="wp-desc"
            v-model="description"
            rows="3"
            maxlength="500"
            placeholder="写点拍摄地点、画师出处或搭配建议，将直接展示在首页帖子卡片上..."
            class="w-full rounded-lg border border-white/[0.1] bg-canvas px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-subtle focus:outline-none focus:border-white/30 resize-none"
          />
        </div>

        <!-- 两级分类选择：一级大分类 + 二级小分类（可选） -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label for="wp-parent-cat" class="text-xs font-medium text-ink-muted">一级大分类 *</label>
            <select
              id="wp-parent-cat"
              v-model="selectedParentId"
              required
              class="w-full h-9 rounded-lg border border-white/[0.1] bg-canvas px-3 text-sm text-ink focus:outline-none focus:border-white/30"
            >
              <option v-for="cat in parentCategories" :key="cat.id" :value="cat.id">
                {{ cat.name }}
              </option>
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="wp-child-cat" class="text-xs font-medium text-ink-muted">
              细分板块（可选）
            </label>
            <select
              id="wp-child-cat"
              v-model="selectedChildId"
              :disabled="childCategories.length === 0"
              class="w-full h-9 rounded-lg border border-white/[0.1] bg-canvas px-3 text-sm text-ink focus:outline-none focus:border-white/30 disabled:opacity-50"
            >
              <option value="">不细分（直属大类）</option>
              <option v-for="sub in childCategories" :key="sub.id" :value="sub.id">
                {{ sub.name }}
              </option>
            </select>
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
            {{ isSubmitting ? '发布中...' : `发布帖子（${draftImages.length} 张壁纸）` }}
          </span>
        </button>
      </form>
    </div>
  </section>
</template>
