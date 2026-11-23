<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Calendar, Image, Loader2, Settings, Upload, UserCheck, Users } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import FollowButton from '@/components/common/FollowButton.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import WallpaperGrid from '@/components/wallpaper/WallpaperGrid.vue'
import { userService } from '@/services/user'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type {
  FollowActionResult,
  FollowUserItem,
  PublicUserProfile,
  WallpaperSummary,
} from '@/types/api'
import { formatCount, formatFullDate } from '@/utils/format'

type ProfileTab = 'wallpapers' | 'following' | 'followers'

const route = useRoute()
const authStore = useAuthStore()
const toast = useToastStore()

const userId = computed(() => String(route.params.id ?? ''))
const isSelf = computed(() => Boolean(authStore.user && authStore.user.id === userId.value))

const profile = ref<PublicUserProfile | null>(null)
const profileLoading = ref(true)
const notFound = ref(false)
const activeTab = ref<ProfileTab>('wallpapers')

// 作品流状态
const wallpapers = ref<WallpaperSummary[]>([])
const wpCursor = ref('')
const wpHasMore = ref(false)
const wpLoading = ref(false)
const wpLoadingMore = ref(false)

// 关注/粉丝列表状态
const followList = ref<FollowUserItem[]>([])
const followCursor = ref('')
const followHasMore = ref(false)
const followLoading = ref(false)
const followLoadingMore = ref(false)

const coverImage = computed(() => wallpapers.value[0]?.thumb_url ?? '')

async function loadProfile(): Promise<void> {
  if (!userId.value) return
  profileLoading.value = true
  notFound.value = false
  try {
    profile.value = await userService.getUserPublicProfile(userId.value)
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.USER_NOT_FOUND) {
      notFound.value = true
      profile.value = null
    } else {
      toast.error(getFriendlyErrorMessage(err))
    }
  } finally {
    profileLoading.value = false
  }
}

async function loadWallpapers(): Promise<void> {
  wpLoading.value = true
  wpCursor.value = ''
  try {
    const page = await userService.listUserWallpapers(userId.value, { limit: 16 })
    wallpapers.value = page.items
    wpCursor.value = page.next_cursor
    wpHasMore.value = page.has_more
  } catch (err) {
    if (!(err instanceof ApiError && err.code === ErrorCode.USER_NOT_FOUND)) {
      toast.error(getFriendlyErrorMessage(err))
    }
  } finally {
    wpLoading.value = false
  }
}

async function loadMoreWallpapers(): Promise<void> {
  if (wpLoadingMore.value || !wpHasMore.value || !wpCursor.value) return
  wpLoadingMore.value = true
  try {
    const page = await userService.listUserWallpapers(userId.value, {
      cursor: wpCursor.value,
      limit: 16,
    })
    const seen = new Set(wallpapers.value.map((w) => w.id))
    for (const w of page.items) {
      if (!seen.has(w.id)) {
        wallpapers.value.push(w)
        seen.add(w.id)
      }
    }
    wpCursor.value = page.next_cursor
    wpHasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    wpLoadingMore.value = false
  }
}

async function loadFollowList(tab: 'following' | 'followers'): Promise<void> {
  followLoading.value = true
  followCursor.value = ''
  followList.value = []
  try {
    const page =
      tab === 'following'
        ? await userService.listUserFollowing(userId.value, { limit: 20 })
        : await userService.listUserFollowers(userId.value, { limit: 20 })
    followList.value = page.items
    followCursor.value = page.next_cursor
    followHasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    followLoading.value = false
  }
}

async function loadMoreFollowList(): Promise<void> {
  if (
    followLoadingMore.value ||
    !followHasMore.value ||
    !followCursor.value ||
    activeTab.value === 'wallpapers'
  ) {
    return
  }
  followLoadingMore.value = true
  try {
    const page =
      activeTab.value === 'following'
        ? await userService.listUserFollowing(userId.value, { cursor: followCursor.value, limit: 20 })
        : await userService.listUserFollowers(userId.value, { cursor: followCursor.value, limit: 20 })
    const seen = new Set(followList.value.map((u) => u.id))
    for (const u of page.items) {
      if (!seen.has(u.id)) {
        followList.value.push(u)
        seen.add(u.id)
      }
    }
    followCursor.value = page.next_cursor
    followHasMore.value = page.has_more
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    followLoadingMore.value = false
  }
}

function switchTab(tab: ProfileTab): void {
  if (activeTab.value === tab) return
  activeTab.value = tab
  if (tab === 'wallpapers') {
    if (wallpapers.value.length === 0) void loadWallpapers()
  } else {
    void loadFollowList(tab)
  }
}

function handleProfileFollowChange(result: FollowActionResult): void {
  if (!profile.value) return
  profile.value.is_following = result.is_following
  profile.value.follower_count = result.follower_count
  toast.success(result.is_following ? `已关注 ${profile.value.nickname}` : '已取消关注')
}

