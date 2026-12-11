# WallFlow 前端

UGC 图片社区（主打高清壁纸与套图）的 Web 前端 SPA，基于 Vue 3、TypeScript、Pinia 与 Tailwind CSS 构建，覆盖 11 个核心页面并与 Go 后端 32 个 RESTful 接口端到端联调。

[![Vue 3](https://img.shields.io/badge/Vue-3.5-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4.1-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-wall.kirep.top-10B981)](https://wall.kirep.top)

- 线上地址：<https://wall.kirep.top>
- 后端仓库：[Kirep-06/wallflow](https://github.com/Kirep-06/wallflow)
- 技术栈：Vue 3.5、TypeScript 5.8、Vue Router 4、Pinia 3、Axios 1.8、Tailwind CSS v4、Vite 6、`lucide-vue-next`

## 核心工程特性

- **契约驱动与统一错误收口**：TypeScript 类型定义严格对齐后端 OpenAPI 契约，全量 64 位主键以 `string` 序列化传递避免 JS 整数精度丢失；封装 Axios 统一解包 `{ code, msg, data }` 信封，按业务错误码映射用户友好提示。
- **401 单飞刷新队列**：在 Axios 响应拦截器中维护共享 `refreshPromise`，多个并发请求同时遇到 Access Token 过期时仅触发一次 `/api/v1/auth/refresh`，刷新完成后自动重放挂起请求并更新会话凭证。
- **裸客户端直传防 JWT 泄露**：拆分独立的 `bareUploadClient` 直传对象存储，与携带 `Authorization` 拦截器的业务 Axios 实例物理隔离，避免凭证泄露与 CORS 冲突；上传前做画幅、体积预检并提供实时进度反馈。
- **弱 ETag / 304 协商缓存协同**：热门榜首屏请求携带 `If-None-Match` 并原样透传服务端 `304 Not Modified`，复用本地快照零载荷渲染，与后端 Redis Lua 侧短路逻辑协同降低带宽开销。
- **画廊体验与乐观交互**：落地画廊列表、1:1 可拖拽全屏灯箱、多图投稿与预览、点赞与收藏乐观更新及撤销提示；支持 `VITE_USE_MOCK=true` 离线演示模式，生产构建自动 Tree-Shaking 剔除 Mock 引擎。

## 目录结构

```text
src/
├── api/            # Axios 业务客户端（信封解包 / 401 单飞刷新 / 304 透传）、裸直传客户端与错误码字典
├── types/          # 与后端 OpenAPI 对齐的 TypeScript 契约类型
├── services/       # auth / wallpaper / user / interaction 业务接口层
├── stores/         # Pinia 状态管理（auth 双 Token 会话 / feed 元信息与热榜 ETag / toast 撤销队列）
├── router/         # 11 条全站路由与 requiresAuth / guestOnly 守卫
├── components/     # 布局导航、画廊卡片、全屏灯箱、评论区与通用交互组件
├── views/          # 发现 / 热门 / 关注 / 详情 / 投稿 / 创作者主页 / 收藏夹 / 设置 / 登录注册
├── utils/          # 本地图片预检、格式化与可选生产态统计上报
└── mocks/          # 仅离线演示模式按需加载的 Mock 引擎
```

## 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 准备环境变量（默认直连后端 http://127.0.0.1:8080，由 Vite 代理 /api 与 /healthz）
cp .env.example .env

# 3. 启动开发服务
npm run dev

# 类型检查与生产构建
npm run type-check
npm run build
```

如需无后端本地预览，在 `.env` 中设置 `VITE_USE_MOCK=true` 后重启 `npm run dev`。

## 许可证

[MIT](LICENSE)
