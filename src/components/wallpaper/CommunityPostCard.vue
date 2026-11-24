<script lang="ts">
import { reactive } from 'vue'
import type { PublicUserProfile } from '@/types/api'

/** 跨帖子共享的作者资料缓存，避免同一作者在信息流中重复请求 */
const authorProfileCache = reactive<Record<string, PublicUserProfile>>({})
const authorInFlight = new Map<string, Promise<PublicUserProfile | null>>()
</script>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  Maximize2,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommentSection from '@/components/wallpaper/CommentSection.vue'
import { interactionService } from '@/services/interaction'
import { userService } from '@/services/user'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'
import { formatCount, formatRelativeTime } from '@/utils/format'

const props = defineProps<{
  item: WallpaperSummary
  rank?: number
}>()

const emit = defineEmits<{
  updateItem: [id: string, patch: Partial<WallpaperSummary>]
  preview: [item: WallpaperSummary, index: number]
}>()

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const likeLock = ref(false)
const favLock = ref(false)
const followLock = ref(false)
const downloading = ref(false)
const commentsOpen = ref(false)
const moreMenuOpen = ref(false)
const moreMenuRef = ref<HTMLElement | null>(null)

const isOwner = computed(() => authStore.user?.id === props.item.author.id)
const authorProfile = computed(() => authorProfileCache[props.item.author.id] ?? null)
const postDescription = computed(() => props.item.description?.trim() ?? '')
const resolutionText = computed(() => `${props.item.width} × ${props.item.height}`)

/** 规范化帖子图片列表（兼容老数据单图与一帖多图 1-9 张） */
const postImages = computed(() => {
  if (props.item.images && props.item.images.length > 0) {
    return props.item.images
  }
  return [
    {
      id: props.item.id,
      sort_no: 0,
      thumb_url: props.item.thumb_url,
      raw_url: props.item.thumb_url,
      width: props.item.width,
      height: props.item.height,
      orientation: props.item.orientation,
      is_4k: props.item.is_4k,
      size_bytes: 0,
      mime: 'image/webp',
    },
  ]
})

const multiGridClass = computed(() => {
  const n = postImages.value.length
  if (n === 2 || n === 4) return 'grid-cols-2 max-w-[520px]'
  return 'grid-cols-3 max-w-[580px]'
})

const rankBadgeClass = computed(() => {
  if (props.rank === 1) return 'border-amber-400/35 bg-amber-400/15 text-amber-200'
  if (props.rank === 2) return 'border-zinc-300/30 bg-zinc-200/12 text-zinc-100'
  if (props.rank === 3) return 'border-orange-400/30 bg-orange-400/14 text-orange-200'
  return 'border-white/[0.1] bg-white/[0.04] text-ink-muted'
})

/** 帖子互动热度分（与右侧热榜保持一致算法） */
const hotHeatScore = computed(
  () =>
    props.item.like_count * 12 +
    props.item.fav_count * 18 +
    props.item.comment_count * 8 +
    props.item.download_count * 5,
)

/** 优先展示后端真实浏览量，后端字段就绪前平滑降级估算 */
const viewsCount = computed(() => {
  if (typeof props.item.view_count === 'number' && props.item.view_count >= 0) {
    return props.item.view_count
  }
  return props.item.download_count * 4 + props.item.like_count * 6 + props.item.comment_count * 5 + 24
})

/** 根据画幅比例给出克制的图片框尺寸，竖图不撑爆首屏 */
const mediaFrameClass = computed(() => {
  const isPortrait = props.item.orientation === 2 || props.item.height > props.item.width * 1.15
  if (isPortrait) return 'max-w-[260px] sm:max-w-[300px]'
  const isSquare = props.item.orientation === 3 || Math.abs(props.item.width - props.item.height) < 120
  if (isSquare) return 'max-w-[360px]'
  return 'max-w-[540px]'
})

