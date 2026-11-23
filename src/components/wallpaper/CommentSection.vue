<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { interactionService } from '@/services/interaction'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { CommentItem } from '@/types/api'
import { formatRelativeTime } from '@/utils/format'

const props = defineProps<{
  wallpaperId: string
  wallpaperAuthorId: string
  totalCount: number
}>()

const emit = defineEmits<{
  countDelta: [delta: number]
}>()

const authStore = useAuthStore()
const toast = useToastStore()
const router = useRouter()
const route = useRoute()

const comments = ref<CommentItem[]>([])
const nextCursor = ref('')
const hasMore = ref(false)
const loading = ref(true)
const loadingMore = ref(false)

const draft = ref('')
const draftError = ref('')
const submitting = ref(false)

const pendingDeleteId = ref<string | null>(null)
const deleting = ref(false)

const trimmedLength = computed(() => draft.value.trim().length)

function canDeleteComment(comment: CommentItem): boolean {
  const uid = authStore.user?.id
  if (!uid) return false
  return uid === comment.author.id || uid === props.wallpaperAuthorId
}

async function fetchComments(): Promise<void> {
  loading.value = true
  nextCursor.value = ''
  try {
    const page = await interactionService.listComments(props.wallpaperId, { limit: 20 })
    comments.value = page.items
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loading.value = false
  }
}

