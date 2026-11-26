<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  ImageOff,
  Maximize2,
  RotateCw,
  Trash2,
} from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import FollowButton from '@/components/common/FollowButton.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommentSection from '@/components/wallpaper/CommentSection.vue'
import PixivArtworkCard from '@/components/wallpaper/PixivArtworkCard.vue'
import WallpaperLightbox from '@/components/wallpaper/WallpaperLightbox.vue'
import { interactionService } from '@/services/interaction'
import { userService } from '@/services/user'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type {
  AllowedImageMime,
  FollowActionResult,
  PublicUserProfile,
  WallpaperDetail,
  WallpaperSummary,
} from '@/types/api'
import {
  computeOrientation,
  formatBytes,
  formatCount,
  formatFullDate,
  formatMimeLabel,
  formatOrientation,
} from '@/utils/format'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const wallpaper = ref<WallpaperDetail | null>(null)
const authorProfile = ref<PublicUserProfile | null>(null)
const authorOtherWorks = ref<WallpaperSummary[]>([])
const loading = ref(true)
const notFound = ref(false)

const likeLock = ref(false)
const favLock = ref(false)
const stageRef = ref<HTMLElement | null>(null)
const rawImgRef = ref<HTMLImageElement | null>(null)
const rawLoaded = ref(false)
const rawError = ref(false)
const rawRetryKey = ref(0)
const failedThumbs = ref<Record<number, boolean>>({})
const activeImageIndex = ref(0)
const lightboxOpen = ref(false)
const deleteDialogOpen = ref(false)
const deleting = ref(false)

const wallpaperId = computed(() => String(route.params.id ?? ''))
const isOwner = computed(
  () => Boolean(wallpaper.value && authStore.user?.id === wallpaper.value.author.id),
)
const detailImages = computed(() => {
  if (!wallpaper.value) return []
  if (wallpaper.value.images && wallpaper.value.images.length > 0) {
    return wallpaper.value.images
  }
  return [
    {
      id: wallpaper.value.id,
      sort_no: 0,
      thumb_url: wallpaper.value.thumb_url,
      raw_url: wallpaper.value.raw_url,
      width: wallpaper.value.width,
      height: wallpaper.value.height,
      orientation: wallpaper.value.orientation,
      size_bytes: wallpaper.value.size_bytes,
      mime: wallpaper.value.mime,
    },
  ]
})
const currentImage = computed(() => detailImages.value[activeImageIndex.value] ?? detailImages.value[0] ?? null)
const currentMime = computed<AllowedImageMime>(() => {
  const mime = currentImage.value?.mime
  if (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') {
    return mime
  }
  return wallpaper.value?.mime ?? 'image/webp'
})
const resolutionText = computed(() =>
  currentImage.value ? `${currentImage.value.width} × ${currentImage.value.height}` : '',
)
const stageBoxStyle = computed(() => {
  const img = currentImage.value
  if (!img || !img.width || !img.height) return undefined
  const ratio = img.width / img.height
  return {
    aspectRatio: `${img.width} / ${img.height}`,
    width: `min(100%, ${img.width}px, calc(min(74vh, 100vh - 210px) * ${ratio.toFixed(6)}))`,
  }
})
const orientationLabel = computed(() => {
  if (currentImage.value && currentImage.value.width > 0 && currentImage.value.height > 0) {
    return formatOrientation(computeOrientation(currentImage.value.width, currentImage.value.height))
  }
  return wallpaper.value ? formatOrientation(wallpaper.value.orientation) : ''
})

function syncRawLoadedFromCache(): void {
  const el = rawImgRef.value
  if (el && el.complete && el.naturalWidth > 0) {
    rawLoaded.value = true
    rawError.value = false
  }
}

function retryRawImage(): void {
  rawError.value = false
  rawLoaded.value = false
  rawRetryKey.value += 1
}