async function ensureAuthorProfile(authorId: string): Promise<void> {
  if (!authorId || authorProfileCache[authorId]) return
  let pending = authorInFlight.get(authorId)
  if (!pending) {
    pending = userService
      .getUserPublicProfile(authorId)
      .then((profile) => {
        authorProfileCache[authorId] = profile
        return profile
      })
      .catch(() => null)
      .finally(() => {
        authorInFlight.delete(authorId)
      })
    authorInFlight.set(authorId, pending)
  }
  await pending
}

async function handleToggleFollow(): Promise<void> {
  if (followLock.value || isOwner.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可关注创作者')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  const authorId = props.item.author.id
  await ensureAuthorProfile(authorId)
  const profile = authorProfileCache[authorId]
  if (!profile) return

  followLock.value = true
  try {
    const result = profile.is_following
      ? await userService.unfollowUser(authorId)
      : await userService.followUser(authorId)
    profile.is_following = result.is_following
    profile.follower_count = result.follower_count
    toast.success(result.is_following ? `已关注 ${props.item.author.nickname}` : '已取消关注')
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    followLock.value = false
  }
}

async function handleToggleLike(): Promise<void> {
  if (likeLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可点赞喜欢的帖子')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  likeLock.value = true
  const prevLiked = props.item.is_liked
  const prevCount = props.item.like_count
  const nextLiked = !prevLiked
  const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

  emit('updateItem', props.item.id, { is_liked: nextLiked, like_count: nextCount })
  feedStore.syncHotItem(props.item.id, { is_liked: nextLiked, like_count: nextCount })

  try {
    const res = nextLiked
      ? await interactionService.likeWallpaper(props.item.id)
      : await interactionService.unlikeWallpaper(props.item.id)
    emit('updateItem', props.item.id, { is_liked: res.is_liked })
    feedStore.syncHotItem(props.item.id, { is_liked: res.is_liked })
  } catch (err) {
    emit('updateItem', props.item.id, { is_liked: prevLiked, like_count: prevCount })
    feedStore.syncHotItem(props.item.id, { is_liked: prevLiked, like_count: prevCount })
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    likeLock.value = false
  }
}

async function handleToggleFavorite(): Promise<void> {
  if (favLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可收藏壁纸')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  favLock.value = true
  const prevFav = props.item.is_favorited
  const prevCount = props.item.fav_count
  const nextFav = !prevFav
  const nextCount = Math.max(0, prevCount + (nextFav ? 1 : -1))

  emit('updateItem', props.item.id, { is_favorited: nextFav, fav_count: nextCount })
  feedStore.syncHotItem(props.item.id, { is_favorited: nextFav, fav_count: nextCount })

  try {
    const res = nextFav
      ? await interactionService.favoriteWallpaper(props.item.id)
      : await interactionService.unfavoriteWallpaper(props.item.id)
    emit('updateItem', props.item.id, { is_favorited: res.is_favorited })
    feedStore.syncHotItem(props.item.id, { is_favorited: res.is_favorited })
  } catch (err) {
    emit('updateItem', props.item.id, { is_favorited: prevFav, fav_count: prevCount })
    feedStore.syncHotItem(props.item.id, { is_favorited: prevFav, fav_count: prevCount })
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    favLock.value = false
  }
}

async function handleDownload(): Promise<void> {
  if (downloading.value) return
  downloading.value = true
  try {
    const detail = await wallpaperService.getWallpaperDetail(props.item.id)
    const ext = detail.mime === 'image/png' ? 'png' : detail.mime === 'image/jpeg' ? 'jpg' : 'webp'
    const link = document.createElement('a')
    link.href = detail.raw_url
    link.download = `${detail.title}-${detail.width}x${detail.height}.${ext}`
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    interactionService.recordDownload(props.item.id)
    const nextCount = props.item.download_count + 1
    emit('updateItem', props.item.id, { download_count: nextCount })
    feedStore.syncHotItem(props.item.id, { download_count: nextCount })
    toast.success('原图下载已开始')
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    downloading.value = false
  }
}

function handleCopyLink(): void {
  moreMenuOpen.value = false
  const url = `${window.location.origin}/wallpapers/${props.item.id}`
  if (navigator.clipboard?.writeText) {
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success('已复制帖子链接'))
      .catch(() => toast.info(`帖子链接：${url}`))
  } else {
    toast.info(`帖子链接：${url}`)
  }
}

function handleCommentDelta(delta: number): void {
  const nextCount = Math.max(0, props.item.comment_count + delta)
  emit('updateItem', props.item.id, { comment_count: nextCount })
  feedStore.syncHotItem(props.item.id, { comment_count: nextCount })
}

function handleDocClick(e: MouseEvent): void {
  if (moreMenuRef.value && !moreMenuRef.value.contains(e.target as Node)) {
    moreMenuOpen.value = false
  }
}

function handleDocKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && moreMenuOpen.value) {
    moreMenuOpen.value = false
  }
}