async function loadMore(): Promise<void> {
  if (loadingMore.value || !hasMore.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await interactionService.listComments(props.wallpaperId, {
      cursor: nextCursor.value,
      limit: 20,
    })
    const seen = new Set(comments.value.map((c) => c.id))
    for (const item of page.items) {
      if (!seen.has(item.id)) {
        comments.value.push(item)
        seen.add(item.id)
      }
    }
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

async function handleSubmit(): Promise<void> {
  draftError.value = ''
  if (!authStore.isAuthenticated) {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  const content = draft.value.trim()
  if (!content) {
    draftError.value = '评论内容不能为空'
    return
  }
  if (content.length > 500) {
    draftError.value = '评论内容不能超过 500 字符'
    return
  }

  submitting.value = true
  try {
    const created = await interactionService.createComment(props.wallpaperId, content)
    comments.value.unshift(created)
    draft.value = ''
    emit('countDelta', 1)
    toast.success('评论已发表')
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.COMMENT_INVALID) {
      draftError.value = '评论内容不能为空且不超过 500 字符'
    } else {
      toast.error(getFriendlyErrorMessage(err))
    }
  } finally {
    submitting.value = false
  }
}

async function confirmDelete(): Promise<void> {
  if (!pendingDeleteId.value || deleting.value) return
  const targetId = pendingDeleteId.value
  deleting.value = true
  try {
    await interactionService.deleteComment(targetId)
    comments.value = comments.value.filter((c) => c.id !== targetId)
    emit('countDelta', -1)
    toast.info('评论已删除')
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.COMMENT_NOT_FOUND) {
      comments.value = comments.value.filter((c) => c.id !== targetId)
      emit('countDelta', -1)
      toast.info('该评论已被删除')
    } else {
      toast.error(getFriendlyErrorMessage(err))
    }
  } finally {
    deleting.value = false
    pendingDeleteId.value = null
  }
}

watch(
  () => props.wallpaperId,
  () => {
    draft.value = ''
    draftError.value = ''
    void fetchComments()
  },
)

onMounted(() => {
  void fetchComments()
})
</script>

<template>
  <div class="border-t border-white/[0.07] pt-6">
    <div class="flex items-center gap-2 mb-5">
      <MessageSquare class="h-4 w-4 text-ink-muted" />
      <h2 class="text-base font-semibold text-ink">评论</h2>
      <span class="text-xs tabular-nums text-ink-subtle">
        {{ totalCount }}
      </span>
    </div>

    <!-- 发表评论表单 -->
    <div v-if="authStore.isAuthenticated && authStore.user" class="mb-6">
      <div class="flex items-start gap-3">
        <UserAvatar :src="authStore.user.avatar_url" :name="authStore.user.nickname" size="sm" />
        <div class="flex-1 min-w-0">
          <textarea
            v-model="draft"
            rows="3"
            maxlength="520"
            aria-label="发表评论"
            placeholder="聊聊这张壁纸的光影、构图或桌面搭配...（Ctrl + Enter 发送）"
            class="w-full resize-none rounded-lg border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder-ink-subtle transition-colors"
            :class="
              draftError
                ? 'border-rose-500/60 focus:border-rose-400'
                : 'border-white/[0.09] focus:border-white/30'
            "
            @input="draftError = ''"
            @keydown.ctrl.enter.prevent="handleSubmit"
            @keydown.meta.enter.prevent="handleSubmit"
          />
          <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p v-if="draftError" class="text-xs text-rose-400">{{ draftError }}</p>
              <span
                v-else
                class="text-xs tabular-nums"
                :class="trimmedLength > 500 ? 'text-rose-400' : 'text-ink-subtle'"
              >
                {{ trimmedLength }} / 500
              </span>
            </div>
            <button
              type="button"
              :disabled="submitting || trimmedLength === 0 || trimmedLength > 500"
              class="inline-flex items-center gap-1.5 h-8 rounded-md bg-ink px-4 text-xs font-medium text-canvas hover:bg-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              @click="handleSubmit"
            >
              <Loader2 v-if="submitting" class="h-3.5 w-3.5 animate-spin" />
              <Send v-else class="h-3.5 w-3.5" />
              <span>{{ submitting ? '发表中...' : '发表评论' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 游客登录引导 -->
    <div
      v-else
      class="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-surface px-4 py-3"
    >
      <p class="text-sm text-ink-muted">登录后即可发表评论，与创作者交流</p>
      <RouterLink
        :to="{ path: '/login', query: { redirect: route.fullPath } }"
        class="inline-flex h-8 items-center rounded-md bg-ink px-3.5 text-xs font-medium text-canvas hover:bg-white transition-colors"
      >
        去登录
      </RouterLink>
    </div>

    <!-- 加载骨架 -->
    <div v-if="loading" class="space-y-4">
      <div v-for="i in 3" :key="i" class="flex gap-3">
        <div class="h-8 w-8 rounded-full skeleton-shimmer shrink-0" />
        <div class="flex-1 space-y-2">
          <div class="h-3.5 w-32 rounded skeleton-shimmer" />
          <div class="h-4 w-5/6 rounded skeleton-shimmer" />
        </div>
      </div>
    </div>

    <!-- 评论空态 -->
    <div v-else-if="comments.length === 0" class="py-10 text-center text-sm text-ink-subtle">
      还没有人留言，来写下第一条点评吧
    </div>

    <!-- 评论列表（纯文本安全插值，严禁 v-html） -->
    <div v-else class="divide-y divide-white/[0.06]">
      <div v-for="comment in comments" :key="comment.id" class="py-4 first:pt-1 last:pb-1">
        <div class="flex items-start gap-3">
          <RouterLink :to="`/users/${comment.author.id}`" class="shrink-0">
            <UserAvatar :src="comment.author.avatar_url" :name="comment.author.nickname" size="sm" />
          </RouterLink>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <RouterLink
                  :to="`/users/${comment.author.id}`"
                  class="truncate text-sm font-medium text-ink hover:text-white transition-colors"
                >
                  {{ comment.author.nickname }}
                </RouterLink>
                <span
                  v-if="comment.author.id === wallpaperAuthorId"
                  class="rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-ink-muted"
                >
                  作者
                </span>
                <span class="text-xs text-ink-subtle">
                  {{ formatRelativeTime(comment.created_at) }}
                </span>
              </div>

              <button
                v-if="canDeleteComment(comment)"
                type="button"
                aria-label="删除评论"
                title="删除评论"
                class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-subtle hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer"
                @click="pendingDeleteId = comment.id"
              >
                <Trash2 class="h-3.5 w-3.5" />
                <span class="hidden sm:inline">删除</span>
              </button>
            </div>

            <p class="mt-1.5 text-sm leading-relaxed text-ink-muted whitespace-pre-wrap break-words">
              {{ comment.content }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <div v-if="hasMore" class="mt-5 flex justify-center">
      <button
        type="button"
        :disabled="loadingMore"
        class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.1] bg-white/[0.04] px-4 text-xs text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors cursor-pointer"
        @click="loadMore"
      >
        <Loader2 v-if="loadingMore" class="h-3.5 w-3.5 animate-spin" />
        <span>{{ loadingMore ? '加载中...' : '加载更多评论' }}</span>
      </button>
    </div>

    <ConfirmDialog
      :open="pendingDeleteId !== null"
      title="删除这条评论？"
      description="删除后无法恢复，将从本壁纸评论区中移除。"
      confirm-text="确认删除"
      :danger="true"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="pendingDeleteId = null"
    />
  </div>
</template>
