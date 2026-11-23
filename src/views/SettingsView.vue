<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Camera, Check, Loader2, RotateCcw, Save, Settings } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { authService } from '@/services/auth'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { AllowedImageMime, PatchProfileRequest } from '@/types/api'
import { inspectLocalImage } from '@/utils/format'

const authStore = useAuthStore()
const toast = useToastStore()

const avatarInputRef = ref<HTMLInputElement | null>(null)
const nickname = ref(authStore.user?.nickname ?? '')
const bio = ref(authStore.user?.bio ?? '')

const pendingAvatarFile = ref<File | null>(null)
const pendingAvatarPreview = ref('')
const resetAvatarFlag = ref(false)
const avatarError = ref('')
const avatarWidth = ref(0)
const avatarHeight = ref(0)

const saving = ref(false)
const uploadPercent = ref(0)
const formError = ref('')

const displayAvatarSrc = computed(() => {
  if (resetAvatarFlag.value) return ''
  if (pendingAvatarPreview.value) return pendingAvatarPreview.value
  return authStore.user?.avatar_url ?? ''
})

const hasChanges = computed(() => {
  if (!authStore.user) return false
  return (
    nickname.value.trim() !== authStore.user.nickname ||
    bio.value.trim() !== authStore.user.bio ||
    Boolean(pendingAvatarFile.value) ||
    resetAvatarFlag.value
  )
})

function revokeAvatarPreview(): void {
  if (pendingAvatarPreview.value) {
    URL.revokeObjectURL(pendingAvatarPreview.value)
    pendingAvatarPreview.value = ''
  }
}

async function onAvatarSelected(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  avatarError.value = ''
  const result = await inspectLocalImage(file, 'avatar')
  if (result.errors.length > 0) {
    avatarError.value = result.errors[0]!
    return
  }

  revokeAvatarPreview()
  pendingAvatarFile.value = file
  pendingAvatarPreview.value = URL.createObjectURL(file)
  avatarWidth.value = result.width
  avatarHeight.value = result.height
  resetAvatarFlag.value = false
}

function handleRestoreDefaultAvatar(): void {
  revokeAvatarPreview()
  pendingAvatarFile.value = null
  resetAvatarFlag.value = true
  avatarError.value = ''
}

async function handleSave(): Promise<void> {
  if (!authStore.user || saving.value) return
  formError.value = ''

  const cleanNickname = nickname.value.trim()
  if (!cleanNickname || cleanNickname.length > 32) {
    formError.value = '昵称长度需在 1~32 字符之间'
    return
  }
  if (bio.value.trim().length > 200) {
    formError.value = '个人简介不能超过 200 字符'
    return
  }

  const patch: PatchProfileRequest = {}
  if (cleanNickname !== authStore.user.nickname) {
    patch.nickname = cleanNickname
  }
  if (bio.value.trim() !== authStore.user.bio) {
    patch.bio = bio.value.trim()
  }

  saving.value = true
  uploadPercent.value = 0

  try {
    if (pendingAvatarFile.value) {
      const tokenResult = await authService.createUploadToken({
        scene: 'avatar',
        content_type: pendingAvatarFile.value.type as AllowedImageMime,
        file_size: pendingAvatarFile.value.size,
      })
      await authService.uploadAssetFile({
        tokenResult,
        file: pendingAvatarFile.value,
        width: avatarWidth.value,
        height: avatarHeight.value,
        onProgress: (pct) => {
          uploadPercent.value = pct
        },
      })
      patch.avatar_key = tokenResult.object_key
    } else if (resetAvatarFlag.value) {
      patch.avatar_key = ''
    }

    if (Object.keys(patch).length === 0) {
      toast.info('资料没有变更')
      return
    }

    await authStore.updateProfile(patch)
    revokeAvatarPreview()
    pendingAvatarFile.value = null
    resetAvatarFlag.value = false
    toast.success('个人资料已保存')
  } catch (err) {
    formError.value = getFriendlyErrorMessage(err)
    toast.error(formError.value)
  } finally {
    saving.value = false
  }
}

watch(
  () => authStore.user,
  (u) => {
    if (u) {
      nickname.value = u.nickname
      bio.value = u.bio
    }
  },
)

onUnmounted(() => revokeAvatarPreview())
</script>

