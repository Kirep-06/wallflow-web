<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
</script>

<template>
  <section class="gallery-container py-16">
    <div class="mx-auto max-w-xl">
      <EmptyState
        title="404 · 页面走丢了"
        description="你访问的页面不存在或已被移动，回到 WallFlow 继续探索高清作品吧。"
      >
        <template #icon>
          <Compass class="h-5 w-5 text-ink-muted" />
        </template>
        <template #action>
          <RouterLink
            to="/"
            class="inline-flex items-center h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors"
          >
            返回首页发现
          </RouterLink>
        </template>
      </EmptyState>
    </div>
  </section>
</template>
