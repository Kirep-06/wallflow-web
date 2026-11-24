<script setup lang="ts">
import { ArrowUp, Bookmark, ChevronRight, ImagePlus, LogIn } from 'lucide-vue-next'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCount } from '@/utils/format'

const authStore = useAuthStore()

function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="shrink-0 space-y-2.5">
    <!-- 我的社区名片 -->
    <div class="rounded-2xl border border-white/[0.07] bg-surface p-4">
      <!-- 已登录态 -->
      <template v-if="authStore.isAuthenticated && authStore.user">
        <RouterLink
          :to="`/users/${authStore.user.id}`"
          class="group flex items-center justify-between gap-2.5"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              :src="authStore.user.avatar_url"
              :name="authStore.user.nickname"
              size="md"
              ring
            />
            <div class="min-w-0">
              <p
                class="truncate text-sm font-semibold text-ink group-hover:text-white transition-colors"
              >
                {{ authStore.user.nickname }}
              </p>
              <p class="truncate text-xs text-ink-subtle">@{{ authStore.user.username }}</p>
            </div>
          </div>
          <ChevronRight
            class="h-4 w-4 shrink-0 text-ink-subtle group-hover:text-ink transition-colors"
          />
        </RouterLink>

        <!-- 真实三项社区数据 -->
        <div
          class="mt-3.5 grid grid-cols-3 divide-x divide-white/[0.06] rounded-xl bg-white/[0.025] border border-white/[0.05] py-2"
        >
          <RouterLink
            :to="`/users/${authStore.user.id}`"
            class="flex flex-col items-center hover:opacity-90 transition-opacity"
          >
            <span class="text-sm font-semibold tabular-nums text-ink">
              {{ formatCount(authStore.user.wallpaper_count) }}
            </span>
            <span class="text-[11px] text-ink-subtle mt-0.5">作品</span>
          </RouterLink>

          <RouterLink
            :to="`/users/${authStore.user.id}`"
            class="flex flex-col items-center hover:opacity-90 transition-opacity"
          >
            <span class="text-sm font-semibold tabular-nums text-ink">
              {{ formatCount(authStore.user.following_count) }}
            </span>
            <span class="text-[11px] text-ink-subtle mt-0.5">关注</span>
          </RouterLink>

          <RouterLink
            :to="`/users/${authStore.user.id}`"
            class="flex flex-col items-center hover:opacity-90 transition-opacity"
          >
            <span class="text-sm font-semibold tabular-nums text-ink">
              {{ formatCount(authStore.user.follower_count) }}
            </span>
            <span class="text-[11px] text-ink-subtle mt-0.5">粉丝</span>
          </RouterLink>
        </div>

        <!-- 快捷操作按钮 -->
        <div class="mt-3 grid grid-cols-2 gap-2">
          <RouterLink
            to="/library"
            class="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] text-xs font-medium text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors"
          >
            <Bookmark class="h-3.5 w-3.5" />
            <span>我的收藏</span>
          </RouterLink>
          <RouterLink
            to="/upload"
            class="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-ink text-xs font-semibold text-canvas hover:bg-white transition-colors"
          >
            <ImagePlus class="h-3.5 w-3.5" />
            <span>发布帖子</span>
          </RouterLink>
        </div>
      </template>

      <!-- 未登录态 -->
      <template v-else>
        <p class="text-sm font-semibold text-ink">加入 WallFlow 社区</p>
        <p class="mt-1 text-xs leading-relaxed text-ink-subtle">
          发帖分享你的 4K 高清壁纸，点赞、收藏并关注喜欢的创作者。
        </p>
        <div class="mt-3.5 grid grid-cols-2 gap-2">
          <RouterLink
            to="/login"
            class="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-ink text-xs font-semibold text-canvas hover:bg-white transition-colors"
          >
            <LogIn class="h-3.5 w-3.5" />
            <span>登录</span>
          </RouterLink>
          <RouterLink
            to="/register"
            class="inline-flex h-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-xs font-medium text-ink-muted hover:text-ink hover:bg-white/[0.08] transition-colors"
          >
            注册账号
          </RouterLink>
        </div>
      </template>
    </div>

    <!-- 底部极简社区说明 + 回到顶部 -->
    <div class="px-1.5 flex items-center justify-between text-[11px] text-ink-subtle">
      <span>支持 4K 原图直出 · 最高 20MB</span>
      <button
        type="button"
        class="inline-flex items-center gap-1 hover:text-ink transition-colors cursor-pointer"
        @click="scrollToTop"
      >
        <ArrowUp class="h-3 w-3" />
        <span>顶部</span>
      </button>
    </div>
  </div>
</template>
