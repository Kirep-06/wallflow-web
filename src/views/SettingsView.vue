<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Camera, Check, Loader2, RotateCcw, Save } from 'lucide-vue-next'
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
      <div class="border-b border-white/[0.06] pb-4">
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-ink">个人设置</h1>
      </div>

      <form
        v-if="authStore.user"
        class="rounded-xl border border-white/[0.08] bg-surface p-6 sm:p-8 space-y-6"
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
              aria-label="更换头像"
              title="更换头像"
              class="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-surface-elevated text-ink hover:bg-ink hover:text-canvas transition-colors cursor-pointer shadow-lg"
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
            <h2 class="text-sm font-medium text-ink">头像</h2>
            <p class="text-xs leading-relaxed text-ink-muted">
              支持 JPG、PNG、WebP，大小 5 MB 以内，推荐正方形图片。
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                :disabled="saving"
                class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-ink hover:bg-white/[0.1] transition-colors cursor-pointer"
                @click="avatarInputRef?.click()"
              >
                <Camera class="h-3.5 w-3.5" />
                <span>选择新头像</span>
              </button>
              <button
                v-if="displayAvatarSrc"
                type="button"
                :disabled="saving"
                class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.08] px-3 text-xs text-ink-muted hover:bg-white/[0.05] hover:text-ink transition-colors cursor-pointer"
                @click="handleRestoreDefaultAvatar"
              >
                <RotateCcw class="h-3.5 w-3.5" />
                <span>移除头像</span>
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
          <label for="set-username" class="block text-sm font-medium text-ink-muted mb-1.5">
            登录用户名
          </label>
          <input
            id="set-username"
            :value="`@${authStore.user.username}`"
            type="text"
            disabled
            class="w-full h-10 rounded-lg border border-white/[0.06] bg-canvas/70 px-3.5 text-sm text-ink-subtle cursor-not-allowed"
          />
        </div>

        <!-- 昵称 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="set-nickname" class="text-sm font-medium text-ink-muted">
              展示昵称 <span class="text-rose-400">*</span>
            </label>
            <span class="text-xs tabular-nums text-ink-subtle">{{ nickname.trim().length }} / 32</span>
          </div>
          <input
            id="set-nickname"
            v-model="nickname"
            type="text"
            maxlength="32"
            :disabled="saving"
            placeholder="输入你的创作者昵称"
            class="w-full h-10 rounded-lg border border-white/[0.1] bg-canvas px-3.5 text-sm text-ink placeholder-ink-subtle focus:border-white/35 transition-colors"
          />
        </div>

        <!-- 简介 -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label for="set-bio" class="text-sm font-medium text-ink-muted">个人简介</label>
            <span class="text-xs tabular-nums text-ink-subtle">{{ bio.length }} / 200</span>
          </div>
          <textarea
            id="set-bio"
            v-model="bio"
            rows="4"
            maxlength="200"
            :disabled="saving"
            placeholder="介绍一下你偏爱的壁纸风格或创作方向"
            class="w-full resize-none rounded-lg border border-white/[0.1] bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder-ink-subtle focus:border-white/35 transition-colors"
          />
        </div>

        <!-- 上传头像进度条 -->
        <div
          v-if="saving && pendingAvatarFile"
          class="rounded-lg border border-white/[0.12] bg-canvas p-3 space-y-1.5"
        >
          <div class="flex justify-between text-xs text-ink">
            <span>正在上传新头像...</span>
            <span class="tabular-nums">{{ uploadPercent }}%</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              class="h-full rounded-full bg-ink transition-[width] duration-150"
              :style="{ width: `${uploadPercent}%` }"
            />
          </div>
        </div>

        <div
          v-if="formError"
          class="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {{ formError }}
        </div>

        <div class="flex items-center justify-between gap-3 pt-2">
          <RouterLink
            :to="`/users/${authStore.user.id}`"
            class="text-xs text-ink-muted hover:text-ink transition-colors"
          >
            查看我的公开主页 →
          </RouterLink>

          <button
            type="submit"
            :disabled="saving || !hasChanges"
            class="inline-flex items-center gap-2 h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-canvas hover:bg-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
