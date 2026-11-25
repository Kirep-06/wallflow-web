import type { AllowedImageMime, WallpaperOrientation } from '@/types/api'

export const ALLOWED_IMAGE_MIMES: readonly AllowedImageMime[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

export const WALLPAPER_MAX_BYTES = 20 * 1024 * 1024
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024

export function formatCount(value: number): string {
  const n = Math.max(0, Math.floor(value))
  if (n >= 10000) {
    return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}w`
  }
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1)}k`
  }
  return String(n)
}

export function formatHotScore(score: number): string {
  if (!Number.isFinite(score) || score <= 0) return '0'
  if (score >= 100) return formatCount(score)
  if (score >= 10) return score.toFixed(1)
  return score.toFixed(2)
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatRelativeTime(isoString: string): string {
  const target = new Date(isoString).getTime()
  if (Number.isNaN(target)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - target) / 1000))
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)} 天前`
  const d = new Date(target)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function formatFullDate(isoString: string): string {
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatOrientation(orientation: WallpaperOrientation): string {
  switch (orientation) {
    case 1:
      return '横屏'
    case 2:
      return '竖屏'
    case 3:
      return '方图'
  }
}

export function formatMimeLabel(mime: AllowedImageMime): string {
  switch (mime) {
    case 'image/webp':
      return 'WEBP'
    case 'image/png':
      return 'PNG'
    case 'image/jpeg':
      return 'JPEG'
  }
}

export function computeOrientation(width: number, height: number): WallpaperOrientation {
  const ratio = width / Math.max(1, height)
  if (ratio > 1.08) return 1
  if (ratio < 0.92) return 2
  return 3
}

/** 信息流单图展示比例钳制：w/h 限制在 [0.6, 2.2]，防止超长/超宽图破坏排版 */
export function clampPostAspectRatio(width: number, height: number): {
  ratio: number
  badge: '' | '长图' | '超宽图'
} {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  const raw = w / h
  const ratio = Math.min(2.2, Math.max(0.6, raw))
  let badge: '' | '长图' | '超宽图' = ''
  if (h / w > 1.8) {
    badge = '长图'
  } else if (raw > 2.4) {
    badge = '超宽图'
  }
  return { ratio, badge }
}

/** 瀑布流网格高度比钳制：h/w 限制在 [0.45, 1.85]，兼顾零 CLS 与多列均衡 */
export function clampWaterfallHeightRatio(width: number, height: number): number {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  return Math.min(1.85, Math.max(0.45, h / w))
}

export interface LocalImageInspection {
  width: number
  height: number
  orientation: WallpaperOrientation
  aspectRatio: number
  errors: string[]
}

const IMAGE_MIN_EDGE = 100
const IMAGE_MAX_EDGE = 16384
const IMAGE_MAX_PIXELS = 100_000_000

/**
 * 浏览器端图片预检（与后端安全底线校验完全对齐）
 * 注意：内部创建与释放临时 ObjectURL，避免内存泄漏
 */
export function inspectLocalImage(
  file: File,
  scene: 'wallpaper' | 'avatar',
): Promise<LocalImageInspection> {
  return new Promise((resolve) => {
    const errors: string[] = []
    if (!ALLOWED_IMAGE_MIMES.includes(file.type as AllowedImageMime)) {
      errors.push('仅支持 JPG、PNG、WebP 格式图片')
    }
    const maxBytes = scene === 'wallpaper' ? WALLPAPER_MAX_BYTES : AVATAR_MAX_BYTES
    if (file.size > maxBytes) {
      errors.push(`文件体积超过上限（最大 ${scene === 'wallpaper' ? '20 MiB' : '5 MiB'}）`)
    }

    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      const width = img.naturalWidth
      const height = img.naturalHeight
      URL.revokeObjectURL(objectUrl)

      if (scene === 'wallpaper') {
        if (
          width < IMAGE_MIN_EDGE ||
          height < IMAGE_MIN_EDGE ||
          width > IMAGE_MAX_EDGE ||
          height > IMAGE_MAX_EDGE ||
          width * height > IMAGE_MAX_PIXELS
        ) {
          errors.push(`图片分辨率需在 100×100 至 16384×16384 且总像素不超过 1 亿（当前 ${width}×${height}）`)
        }
      } else {
        if (width < 100 || height < 100 || width > 4096 || height > 4096) {
          errors.push(`头像分辨率需在 100×100 至 4096×4096 之间（当前 ${width}×${height}）`)
        }
      }

      resolve({
        width,
        height,
        orientation: computeOrientation(width, height),
        aspectRatio: Number((width / Math.max(1, height)).toFixed(2)),
        errors,
      })
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      errors.push('无法解析图片内容，请确认文件未损坏')
      resolve({
        width: 0,
        height: 0,
        orientation: 1,
        aspectRatio: 1,
        errors,
      })
    }

    img.src = objectUrl
  })
}

export function getUtf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length
}