<template>
  <section class="gallery-container py-7 sm:py-10">
    <div class="mx-auto max-w-2xl space-y-6">
      <div>
        <div class="flex items-center gap-2">
          <Settings class="h-5 w-5 text-sky-400" />
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F5F8]">个人设置</h1>
        </div>
        <p class="mt-1 text-xs sm:text-sm text-[#9AA4B2]">
          管理你的创作者头像、展示昵称与公开主页简介
        </p>
      </div>

      <form
        v-if="authStore.user"
        class="rounded-2xl border border-white/[0.08] bg-[#12151B] p-6 sm:p-8 space-y-7"
        @submit.prevent="handleSave"
      >
        <!-- 头像预览与上传 -->
        <div class="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-white/[0.06]">
          <div class="relative self-start">
            <UserAvatar
              :src="displayAvatarSrc"
              :name="nickname || authStore.user.username"
              size="xl"
              ring
            />
            <button
              type="button"
              :disabled="saving"
              title="更换头像"
              class="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#1B2230] text-white hover:bg-sky-500 hover:border-sky-400 transition cursor-pointer shadow-lg"
              @click="avatarInputRef?.click()"
            >
              <Camera class="h-4 w-4" />
            </button>
          </div>

          <input
            ref="avatarInputRef"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hidden"
            @change="onAvatarSelected"
          />

          <div class="space-y-2 flex-1">
            <h2 class="text-sm font-medium text-[#F3F5F8]">创作者头像</h2>
            <p class="text-xs leading-relaxed text-[#9AA4B2]">
              支持 JPG / PNG / WebP，单张 ≤ 5 MiB，尺寸 100~4096px。未设置头像时将自动渲染昵称首字渐变圆标。
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                :disabled="saving"
                class="inline-flex items-center gap-1.5 h-8 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-[#E5E9F0] hover:bg-white/[0.1] transition cursor-pointer"
                @click="avatarInputRef?.click()"
              >
                <Camera class="h-3.5 w-3.5" />
                <span>选择新头像</span>
              </button>
              <button
                v-if="displayAvatarSrc"
                type="button"
                :disabled="saving"
                class="inline-flex items-center gap-1.5 h-8 rounded-lg border border-white/[0.08] px-3 text-xs text-[#9AA4B2] hover:bg-white/[0.05] hover:text-white transition cursor-pointer"
                @click="handleRestoreDefaultAvatar"
              >
                <RotateCcw class="h-3.5 w-3.5" />
                <span>恢复首字默认头像</span>
              </button>
            </div>
            <p v-if="avatarError" class="text-xs text-rose-400">{{ avatarError }}</p>
            <p v-if="pendingAvatarFile" class="inline-flex items-center gap-1 text-xs text-emerald-300">
              <Check class="h-3.5 w-3.5" />
              已选择 {{ pendingAvatarFile.name }}，点击下方保存生效
            </p>
          </div>
        </div>

        <!-- 只读用户名 -->
        <div>
          <label class="block text-sm font-medium text-[#D8DEE9] mb-1.5">登录用户名</label>
          <input
            :value="`@${authStore.user.username}`"
            type="text"
            disabled
            class="w-full h-10 rounded-xl border border-white/[0.06] bg-[#0B0D10]/50 px-3.5 text-sm text-[#647082] cursor-not-allowed"
          />
        </div>

        <!-- 昵称 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="set-nickname" class="text-sm font-medium text-[#D8DEE9]">
              展示昵称 <span class="text-rose-400">*</span>
            </label>
            <span class="text-xs tabular-nums text-[#647082]">{{ nickname.trim().length }} / 32</span>
          </div>
          <input
            id="set-nickname"
            v-model="nickname"
            type="text"
            maxlength="32"
            :disabled="saving"
            placeholder="输入你的创作者昵称"
            class="w-full h-10 rounded-xl border border-white/[0.09] bg-[#0B0D10] px-3.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:border-sky-400/60 focus:outline-none transition"
          />
        </div>

        <!-- 简介 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="set-bio" class="text-sm font-medium text-[#D8DEE9]">个人简介</label>
            <span class="text-xs tabular-nums text-[#647082]">{{ bio.length }} / 200</span>
          </div>
          <textarea
            id="set-bio"
            v-model="bio"
            rows="4"
            maxlength="200"
            :disabled="saving"
            placeholder="介绍一下你偏爱的壁纸风格、分辨率规格或创作方向（留空可清空简介）"
            class="w-full resize-none rounded-xl border border-white/[0.09] bg-[#0B0D10] px-3.5 py-2.5 text-sm text-[#F3F5F8] placeholder-[#647082] focus:border-sky-400/60 focus:outline-none transition"
          />
        </div>

        <!-- 上传头像进度条 -->
        <div
          v-if="saving && pendingAvatarFile"
          class="rounded-xl border border-sky-400/25 bg-sky-400/8 p-3 space-y-1.5"
        >
          <div class="flex justify-between text-xs text-sky-200">
            <span>正在上传新头像...</span>
            <span class="tabular-nums">{{ uploadPercent }}%</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              class="h-full rounded-full bg-sky-400 transition-all duration-150"
              :style="{ width: `${uploadPercent}%` }"
            />
          </div>
        </div>

        <div
          v-if="formError"
          class="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {{ formError }}
        </div>

        <div class="flex items-center justify-between gap-3 pt-2">
          <RouterLink
            :to="`/users/${authStore.user.id}`"
            class="text-xs text-[#9AA4B2] hover:text-white transition"
          >
            查看我的公开主页 →
          </RouterLink>

          <button
            type="submit"
            :disabled="saving || !hasChanges"
            class="inline-flex items-center gap-2 h-10 rounded-xl bg-[#F3F5F8] px-6 text-sm font-semibold text-[#0B0D10] hover:bg-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="saving" class="h-4 w-4 animate-spin" />
            <Save v-else class="h-4 w-4" />
            <span>{{ saving ? '保存中...' : '保存修改' }}</span>
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
