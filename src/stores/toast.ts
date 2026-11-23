import { ref } from 'vue'
import { defineStore } from 'pinia'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

export interface ToastMessage {
  id: number
  type: ToastType
  text: string
}

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastMessage[]>([])
  let seq = 1

  function show(text: string, type: ToastType = 'info', duration = 3000): void {
    const id = seq++
    items.value.push({ id, type, text })
    if (items.value.length > 4) {
      items.value.shift()
    }
    window.setTimeout(() => {
      dismiss(id)
    }, duration)
  }

  function dismiss(id: number): void {
    const idx = items.value.findIndex((t) => t.id === id)
    if (idx !== -1) {
      items.value.splice(idx, 1)
    }
  }

  return {
    items,
    show,
    dismiss,
    success: (text: string) => show(text, 'success'),
    info: (text: string) => show(text, 'info'),
    warning: (text: string) => show(text, 'warning'),
    error: (text: string) => show(text, 'error', 3800),
  }
})
