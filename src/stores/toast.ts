import { ref } from 'vue'
import { defineStore } from 'pinia'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void | Promise<void>
}

export interface ToastMessage {
  id: number
  type: ToastType
  text: string
  action?: ToastAction
}

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastMessage[]>([])
  let seq = 1

  function show(
    text: string,
    type: ToastType = 'info',
    duration = 3000,
    action?: ToastAction,
  ): void {
    const id = seq++
    items.value.push({ id, type, text, action })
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
    success: (text: string, action?: ToastAction) => show(text, 'success', action ? 4500 : 3000, action),
    info: (text: string, action?: ToastAction) => show(text, 'info', action ? 4500 : 3000, action),
    warning: (text: string) => show(text, 'warning'),
    error: (text: string) => show(text, 'error', 3800),
  }
})
