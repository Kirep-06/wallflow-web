<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bookmark, Download, Heart } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { USE_MOCK } from '@/services/config'
import { interactionService } from '@/services/interaction'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'
import { clampPostAspectRatio, clampWaterfallHeightRatio, formatCount } from '@/utils/format'

const props = defineProps<{
  item: WallpaperSummary
  /** 热门榜展示排位角标（1~100） */
  rank?: number
}>()

const emit = defineEmits<{
  update: [id: string, patch: Partial<WallpaperSummary>]
  unliked: [id: string]
  unfavorited: [id: string]
}>()

const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()
const router = useRouter()
const route = useRoute()

const likeLock = ref(false)
const favLock = ref(false)
const imgLoaded = ref(false)

/** 利用钳制后的高度比（h/w ∈ [0.45, 1.85]）提前占位消除 CLS 并防超长图失衡 */
const aspectRatioStyle = computed(() => {
  const heightRatio = clampWaterfallHeightRatio(props.item.width, props.item.height)
  return { aspectRatio: `${1 / heightRatio}` }
})

const shapeBadge = computed(() => clampPostAspectRatio(props.item.width, props.item.height).badge)
const coverFocusClass = computed(() =>
  props.item.orientation === 2 ? 'object-[50%_20%]' : 'object-center',
)

const rankBadgeClass = computed(() => {
  if (props.rank === 1) {
    return 'bg-amber-400 text-canvas font-bold'
  }
  if (props.rank === 2) {
    return 'bg-zinc-200 text-canvas font-bold'
  }
  if (props.rank === 3) {
    return 'bg-orange-400 text-canvas font-bold'
  }
  return 'bg-black/75 text-ink border border-white/15 font-semibold'
})

function inferFileExt(url: string, mimeOrFormat?: string): string {
  const hint = (mimeOrFormat || '').toLowerCase()
  if (hint.includes('png')) return 'png'
  if (hint.includes('jpeg') || hint.includes('jpg')) return 'jpg'
  if (hint.includes('webp')) return 'webp'
  if (url.startsWith('data:image/svg')) return 'svg'
  if (url.startsWith('data:image/png')) return 'png'
  if (url.startsWith('data:image/jpeg')) return 'jpg'
  const clean = url.split('?')[0].toLowerCase()
  if (clean.endsWith('.png')) return 'png'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'jpg'
  if (clean.endsWith('.webp')) return 'webp'
  return 'jpg'
}

function openAuthor(): void {
  void router.push(`/users/${props.item.author.id}`)
}

async function handleToggleLike(): Promise<void> {
  if (likeLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可点赞喜欢的壁纸')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  likeLock.value = true
  const prevLiked = props.item.is_liked
  const prevCount = props.item.like_count
  const nextLiked = !prevLiked
  const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

  // 乐观更新
  const optimistic = { is_liked: nextLiked, like_count: nextCount }
  emit('update', props.item.id, optimistic)
  feedStore.syncHotItem(props.item.id, optimistic)

  try {
    const res = nextLiked
      ? await interactionService.likeWallpaper(props.item.id)
      : await interactionService.unlikeWallpaper(props.item.id)
    if (res.is_liked !== nextLiked) {
      const corrected = { is_liked: res.is_liked }
      emit('update', props.item.id, corrected)
      feedStore.syncHotItem(props.item.id, corrected)
    }
    if (!res.is_liked) {
      emit('unliked', props.item.id)
    }
  } catch (err) {
    const rollback = { is_liked: prevLiked, like_count: prevCount }
    emit('update', props.item.id, rollback)
    feedStore.syncHotItem(props.item.id, rollback)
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

  const optimistic = { is_favorited: nextFav, fav_count: nextCount }
  emit('update', props.item.id, optimistic)
  feedStore.syncHotItem(props.item.id, optimistic)

  try {
    const res = nextFav
      ? await interactionService.favoriteWallpaper(props.item.id)
      : await interactionService.unfavoriteWallpaper(props.item.id)
    if (res.is_favorited !== nextFav) {
      const corrected = { is_favorited: res.is_favorited }
      emit('update', props.item.id, corrected)
      feedStore.syncHotItem(props.item.id, corrected)
    }
    if (!res.is_favorited) {
      emit('unfavorited', props.item.id)
    }
  } catch (err) {
    const rollback = { is_favorited: prevFav, fav_count: prevCount }
    emit('update', props.item.id, rollback)
    feedStore.syncHotItem(props.item.id, rollback)
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    favLock.value = false
  }
}

async function handleQuickDownload(): Promise<void> {
  let downloadUrl = props.item.thumb_url
  let formatHint = ''
  if (!USE_MOCK) {
    try {
      const detail = await wallpaperService.getWallpaperDetail(props.item.id)
      downloadUrl = detail.raw_url
      formatHint = detail.mime || ''
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err))
      return
    }
  }

  const ext = inferFileExt(downloadUrl, formatHint)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = `${props.item.title || 'wallpaper'}-${props.item.width}x${props.item.height}.${ext}`
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  interactionService.recordDownload(props.item.id)
  const patch = { download_count: props.item.download_count + 1 }
  emit('update', props.item.id, patch)
  feedStore.syncHotItem(props.item.id, patch)
  toast.success('已开始下载壁纸')
}
</script>

