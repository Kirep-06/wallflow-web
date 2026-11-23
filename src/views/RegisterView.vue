<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Eye, EyeOff, Loader2, Sparkles, UserPlus } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import { generateArtworkDataUri } from '@/mocks/artwork'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import { getUtf8ByteLength } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const username = ref('')
const nickname = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const submitting = ref(false)

const usernameError = ref('')
const passwordError = ref('')
const confirmError = ref('')
const generalError = ref('')

const heroBackdrop = generateArtworkDataUri({
  seed: 4412,
  scene: 'cyberpunk',
  width: 1440,
  height: 1920,
  palette: ['#090D1F', '#1E113A', '#38BDF8', '#F43F5E'],
})

const redirectTarget = computed(() => {
  const raw = route.query.redirect
  return typeof raw === 'string' && raw.startsWith('/') ? raw : '/'
})

function validateForm(): boolean {
  usernameError.value = ''
  passwordError.value = ''
  confirmError.value = ''
  generalError.value = ''

  const u = username.value.trim()
  if (!/^[a-zA-Z0-9_]{3,32}$/.test(u)) {
    usernameError.value = '用户名需为 3~32 位字母、数字或下划线'
    return false
  }
  if (nickname.value.trim().length > 32) {
    generalError.value = '昵称长度不能超过 32 字符'
    return false
  }
  if (password.value.length < 8 || password.value.length > 64) {
    passwordError.value = '密码长度需在 8~64 个字符之间'
    return false
  }
  if (getUtf8ByteLength(password.value) > 72) {
    passwordError.value = '密码 UTF-8 编码不能超过 72 字节'
    return false
  }
  if (password.value !== confirmPassword.value) {
    confirmError.value = '两次输入的密码不一致'
    return false
  }
  return true
}

async function handleSubmit(): Promise<void> {
  if (!validateForm()) return
  submitting.value = true
  try {
    const user = await authStore.register({
      username: username.value.trim(),
      password: password.value,
      nickname: nickname.value.trim() || undefined,
    })
    feedStore.resetHotCache()
    toast.success(`注册成功，欢迎加入 WallFlow，${user.nickname}`)
    void router.replace(redirectTarget.value)
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.USERNAME_EXISTS) {
      usernameError.value = '用户名已存在，请换一个试试'
    } else {
      generalError.value = getFriendlyErrorMessage(err)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="gallery-container py-10 sm:py-14">
    <div
      class="mx-auto grid max-w-4xl grid-cols-1 md:grid-cols-12 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#12151B] shadow-2xl"
    >
      <!-- 左侧展板 -->
      <div class="relative hidden md:flex md:col-span-5 flex-col justify-between p-8 overflow-hidden">
        <img
          :src="heroBackdrop"
          alt=""
          class="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-[#0B0D10] via-[#0B0D10]/40 to-transparent" />
        <div class="relative z-10 inline-flex items-center gap-1.5 self-start rounded-full border border-white/15 bg-black/45 px-3 py-1 text-xs text-white/90 backdrop-blur-md">
          <Sparkles class="h-3.5 w-3.5 text-sky-400" />
          <span>加入创作者社区</span>
        </div>
        <div class="relative z-10 space-y-2">
          <h2 class="text-xl font-semibold leading-snug text-white">
            以 4K 无损原图，定义你的视觉空间
          </h2>
          <p class="text-xs leading-relaxed text-white/75">
            注册后即可上传高清壁纸、关注画师、收藏作品并参与社区评论互动。
          </p>
        </div>
      </div>

      <!-- 右侧表单 -->
      <div class="md:col-span-7 p-6 sm:p-10">
        <div class="mb-6">
          <h1 class="text-2xl font-semibold tracking-tight text-[#F3F5F8]">创建新账号</h1>
          <p class="mt-1.5 text-sm text-[#9AA4B2]">
            已有账号？
            <RouterLink
              :to="{ path: '/login', query: route.query }"
              class="text-sky-400 hover:text-sky-300 font-medium transition"
            >
              直接登录
            </RouterLink>
          </p>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label for="reg-username" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              用户名 <span class="text-rose-400">*</span>
            </label>
            <input
              id="reg-username"
              v-model="username"
              type="text"
              autocomplete="username"
              placeholder="3~32 位字母、数字或下划线"
              class="w-full h-10 rounded-xl border bg-[#0B0D10] px-3.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:outline-none transition"
              :class="
                usernameError
                  ? 'border-rose-500/60 focus:border-rose-400'
                  : 'border-white/[0.09] focus:border-sky-400/60'
              "
              @input="usernameError = ''"
            />
            <p v-if="usernameError" class="mt-1 text-xs text-rose-400">{{ usernameError }}</p>
          </div>

          <div>
            <label for="reg-nickname" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              展示昵称 <span class="text-xs text-[#647082] font-normal">（选填，默认同用户名）</span>
            </label>
            <input
              id="reg-nickname"
              v-model="nickname"
              type="text"
              maxlength="32"
              placeholder="例如：星海追光者"
              class="w-full h-10 rounded-xl border border-white/[0.09] bg-[#0B0D10] px-3.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:border-sky-400/60 focus:outline-none transition"
            />
          </div>

          <div>
            <label for="reg-password" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              设置密码 <span class="text-rose-400">*</span>
            </label>
            <div class="relative">
              <input
                id="reg-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="至少 8 位字符（8~64 位）"
                class="w-full h-10 rounded-xl border bg-[#0B0D10] pl-3.5 pr-10 text-sm text-[#F3F5F8] placeholder-[#647082] focus:outline-none transition"
                :class="
                  passwordError
                    ? 'border-rose-500/60 focus:border-rose-400'
                    : 'border-white/[0.09] focus:border-sky-400/60'
                "
                @input="passwordError = ''"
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
            <p v-if="passwordError" class="mt-1 text-xs text-rose-400">{{ passwordError }}</p>
          </div>

          <div>
            <label for="reg-confirm" class="block text-sm font-medium text-[#D8DEE9] mb-1.5">
              确认密码 <span class="text-rose-400">*</span>
            </label>
            <input
              id="reg-confirm"
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="再次输入密码"
              class="w-full h-10 rounded-xl border bg-[#0B0D10] px-3.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:outline-none transition"
              :class="
                confirmError
                  ? 'border-rose-500/60 focus:border-rose-400'
                  : 'border-white/[0.09] focus:border-sky-400/60'
              "
              @input="confirmError = ''"
            />
            <p v-if="confirmError" class="mt-1 text-xs text-rose-400">{{ confirmError }}</p>
          </div>

          <div
            v-if="generalError"
            class="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {{ generalError }}
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full h-11 rounded-xl bg-[#F3F5F8] text-[#0B0D10] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white transition cursor-pointer disabled:opacity-50 mt-2"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <UserPlus v-else class="h-4 w-4" />
            <span>{{ submitting ? '创建中...' : '完成注册' }}</span>
          </button>
        </form>
      </div>
    </div>
  </section>
</template>
