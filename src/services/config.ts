/**
 * 全局数据源开关：第一阶段默认为 true（走契约对齐的本地演示引擎）；
 * 第二阶段接入真实后端时将 .env 中 VITE_USE_MOCK 设为 false 即可无缝切换。
 */
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
