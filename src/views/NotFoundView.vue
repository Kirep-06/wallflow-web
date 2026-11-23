<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
</script>

<template>
  <section class="gallery-container py-16">
    <div class="mx-auto max-w-xl">
      <EmptyState
        title="404 · 页面走丢了"
        description="你访问的页面不存在或已被移动，回到 WallFlow 画廊继续探索高清壁纸吧。"
      >
        <template #icon>
          <Compass class="h-6 w-6 text-sky-400" />
        </template>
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
  </section>
</template>
