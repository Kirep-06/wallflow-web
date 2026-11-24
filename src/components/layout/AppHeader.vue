<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bookmark,
  Compass,
  Flame,
  LogOut,
  Menu,
  Settings,
  Upload,
  User,
  Users,
  X,
} from 'lucide-vue-next'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { USE_MOCK } from '@/services/config'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const userMenuOpen = ref(false)
const mobileMenuOpen = ref(false)
const userMenuRef = ref<HTMLElement | null>(null)

const navItems = [
  { name: 'discover', label: '发现', to: '/', icon: Compass },
  { name: 'hot', label: '热门', to: '/hot', icon: Flame },
  { name: 'following', label: '关注', to: '/following', icon: Users },
]

const currentPath = computed(() => route.path)

function isNavActive(to: string): boolean {
  if (to === '/') return currentPath.value === '/'
  return currentPath.value.startsWith(to)
}

async function handleToggleDemo(): Promise<void> {
  const nextLoggedIn = await authStore.toggleDemoAuth()
  feedStore.resetHotCache()
  userMenuOpen.value = false
  mobileMenuOpen.value = false
  toast.info(nextLoggedIn ? '已切换至演示登录态（星辰壁纸师）' : '已切换至游客预览态')
}

async function handleLogout(): Promise<void> {
  userMenuOpen.value = false
  mobileMenuOpen.value = false
  await authStore.logout()
  feedStore.resetHotCache()
  toast.info('已退出登录')
  if (route.meta.requiresAuth) {
    void router.push('/')
  }
}

function handleDocClick(e: MouseEvent): void {
  if (userMenuRef.value && !userMenuRef.value.contains(e.target as Node)) {
    userMenuOpen.value = false
  }
}

function handleDocKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    userMenuOpen.value = false
    mobileMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocClick)
  document.addEventListener('keydown', handleDocKeyDown)
})
onUnmounted(() => {
  document.removeEventListener('click', handleDocClick)
  document.removeEventListener('keydown', handleDocKeyDown)
})
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-white/[0.06] bg-canvas/90 backdrop-blur-md"
  >
    <div class="gallery-container flex h-14 items-center justify-between gap-3">
      <!-- 左侧：品牌 Logo + 主频道导航 -->
      <div class="flex items-center gap-7">
        <RouterLink
          to="/"
          class="group flex items-center gap-2.5 text-ink shrink-0"
          @click="mobileMenuOpen = false"
        >
          <span
            class="flex h-7 w-7 items-center justify-center rounded-md bg-ink text-canvas transition-opacity group-hover:opacity-90"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none">
              <path
                d="M3.5 17.5L9.2 8.5L13.8 14.5L17 10.5L20.5 17.5H3.5Z"
                fill="currentColor"
              />
              <circle cx="17.2" cy="6.6" r="1.8" fill="currentColor" opacity="0.65" />
            </svg>
          </span>
          <span class="text-[15px] font-semibold tracking-tight leading-none">柔风视觉</span>
        </RouterLink>

        <nav class="hidden md:flex items-center gap-1">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="item.to"
            class="relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
            :class="
              isNavActive(item.to)
                ? 'bg-white/[0.09] text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-white/[0.04]'
            "
          >
            <component :is="item.icon" class="h-3.5 w-3.5" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </nav>
      </div>

      <!-- 右侧：演示态开关 + 投稿 + 账号入口 -->
      <div class="flex items-center gap-2 sm:gap-2.5">
        <!-- 演示模式快速切换：游客态 / 已登录演示态 -->
        <button
          v-if="USE_MOCK"
          type="button"
          title="切换游客态与已登录演示态以预览全站交互"
          class="hidden md:inline-flex items-center gap-2 h-8 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer"
          :class="
            authStore.isAuthenticated
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
              : 'border-white/[0.09] bg-white/[0.03] text-ink-muted hover:text-ink hover:border-white/20'
          "
          @click="handleToggleDemo"
        >
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="authStore.isAuthenticated ? 'bg-emerald-400' : 'bg-ink-subtle'"
          />
          <span>{{ authStore.isAuthenticated ? '预览：已登录' : '预览：游客' }}</span>
        </button>

        <RouterLink
          to="/upload"
          aria-label="投稿壁纸"
          class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.12] bg-white/[0.04] px-3 text-sm font-medium text-ink hover:bg-white/[0.09] hover:border-white/20 transition-colors"
        >
          <Upload class="h-3.5 w-3.5 text-ink-muted" />
          <span class="hidden sm:inline">投稿</span>
        </RouterLink>

        <!-- 已登录头像菜单 -->
        <div v-if="authStore.isAuthenticated && authStore.user" ref="userMenuRef" class="relative">
          <button
            type="button"
            :aria-expanded="userMenuOpen"
            aria-haspopup="menu"
            class="flex items-center gap-2 rounded-full p-0.5 pr-2.5 border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] transition-colors cursor-pointer"
            @click="userMenuOpen = !userMenuOpen"
          >
            <UserAvatar :src="authStore.user.avatar_url" :name="authStore.user.nickname" size="sm" />
            <span class="hidden sm:inline max-w-[92px] truncate text-sm font-medium text-ink">
              {{ authStore.user.nickname }}
            </span>
          </button>

          <Transition
            enter-active-class="transition duration-120 ease-out"
            enter-from-class="opacity-0 scale-95 -translate-y-1"
            enter-to-class="opacity-100 scale-100 translate-y-0"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="userMenuOpen"
              class="absolute right-0 mt-2 w-56 rounded-xl border border-white/[0.1] bg-surface-elevated p-1.5 shadow-2xl"
            >
              <div class="px-3 py-2.5 border-b border-white/[0.06]">
                <p class="truncate text-sm font-semibold text-ink">
                  {{ authStore.user.nickname }}
                </p>
                <p class="truncate text-xs text-ink-subtle">@{{ authStore.user.username }}</p>
              </div>
              <div class="py-1">
                <RouterLink
                  :to="`/users/${authStore.user.id}`"
                  class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <User class="h-4 w-4 text-ink-subtle" />
                  <span>创作者主页</span>
                </RouterLink>
                <RouterLink
                  to="/me/library"
                  class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <Bookmark class="h-4 w-4 text-ink-subtle" />
                  <span>收藏与赞过</span>
                </RouterLink>
                <RouterLink
                  to="/settings"
                  class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <Settings class="h-4 w-4 text-ink-subtle" />
                  <span>个人设置</span>
                </RouterLink>
              </div>
              <div class="border-t border-white/[0.06] pt-1">
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  @click="handleLogout"
                >
                  <LogOut class="h-4 w-4" />
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>

        <!-- 游客态登录/注册 -->
        <div v-else class="hidden sm:flex items-center gap-2">
          <RouterLink
            to="/login"
            class="h-8 inline-flex items-center rounded-md px-3 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
          >
            登录
          </RouterLink>
          <RouterLink
            to="/register"
            class="h-8 inline-flex items-center rounded-md bg-ink px-3.5 text-sm font-medium text-canvas hover:bg-white transition-colors"
          >
            注册
          </RouterLink>
        </div>

        <!-- 移动端展开按钮 -->
        <button
          type="button"
          class="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-ink cursor-pointer"
          aria-label="展开菜单"
          :aria-expanded="mobileMenuOpen"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <X v-if="mobileMenuOpen" class="h-4 w-4" />
          <Menu v-else class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- 移动端折叠抽屉 -->
    <div
      v-if="mobileMenuOpen"
      class="md:hidden border-t border-white/[0.06] bg-surface px-4 py-3 space-y-2.5"
    >
      <div class="grid grid-cols-3 gap-1.5">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-medium transition-colors"
          :class="
            isNavActive(item.to)
              ? 'bg-white/[0.1] text-ink'
              : 'bg-white/[0.02] text-ink-muted'
          "
          @click="mobileMenuOpen = false"
        >
          <component :is="item.icon" class="h-3.5 w-3.5" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
        <button
          v-if="USE_MOCK"
          type="button"
          class="inline-flex items-center gap-2 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs text-ink-muted"
          @click="handleToggleDemo"
        >
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="authStore.isAuthenticated ? 'bg-emerald-400' : 'bg-ink-subtle'"
          />
          <span>{{ authStore.isAuthenticated ? '预览：已登录（点此切游客）' : '预览：游客（点此登录）' }}</span>
        </button>

        <div v-if="!authStore.isAuthenticated" class="flex items-center gap-2 ml-auto">
          <RouterLink
            to="/login"
            class="rounded-md border border-white/[0.1] px-3.5 py-1.5 text-xs text-ink"
            @click="mobileMenuOpen = false"
          >
            登录
          </RouterLink>
          <RouterLink
            to="/register"
            class="rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas"
            @click="mobileMenuOpen = false"
          >
            注册
          </RouterLink>
        </div>
      </div>
    </div>
  </header>
</template>
