<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Eye, EyeOff, Loader2, LogIn, Sparkles } from 'lucide-vue-next'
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
      class="mx-auto grid max-w-4xl grid-cols-1 md:grid-cols-12 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#12151B] shadow-2xl"
    >
      <!-- 左侧氛围视觉展板 -->
      <div class="relative hidden md:flex md:col-span-5 flex-col justify-between p-8 overflow-hidden">
        <img
          :src="heroBackdrop"
          alt=""
          class="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/40 to-transparent" />
        <div class="relative z-10 inline-flex items-center gap-1.5 self-start rounded-full border border-white/15 bg-black/45 px-3 py-1 text-xs text-white/90 backdrop-blur-md">
          <Sparkles class="h-3.5 w-3.5 text-sky-400" />
          <span>WallFlow 4K 画廊</span>
        </div>
        <div class="relative z-10 space-y-2">
          <h2 class="text-xl font-semibold leading-snug text-white">
            收藏每一帧打动你的桌面光影
          </h2>
          <p class="text-xs leading-relaxed text-white/75">
            关注喜爱的壁纸创作者，建立专属 4K 收藏夹，并分享你的无损高清作品。
          </p>
        </div>
      </div>

      <!-- 右侧表单 -->
      <div class="md:col-span-7 p-6 sm:p-10">
        <div class="mb-7">
          <h1 class="text-2xl font-semibold tracking-tight text-[#F3F5F8]">登录账号</h1>
          <p class="mt-1.5 text-sm text-[#9AA4B2]">
            还没有账号？
            <RouterLink
              :to="{ path: '/register', query: route.query }"
              class="text-sky-400 hover:text-sky-300 font-medium transition"
            >
              立即注册
            </RouterLink>
          </p>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label for="login-username" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              用户名
            </label>
            <input
              id="login-username"
              v-model="username"
              type="text"
              autocomplete="username"
              placeholder="输入用户名，如 kirep_06"
              class="w-full h-11 rounded-xl border border-white/[0.09] bg-[#0B0D10] px-3.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:border-sky-400/60 focus:outline-none transition"
              @input="errorMsg = ''"
            />
          </div>

          <div>
            <label for="login-password" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              密码
            </label>
            <div class="relative">
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="输入登录密码"
                class="w-full h-11 rounded-xl border border-white/[0.09] bg-[#0B0D10] pl-3.5 pr-10 text-sm text-[#F3F5F8] placeholder-[#647082] focus:border-sky-400/60 focus:outline-none transition"
                @input="errorMsg = ''"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[#647082] hover:text-[#D8DEE9] cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            v-if="errorMsg"
            class="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {{ errorMsg }}
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full h-11 rounded-xl bg-[#F3F5F8] text-[#0B0D10] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white transition cursor-pointer disabled:opacity-50 mt-2"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <LogIn v-else class="h-4 w-4" />
            <span>{{ submitting ? '登录中...' : '登录' }}</span>
          </button>
        </form>

        <!-- 演示模式便捷填充 -->
        <div
          v-if="USE_MOCK"
          class="mt-6 rounded-xl border border-white/[0.07] bg-[#0B0D10]/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div class="text-[#9AA4B2]">
            演示账号：<code class="text-[#E5E9F0]">kirep_06</code> /
            <code class="text-[#E5E9F0]">DemoPass123</code>
          </div>
          <button
            type="button"
            class="rounded-lg bg-white/[0.07] px-2.5 py-1 text-sky-300 hover:bg-white/[0.12] transition cursor-pointer"
            @click="fillDemoCredentials"
          >
            一键填入
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
