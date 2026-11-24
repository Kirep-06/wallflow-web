/**
 * OpenAPI 0.7.0-m7 唯一类型契约（严格对齐 docs/api/openapi.yaml）
 * 跨端协议红线：所有 64 位整数主键 ID 字段统一声明为 string，严禁使用 number。
 */

export interface ApiEnvelope<T> {
  code: number
  msg: string
  data: T
}

export interface PageData<T> {
  items: T[]
  next_cursor: string
  has_more: boolean
}

export interface CursorPageParams {
  cursor?: string
  limit?: number
}

// ==================== Auth & User (M1) ====================

export interface RegisterRequest {
  username: string
  password: string
  nickname?: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface RefreshRequest {
  refresh_token: string
}

export interface PatchProfileRequest {
  nickname?: string
  bio?: string
  avatar_key?: string
}

export interface TokenPair {
  access_token: string
  refresh_token: string
  token_type: 'Bearer'
  expires_in: number
}

export interface UserProfile {
  id: string
  username: string
  nickname: string
  avatar_url: string
  bio: string
  following_count: number
  follower_count: number
  wallpaper_count: number
  created_at: string
}

export interface PublicUserProfile extends UserProfile {
  is_following: boolean
}

export type UserPublicProfile = PublicUserProfile

export interface AuthResult extends TokenPair {
  user: UserProfile
}

// ==================== Category & Tag (M2) ====================

export interface CategoryItem {
  id: string
  parent_id?: string
  slug: string
  name: string
  description?: string
  sort_no: number
  /** 可选分类图标 URL（后台配置后自动生效） */
  icon_url?: string
  wallpaper_count?: number
  weekly_new_count?: number
  download_count?: number
}

export interface CategoryList {
  items: CategoryItem[]
}

export interface TagItem {
  id: string
  name: string
  use_count: number
  /** 可选标签图标 URL（后续后台配置后自动生效） */
  icon_url?: string
}

export interface TagList {
  items: TagItem[]
}

// ==================== Upload (M2) ====================

export type UploadScene = 'wallpaper' | 'avatar'

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp'

export interface UploadTokenRequest {
  scene: UploadScene
  content_type: AllowedImageMime
  file_size: number
}

export interface UploadTokenResult {
  upload_token: string
  upload_url: string
  object_key: string
  expires_in: number
  max_size_bytes: number
}

// ==================== Wallpaper (M2 / M3 / M5 / M7) ====================

/** 1-横屏 2-竖屏 3-方图 */
export type WallpaperOrientation = 1 | 2 | 3

export interface WallpaperAuthor {
  id: string
  username: string
  nickname: string
  avatar_url: string
  is_following?: boolean
}

export interface WallpaperImageItem {
  id: string
  sort_no: number
  thumb_url: string
  raw_url: string
  width: number
  height: number
  orientation: WallpaperOrientation
  is_4k: boolean
  size_bytes: number
  mime: string
}

export interface CreateWallpaperRequest {
  title: string
  description?: string
  category_id: string
  tags?: string[]
  object_key?: string
  object_keys?: string[]
}

export interface WallpaperSummary {
  id: string
  title: string
  /** 帖子描述 */
  description?: string
  thumb_url: string
  width: number
  height: number
  orientation: WallpaperOrientation
  is_4k: boolean
  view_count?: number
  hot_score?: number
  like_count: number
  fav_count: number
  download_count: number
  comment_count: number
  is_liked: boolean
  is_favorited: boolean
  category: CategoryItem
  images?: WallpaperImageItem[]
  author: WallpaperAuthor
  created_at: string
}

export interface WallpaperDetail extends WallpaperSummary {
  description: string
  raw_url: string
  size_bytes: number
  mime: AllowedImageMime
  tags: TagItem[]
}

export interface ListWallpapersParams extends CursorPageParams {
  category_id?: string
  tag_id?: string
}

export type HotFeedResult =
  | { notModified: true }
  | { notModified: false; page: PageData<WallpaperSummary>; etag: string }

// ==================== Follow (M4) ====================

export interface FollowActionResult {
  is_following: boolean
  follower_count: number
}

export interface FollowUserItem {
  id: string
  username: string
  nickname: string
  avatar_url: string
  bio: string
  follower_count: number
  is_following: boolean
}

// ==================== Interaction & Comment (M6) ====================

export interface LikeActionResult {
  is_liked: boolean
}

export interface FavoriteActionResult {
  is_favorited: boolean
}

export interface CreateCommentRequest {
  content: string
}

export interface CommentItem {
  id: string
  wallpaper_id: string
  content: string
  author: WallpaperAuthor
  created_at: string
}