function handleListUserFollowChange(targetId: string, result: FollowActionResult): void {
  const item = followList.value.find((u) => u.id === targetId)
  if (item) {
    item.is_following = result.is_following
    item.follower_count = result.follower_count
  }
  if (isSelf.value && profile.value) {
    void loadProfile()
  }
}

function handleUpdateWallpaper(id: string, patch: Partial<WallpaperSummary>): void {
  const target = wallpapers.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
}

async function initPage(): Promise<void> {
  activeTab.value = 'wallpapers'
  wallpapers.value = []
  followList.value = []
  await loadProfile()
  if (!notFound.value) {
    await loadWallpapers()
  }
}

watch(userId, () => void initPage())
watch(
  () => authStore.sessionVersion,
  () => void initPage(),
)

onMounted(() => void initPage())
</script>

<template>
  <section class="pb-12">
    <!-- 骨架态 -->
    <div v-if="profileLoading" class="gallery-container py-8 space-y-6">
      <div class="h-56 rounded-3xl skeleton-shimmer" />
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div v-for="i in 3" :key="i" class="aspect-video rounded-xl skeleton-shimmer" />
      </div>
    </div>

    <!-- 用户不存在 404 空态 -->
    <div v-else-if="notFound || !profile" class="gallery-container py-12">
      <EmptyState
        title="未找到该创作者"
        description="该用户账号不存在或链接地址有误，返回首页浏览更多优秀壁纸创作者。"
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
    </div>

    <!-- 创作者主页内容 -->
    <template v-else>
      <!-- 顶部氛围头图区 -->
      <div class="relative border-b border-white/[0.06] overflow-hidden">
        <div class="absolute inset-0 bg-[#10141C]">
          <img
            v-if="coverImage"
            :src="coverImage"
            alt=""
            class="h-full w-full object-cover opacity-28 blur-2xl scale-110"
          />
          <div class="absolute inset-0 bg-gradient-to-b from-[#0B0D10]/35 via-[#0B0D10]/75 to-[#0B0D10]" />
        </div>

        <div class="relative gallery-container pt-10 pb-8 sm:pt-14 sm:pb-10">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div class="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
              <UserAvatar
                :src="profile.avatar_url"
                :name="profile.nickname"
                size="xl"
                ring
              />
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2.5">
                  <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F3F5F8]">
                    {{ profile.nickname }}
                  </h1>
                  <span class="text-sm text-[#647082]">@{{ profile.username }}</span>
                </div>

                <p class="max-w-2xl text-sm leading-relaxed text-[#B8C1CE]">
                  {{ profile.bio || '这位创作者很低调，还没有写下个人简介。' }}
                </p>

                <div class="flex flex-wrap items-center gap-5 pt-1 text-sm">
                  <button
                    type="button"
                    class="group flex items-baseline gap-1.5 cursor-pointer"
                    @click="switchTab('wallpapers')"
                  >
                    <span class="font-semibold tabular-nums text-[#F3F5F8]">
                      {{ formatCount(profile.wallpaper_count) }}
                    </span>
                    <span class="text-xs text-[#9AA4B2] group-hover:text-white transition">作品</span>
                  </button>
                  <button
                    type="button"
                    class="group flex items-baseline gap-1.5 cursor-pointer"
                    @click="switchTab('following')"
                  >
                    <span class="font-semibold tabular-nums text-[#F3F5F8]">
                      {{ formatCount(profile.following_count) }}
                    </span>
                    <span class="text-xs text-[#9AA4B2] group-hover:text-white transition">关注</span>
                  </button>
                  <button
                    type="button"
                    class="group flex items-baseline gap-1.5 cursor-pointer"
                    @click="switchTab('followers')"
                  >
                    <span class="font-semibold tabular-nums text-[#F3F5F8]">
                      {{ formatCount(profile.follower_count) }}
                    </span>
                    <span class="text-xs text-[#9AA4B2] group-hover:text-white transition">粉丝</span>
                  </button>
                  <span class="hidden sm:inline-flex items-center gap-1 text-xs text-[#647082]">
                    <Calendar class="h-3.5 w-3.5" />
                    加入于 {{ formatFullDate(profile.created_at) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 操作按钮：本人显示编辑/投稿，他人显示关注按钮 -->
            <div class="flex items-center gap-2.5 shrink-0">
              <template v-if="isSelf">
                <RouterLink
                  to="/settings"
                  class="inline-flex items-center gap-1.5 h-9 rounded-full border border-white/[0.12] bg-white/[0.05] px-4 text-sm font-medium text-[#E5E9F0] hover:bg-white/[0.1] transition"
                >
                  <Settings class="h-3.5 w-3.5" />
                  <span>编辑资料</span>
                </RouterLink>
                <RouterLink
                  to="/upload"
                  class="inline-flex items-center gap-1.5 h-9 rounded-full bg-[#F3F5F8] px-4 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
                >
                  <Upload class="h-3.5 w-3.5" />
                  <span>投稿新作</span>
                </RouterLink>
              </template>
              <FollowButton
                v-else
                :user-id="profile.id"
                :is-following="profile.is_following"
                @change="handleProfileFollowChange"
              />
            </div>
          </div>

          <!-- 子 Tab 导航 -->
          <div class="mt-8 flex items-center gap-1.5 border-t border-white/[0.06] pt-4">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 h-9 rounded-full px-4 text-sm font-medium transition cursor-pointer"
              :class="
                activeTab === 'wallpapers'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9AA4B2] hover:bg-white/[0.05] hover:text-white'
              "
              @click="switchTab('wallpapers')"
            >
              <Image class="h-3.5 w-3.5" />
              <span>作品</span>
              <span class="text-xs tabular-nums opacity-70">{{ profile.wallpaper_count }}</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 h-9 rounded-full px-4 text-sm font-medium transition cursor-pointer"
              :class="
                activeTab === 'following'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9AA4B2] hover:bg-white/[0.05] hover:text-white'
              "
              @click="switchTab('following')"
            >
              <UserCheck class="h-3.5 w-3.5" />
              <span>关注</span>
              <span class="text-xs tabular-nums opacity-70">{{ profile.following_count }}</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 h-9 rounded-full px-4 text-sm font-medium transition cursor-pointer"
              :class="
                activeTab === 'followers'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9AA4B2] hover:bg-white/[0.05] hover:text-white'
              "
              @click="switchTab('followers')"
            >
              <Users class="h-3.5 w-3.5" />
              <span>粉丝</span>
              <span class="text-xs tabular-nums opacity-70">{{ profile.follower_count }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Tab 主内容 -->
      <div class="gallery-container pt-6 sm:pt-8">
        <!-- 作品瀑布流 -->
        <template v-if="activeTab === 'wallpapers'">
          <EmptyState
            v-if="!wpLoading && wallpapers.length === 0"
            :title="isSelf ? '你还没有投稿壁纸' : '该创作者暂未发布作品'"
            :description="isSelf ? '上传你的第一张 4K 高清壁纸，与全站爱好者分享视觉灵感。' : '去首页发现更多其他创作者的精选壁纸吧。'"
            compact
          >
            <template v-if="isSelf" #action>
              <RouterLink
                to="/upload"
                class="inline-flex items-center h-9 rounded-full bg-[#F3F5F8] px-5 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
              >
                去投稿
              </RouterLink>
            </template>
          </EmptyState>

          <WallpaperGrid
            v-else
            :items="wallpapers"
            :loading="wpLoading"
            :loading-more="wpLoadingMore"
            :has-more="wpHasMore"
            end-text="已展示该创作者的全部壁纸"
            @load-more="loadMoreWallpapers"
            @update-item="handleUpdateWallpaper"
          />
        </template>

        <!-- 关注 / 粉丝用户卡片列表 -->
        <template v-else>
          <div v-if="followLoading" class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div v-for="i in 4" :key="i" class="h-24 rounded-2xl skeleton-shimmer" />
          </div>

          <EmptyState
            v-else-if="followList.length === 0"
            :title="activeTab === 'following' ? '暂无关注任何创作者' : '还没有粉丝关注'"
            description="活跃投稿与点赞互动能够吸引更多同好关注。"
            compact
          />

          <div v-else class="space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                v-for="item in followList"
                :key="item.id"
                class="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#12151B] p-4 hover:border-white/[0.15] transition"
              >
                <RouterLink :to="`/users/${item.id}`" class="flex items-center gap-3.5 min-w-0 group">
                  <UserAvatar :src="item.avatar_url" :name="item.nickname" size="md" />
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <p class="truncate text-sm font-semibold text-[#F3F5F8] group-hover:text-sky-300 transition">
                        {{ item.nickname }}
                      </p>
                      <span class="text-xs text-[#647082] truncate">@{{ item.username }}</span>
                    </div>
                    <p class="mt-0.5 truncate text-xs text-[#9AA4B2]">
                      {{ item.bio || '暂未填写个人简介' }}
                    </p>
                    <p class="mt-1 text-[11px] tabular-nums text-[#647082]">
                      {{ formatCount(item.follower_count) }} 位粉丝
                    </p>
                  </div>
                </RouterLink>

                <FollowButton
                  :user-id="item.id"
                  :is-following="item.is_following"
                  size="sm"
                  @change="(res) => handleListUserFollowChange(item.id, res)"
                />
              </div>
            </div>

            <div v-if="followHasMore" class="flex justify-center">
              <button
                type="button"
                :disabled="followLoadingMore"
                class="inline-flex items-center gap-2 h-9 rounded-full border border-white/[0.1] bg-white/[0.04] px-5 text-xs text-[#D8DEE9] hover:bg-white/[0.08] transition cursor-pointer"
                @click="loadMoreFollowList"
              >
                <Loader2 v-if="followLoadingMore" class="h-3.5 w-3.5 animate-spin" />
                <span>{{ followLoadingMore ? '加载中...' : '加载更多' }}</span>
              </button>
            </div>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>
