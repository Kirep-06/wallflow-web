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

function handleToggleDemo(): void {
  const nextLoggedIn = authStore.toggleDemoAuth()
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

onMounted(() => document.addEventListener('click', handleDocClick))
onUnmounted(() => document.removeEventListener('click', handleDocClick))
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0B0D10]/85 backdrop-blur-xl"
  >
    <div class="gallery-container flex h-16 items-center justify-between gap-3">
      <!-- 左侧：品牌 Logo + 主频道 Tab -->
      <div class="flex items-center gap-6">
        <RouterLink
          to="/"
          class="group flex items-center gap-2.5 text-[#F3F5F8] shrink-0"
          @click="mobileMenuOpen = false"
        >
          <span
            class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400/20 to-indigo-500/25 border border-sky-400/30 transition group-hover:border-sky-400/60"
          >
            <svg viewBox="0 0 24 24" class="h-4.5 w-4.5" fill="none">
              <path
                d="M3.5 17.5L9.2 8.5L13.8 14.5L17 10.5L20.5 17.5H3.5Z"
                fill="url(#wfLogo)"
              />
              <circle cx="17.2" cy="6.6" r="2" fill="#FBBF24" />
              <defs>
                <linearGradient id="wfLogo" x1="3.5" y1="8.5" x2="20.5" y2="17.5" gradientUnits="userSpaceOnUse">
                  <stop stop-color="#38BDF8" />
                  <stop offset="1" stop-color="#818CF8" />
                </linearGradient>
              </defs>
            </svg>
          </span>
          <div class="flex flex-col">
            <span class="text-[15px] font-semibold tracking-tight leading-none">WallFlow</span>
            <span class="hidden sm:block text-[10px] tracking-wider uppercase text-[#647082] mt-0.5">
              4K Gallery
            </span>
          </div>
        </RouterLink>

        <nav class="hidden md:flex items-center gap-1 rounded-full bg-white/[0.03] p-1 border border-white/[0.06]">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="item.to"
            class="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all"
            :class="
              isNavActive(item.to)
                ? 'bg-white/[0.11] text-white shadow-sm'
                : 'text-[#9AA4B2] hover:text-white hover:bg-white/[0.04]'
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
          class="hidden md:inline-flex items-center gap-2 h-8 rounded-full border px-3 text-xs font-medium transition cursor-pointer"
          :class="
            authStore.isAuthenticated
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
              : 'border-white/[0.1] bg-white/[0.04] text-[#9AA4B2] hover:text-white hover:border-white/20'
          "
          @click="handleToggleDemo"
        >
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="authStore.isAuthenticated ? 'bg-emerald-400' : 'bg-[#647082]'"
          />
          <span>{{ authStore.isAuthenticated ? '演示：已登录' : '演示：游客态' }}</span>
        </button>

        <RouterLink
          to="/upload"
          class="inline-flex items-center gap-1.5 h-9 rounded-full border border-white/[0.1] bg-white/[0.05] px-3.5 text-sm font-medium text-[#F3F5F8] hover:bg-white/[0.1] hover:border-white/20 transition"
        >
          <Upload class="h-3.5 w-3.5 text-sky-400" />
          <span class="hidden sm:inline">投稿</span>
        </RouterLink>

        <!-- 已登录头像菜单 -->
        <div v-if="authStore.isAuthenticated && authStore.user" ref="userMenuRef" class="relative">
          <button
            type="button"
            class="flex items-center gap-2 rounded-full p-0.5 pr-2.5 border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] transition cursor-pointer"
            @click="userMenuOpen = !userMenuOpen"
          >
            <UserAvatar :src="authStore.user.avatar_url" :name="authStore.user.nickname" size="sm" />
            <span class="hidden sm:inline max-w-[92px] truncate text-sm font-medium text-[#E5E9F0]">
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
              class="absolute right-0 mt-2 w-56 rounded-2xl border border-white/[0.1] bg-[#141820]/98 p-1.5 shadow-2xl backdrop-blur-xl"
            >
              <div class="px-3 py-2.5 border-b border-white/[0.06]">
                <p class="truncate text-sm font-semibold text-[#F3F5F8]">
                  {{ authStore.user.nickname }}
                </p>
                <p class="truncate text-xs text-[#647082]">@{{ authStore.user.username }}</p>
              </div>
              <div class="py-1">
                <RouterLink
                  :to="`/users/${authStore.user.id}`"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#D8DEE9] hover:bg-white/[0.06] hover:text-white transition"
                  @click="userMenuOpen = false"
                >
                  <User class="h-4 w-4 text-[#9AA4B2]" />
                  <span>创作者主页</span>
                </RouterLink>
                <RouterLink
                  to="/me/library"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#D8DEE9] hover:bg-white/[0.06] hover:text-white transition"
                  @click="userMenuOpen = false"
                >
                  <Bookmark class="h-4 w-4 text-[#9AA4B2]" />
                  <span>收藏与赞过</span>
                </RouterLink>
                <RouterLink
                  to="/settings"
                  class="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#D8DEE9] hover:bg-white/[0.06] hover:text-white transition"
                  @click="userMenuOpen = false"
                >
                  <Settings class="h-4 w-4 text-[#9AA4B2]" />
                  <span>个人设置</span>
                </RouterLink>
              </div>
              <div class="border-t border-white/[0.06] pt-1">
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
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
            class="h-9 inline-flex items-center rounded-full px-3.5 text-sm font-medium text-[#9AA4B2] hover:text-white transition"
          >
            登录
          </RouterLink>
          <RouterLink
            to="/register"
            class="h-9 inline-flex items-center rounded-full bg-[#F3F5F8] px-4 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
          >
            注册
          </RouterLink>
        </div>

        <!-- 移动端展开按钮 -->
        <button
          type="button"
          class="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-[#D8DEE9] cursor-pointer"
          aria-label="展开菜单"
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
      class="md:hidden border-t border-white/[0.06] bg-[#0F1218] px-4 py-3 space-y-2"
    >
      <div class="grid grid-cols-3 gap-1.5">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-medium transition"
          :class="
            isNavActive(item.to)
              ? 'bg-white/[0.1] text-white'
              : 'bg-white/[0.02] text-[#9AA4B2]'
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
          class="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs text-[#D8DEE9]"
          @click="handleToggleDemo"
        >
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="authStore.isAuthenticated ? 'bg-emerald-400' : 'bg-[#647082]'"
          />
          <span>{{ authStore.isAuthenticated ? '演示：已登录（点此切游客）' : '演示：游客态（点此登录）' }}</span>
        </button>

        <div v-if="!authStore.isAuthenticated" class="flex items-center gap-2 ml-auto">
          <RouterLink
            to="/login"
            class="rounded-full border border-white/[0.1] px-3.5 py-1.5 text-xs text-[#E5E9F0]"
            @click="mobileMenuOpen = false"
          >
            登录
          </RouterLink>
          <RouterLink
            to="/register"
            class="rounded-full bg-[#F3F5F8] px-3.5 py-1.5 text-xs font-medium text-[#0B0D10]"
            @click="mobileMenuOpen = false"
          >
            注册
          </RouterLink>
        </div>
      </div>
    </div>
  </header>
</template>