function ensureStageVisible(): void {
  const el = stageRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.top < 64 || rect.bottom < 220) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function selectDetailImage(idx: number): void {
  if (idx === activeImageIndex.value) return
  rawLoaded.value = false
  rawError.value = false
  activeImageIndex.value = idx
  ensureStageVisible()
}

function stepDetailImage(delta: number): void {
  const len = detailImages.value.length
  if (len <= 1) return
  rawLoaded.value = false
  rawError.value = false
  activeImageIndex.value = (activeImageIndex.value + delta + len) % len
}

function handleKeyDown(e: KeyboardEvent): void {
  if (lightboxOpen.value || detailImages.value.length <= 1) return
  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return
  }
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    stepDetailImage(-1)
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    stepDetailImage(1)
  }
}

function handleUpdateOtherWork(id: string, patch: Partial<WallpaperSummary>): void {
  const target = authorOtherWorks.value.find((item) => item.id === id)
  if (target) Object.assign(target, patch)
}

async function loadDetail(): Promise<void> {
  if (!wallpaperId.value) return
  loading.value = true
  notFound.value = false
  rawLoaded.value = false
  rawError.value = false
  failedThumbs.value = {}
  activeImageIndex.value = 0
  authorOtherWorks.value = []
  try {
    const detail = await wallpaperService.getWallpaperDetail(wallpaperId.value)
    wallpaper.value = detail
    const [profileRes, worksRes] = await Promise.allSettled([
      userService.getUserPublicProfile(detail.author.id),
      userService.listUserWallpapers(detail.author.id, { limit: 7 }),
    ])
    authorProfile.value = profileRes.status === 'fulfilled' ? profileRes.value : null
    authorOtherWorks.value =
      worksRes.status === 'fulfilled'
        ? worksRes.value.items.filter((item) => item.id !== detail.id).slice(0, 6)
        : []
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.WALLPAPER_NOT_FOUND) {
      notFound.value = true
      wallpaper.value = null
    } else {
      toast.error(getFriendlyErrorMessage(err))
    }
  } finally {
    loading.value = false
  }
}

