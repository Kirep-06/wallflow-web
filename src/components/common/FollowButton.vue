<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, Loader2, Plus } from 'lucide-vue-next'
import { getFriendlyErrorMessage } from '@/api/errors'
import { userService } from '@/services/user'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import type { FollowActionResult } from '@/types/api'

const props = withDefaults(
  defineProps<{
    userId: string
    isFollowing: boolean
    size?: 'sm' | 'md'
  }>(),
  {
    size: 'md',
  },
)

const emit = defineEmits<{
  change: [result: FollowActionResult]
}>()

const authStore = useAuthStore()
const toast = useToastStore()
const router = useRouter()
const route = useRoute()

const loading = ref(false)
const hovered = ref(false)

/** 规范红线：本人直接隐藏关注按钮 */
const isSelf = computed(() => authStore.user?.id === props.userId)

async function handleToggle(): Promise<void> {
  if (loading.value || isSelf.value) return
  if (!authStore.isAuthenticated) {
    toast.info('请先登录后再关注创作者')
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  loading.value = true
  try {
    const result = props.isFollowing
      ? await userService.unfollowUser(props.userId)
      : await userService.followUser(props.userId)
    emit('change', result)
    void authStore.refreshProfile()
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <button
    v-if="!isSelf"
    type="button"
    :disabled="loading"
    class="inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-all duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
    :class="[
      size === 'sm' ? 'h-8 px-3.5 text-xs' : 'h-9 px-4 text-sm',
      isFollowing
        ? hovered
          ? 'bg-rose-500/12 text-rose-300 border border-rose-500/35'
          : 'bg-white/[0.06] text-[#D8DEE9] border border-white/[0.12] hover:border-white/20'
        : 'bg-[#F3F5F8] text-[#0B0D10] hover:bg-white border border-transparent',
    ]"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @click.stop="handleToggle"
  >
    <Loader2 v-if="loading" class="h-3.5 w-3.5 animate-spin" />
    <template v-else-if="isFollowing">
      <Check v-if="!hovered" class="h-3.5 w-3.5" />
      <span>{{ hovered ? '取消关注' : '已关注' }}</span>
    </template>
    <template v-else>
      <Plus class="h-3.5 w-3.5" />
      <span>关注</span>
    </template>
  </button>
</template>
