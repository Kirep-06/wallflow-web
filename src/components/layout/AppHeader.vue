<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Bookmark,
  Flame,
  Hash,
  Home,
  LogOut,
  Menu,
  Search,
  Settings,
  Upload,
  User,
  Users,
  X,
} from 'lucide-vue-next'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { USE_MOCK } from '@/services/config'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { TagItem } from '@/types/api'
import { formatCount } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const userMenuOpen = ref(false)
const mobileMenuOpen = ref(false)
const userMenuRef = ref<HTMLElement | null>(null)

// Pixiv 风格顶部全局标签搜索
const searchRef = ref<HTMLElement | null>(null)
const searchText = ref('')
const searchFocused = ref(false)
const searchTags = ref<TagItem[]>([])
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null

const navItems = [
  { name: 'discover', label: '首页', to: '/', icon: Home },
  { name: 'hot', label: '排行榜', to: '/hot', icon: Flame },
  { name: 'following', label: '关注', to: '/following', icon: Users },
]

const currentPath = computed(() => route.path)

function isNavActive(to: string): boolean {
  if (to === '/') return currentPath.value === '/'
  return currentPath.value.startsWith(to)
}

const dropdownTags = computed(() => {
  if (searchText.value.trim()) return searchTags.value
  return feedStore.hotTags.slice(0, 10)
})

watch(searchText, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  const q = val.trim().replace(/^#+/, '')
  if (!q) {
    searchTags.value = []
    searching.value = false
    return
  }
  searching.value = true
  searchTimer = setTimeout(async () => {
    try {
      searchTags.value = await wallpaperService.listTags({ q, limit: 12 })
    } catch {
      searchTags.value = feedStore.hotTags.filter((t) =>
        t.name.toLowerCase().includes(q.toLowerCase()),
      )
    } finally {
      searching.value = false
    }
  }, 160)
})

function handleSelectSearchTag(tag: TagItem): void {
  searchFocused.value = false
  searchText.value = ''
  void router.push({ path: '/', query: { tag_id: tag.id } })
}