async function handleToggleLike(): Promise<void> {
  if (!wallpaper.value || likeLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可点赞喜欢的壁纸')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  likeLock.value = true
  const prevLiked = wallpaper.value.is_liked
  const prevCount = wallpaper.value.like_count
  const nextLiked = !prevLiked
  const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

  wallpaper.value.is_liked = nextLiked
  wallpaper.value.like_count = nextCount
  feedStore.syncHotItem(wallpaper.value.id, { is_liked: nextLiked, like_count: nextCount })

  try {
    const res = nextLiked
      ? await interactionService.likeWallpaper(wallpaper.value.id)
      : await interactionService.unlikeWallpaper(wallpaper.value.id)
    wallpaper.value.is_liked = res.is_liked
    feedStore.syncHotItem(wallpaper.value.id, { is_liked: res.is_liked })
  } catch (err) {
    wallpaper.value.is_liked = prevLiked
    wallpaper.value.like_count = prevCount
    feedStore.syncHotItem(wallpaper.value.id, { is_liked: prevLiked, like_count: prevCount })
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    likeLock.value = false
  }
}

async function handleToggleFavorite(): Promise<void> {
  if (!wallpaper.value || favLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可收藏壁纸')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  favLock.value = true
  const prevFav = wallpaper.value.is_favorited
  const prevCount = wallpaper.value.fav_count
  const nextFav = !prevFav
  const nextCount = Math.max(0, prevCount + (nextFav ? 1 : -1))

  wallpaper.value.is_favorited = nextFav
  wallpaper.value.fav_count = nextCount
  feedStore.syncHotItem(wallpaper.value.id, { is_favorited: nextFav, fav_count: nextCount })

  try {
    const res = nextFav
      ? await interactionService.favoriteWallpaper(wallpaper.value.id)
      : await interactionService.unfavoriteWallpaper(wallpaper.value.id)
    wallpaper.value.is_favorited = res.is_favorited
    feedStore.syncHotItem(wallpaper.value.id, { is_favorited: res.is_favorited })
  } catch (err) {
    wallpaper.value.is_favorited = prevFav
    wallpaper.value.fav_count = prevCount
    feedStore.syncHotItem(wallpaper.value.id, { is_favorited: prevFav, fav_count: prevCount })
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    favLock.value = false
  }
}

function handleDownloadRaw(): void {
  if (!wallpaper.value || !currentImage.value) return
  const img = currentImage.value
  const ext = img.raw_url.startsWith('data:image/svg')
    ? 'svg'
    : img.mime === 'image/png'
      ? 'png'
      : img.mime === 'image/jpeg'
        ? 'jpg'
        : 'webp'
  const link = document.createElement('a')
  link.href = img.raw_url
  link.download = `${wallpaper.value.title}-${activeImageIndex.value + 1}-${img.width}x${img.height}.${ext}`
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  // fire-and-forget 上报 + 乐观 +1，绝不阻断原图下载
  interactionService.recordDownload(wallpaper.value.id)
  wallpaper.value.download_count += 1
  feedStore.syncHotItem(wallpaper.value.id, { download_count: wallpaper.value.download_count })
  toast.success('原图下载已开始')
}

function handleFollowChange(result: FollowActionResult): void {
  if (authorProfile.value) {
    authorProfile.value.is_following = result.is_following
    authorProfile.value.follower_count = result.follower_count
  }
  toast.success(result.is_following ? '已关注该创作者' : '已取消关注')
}

function handleCommentDelta(delta: number): void {
  if (!wallpaper.value) return
  wallpaper.value.comment_count = Math.max(0, wallpaper.value.comment_count + delta)
  feedStore.syncHotItem(wallpaper.value.id, { comment_count: wallpaper.value.comment_count })
}

async function confirmDeleteWallpaper(): Promise<void> {
  if (!wallpaper.value || deleting.value) return
  deleting.value = true
  try {
    await wallpaperService.deleteWallpaper(wallpaper.value.id)
    feedStore.resetHotCache()
    void authStore.refreshProfile()
    toast.info('壁纸已删除')
    void router.replace('/')
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    deleting.value = false
    deleteDialogOpen.value = false
  }
}

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push('/')
  }
}

watch(
  () => [currentImage.value?.raw_url, rawRetryKey.value],
  async () => {
    await nextTick()
    syncRawLoadedFromCache()
  },
)

watch(wallpaperId, () => void loadDetail())
watch(
  () => authStore.sessionVersion,
  () => void loadDetail(),
)

