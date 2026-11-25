<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Heart, ImageOff, Layers } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { interactionService } from '@/services/interaction'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'
import { clampPostAspectRatio } from '@/utils/format'

const props = defineProps<{
  item: WallpaperSummary
  rank?: number
}>()

const emit = defineEmits<{
  update: [id: string, patch: Partial<WallpaperSummary>]
  unliked: [id: string]
}>()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const likeLock = ref(false)
const imgRef = ref<HTMLImageElement | null>(null)
const imgLoaded = ref(false)
const imgError = ref(false)

watch(
  () => props.item.thumb_url,
  () => {
    imgLoaded.value = false
    imgError.value = false
  },
)

onMounted(() => {
  const el = imgRef.value
  if (el && el.complete) {
    if (el.naturalWidth > 0) {
      imgLoaded.value = true
    } else {
      imgError.value = true
    }
  }
})

const pageCount = computed(() => props.item.images?.length ?? 1)
const shapeBadge = computed(() => clampPostAspectRatio(props.item.width, props.item.height).badge)
const coverFocusClass = computed(() =>
  props.item.orientation === 2 ? 'object-[50%_20%]' : 'object-center',
)

const rankBadgeClass = computed(() => {
  if (props.rank === 1) return 'bg-[#F5B400] text-[#3D2800]'
  if (props.rank === 2) return 'bg-[#E5E7EB] text-[#1F2937]'
  if (props.rank === 3) return 'bg-[#A85513] text-white'
  return 'bg-black/70 text-white'
})

async function handleToggleLike(): Promise<void> {
  if (likeLock.value) return
  if (!authStore.isAuthenticated) {
    toast.info('登录后即可点赞喜欢的作品')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  likeLock.value = true
  const prevLiked = props.item.is_liked
  const prevCount = props.item.like_count
  const nextLiked = !prevLiked
  const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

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
</script>

<template>
  <article class="group flex flex-col min-w-0">
    <!-- Pixiv 经典 1:1 圆角方图缩略图（彻底免疫各种奇怪分辨率） -->
    <div class="relative aspect-square w-full overflow-hidden rounded-lg bg-surface">
      <div v-if="!imgLoaded && !imgError" class="pointer-events-none absolute inset-0 skeleton-shimmer" />

      <RouterLink
        :to="`/wallpapers/${item.id}`"
        :aria-label="item.title"
        class="block h-full w-full"
      >
        <div
          v-if="imgError"
          class="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-surface px-3 text-center text-ink-subtle"
        >
          <ImageOff class="h-5 w-5" />
          <span class="text-[11px] font-medium">图片暂无法加载</span>
        </div>
        <img
          v-else
          ref="imgRef"
          :src="item.thumb_url"
          :alt="item.title"
          loading="lazy"
          decoding="async"
          class="relative h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          :class="coverFocusClass"
          @load="imgLoaded = true"
          @error="imgError = true"
        />
      </RouterLink>

      <!-- 左上角：排行榜名次角标 -->
      <span
        v-if="rank !== undefined"
        class="pointer-events-none absolute top-2 left-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-xs font-extrabold tabular-nums shadow-xs"
        :class="rankBadgeClass"
      >
        {{ rank }}
      </span>

      <!-- 右上角：Pixiv 风格多图张数角标 -->
      <span
        v-if="pageCount > 1"
        class="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-[2px] tabular-nums"
      >
        <Layers class="h-3 w-3" />
        <span>{{ pageCount }}</span>
      </span>

      <!-- 左下角：异形长图/超宽图轻量提示（仅 hover 显示） -->
      <span
        v-if="shapeBadge"
        class="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {{ shapeBadge }}
      </span>

      <!-- 右下角：Pixiv 标志性快捷爱心点赞按钮 -->
      <button
        type="button"
        :disabled="likeLock"
        :aria-pressed="item.is_liked"
        :aria-label="item.is_liked ? '取消喜欢' : '喜欢'"
        class="absolute bottom-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90 cursor-pointer disabled:opacity-60"
        :class="
          item.is_liked
            ? 'text-heart'
            : 'text-white/95 hover:scale-110 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]'
        "
        @click.stop.prevent="handleToggleLike"
      >
        <Heart
          class="h-6 w-6 transition-colors"
          :class="item.is_liked ? 'fill-heart text-heart' : 'fill-black/25 stroke-[2]'"
        />
      </button>
    </div>

    <!-- 图下极简两行信息：标题 + 画师头像昵称 -->
    <div class="mt-2 space-y-1 min-w-0">
      <RouterLink
        :to="`/wallpapers/${item.id}`"
        class="block truncate text-[14px] font-bold text-ink hover:text-accent transition-colors leading-snug"
      >
        {{ item.title }}
      </RouterLink>

      <RouterLink
        :to="`/users/${item.author.id}`"
        class="inline-flex items-center gap-1.5 max-w-full group/author"
      >
        <UserAvatar :src="item.author.avatar_url" :name="item.author.nickname" size="xs" />
        <span class="truncate text-xs text-ink-muted group-hover/author:text-ink transition-colors">
          {{ item.author.nickname }}
        </span>
      </RouterLink>
    </div>
  </article>
</template>