function handleSearchSubmit(): void {
  const raw = searchText.value.trim()
  const isHashQuery = raw.startsWith('#')
  const q = raw.replace(/^#+/, '')
  searchFocused.value = false
  mobileMenuOpen.value = false
  if (!q) {
    void router.push({ path: '/' })
    return
  }
  if (isHashQuery) {
    const exact = searchTags.value.find((t) => t.name.toLowerCase() === q.toLowerCase())
      ?? feedStore.hotTags.find((t) => t.name.toLowerCase() === q.toLowerCase())
    if (exact) {
      searchText.value = ''
      void router.push({ path: '/', query: { tag_id: exact.id } })
      return
    }
  }
  void router.push({ path: '/', query: { q } })
}

async function handleToggleDemo(): Promise<void> {
  const nextLoggedIn = await authStore.toggleDemoAuth()
  feedStore.resetHotCache()
  userMenuOpen.value = false
  mobileMenuOpen.value = false
  toast.info(nextLoggedIn ? '已切换至演示登录态' : '已切换至游客预览态')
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
  const target = e.target as Node
  if (userMenuRef.value && !userMenuRef.value.contains(target)) {
    userMenuOpen.value = false
  }
  if (searchRef.value && !searchRef.value.contains(target)) {
    searchFocused.value = false
  }
}

function handleDocKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    userMenuOpen.value = false
    mobileMenuOpen.value = false
    searchFocused.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocClick)
  document.addEventListener('keydown', handleDocKeyDown)
  void feedStore.ensureMetaLoaded()
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocClick)
  document.removeEventListener('keydown', handleDocKeyDown)
})
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-sm">
    <div class="gallery-container flex h-16 items-center justify-between gap-4">
      <!-- 左侧：WallFlow 专属品牌标 + 主导航 Tab -->
      <div class="flex items-center gap-6 shrink-0">
        <RouterLink
          to="/"
          class="group flex items-center gap-2.5 shrink-0"
          @click="mobileMenuOpen = false"
        >
          <span
            aria-hidden="true"
            class="flex h-8 w-8 items-center justify-center rounded-lg shadow-xs transition-transform group-hover:scale-105 overflow-hidden"
          >
            <svg viewBox="0 0 64 64" class="h-8 w-8" fill="none">
              <defs>
                <linearGradient id="wf-header-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#2BB5FF" />
                  <stop offset="100%" stop-color="#0082EC" />
                </linearGradient>
              </defs>
              <rect width="64" height="64" rx="16" fill="url(#wf-header-bg)" />
              <path
                d="M32 11.5L33.4 15.1L37 16.5L33.4 17.9L32 21.5L30.6 17.9L27 16.5L30.6 15.1Z"
                fill="#FFFFFF"
                fill-opacity="0.95"
              />
              <path
                d="M14.5 23.5L22.5 44C23.2 45.7 25.6 45.7 26.4 44L32 31.2L37.6 44C38.4 45.7 40.8 45.7 41.5 44L49.5 23.5"
                stroke="#FFFFFF"
                stroke-width="6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span class="text-[19px] font-extrabold tracking-tight text-accent leading-none">
            WallFlow
          </span>
        </RouterLink>

        <nav class="hidden md:flex items-center h-16 gap-1">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="item.to"
            class="relative h-full inline-flex items-center gap-1.5 px-3.5 text-sm font-bold transition-colors"
            :class="
              isNavActive(item.to)
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            "
          >
            <span>{{ item.label }}</span>
            <span
              v-if="isNavActive(item.to)"
              class="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-accent"
            />
          </RouterLink>
        </nav>
      </div>

      <!-- 中央：Pixiv 经典胶囊搜索栏（带实时标签联想下拉） -->
      <div ref="searchRef" class="relative hidden sm:block flex-1 max-w-[480px]">
        <form class="relative" @submit.prevent="handleSearchSubmit">
          <Search
            class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-subtle"
          />
          <input
            v-model="searchText"
            type="search"
            aria-label="搜索作品或标签"
            placeholder="搜索作品、#标签或画师"
            class="w-full h-10 rounded-full bg-surface pl-10 pr-9 text-sm text-ink placeholder:text-ink-subtle border border-transparent focus:border-accent focus:bg-white transition-colors focus:outline-none"
            @focus="searchFocused = true"
          />
          <button
            v-if="searchText"
            type="button"
            aria-label="清空搜索"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
            @click="searchText = ''"
          >
            <X class="h-4 w-4" />
          </button>
        </form>

        <!-- 标签联想弹层 -->
        <div
          v-if="searchFocused && (dropdownTags.length > 0 || searching)"
          class="absolute left-0 right-0 mt-2 rounded-2xl border border-line bg-white p-2 shadow-[0_8px_28px_rgba(0,0,0,0.1)] z-50"
        >
          <div class="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-semibold text-ink-subtle">
            <span>{{ searchText.trim() ? '匹配标签' : '热门标签' }}</span>
            <span v-if="searching">搜索中...</span>
          </div>
          <div class="max-h-72 overflow-y-auto space-y-0.5">
            <button
              v-for="tag in dropdownTags"
              :key="tag.id"
              type="button"
              class="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface transition-colors cursor-pointer"
              @click="handleSelectSearchTag(tag)"
            >
              <span class="inline-flex items-center gap-2 min-w-0 font-medium text-ink truncate">
                <Hash class="h-3.5 w-3.5 text-accent shrink-0" />
                <span class="truncate">{{ tag.name }}</span>
              </span>
              <span class="shrink-0 text-xs text-ink-subtle tabular-nums">
                {{ formatCount(tag.use_count) }} 作品
              </span>
            </button>
          </div>
        </div>
      </div>

      <!-- 右侧：投稿胶囊 + 账号头像菜单 -->
      <div class="flex items-center gap-2.5 shrink-0">
        <button
          v-if="USE_MOCK"
          type="button"
          class="hidden lg:inline-flex items-center gap-1.5 h-9 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-muted hover:bg-surface-hover transition-colors cursor-pointer"
          @click="handleToggleDemo"
        >
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="authStore.isAuthenticated ? 'bg-emerald-500' : 'bg-ink-subtle'"
          />
          <span>{{ authStore.isAuthenticated ? '演示登录' : '游客态' }}</span>
        </button>

        <RouterLink
          to="/upload"
          aria-label="投稿作品"
          class="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 min-w-10 rounded-full bg-surface hover:bg-surface-hover px-3 sm:px-4 text-sm font-bold text-ink transition-colors"
        >
          <Upload class="h-4 w-4 text-ink-muted" />
          <span class="hidden sm:inline">投稿作品</span>
        </RouterLink>

        <!-- 已登录头像菜单 -->
        <div v-if="authStore.isAuthenticated && authStore.user" ref="userMenuRef" class="relative">
          <button
            type="button"
            :aria-expanded="userMenuOpen"
            aria-haspopup="menu"
            class="flex items-center gap-2 rounded-full p-0.5 hover:ring-2 hover:ring-accent/30 transition-all cursor-pointer"
            @click="userMenuOpen = !userMenuOpen"
          >
            <UserAvatar :src="authStore.user.avatar_url" :name="authStore.user.nickname" size="md" />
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
              class="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-white p-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.12)]"
            >
              <div class="px-3 py-2.5 border-b border-line">
                <p class="truncate text-sm font-bold text-ink">
                  {{ authStore.user.nickname }}
                </p>
                <p class="truncate text-xs text-ink-subtle">@{{ authStore.user.username }}</p>
              </div>
              <div class="py-1">
                <RouterLink
                  :to="`/users/${authStore.user.id}`"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-muted hover:bg-surface hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <User class="h-4 w-4 text-ink-subtle" />
                  <span>个人主页</span>
                </RouterLink>
                <RouterLink
                  to="/me/library"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-muted hover:bg-surface hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <Bookmark class="h-4 w-4 text-ink-subtle" />
                  <span>收藏与赞过</span>
                </RouterLink>
                <RouterLink
                  to="/settings"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-muted hover:bg-surface hover:text-ink transition-colors"
                  @click="userMenuOpen = false"
                >
                  <Settings class="h-4 w-4 text-ink-subtle" />
                  <span>账号设置</span>
                </RouterLink>
              </div>
              <div class="border-t border-line pt-1">
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  @click="handleLogout"
                >
                  <LogOut class="h-4 w-4" />
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>

        <!-- 游客态 -->
        <div v-else class="hidden sm:flex items-center gap-2">
          <RouterLink
            to="/login"
            class="h-9 inline-flex items-center rounded-full px-4 text-sm font-bold text-ink-muted hover:bg-surface hover:text-ink transition-colors"
          >
            登录
          </RouterLink>
          <RouterLink
            to="/register"
            class="h-9 inline-flex items-center rounded-full bg-accent px-4 text-sm font-bold text-white hover:bg-accent-hover transition-colors"
          >
            注册
          </RouterLink>
        </div>

        <!-- 移动端菜单按钮 -->
        <button
          type="button"
          class="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink cursor-pointer"
          aria-label="展开菜单"
          :aria-expanded="mobileMenuOpen"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <X v-if="mobileMenuOpen" class="h-4 w-4" />
          <Menu v-else class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- 移动端折叠菜单 -->
    <div v-if="mobileMenuOpen" class="md:hidden border-t border-line bg-white px-4 py-3 space-y-3">
      <form class="relative sm:hidden" @submit.prevent="handleSearchSubmit">
        <Search class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-subtle" />
        <input
          v-model="searchText"
          type="search"
          placeholder="搜索作品或标签..."
          class="w-full h-9 rounded-full bg-surface pl-9 pr-4 text-sm text-ink placeholder:text-ink-subtle"
        />
      </form>

      <div class="grid grid-cols-3 gap-2">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold transition-colors"
          :class="
            isNavActive(item.to)
              ? 'bg-accent text-white'
              : 'bg-surface text-ink-muted'
          "
          @click="mobileMenuOpen = false"
        >
          <component :is="item.icon" class="h-3.5 w-3.5" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>

      <div v-if="!authStore.isAuthenticated" class="flex items-center justify-end gap-2 pt-2 border-t border-line">
        <RouterLink
          to="/login"
          class="rounded-full border border-line px-4 py-1.5 text-xs font-bold text-ink"
          @click="mobileMenuOpen = false"
        >
          登录
        </RouterLink>
        <RouterLink
          to="/register"
          class="rounded-full bg-accent px-4 py-1.5 text-xs font-bold text-white"
          @click="mobileMenuOpen = false"
        >
          注册
        </RouterLink>
      </div>
    </div>
  </header>
</template>
