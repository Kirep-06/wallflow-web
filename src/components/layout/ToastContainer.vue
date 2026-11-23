<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-vue-next'
import { useToastStore } from '@/stores/toast'

const toastStore = useToastStore()
</script>

<template>
  <Teleport to="body">
    <div
      class="pointer-events-none fixed top-20 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4"
    >
      <TransitionGroup
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 -translate-y-2 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 -translate-y-2 scale-95"
      >
        <div
          v-for="item in toastStore.items"
          :key="item.id"
          class="pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm shadow-2xl backdrop-blur-xl"
          :class="{
            'border-emerald-500/30 bg-[#111918]/92 text-emerald-100': item.type === 'success',
            'border-sky-400/30 bg-[#111722]/92 text-sky-100': item.type === 'info',
            'border-amber-400/30 bg-[#1D1911]/92 text-amber-100': item.type === 'warning',
            'border-rose-500/35 bg-[#1F1217]/92 text-rose-100': item.type === 'error',
          }"
        >
          <CheckCircle2 v-if="item.type === 'success'" class="h-4 w-4 shrink-0 text-emerald-400" />
          <Info v-else-if="item.type === 'info'" class="h-4 w-4 shrink-0 text-sky-400" />
          <TriangleAlert v-else-if="item.type === 'warning'" class="h-4 w-4 shrink-0 text-amber-400" />
          <AlertCircle v-else class="h-4 w-4 shrink-0 text-rose-400" />
          <span class="leading-snug">{{ item.text }}</span>
          <button
            type="button"
            class="ml-1 rounded p-0.5 opacity-65 hover:opacity-100 transition cursor-pointer"
            @click="toastStore.dismiss(item.id)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
