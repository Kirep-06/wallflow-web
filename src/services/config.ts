/**
 * 全局数据源开关：
 * - 第二阶段默认 false（直连真实 Go 后端 /api/v1，经 Vite 代理或 VITE_API_BASE_URL）；
 * - 如需离线演示，在 .env 中设置 VITE_USE_MOCK=true 即可切换为本地演示引擎。
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

/** 仅在显式开启 VITE_USE_MOCK=true 时按需加载演示引擎，生产构建自动 Tree-Shaking 剔除 */
export async function loadMockEngine() {
  const mod = await import('@/mocks/mockEngine')
  return mod.mockEngine
}