onMounted(() => {
  void loadDetail()
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <div class="bg-[#F5F5F5] min-h-[calc(100vh-64px)] py-6">
    <section class="gallery-container">
      <!-- 顶部面包屑导航 -->
      <div class="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-9 rounded-full border border-line bg-white px-4 text-xs font-bold text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer"
          @click="goBack"
        >
          <ArrowLeft class="h-3.5 w-3.5" />
          <span>返回画廊</span>
        </button>

        <button
          v-if="isOwner"
          type="button"
          class="inline-flex items-center gap-1.5 h-9 rounded-full border border-rose-200 bg-white px-4 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
          @click="deleteDialogOpen = true"
        >
          <Trash2 class="h-3.5 w-3.5" />
          <span>删除作品</span>
        </button>
      </div>

      <!-- 骨架态 -->
      <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        <div class="space-y-6">
          <div class="w-full aspect-video rounded-2xl skeleton-shimmer" />
          <div class="h-44 rounded-2xl skeleton-shimmer" />
        </div>
        <div class="h-96 rounded-2xl skeleton-shimmer" />
      </div>

      <!-- 404 空态 -->
      <EmptyState
        v-else-if="notFound || !wallpaper"
        title="作品不存在或已被删除"
        description="该作品可能已被作者下架或链接有误，回到首页发现更多插画吧。"
      >
        <template #action>
          <RouterLink
            to="/"
            class="inline-flex items-center h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors"
          >
            返回首页
          </RouterLink>
        </template>
      </EmptyState>

      <!-- Pixiv 经典双栏详情主体（移动端顺序：展台与信息 -> 画师与下载 -> 评论区） -->
      <div
        v-else
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-6 items-start"
      >
        <!-- 展台卡片与作品信息 -->
        <div ref="stageRef" class="min-w-0 lg:col-start-1 lg:row-start-1 scroll-mt-20">
          <!-- 原图展台（100% 原比例，点击放大 1:1 灯箱） -->
          <div class="rounded-2xl border border-line bg-white overflow-hidden">
            <div
              class="group relative flex items-center justify-center p-3 sm:p-5 min-h-[300px] bg-[#FAFAFA]"
            >
              <div
                v-if="rawError"
                class="flex flex-col items-center justify-center gap-3 py-14 px-4 text-center"
              >
                <span class="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-ink-subtle">
                  <ImageOff class="h-5 w-5" />
                </span>
                <div class="space-y-1">
                  <p class="text-sm font-bold text-ink">原图加载失败</p>
                  <p class="text-xs text-ink-subtle">图片资源可能暂时不可用或网络波动</p>
                </div>
                <button
                  type="button"
                  class="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-xs font-bold text-ink hover:bg-surface transition-colors cursor-pointer"
                  @click="retryRawImage"
                >
                  <RotateCw class="h-3.5 w-3.5" />
                  <span>重新加载</span>
                </button>
              </div>
              <div
                v-else-if="currentImage"
                class="relative overflow-hidden rounded-lg bg-surface shadow-xs cursor-zoom-in"
                :style="stageBoxStyle"
                @click="lightboxOpen = true"
              >
                <!-- 底层预览图与原图共享精确宽高比，原图就绪后无缝覆盖，彻底消除卸载露底与尺寸跳动 -->
                <img
                  v-if="currentImage.thumb_url"
                  :src="currentImage.thumb_url"
                  :alt="wallpaper.title"
                  class="absolute inset-0 h-full w-full object-contain"
                />
                <img
                  ref="rawImgRef"
                  :key="`${currentImage.raw_url}-${rawRetryKey}`"
                  :src="currentImage.raw_url"
                  :alt="wallpaper.title"
                  class="absolute inset-0 h-full w-full object-contain transition-opacity duration-200"
                  :class="rawLoaded ? 'opacity-100' : 'opacity-0'"
                  @load="rawLoaded = true"
                  @error="rawError = true"
                />
              </div>

              <!-- 展台左右切图按钮（多图时无需滚动即可直接翻页，支持键盘 ← / →） -->
              <template v-if="detailImages.length > 1 && !rawError">
                <button
                  type="button"
                  aria-label="上一张"
                  title="上一张（快捷键 ←）"
                  class="absolute left-3 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs opacity-75 group-hover:opacity-100 hover:bg-black/75 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent transition-all cursor-pointer"
                  @click.stop="stepDetailImage(-1)"
                >
                  <ChevronLeft class="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="下一张"
                  title="下一张（快捷键 →）"
                  class="absolute right-3 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs opacity-75 group-hover:opacity-100 hover:bg-black/75 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent transition-all cursor-pointer"
                  @click.stop="stepDetailImage(1)"
                >
                  <ChevronRight class="h-5 w-5" />
                </button>
              </template>

              <div class="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-1.5">
                <span
                  v-if="detailImages.length > 1"
                  class="inline-flex h-6 items-center rounded-full bg-black/70 px-2.5 text-[11px] font-bold tabular-nums text-white"
                >
                  {{ activeImageIndex + 1 }} / {{ detailImages.length }}
                </span>
                <span
                  class="inline-flex h-6 items-center rounded-full bg-black/65 px-2.5 text-[11px] font-medium tabular-nums text-white"
                >
                  {{ resolutionText }}
                </span>
                <span
                  v-if="!rawLoaded && !rawError"
                  class="inline-flex h-6 items-center rounded-full bg-black/60 px-2.5 text-[11px] font-medium text-white/90"
                >
                  原图加载中...
                </span>
              </div>

              <button
                v-if="!rawError"
                type="button"
                title="全屏检视（支持 1:1 像素与拖拽）"
                class="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 h-9 rounded-full bg-black/65 px-3.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-black/85 transition-colors cursor-pointer"
                @click="lightboxOpen = true"
              >
                <Maximize2 class="h-3.5 w-3.5" />
                <span>原图检视</span>
              </button>
            </div>

            <!-- 移动端多图缩略图切换条（桌面端已移入右侧固定栏，不挤占主图首屏高度） -->
            <div
              v-if="detailImages.length > 1"
              class="flex lg:hidden items-center gap-2 overflow-x-auto no-scrollbar border-t border-line bg-white px-4 py-2.5"
            >
              <button
                v-for="(img, idx) in detailImages"
                :key="img.id || idx"
                type="button"
                :aria-label="`切换到第 ${idx + 1} 张`"
                :aria-current="idx === activeImageIndex ? 'true' : undefined"
                class="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-surface transition-all cursor-pointer"
                :class="
                  idx === activeImageIndex
                    ? 'border-accent opacity-100'
                    : 'border-transparent opacity-70 hover:opacity-100'
                "
                @click="selectDetailImage(idx)"
              >
                <div
                  v-if="failedThumbs[idx]"
                  class="flex h-full w-full items-center justify-center text-ink-subtle"
                >
                  <ImageOff class="h-4 w-4" />
                </div>
                <img
                  v-else
                  :src="img.thumb_url"
                  :alt="`${wallpaper.title} - ${idx + 1}`"
                  class="h-full w-full object-cover"
                  @error="failedThumbs[idx] = true"
                />
                <span
                  class="pointer-events-none absolute bottom-0.5 right-0.5 rounded bg-black/65 px-1 text-[10px] font-bold tabular-nums text-white"
                >
                  {{ idx + 1 }}
                </span>
              </button>
            </div>

            <!-- Pixiv 风格底部标题、简介与蓝色标签条 -->
            <div class="p-5 sm:p-6 space-y-4 border-t border-line">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="space-y-1.5 min-w-0">
                  <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-ink leading-snug">
                    {{ wallpaper.title }}
                  </h1>
                  <div class="flex flex-wrap items-center gap-3 text-xs text-ink-subtle">
                    <span class="inline-flex items-center gap-1">
                      <Calendar class="h-3.5 w-3.5" />
                      {{ formatFullDate(wallpaper.created_at) }}
                    </span>
                    <span class="tabular-nums">{{ resolutionText }}</span>
                    <span class="tabular-nums">{{ formatCount(wallpaper.download_count) }} 次下载</span>
                  </div>
                </div>

                <!-- Pixiv 互动按钮组 -->
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    :disabled="likeLock"
                    :aria-pressed="wallpaper.is_liked"
                    class="h-10 rounded-full border px-4 text-sm font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
                    :class="
                      wallpaper.is_liked
                        ? 'border-rose-200 bg-rose-50 text-heart'
                        : 'border-line bg-white text-ink-muted hover:bg-surface hover:text-ink'
                    "
                    @click="handleToggleLike"
                  >
                    <Heart
                      class="h-4 w-4"
                      :class="wallpaper.is_liked ? 'fill-heart text-heart' : ''"
                    />
                    <span class="tabular-nums">{{ formatCount(wallpaper.like_count) }}</span>
                  </button>

                  <button
                    type="button"
                    :disabled="favLock"
                    :aria-pressed="wallpaper.is_favorited"
                    class="h-10 rounded-full border px-4 text-sm font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
                    :class="
                      wallpaper.is_favorited
                        ? 'border-amber-200 bg-amber-50 text-amber-700'
                        : 'border-line bg-white text-ink-muted hover:bg-surface hover:text-ink'
                    "
                    @click="handleToggleFavorite"
                  >
                    <Bookmark
                      class="h-4 w-4"
                      :class="wallpaper.is_favorited ? 'fill-amber-500 text-amber-500' : ''"
                    />
                    <span class="tabular-nums">{{ formatCount(wallpaper.fav_count) }}</span>
                  </button>
                </div>
              </div>

              <p
                v-if="wallpaper.description"
                class="text-sm leading-relaxed text-ink-muted whitespace-pre-wrap max-w-[70ch]"
              >
                {{ wallpaper.description }}
              </p>

              <!-- Pixiv 蓝色可点击标签 -->
              <div v-if="wallpaper.tags.length > 0" class="flex flex-wrap gap-2 pt-1">
                <RouterLink
                  v-for="tag in wallpaper.tags"
                  :key="tag.id"
                  :to="{ path: '/', query: { tag_id: tag.id } }"
                  class="inline-flex items-center min-h-8 rounded-lg bg-[#EAF5FF] px-3 py-1 text-xs font-bold text-[#0065B3] hover:bg-[#D8EEFF] transition-colors"
                >
                  #{{ tag.name }}
                </RouterLink>
              </div>
            </div>
          </div>
        </div>

        <!-- 画师信息与原图下载栏（移动端紧跟作品信息，桌面端固定右侧栏） -->
        <aside class="lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-20 rounded-2xl border border-line bg-white divide-y divide-line">
          <!-- 1. 画师资料 -->
          <div class="p-5 space-y-4">
            <div class="flex items-center justify-between gap-3">
              <RouterLink
                :to="`/users/${wallpaper.author.id}`"
                class="flex items-center gap-3 min-w-0 group"
              >
                <UserAvatar
                  :src="wallpaper.author.avatar_url"
                  :name="wallpaper.author.nickname"
                  size="md"
                  ring
                />
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold text-ink group-hover:text-accent transition-colors">
                    {{ wallpaper.author.nickname }}
                  </p>
                  <p class="truncate text-xs text-ink-subtle">
                    @{{ wallpaper.author.username }}
                    <template v-if="authorProfile">
                      · {{ formatCount(authorProfile.follower_count) }} 粉丝
                    </template>
                  </p>
                </div>
              </RouterLink>

              <FollowButton
                v-if="authorProfile"
                :user-id="authorProfile.id"
                :is-following="authorProfile.is_following"
                size="sm"
                @change="handleFollowChange"
              />
            </div>

            <p
              v-if="authorProfile?.bio"
              class="text-xs leading-relaxed text-ink-muted line-clamp-3"
            >
              {{ authorProfile.bio }}
            </p>
          </div>

          <!-- 2. 本组多图切换（桌面端常驻右侧固定栏，浏览/切换同组其他图时完全不遮挡、不滚走左侧主图） -->
          <div v-if="detailImages.length > 1" class="hidden lg:block p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h2 class="text-xs font-bold text-ink">本组图片</h2>
                <span class="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink-muted">
                  {{ activeImageIndex + 1 }} / {{ detailImages.length }}
                </span>
              </div>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="上一张"
                  title="上一张（快捷键 ←）"
                  class="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
                  @click="stepDetailImage(-1)"
                >
                  <ChevronLeft class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="下一张"
                  title="下一张（快捷键 →）"
                  class="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
                  @click="stepDetailImage(1)"
                >
                  <ChevronRight class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div class="grid grid-cols-4 gap-2 max-h-[168px] overflow-y-auto pr-0.5">
              <button
                v-for="(img, idx) in detailImages"
                :key="img.id || idx"
                type="button"
                :aria-label="`切换到第 ${idx + 1} 张`"
                :aria-current="idx === activeImageIndex ? 'true' : undefined"
                class="relative aspect-square overflow-hidden rounded-lg border-2 bg-surface transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                :class="
                  idx === activeImageIndex
                    ? 'border-accent opacity-100'
                    : 'border-transparent opacity-75 hover:opacity-100'
                "
                @click="selectDetailImage(idx)"
              >
                <div
                  v-if="failedThumbs[idx]"
                  class="flex h-full w-full items-center justify-center text-ink-subtle"
                >
                  <ImageOff class="h-4 w-4" />
                </div>
                <img
                  v-else
                  :src="img.thumb_url"
                  :alt="`${wallpaper.title} - ${idx + 1}`"
                  class="h-full w-full object-cover"
                  @error="failedThumbs[idx] = true"
                />
                <span
                  class="pointer-events-none absolute bottom-1 right-1 rounded bg-black/65 px-1 text-[10px] font-bold tabular-nums text-white"
                >
                  {{ idx + 1 }}
                </span>
              </button>
            </div>
          </div>

          <!-- 3. 原图下载与图片规格 -->
          <div class="p-5 space-y-4">
            <button
              type="button"
              class="w-full h-11 rounded-full bg-accent text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-accent-hover active:scale-[0.99] transition-colors cursor-pointer"
              @click="handleDownloadRaw"
            >
              <Download class="h-4 w-4" />
              <span>下载原图（{{ formatBytes(currentImage?.size_bytes || wallpaper.size_bytes) }}）</span>
            </button>

            <dl class="divide-y divide-line text-xs">
              <div class="flex items-center justify-between py-2 first:pt-0">
                <dt class="text-ink-subtle">分辨率</dt>
                <dd class="font-bold tabular-nums text-ink">{{ resolutionText }}</dd>
              </div>
              <div class="flex items-center justify-between py-2">
                <dt class="text-ink-subtle">画幅与格式</dt>
                <dd class="font-bold text-ink">
                  {{ orientationLabel }} · {{ formatMimeLabel(currentMime) }}
                </dd>
              </div>
              <div class="flex items-center justify-between py-2 last:pb-0">
                <dt class="text-ink-subtle">文件体积</dt>
                <dd class="font-bold tabular-nums text-ink">{{ formatBytes(currentImage?.size_bytes || wallpaper.size_bytes) }}</dd>
              </div>
            </dl>
          </div>
        </aside>

        <!-- 评论区卡片 -->
        <div class="min-w-0 lg:col-start-1 lg:row-start-2 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <CommentSection
            :wallpaper-id="wallpaper.id"
            :wallpaper-author-id="wallpaper.author.id"
            :total-count="wallpaper.comment_count"
            @count-delta="handleCommentDelta"
          />
        </div>
      </div>

      <!-- 画师其他作品（置于主体下方，浏览当前作品时零视觉干扰） -->
      <section
        v-if="!loading && !notFound && wallpaper && authorOtherWorks.length > 0"
        class="mt-8 rounded-2xl border border-line bg-white p-5 sm:p-6 space-y-4"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-base font-extrabold tracking-tight text-ink">
            {{ wallpaper.author.nickname }} 的其他作品
          </h2>
          <RouterLink
            :to="`/users/${wallpaper.author.id}`"
            class="inline-flex items-center gap-1 text-xs font-bold text-accent hover:text-accent-hover transition-colors"
          >
            <span>查看全部作品</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          <PixivArtworkCard
            v-for="item in authorOtherWorks"
            :key="item.id"
            :item="item"
            @update="handleUpdateOtherWork"
          />
        </div>
      </section>

      <!-- 全屏灯箱预览 -->
      <WallpaperLightbox
        v-if="wallpaper && currentImage"
        :open="lightboxOpen"
        :src="currentImage.raw_url"
        :title="wallpaper.title"
        :resolution="resolutionText"
        :current-index="activeImageIndex"
        :total="detailImages.length"
        @close="lightboxOpen = false"
        @download="handleDownloadRaw"
        @prev="stepDetailImage(-1)"
        @next="stepDetailImage(1)"
      />

      <!-- 删除作品二次确认 -->
      <ConfirmDialog
        :open="deleteDialogOpen"
        title="删除这篇作品？"
        description="删除后该作品将从首页、排行榜和你的主页中移除，且无法恢复。"
        confirm-text="确认删除"
        :danger="true"
        :loading="deleting"
        @confirm="confirmDeleteWallpaper"
        @cancel="deleteDialogOpen = false"
      />
    </section>
  </div>
</template>
