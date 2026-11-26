<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import { generateArtworkDataUri } from '@/mocks/artwork'
import { USE_MOCK } from '@/services/config'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const errorMsg = ref('')

const heroBackdrop = generateArtworkDataUri({
  seed: 9012,
  scene: 'aurora',
  width: 1440,
  height: 1920,
  palette: ['#070D1D', '#10253A', '#34D399', '#38BDF8'],
})

const redirectTarget = computed(() => {
  const raw = route.query.redirect
  return typeof raw === 'string' && raw.startsWith('/') ? raw : '/'
})

const redirectNotice = computed(() => {
  const target = redirectTarget.value
  if (target === '/' || !route.query.redirect) return ''
  if (target.startsWith('/upload')) return '请先登录后继续投稿作品'
  if (target.startsWith('/settings')) return '请先登录后修改账号设置'
  if (target.startsWith('/me/library')) return '请先登录后查看你的收藏与赞过'
  return '请先登录后继续访问目标页面'
})

function fillDemoCredentials(): void {
  username.value = 'kirep_06'
  password.value = 'DemoPass123'
  errorMsg.value = ''
}

async function handleSubmit(): Promise<void> {
  errorMsg.value = ''
  if (!username.value.trim()) {
    errorMsg.value = '请输入用户名'
    return
  }
  if (!password.value) {
    errorMsg.value = '请输入密码'
    return
  }

  submitting.value = true
  try {
    const user = await authStore.login({
      username: username.value.trim(),
      password: password.value,
    })
    feedStore.resetHotCache()
    toast.success(`欢迎回来，${user.nickname}`)
    void router.replace(redirectTarget.value)
  } catch (err) {
    errorMsg.value = getFriendlyErrorMessage(err, '用户名或密码错误')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="gallery-container py-10 sm:py-16">
    <div
      class="mx-auto grid max-w-4xl grid-cols-1 md:grid-cols-12 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_40px_rgba(0,0,0,0.08)]"
    >
      <!-- 左侧摄影画框 -->
      <div class="relative hidden md:flex md:col-span-5 flex-col justify-end p-8 overflow-hidden bg-[#0E1726]">
        <img
          :src="heroBackdrop"
          alt=""
          class="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <div class="relative z-10 space-y-1.5">
          <p class="text-base font-extrabold tracking-tight text-white">WallFlow</p>
          <p class="text-xs leading-relaxed text-white/85">
            收藏原图插画、关注喜欢的画师，探索纯标签驱动的创作社区。
          </p>
        </div>
      </div>

      <!-- 右侧表单 -->
      <div class="md:col-span-7 p-6 sm:p-10">
        <div class="mb-7">
          <h1 class="text-2xl font-extrabold tracking-tight text-ink">登录</h1>
          <p class="mt-1.5 text-sm text-ink-muted">
            还没有账号？
            <RouterLink
              :to="{ path: '/register', query: route.query }"
              class="font-bold text-accent hover:underline"
            >
              立即注册
            </RouterLink>
          </p>
        </div>

        <div
          v-if="redirectNotice"
          class="mb-5 rounded-xl border border-[#CBE4F8] bg-[#EEF7FF] px-3.5 py-2.5 text-xs font-medium text-[#0B4F82]"
        >
          {{ redirectNotice }}
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label for="login-username" class="block text-sm font-bold text-ink mb-1.5">
              用户名
            </label>
            <input
              id="login-username"
              v-model="username"
              type="text"
              autocomplete="username"
              :placeholder="USE_MOCK ? '输入用户名，如 kirep_06' : '输入用户名'"
              class="w-full h-11 rounded-xl border border-transparent bg-surface px-3.5 text-sm text-ink placeholder-ink-subtle focus:bg-white focus:border-accent focus:outline-none transition-colors"
              @input="errorMsg = ''"
            />
          </div>

          <div>
            <label for="login-password" class="block text-sm font-bold text-ink mb-1.5">
              密码
            </label>
            <div class="relative">
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="输入登录密码"
                class="w-full h-11 rounded-xl border border-transparent bg-surface pl-3.5 pr-11 text-sm text-ink placeholder-ink-subtle focus:bg-white focus:border-accent focus:outline-none transition-colors"
                @input="errorMsg = ''"
              />
              <button
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            v-if="errorMsg"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            {{ errorMsg }}
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full h-11 rounded-full bg-accent text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-50 mt-2"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <LogIn v-else class="h-4 w-4" />
            <span>{{ submitting ? '登录中...' : '登录' }}</span>
          </button>
        </form>

        <!-- 演示模式便捷填充 -->
        <div
          v-if="USE_MOCK"
          class="mt-6 rounded-xl border border-line bg-surface px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div class="text-ink-muted">
            演示账号：<code class="font-semibold text-ink">kirep_06</code> /
            <code class="font-semibold text-ink">DemoPass123</code>
          </div>
          <button
            type="button"
            class="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-ink hover:bg-surface-hover transition-colors cursor-pointer"
            @click="fillDemoCredentials"
          >
            一键填入
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
