<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Download,
  Heart,
  Maximize2,
  Trash2,
} from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import FollowButton from '@/components/common/FollowButton.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommentSection from '@/components/wallpaper/CommentSection.vue'
import WallpaperLightbox from '@/components/wallpaper/WallpaperLightbox.vue'
import { interactionService } from '@/services/interaction'
import { userService } from '@/services/user'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { AllowedImageMime, FollowActionResult, PublicUserProfile, WallpaperDetail } from '@/types/api'
import {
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
const loading = ref(true)
const notFound = ref(false)

const likeLock = ref(false)
const favLock = ref(false)
const rawLoaded = ref(false)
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
      is_4k: wallpaper.value.is_4k,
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

function selectDetailImage(idx: number): void {
  if (idx === activeImageIndex.value) return
  rawLoaded.value = false
  activeImageIndex.value = idx
}

function stepDetailImage(delta: number): void {
  const len = detailImages.value.length
  if (len <= 1) return
  rawLoaded.value = false
  activeImageIndex.value = (activeImageIndex.value + delta + len) % len
}

async function loadDetail(): Promise<void> {
  if (!wallpaperId.value) return
  loading.value = true
  notFound.value = false
  rawLoaded.value = false
  activeImageIndex.value = 0
  try {
    const detail = await wallpaperService.getWallpaperDetail(wallpaperId.value)
    wallpaper.value = detail
    try {
      authorProfile.value = await userService.getUserPublicProfile(detail.author.id)
    } catch {
      authorProfile.value = null
    }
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

watch(wallpaperId, () => void loadDetail())
watch(
  () => authStore.sessionVersion,
  () => void loadDetail(),
)

onMounted(() => void loadDetail())
</script>

<template>
  <section class="gallery-container py-5 sm:py-7">
    <!-- 顶部面包屑导航 -->
    <div class="mb-5 flex items-center justify-between gap-3">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
        @click="goBack"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        <span>返回画廊</span>
      </button>

      <button
        v-if="isOwner"
        type="button"
        class="inline-flex items-center gap-1.5 h-8 rounded-md border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/18 transition-colors cursor-pointer"
        @click="deleteDialogOpen = true"
      >
        <Trash2 class="h-3.5 w-3.5" />
        <span>删除作品</span>
      </button>
    </div>

    <!-- 骨架态 -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6">
      <div class="space-y-6">
        <div class="w-full aspect-video rounded-xl skeleton-shimmer" />
        <div class="h-44 rounded-xl skeleton-shimmer" />
      </div>
      <div class="h-96 rounded-xl skeleton-shimmer" />
    </div>

    <!-- 404 空态 -->
    <EmptyState
      v-else-if="notFound || !wallpaper"
      title="壁纸不存在或已被删除"
      description="该作品可能已被作者下架或链接有误，回到画廊发现更多高清壁纸吧。"
    >
      <template #action>
        <RouterLink
          to="/"
          class="inline-flex items-center h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors"
        >
          返回首页发现
        </RouterLink>
      </template>
    </EmptyState>

    <!-- 详情双栏主体 -->
    <div
      v-else
      class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start"
    >
      <!-- 左侧：暗房大图展台 + 作品简介 + 评论区 -->
      <div class="space-y-6 min-w-0">
        <!-- 展台画布（缩略图渐进占位 -> 原图平滑切入） -->
        <div
          class="group relative overflow-hidden rounded-xl border border-white/[0.07] flex items-center justify-center p-2 sm:p-4 min-h-[280px]"
          :class="rawLoaded ? 'bg-[#050506]' : 'skeleton-shimmer'"
        >
          <img
            v-if="!rawLoaded && currentImage?.thumb_url"
            :src="currentImage.thumb_url"
            alt=""
            aria-hidden="true"
            class="max-h-[76vh] w-auto max-w-full rounded-lg object-contain blur-xs opacity-70"
          />
          <img
            v-if="currentImage"
            :src="currentImage.raw_url"
            :alt="wallpaper.title"
            class="max-h-[76vh] w-auto max-w-full rounded-lg object-contain cursor-zoom-in transition-opacity duration-300"
            :class="rawLoaded ? 'opacity-100' : 'opacity-0 absolute'"
            @load="rawLoaded = true"
            @click="lightboxOpen = true"
          />

          <div class="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-1.5">
            <span
              v-if="detailImages.length > 1"
              class="inline-flex h-6 items-center rounded bg-black/80 border border-white/15 px-2 text-[11px] font-semibold tabular-nums text-white"
            >
              {{ activeImageIndex + 1 }} / {{ detailImages.length }}
            </span>
            <span
              class="inline-flex h-6 items-center rounded bg-black/75 border border-white/10 px-2 text-[11px] tabular-nums text-white/85"
            >
              {{ resolutionText }}
            </span>
          </div>

          <button
            type="button"
            title="全屏检视（支持 1:1 像素与拖拽）"
            class="absolute bottom-3.5 right-3.5 inline-flex items-center gap-1.5 h-8 rounded-md border border-white/15 bg-black/80 px-3 text-xs font-medium text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 hover:bg-black transition-opacity cursor-pointer"
            @click="lightboxOpen = true"
          >
            <Maximize2 class="h-3.5 w-3.5" />
            <span>全屏检视</span>
          </button>
        </div>

        <!-- 多图缩略图切换条（当帖子含多张壁纸时展示） -->
        <div
          v-if="detailImages.length > 1"
          class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          <button
            v-for="(img, idx) in detailImages"
            :key="img.id || idx"
            type="button"
            class="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border transition-all cursor-pointer"
            :class="
              idx === activeImageIndex
                ? 'border-ink ring-1 ring-ink/60 opacity-100'
                : 'border-white/[0.1] opacity-60 hover:opacity-95'
            "
            @click="selectDetailImage(idx)"
          >
            <img :src="img.thumb_url" :alt="`${wallpaper.title} - ${idx + 1}`" class="h-full w-full object-cover" />
          </button>
        </div>

        <!-- 作品简介（若有） -->
        <div v-if="wallpaper.description" class="border-t border-white/[0.06] pt-5">
          <h2 class="text-xs font-medium tracking-wider text-ink-subtle mb-2">作品说明</h2>
          <p class="text-sm leading-relaxed text-ink-muted whitespace-pre-wrap max-w-[70ch]">
            {{ wallpaper.description }}
          </p>
        </div>

        <!-- 评论区 -->
        <CommentSection
          :wallpaper-id="wallpaper.id"
          :wallpaper-author-id="wallpaper.author.id"
          :total-count="wallpaper.comment_count"
          @count-delta="handleCommentDelta"
        />
      </div>

      <!-- 右侧：单一连续暗房信息侧栏（消除卡片套卡片） -->
      <aside class="lg:sticky lg:top-20 rounded-xl border border-white/[0.08] bg-surface divide-y divide-white/[0.06]">
        <!-- 1. 标题与主操作 -->
        <div class="p-5 space-y-4">
          <div>
            <h1 class="text-lg sm:text-xl font-semibold leading-snug tracking-tight text-ink">
              {{ wallpaper.title }}
            </h1>
            <div class="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-ink-subtle">
              <span class="inline-flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5" />
                {{ formatFullDate(wallpaper.created_at) }}
              </span>
              <span class="tabular-nums">{{ formatCount(wallpaper.download_count) }} 次下载</span>
            </div>
          </div>

          <!-- 原图下载主按钮 -->
          <button
            type="button"
            class="w-full h-10 rounded-lg bg-ink text-canvas font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white active:scale-[0.99] transition-colors cursor-pointer"
            @click="handleDownloadRaw"
          >
            <Download class="h-4 w-4" />
            <span>下载原图（{{ formatBytes(currentImage?.size_bytes || wallpaper.size_bytes) }}）</span>
          </button>

          <!-- 点赞与收藏双按钮 -->
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              :disabled="likeLock"
              :aria-pressed="wallpaper.is_liked"
              class="h-9 rounded-lg border text-sm font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
              :class="
                wallpaper.is_liked
                  ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.1] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.07]'
              "
              @click="handleToggleLike"
            >
              <Heart
                class="h-3.5 w-3.5"
                :class="wallpaper.is_liked ? 'fill-rose-400 text-rose-400' : ''"
              />
              <span>{{ wallpaper.is_liked ? '已赞' : '点赞' }}</span>
              <span class="tabular-nums text-xs opacity-80">
                {{ formatCount(wallpaper.like_count) }}
              </span>
            </button>

            <button
              type="button"
              :disabled="favLock"
              :aria-pressed="wallpaper.is_favorited"
              class="h-9 rounded-lg border text-sm font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
              :class="
                wallpaper.is_favorited
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.1] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.07]'
              "
              @click="handleToggleFavorite"
            >
              <Bookmark
                class="h-3.5 w-3.5"
                :class="wallpaper.is_favorited ? 'fill-amber-400 text-amber-400' : ''"
              />
              <span>{{ wallpaper.is_favorited ? '已收藏' : '收藏' }}</span>
              <span class="tabular-nums text-xs opacity-80">
                {{ formatCount(wallpaper.fav_count) }}
              </span>
            </button>
          </div>
        </div>

        <!-- 2. 创作者信息 -->
        <div class="p-5">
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
                <p class="truncate text-sm font-semibold text-ink group-hover:text-white transition-colors">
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
            class="mt-3 text-xs leading-relaxed text-ink-muted line-clamp-2"
          >
            {{ authorProfile.bio }}
          </p>
        </div>

        <!-- 3. 紧凑 EXIF 规格参数与标签 -->
        <div class="p-5 space-y-4">
          <dl class="divide-y divide-white/[0.05] text-xs">
            <div class="flex items-center justify-between py-2 first:pt-0">
              <dt class="text-ink-subtle">分辨率</dt>
              <dd class="font-medium tabular-nums text-ink">{{ resolutionText }}</dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-ink-subtle">画幅与格式</dt>
              <dd class="font-medium text-ink">
                {{ formatOrientation(currentImage?.orientation ?? wallpaper.orientation) }} · {{ formatMimeLabel(currentMime) }}
              </dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-ink-subtle">文件体积</dt>
              <dd class="font-medium tabular-nums text-ink">{{ formatBytes(currentImage?.size_bytes || wallpaper.size_bytes) }}</dd>
            </div>
            <div class="flex items-center justify-between py-2 last:pb-0">
              <dt class="text-ink-subtle">所属分类</dt>
              <dd>
                <RouterLink
                  :to="{ path: '/', query: { category_id: wallpaper.category.id } }"
                  class="font-medium text-ink underline underline-offset-4 decoration-white/30 hover:decoration-white transition-colors"
                >
                  {{ wallpaper.category.name }}
                </RouterLink>
              </dd>
            </div>
          </dl>

          <!-- 标签列表 -->
          <div v-if="wallpaper.tags.length > 0" class="pt-2 border-t border-white/[0.05]">
            <div class="flex flex-wrap gap-1.5">
              <RouterLink
                v-for="tag in wallpaper.tags"
                :key="tag.id"
                :to="{ path: '/', query: { tag_id: tag.id } }"
                class="rounded-md border border-white/[0.08] bg-canvas px-2.5 py-1 text-xs text-ink-muted hover:border-white/25 hover:text-ink transition-colors"
              >
                #{{ tag.name }}
              </RouterLink>
            </div>
          </div>
        </div>
      </aside>
    </div>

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
      title="删除这张壁纸？"
      description="删除后该壁纸将从画廊、热门榜和你的作品列表中移除，且无法恢复。"
      confirm-text="确认删除"
      :danger="true"
      :loading="deleting"
      @confirm="confirmDeleteWallpaper"
      @cancel="deleteDialogOpen = false"
    />
  </section>
</template>