<template>
  <article
    class="group relative overflow-hidden rounded-lg bg-surface border border-white/[0.06] hover:border-white/[0.18] transition-colors duration-200"
    :style="aspectRatioStyle"
  >
    <!-- 骨架占位底 -->
    <div v-if="!imgLoaded" class="absolute inset-0 skeleton-shimmer" />

    <!-- 语义化整卡主跳转链接（键盘可达） -->
    <RouterLink
      :to="`/wallpapers/${item.id}`"
      :aria-label="`查看壁纸：${item.title}`"
      class="absolute inset-0 z-10 block focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
    >
      <img
        :src="item.thumb_url"
        :alt="item.title"
        loading="lazy"
        decoding="async"
        class="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
        :class="[coverFocusClass, imgLoaded ? 'opacity-100' : 'opacity-0']"
        @load="imgLoaded = true"
      />
    </RouterLink>

    <!-- 左上角克制角标：热门排位 + 多图 + 异形图提示 -->
    <div class="pointer-events-none absolute top-2 left-2 z-20 flex items-center gap-1.5">
      <span
        v-if="rank !== undefined"
        class="inline-flex h-5.5 min-w-5.5 items-center justify-center rounded px-1.5 text-[11px] tabular-nums tracking-tight"
        :class="rankBadgeClass"
      >
        #{{ rank }}
      </span>
      <span
        v-if="(item.images?.length ?? 0) > 1"
        class="inline-flex h-5.5 items-center rounded bg-black/75 border border-white/15 px-1.5 text-[11px] font-medium tabular-nums text-white/90"
      >
        {{ item.images?.length }}P
      </span>
      <span
        v-if="shapeBadge"
        class="inline-flex h-5.5 items-center rounded bg-black/75 border border-white/15 px-1.5 text-[11px] font-medium text-white/85"
      >
        {{ shapeBadge }}
      </span>
    </div>

    <!-- 右上角悬浮快捷互动按钮（仅桌面 hover / 键盘 focus 显示，移动端不遮挡画面） -->
    <div
      class="hidden sm:flex absolute top-2 right-2 z-20 items-center gap-1.5 opacity-0 translate-y-0.5 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-[opacity,transform] duration-200"
    >
      <button
        type="button"
        :aria-label="item.is_liked ? '取消点赞' : '点赞'"
        :aria-pressed="item.is_liked"
        :title="item.is_liked ? '取消点赞' : '点赞'"
        class="flex h-8 w-8 items-center justify-center rounded-md border transition-colors active:scale-95 cursor-pointer"
        :class="
          item.is_liked
            ? 'border-rose-400/50 bg-rose-950/85 text-rose-300'
            : 'border-white/15 bg-black/75 text-white/90 hover:bg-black/90'
        "
        @click.stop="handleToggleLike"
      >
        <Heart class="h-3.5 w-3.5" :class="item.is_liked ? 'fill-rose-400 text-rose-400' : ''" />
      </button>

      <button
        type="button"
        :aria-label="item.is_favorited ? '取消收藏' : '收藏'"
        :aria-pressed="item.is_favorited"
        :title="item.is_favorited ? '取消收藏' : '收藏'"
        class="flex h-8 w-8 items-center justify-center rounded-md border transition-colors active:scale-95 cursor-pointer"
        :class="
          item.is_favorited
            ? 'border-amber-400/50 bg-amber-950/85 text-amber-300'
            : 'border-white/15 bg-black/75 text-white/90 hover:bg-black/90'
        "
        @click.stop="handleToggleFavorite"
      >
        <Bookmark
          class="h-3.5 w-3.5"
          :class="item.is_favorited ? 'fill-amber-400 text-amber-400' : ''"
        />
      </button>

      <button
        type="button"
        aria-label="快捷下载"
        title="快捷下载"
        class="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-black/75 text-white/90 hover:bg-black/90 transition-colors active:scale-95 cursor-pointer"
        @click.stop="handleQuickDownload"
      >
        <Download class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- 底部悬浮信息层（桌面 hover / focus 浮现，移动端留白给画作） -->
    <div
      class="pointer-events-none hidden sm:block absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pt-10 pb-2.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200"
    >
      <h3 class="truncate text-sm font-medium text-white">
        {{ item.title }}
      </h3>
      <div class="mt-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          class="pointer-events-auto flex min-w-0 items-center gap-1.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
          @click.stop="openAuthor"
        >
          <UserAvatar :src="item.author.avatar_url" :name="item.author.nickname" size="xs" />
          <span class="truncate text-xs text-white/85">{{ item.author.nickname }}</span>
        </button>

        <div class="flex shrink-0 items-center gap-2.5 text-[11px] tabular-nums text-white/80">
          <span class="inline-flex items-center gap-0.5">
            <Heart
              class="h-3 w-3"
              :class="item.is_liked ? 'fill-rose-400 text-rose-400' : 'text-white/70'"
            />
            {{ formatCount(item.like_count) }}
          </span>
          <span class="inline-flex items-center gap-0.5">
            <Bookmark
              class="h-3 w-3"
              :class="item.is_favorited ? 'fill-amber-400 text-amber-400' : 'text-white/70'"
            />
            {{ formatCount(item.fav_count) }}
          </span>
        </div>
      </div>
    </div>
  </article>
</template>