watch(
  () => authStore.sessionVersion,
  () => {
    delete authorProfileCache[props.item.author.id]
    void ensureAuthorProfile(props.item.author.id)
  },
)

onMounted(() => {
  document.addEventListener('click', handleDocClick)
  document.addEventListener('keydown', handleDocKeyDown)
  void ensureAuthorProfile(props.item.author.id)
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocClick)
  document.removeEventListener('keydown', handleDocKeyDown)
})
</script>

<template>
  <article
    class="rounded-2xl border border-white/[0.07] bg-surface hover:border-white/[0.12] transition-colors overflow-hidden"
  >
    <!-- 热门榜排位条 -->
    <div
      v-if="rank"
      class="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.02] px-4 sm:px-6 py-2"
    >
      <div class="flex items-center gap-2">
        <span
          class="inline-flex h-5 items-center rounded border px-1.5 text-[11px] font-semibold tabular-nums"
          :class="rankBadgeClass"
        >
          #{{ rank }}
        </span>
        <span class="text-xs text-ink-subtle">
          {{ rank <= 3 ? '近期飙升榜前列' : '热门榜上榜作品' }}
        </span>
      </div>
      <span class="text-xs font-medium text-ink-muted tabular-nums">
        热度 {{ formatCount(hotHeatScore) }}
      </span>
    </div>

    <!-- 帖子主体内容区 -->
    <div class="p-4 sm:p-6 space-y-4">
      <!-- 1. 作者抬头（左）+ 三联圆形互动按钮（右） -->
      <header class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-3.5 min-w-0">
          <!-- 头像 + 右下角快捷关注角标 -->
          <div class="relative shrink-0">
            <RouterLink :to="`/users/${item.author.id}`" class="block">
              <UserAvatar
                :src="item.author.avatar_url"
                :name="item.author.nickname"
                size="lg"
                ring
              />
            </RouterLink>
            <button
              v-if="!isOwner"
              type="button"
              :disabled="followLock"
              :title="authorProfile?.is_following ? '已关注，点击取消' : '关注创作者'"
              :aria-label="authorProfile?.is_following ? `取消关注 ${item.author.nickname}` : `关注 ${item.author.nickname}`"
              class="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full flex items-center justify-center border-2 border-surface transition-transform active:scale-90 cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-2.5"
              :class="
                authorProfile?.is_following
                  ? 'bg-zinc-700 text-zinc-200 hover:bg-zinc-600'
                  : 'bg-rose-500 text-white hover:bg-rose-400'
              "
              @click.stop="handleToggleFollow"
            >
              <Check v-if="authorProfile?.is_following" class="h-2.5 w-2.5 stroke-[3]" />
              <Plus v-else class="h-2.5 w-2.5 stroke-[3]" />
            </button>
          </div>

          <!-- 作者昵称、时间、分类胶囊、个性签名 -->
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <RouterLink
                :to="`/users/${item.author.id}`"
                class="text-[15px] font-semibold text-ink hover:text-white transition-colors truncate max-w-[160px] sm:max-w-[220px]"
              >
                {{ item.author.nickname }}
              </RouterLink>
              <span class="text-xs text-ink-subtle shrink-0">
                · {{ formatRelativeTime(item.created_at) }}
              </span>
              <RouterLink
                :to="{ path: '/', query: { category_id: item.category.id } }"
                class="inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-ink-muted hover:text-ink hover:border-white/20 transition-colors"
              >
                <img
                  v-if="item.category.icon_url"
                  :src="item.category.icon_url"
                  alt=""
                  class="h-3.5 w-3.5 rounded-full object-cover"
                />
                <span>{{ item.category.name }}</span>
              </RouterLink>
            </div>
            <!-- 帖子描述（替代原签名位置，有描述时展示） -->
            <p
              v-if="postDescription"
              class="mt-1 text-xs text-ink-muted line-clamp-2 max-w-[300px] sm:max-w-[440px]"
            >
              {{ postDescription }}
            </p>
          </div>
        </div>

        <!-- 右上角：浏览、点赞、收藏三联圆钮（桌面端展示，移动端收纳至底部工具栏释放头部空间） -->
        <div class="hidden sm:flex items-start gap-2.5 sm:gap-3 shrink-0">
          <!-- 浏览热度 -->
          <div class="flex flex-col items-center gap-1" title="社区热度">
            <span
              class="h-10 w-10 rounded-full border border-white/[0.07] bg-white/[0.04] flex items-center justify-center text-ink-muted"
            >
              <Eye class="h-[18px] w-[18px]" />
            </span>
            <span class="text-[11px] tabular-nums text-ink-subtle">
              {{ formatCount(viewsCount) }}
            </span>
          </div>

          <!-- 点赞 -->
          <button
            type="button"
            :disabled="likeLock"
            :aria-pressed="item.is_liked"
            :aria-label="item.is_liked ? `取消点赞（当前 ${formatCount(item.like_count)}）` : `点赞（当前 ${formatCount(item.like_count)}）`"
            class="group flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
            @click="handleToggleLike"
          >
            <span
              class="h-10 w-10 rounded-full border flex items-center justify-center transition-all group-active:scale-90"
              :class="
                item.is_liked
                  ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.07] bg-white/[0.04] text-ink-muted group-hover:text-ink group-hover:bg-white/[0.08]'
              "
            >
              <Heart
                class="h-[18px] w-[18px]"
                :class="item.is_liked ? 'fill-rose-400 text-rose-400' : ''"
              />
            </span>
            <span
              class="text-[11px] tabular-nums"
              :class="item.is_liked ? 'text-rose-300 font-medium' : 'text-ink-subtle'"
            >
              {{ formatCount(item.like_count) }}
            </span>
          </button>

          <!-- 收藏 -->
          <button
            type="button"
            :disabled="favLock"
            :aria-pressed="item.is_favorited"
            :aria-label="item.is_favorited ? `取消收藏（当前 ${formatCount(item.fav_count)}）` : `收藏（当前 ${formatCount(item.fav_count)}）`"
            class="group flex flex-col items-center gap-1 cursor-pointer disabled:opacity-60"
            @click="handleToggleFavorite"
          >
            <span
              class="h-10 w-10 rounded-full border flex items-center justify-center transition-all group-active:scale-90"
              :class="
                item.is_favorited
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.07] bg-white/[0.04] text-ink-muted group-hover:text-ink group-hover:bg-white/[0.08]'
              "
            >
              <Bookmark
                class="h-[18px] w-[18px]"
                :class="item.is_favorited ? 'fill-amber-400 text-amber-400' : ''"
              />
            </span>
            <span
              class="text-[11px] tabular-nums"
              :class="item.is_favorited ? 'text-amber-300 font-medium' : 'text-ink-subtle'"
            >
              {{ formatCount(item.fav_count) }}
            </span>
          </button>
        </div>
      </header>

      <!-- 3. 帖子标题与壁纸规格轻标记 -->
      <div class="flex items-center gap-2 flex-wrap">
        <RouterLink
          :to="`/wallpapers/${item.id}`"
          class="text-lg sm:text-[20px] font-semibold tracking-tight text-ink hover:text-white transition-colors leading-snug"
        >
          {{ item.title }}
        </RouterLink>
        <span
          v-if="item.is_4k"
          class="inline-flex h-5 items-center rounded border border-white/[0.12] bg-white/[0.05] px-1.5 text-[11px] font-semibold tracking-wider text-ink-muted"
        >
          4K
        </span>
        <span
          v-if="postImages.length > 1"
          class="inline-flex h-5 items-center rounded border border-white/[0.08] bg-white/[0.03] px-1.5 text-[11px] tabular-nums text-ink-subtle"
        >
          {{ postImages.length }}P
        </span>
      </div>

      <!-- 4. 壁纸主体展示框（单图大展台 / 2或4张双列 / 3或5-9张多列宫格，点击或键盘回车打开灯箱） -->
      <div>
        <!-- 单图模式 -->
        <button
          v-if="postImages.length === 1"
          type="button"
          :aria-label="`全屏预览壁纸：${item.title}`"
          class="group relative block text-left overflow-hidden rounded-xl border border-white/[0.08] skeleton-shimmer cursor-zoom-in"
          :class="mediaFrameClass"
          @click="emit('preview', item, 0)"
        >
          <img
            :src="postImages[0]!.thumb_url"
            :alt="item.title"
            loading="lazy"
            class="block w-full max-h-[460px] object-cover transition-transform duration-300 group-hover:scale-[1.015]"
          />

          <!-- 左上角分辨率轻角标（仅悬浮可见） -->
          <div
            class="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 opacity-0 sm:group-hover:opacity-100 transition-opacity"
          >
            <span
              class="inline-flex h-5 items-center rounded bg-black/75 border border-white/10 px-1.5 text-[11px] tabular-nums text-white/85"
            >
              {{ resolutionText }}
            </span>
          </div>

          <!-- 右下角放大提示 -->
          <span
            class="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 border border-white/15 text-white/90 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Maximize2 class="h-3.5 w-3.5" />
          </span>
        </button>

        <!-- 多图宫格模式（2~9 张） -->
        <div v-else class="grid gap-2" :class="multiGridClass">
          <button
            v-for="(img, idx) in postImages"
            :key="img.id || idx"
            type="button"
            :aria-label="`全屏预览 ${item.title} 第 ${idx + 1} 张`"
            class="group relative aspect-square overflow-hidden rounded-xl border border-white/[0.08] skeleton-shimmer cursor-zoom-in p-0"
            @click="emit('preview', item, idx)"
          >
            <img
              :src="img.thumb_url"
              :alt="`${item.title} - ${idx + 1}`"
              loading="lazy"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>
        </div>
      </div>

      <!-- 5. 底部工具栏：评论区与移动端赞/藏（左）+ 下载与更多（右） -->
      <footer class="pt-1 flex items-center justify-between gap-2 flex-wrap">
        <!-- 左侧：评论区展开控制 + 移动端赞/藏 -->
        <div class="flex items-center gap-1.5 sm:gap-2">
          <!-- 移动端紧凑点赞 -->
          <button
            type="button"
            :disabled="likeLock"
            :aria-pressed="item.is_liked"
            :aria-label="item.is_liked ? '取消点赞' : '点赞'"
            class="sm:hidden inline-flex items-center gap-1.5 h-9 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
            :class="
              item.is_liked
                ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                : 'border-white/[0.08] bg-white/[0.03] text-ink-muted'
            "
            @click="handleToggleLike"
          >
            <Heart class="h-3.5 w-3.5" :class="item.is_liked ? 'fill-rose-400 text-rose-400' : ''" />
            <span class="tabular-nums">{{ formatCount(item.like_count) }}</span>
          </button>

          <!-- 移动端紧凑收藏 -->
          <button
            type="button"
            :disabled="favLock"
            :aria-pressed="item.is_favorited"
            :aria-label="item.is_favorited ? '取消收藏' : '收藏'"
            class="sm:hidden inline-flex items-center gap-1.5 h-9 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
            :class="
              item.is_favorited
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                : 'border-white/[0.08] bg-white/[0.03] text-ink-muted'
            "
            @click="handleToggleFavorite"
          >
            <Bookmark class="h-3.5 w-3.5" :class="item.is_favorited ? 'fill-amber-400 text-amber-400' : ''" />
            <span class="tabular-nums">{{ formatCount(item.fav_count) }}</span>
          </button>

          <button
            type="button"
            :aria-expanded="commentsOpen"
            class="inline-flex items-center gap-1.5 h-9 sm:h-8 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer"
            :class="
              commentsOpen
                ? 'border-white/20 bg-white/[0.09] text-ink'
                : 'border-white/[0.08] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.07]'
            "
            @click="commentsOpen = !commentsOpen"
          >
            <MessageSquare class="h-3.5 w-3.5" />
            <span class="tabular-nums">{{ formatCount(item.comment_count) }}<span class="hidden sm:inline"> 条评论</span></span>
            <ChevronDown
              class="h-3.5 w-3.5 text-ink-subtle transition-transform duration-200"
              :class="commentsOpen ? 'rotate-180 text-ink' : ''"
            />
          </button>
        </div>

        <!-- 右侧：原图下载 + 更多菜单 -->
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="downloading"
            title="下载高清原图"
            :aria-label="`下载高清原图（已下载 ${formatCount(item.download_count)} 次）`"
            class="inline-flex items-center gap-1.5 h-9 sm:h-8 rounded-full border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.1] px-3.5 text-xs font-medium text-ink transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
            @click="handleDownload"
          >
            <Loader2 v-if="downloading" class="h-3.5 w-3.5 animate-spin" />
            <Download v-else class="h-3.5 w-3.5" />
            <span class="tabular-nums">{{ formatCount(item.download_count) }}</span>
          </button>

          <div ref="moreMenuRef" class="relative">
            <button
              type="button"
              title="更多操作"
              aria-label="更多操作"
              :aria-expanded="moreMenuOpen"
              class="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
              @click.stop="moreMenuOpen = !moreMenuOpen"
            >
              <MoreHorizontal class="h-4 w-4" />
            </button>

            <div
              v-if="moreMenuOpen"
              class="absolute right-0 bottom-10 w-40 rounded-xl border border-white/[0.1] bg-surface-elevated p-1.5 shadow-2xl z-20 space-y-0.5 text-xs"
            >
              <RouterLink
                :to="`/wallpapers/${item.id}`"
                class="flex items-center gap-2 rounded-lg px-2.5 py-2 text-ink-muted hover:text-ink hover:bg-white/[0.07] transition-colors"
                @click="moreMenuOpen = false"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                <span>查看完整详情</span>
              </RouterLink>
              <button
                type="button"
                class="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-ink-muted hover:text-ink hover:bg-white/[0.07] transition-colors cursor-pointer"
                @click="moreMenuOpen = false; emit('preview', item, 0)"
              >
                <Maximize2 class="h-3.5 w-3.5" />
                <span>全屏检视原图</span>
              </button>
              <button
                type="button"
                class="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-ink-muted hover:text-ink hover:bg-white/[0.07] transition-colors cursor-pointer"
                @click="handleCopyLink"
              >
                <Copy class="h-3.5 w-3.5" />
                <span>复制帖子链接</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>

    <!-- 6. 原地展开的评论区（无需跳页即可看评/发评） -->
    <div
      v-if="commentsOpen"
      class="px-4 sm:px-6 py-4 bg-canvas/55 border-t border-white/[0.06]"
    >
      <CommentSection
        :wallpaper-id="item.id"
        :wallpaper-author-id="item.author.id"
        :total-count="item.comment_count"
        @count-delta="handleCommentDelta"
      />
    </div>
  </article>
</template>
