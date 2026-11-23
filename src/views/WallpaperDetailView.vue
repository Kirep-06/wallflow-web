<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Download,
  FileImage,
  FolderOpen,
  HardDrive,
  Heart,
  Maximize2,
  Monitor,
  Tag,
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
import type { FollowActionResult, PublicUserProfile, WallpaperDetail } from '@/types/api'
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
const lightboxOpen = ref(false)
const deleteDialogOpen = ref(false)
const deleting = ref(false)

const wallpaperId = computed(() => String(route.params.id ?? ''))
const isOwner = computed(
  () => Boolean(wallpaper.value && authStore.user?.id === wallpaper.value.author.id),
)
const resolutionText = computed(() =>
  wallpaper.value ? `${wallpaper.value.width} × ${wallpaper.value.height}` : '',
)

async function loadDetail(): Promise<void> {
  if (!wallpaperId.value) return
  loading.value = true
  notFound.value = false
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
  if (!wallpaper.value) return
  const ext = wallpaper.value.raw_url.startsWith('data:image/svg')
    ? 'svg'
    : wallpaper.value.mime === 'image/png'
      ? 'png'
      : wallpaper.value.mime === 'image/jpeg'
        ? 'jpg'
        : 'webp'
  const link = document.createElement('a')
  link.href = wallpaper.value.raw_url
  link.download = `${wallpaper.value.title}-${wallpaper.value.width}x${wallpaper.value.height}.${ext}`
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
        class="inline-flex items-center gap-1.5 h-8 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 text-xs font-medium text-[#D8DEE9] hover:bg-white/[0.08] transition cursor-pointer"
        @click="goBack"
      >
        <ArrowLeft class="h-3.5 w-3.5" />
        <span>返回画廊</span>
      </button>

      <button
        v-if="isOwner"
        type="button"
        class="inline-flex items-center gap-1.5 h-8 rounded-full border border-rose-500/25 bg-rose-500/10 px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/18 transition cursor-pointer"
        @click="deleteDialogOpen = true"
      >
        <Trash2 class="h-3.5 w-3.5" />
        <span>删除作品</span>
      </button>
    </div>

    <!-- 骨架态 -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6">
      <div class="space-y-6">
        <div class="w-full aspect-video rounded-2xl skeleton-shimmer" />
        <div class="h-44 rounded-2xl skeleton-shimmer" />
      </div>
      <div class="space-y-4">
        <div class="h-56 rounded-2xl skeleton-shimmer" />
        <div class="h-48 rounded-2xl skeleton-shimmer" />
      </div>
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
          class="inline-flex items-center h-10 rounded-full bg-[#F3F5F8] px-6 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
        >
          返回首页发现
        </RouterLink>
      </template>
    </EmptyState>

    <!-- 详情双栏主体 -->
    <div
      v-else
      class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] xl:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start"
    >
      <!-- 左侧：沉浸大图展台 + 作品简介 + 一级评论区 -->
      <div class="space-y-6 min-w-0">
        <!-- 展台画布 -->
        <div
          class="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#06080B] flex items-center justify-center p-2 sm:p-4"
        >
          <img
            :src="wallpaper.raw_url"
            :alt="wallpaper.title"
            class="max-h-[76vh] w-auto max-w-full rounded-xl object-contain shadow-2xl cursor-zoom-in"
            @click="lightboxOpen = true"
          />

          <div class="absolute top-4 left-4 flex items-center gap-2">
            <span
              v-if="wallpaper.is_4k"
              class="inline-flex h-6 items-center rounded-md border border-amber-300/40 bg-black/65 px-2 text-[11px] font-semibold tracking-wider text-amber-300 backdrop-blur-md"
            >
              4K UHD
            </span>
            <span
              class="inline-flex h-6 items-center rounded-md border border-white/15 bg-black/60 px-2 text-[11px] tabular-nums text-white/85 backdrop-blur-md"
            >
              {{ resolutionText }}
            </span>
          </div>

          <button
            type="button"
            title="全屏沉浸预览"
            class="absolute bottom-4 right-4 inline-flex items-center gap-1.5 h-9 rounded-full border border-white/15 bg-black/70 px-3.5 text-xs font-medium text-white backdrop-blur-md opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/90 transition cursor-pointer"
            @click="lightboxOpen = true"
          >
            <Maximize2 class="h-3.5 w-3.5" />
            <span>全屏沉浸预览</span>
          </button>
        </div>

        <!-- 作品简介（若有） -->
        <div
          v-if="wallpaper.description"
          class="rounded-2xl border border-white/[0.07] bg-[#12151B]/80 p-5"
        >
          <h2 class="text-xs font-medium uppercase tracking-wider text-[#647082] mb-2">作品说明</h2>
          <p class="text-sm leading-relaxed text-[#D8DEE9] whitespace-pre-wrap">
            {{ wallpaper.description }}
          </p>
        </div>

        <!-- 一级纯文本评论区 -->
        <CommentSection
          :wallpaper-id="wallpaper.id"
          :wallpaper-author-id="wallpaper.author.id"
          :total-count="wallpaper.comment_count"
          @count-delta="handleCommentDelta"
        />
      </div>

      <!-- 右侧：信息与操作侧栏 -->
      <aside class="space-y-4 lg:sticky lg:top-22">
        <!-- 核心标题与主操作卡 -->
        <div class="rounded-2xl border border-white/[0.08] bg-[#12151B] p-5 space-y-5">
          <div>
            <h1 class="text-lg sm:text-xl font-semibold leading-snug text-[#F3F5F8]">
              {{ wallpaper.title }}
            </h1>
            <div class="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#647082]">
              <span class="inline-flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5" />
                发布于 {{ formatFullDate(wallpaper.created_at) }}
              </span>
              <span class="tabular-nums">{{ formatCount(wallpaper.download_count) }} 次下载</span>
            </div>
          </div>

          <!-- 原图下载主按钮 -->
          <button
            type="button"
            class="w-full h-11 rounded-xl bg-[#F3F5F8] text-[#0B0D10] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white active:scale-[0.99] transition cursor-pointer shadow-lg shadow-white/5"
            @click="handleDownloadRaw"
          >
            <Download class="h-4 w-4" />
            <span>下载无损原图（{{ formatBytes(wallpaper.size_bytes) }}）</span>
          </button>

          <!-- 点赞与收藏双按钮 -->
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              :disabled="likeLock"
              class="h-10 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-60"
              :class="
                wallpaper.is_liked
                  ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.1] bg-white/[0.03] text-[#D8DEE9] hover:bg-white/[0.07]'
              "
              @click="handleToggleLike"
            >
              <Heart
                class="h-4 w-4"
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
              class="h-10 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-60"
              :class="
                wallpaper.is_favorited
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.1] bg-white/[0.03] text-[#D8DEE9] hover:bg-white/[0.07]'
              "
              @click="handleToggleFavorite"
            >
              <Bookmark
                class="h-4 w-4"
                :class="wallpaper.is_favorited ? 'fill-amber-400 text-amber-400' : ''"
              />
              <span>{{ wallpaper.is_favorited ? '已收藏' : '收藏' }}</span>
              <span class="tabular-nums text-xs opacity-80">
                {{ formatCount(wallpaper.fav_count) }}
              </span>
            </button>
          </div>
        </div>

        <!-- 作者信息卡 -->
        <div class="rounded-2xl border border-white/[0.08] bg-[#12151B] p-5">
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
                <p class="truncate text-sm font-semibold text-[#F3F5F8] group-hover:text-sky-300 transition">
                  {{ wallpaper.author.nickname }}
                </p>
                <p class="truncate text-xs text-[#647082]">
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
            class="mt-3 text-xs leading-relaxed text-[#9AA4B2] line-clamp-2"
          >
            {{ authorProfile.bio }}
          </p>
        </div>

        <!-- 规格与参数 -->
        <div class="rounded-2xl border border-white/[0.08] bg-[#12151B] p-5 space-y-4">
          <h2 class="text-xs font-medium uppercase tracking-wider text-[#647082]">图片规格</h2>
          <div class="grid grid-cols-2 gap-3 text-xs">
            <div class="rounded-xl bg-[#0B0D10]/80 border border-white/[0.05] p-3">
              <div class="flex items-center gap-1.5 text-[#647082]">
                <Monitor class="h-3.5 w-3.5" />
                <span>分辨率</span>
              </div>
              <p class="mt-1.5 font-semibold tabular-nums text-[#E5E9F0]">{{ resolutionText }}</p>
            </div>

            <div class="rounded-xl bg-[#0B0D10]/80 border border-white/[0.05] p-3">
              <div class="flex items-center gap-1.5 text-[#647082]">
                <FileImage class="h-3.5 w-3.5" />
                <span>画幅 / 格式</span>
              </div>
              <p class="mt-1.5 font-semibold text-[#E5E9F0]">
                {{ formatOrientation(wallpaper.orientation) }} · {{ formatMimeLabel(wallpaper.mime) }}
              </p>
            </div>

            <div class="rounded-xl bg-[#0B0D10]/80 border border-white/[0.05] p-3">
              <div class="flex items-center gap-1.5 text-[#647082]">
                <HardDrive class="h-3.5 w-3.5" />
                <span>文件体积</span>
              </div>
              <p class="mt-1.5 font-semibold tabular-nums text-[#E5E9F0]">
                {{ formatBytes(wallpaper.size_bytes) }}
              </p>
            </div>

            <div class="rounded-xl bg-[#0B0D10]/80 border border-white/[0.05] p-3">
              <div class="flex items-center gap-1.5 text-[#647082]">
                <FolderOpen class="h-3.5 w-3.5" />
                <span>所属分类</span>
              </div>
              <RouterLink
                :to="{ path: '/', query: { category_id: wallpaper.category.id } }"
                class="mt-1.5 inline-block font-semibold text-sky-400 hover:text-sky-300 transition"
              >
                {{ wallpaper.category.name }}
              </RouterLink>
            </div>
          </div>

          <!-- 标签列表 -->
          <div v-if="wallpaper.tags.length > 0" class="pt-1">
            <div class="flex items-center gap-1.5 text-xs text-[#647082] mb-2.5">
              <Tag class="h-3.5 w-3.5" />
              <span>关联标签</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <RouterLink
                v-for="tag in wallpaper.tags"
                :key="tag.id"
                :to="{ path: '/', query: { tag_id: tag.id } }"
                class="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs text-[#CBD5E1] hover:border-sky-400/40 hover:text-sky-300 transition"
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
      v-if="wallpaper"
      :open="lightboxOpen"
      :src="wallpaper.raw_url"
      :title="wallpaper.title"
      :resolution="resolutionText"
      @close="lightboxOpen = false"
      @download="handleDownloadRaw"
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
