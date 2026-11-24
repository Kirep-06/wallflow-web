import type {
  AuthResult,
  CategoryItem,
  CommentItem,
  CreateWallpaperRequest,
  CursorPageParams,
  FavoriteActionResult,
  FollowActionResult,
  FollowUserItem,
  HotFeedResult,
  LikeActionResult,
  ListWallpapersParams,
  LoginRequest,
  PageData,
  PatchProfileRequest,
  PublicUserProfile,
  RegisterRequest,
  TagItem,
  UploadTokenRequest,
  UploadTokenResult,
  UserProfile,
  WallpaperDetail,
  WallpaperSummary,
} from '@/types/api'
import { ApiError, ErrorCode } from '@/api/errors'
import { computeIs4K, computeOrientation } from '@/utils/format'
import {
  createInitialComments,
  createInitialUsers,
  createInitialWallpapers,
  DEMO_USER_ID,
  MOCK_CATEGORIES,
  MOCK_TAGS,
  type MockUserRecord,
} from './dataset'

const DEFAULT_LIMIT = 16

function delay(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function encodeCursor(offset: number): string {
  return btoa(JSON.stringify({ o: offset }))
}

function decodeCursor(cursor?: string): number {
  if (!cursor) return 0
  try {
    const parsed = JSON.parse(atob(cursor)) as { o?: unknown }
    if (typeof parsed.o !== 'number' || !Number.isInteger(parsed.o) || parsed.o < 0) {
      throw new Error('bad cursor')
    }
    return parsed.o
  } catch {
    throw new ApiError(ErrorCode.INVALID_CURSOR, '分页游标无效', 400)
  }
}

function paginate<T>(all: T[], params?: CursorPageParams): PageData<T> {
  const limit = Math.min(50, Math.max(1, params?.limit ?? DEFAULT_LIMIT))
  const offset = decodeCursor(params?.cursor)
  const slice = all.slice(offset, offset + limit)
  const nextOffset = offset + slice.length
  const hasMore = nextOffset < all.length
  return {
    items: slice,
    next_cursor: hasMore ? encodeCursor(nextOffset) : '',
    has_more: hasMore,
  }
}

interface PendingUploadMeta {
  objectUrl: string
  width: number
  height: number
  sizeBytes: number
  mime: 'image/jpeg' | 'image/png' | 'image/webp'
  ownerId: string
}

/**
 * 内存有状态 Mock 引擎：100% 遵循 OpenAPI 0.7.0-m7 契约与后端业务规则
 */
class MockEngine {
  private users: MockUserRecord[]
  private wallpapers: WallpaperDetail[]
  private comments: CommentItem[]
  private categories: CategoryItem[] = [...MOCK_CATEGORIES]
  private tags: TagItem[] = MOCK_TAGS.map((t) => ({ ...t }))

  /** followerId -> ordered list of followeeIds (最新关注在前) */
  private followingMap = new Map<string, string[]>()
  /** userId -> ordered list of wallpaperIds (最新互动在前) */
  private likesMap = new Map<string, string[]>()
  private favoritesMap = new Map<string, string[]>()

  private pendingUploads = new Map<string, PendingUploadMeta>()
  private currentUserId: string | null = DEMO_USER_ID
  private nextWallpaperId = 20037
  private nextCommentId = 30013
  private nextUserId = 10009
  private nextTagId = 200
  private hotSnapshotVersion = 1795334400000

  constructor() {
    this.users = createInitialUsers()
    this.wallpapers = createInitialWallpapers(this.users)
    this.comments = createInitialComments(this.users)

    // 同步初始评论计数
    for (const wp of this.wallpapers) {
      wp.comment_count = this.comments.filter((c) => c.wallpaper_id === wp.id).length
    }

    // 初始化关注图谱（给演示账号预置 4 位关注创作者，让「关注」Tab 立即可用）
    this.followingMap.set('10001', ['10002', '10003', '10004', '10007'])
    this.followingMap.set('10002', ['10001', '10003', '10005', '10007'])
    this.followingMap.set('10003', ['10001', '10002', '10008'])
    this.followingMap.set('10004', ['10001', '10002', '10003'])
    this.followingMap.set('10005', ['10006', '10001'])
    this.followingMap.set('10006', ['10005', '10002'])
    this.followingMap.set('10007', ['10002', '10004'])
    this.followingMap.set('10008', ['10003', '10004'])

    // 初始化演示用户的点赞与收藏（让 /me/library 立即饱满丰富）
    this.likesMap.set('10001', ['20036', '20035', '20034', '20032', '20028', '20026', '20020', '20010'])
    this.favoritesMap.set('10001', ['20036', '20035', '20034', '20033', '20031', '20028'])

    this.recomputeUserWallpaperCounts()
  }

  private recomputeUserWallpaperCounts(): void {
    for (const u of this.users) {
      u.wallpaper_count = this.wallpapers.filter((w) => w.author.id === u.id).length
      const following = this.followingMap.get(u.id) ?? []
      if (u.id === DEMO_USER_ID) {
        u.following_count = following.length
      }
    }
  }

  private requireAuth(): MockUserRecord {
    if (!this.currentUserId) {
      throw new ApiError(ErrorCode.UNAUTHORIZED, '未登录或登录已过期', 401)
    }
    const user = this.users.find((u) => u.id === this.currentUserId)
    if (!user) {
      throw new ApiError(ErrorCode.UNAUTHORIZED, '未登录或登录已过期', 401)
    }
    return user
  }

  private toUserProfile(u: MockUserRecord): UserProfile {
    return {
      id: u.id,
      username: u.username,
      nickname: u.nickname,
      avatar_url: u.avatar_url,
      bio: u.bio,
      following_count: u.following_count,
      follower_count: u.follower_count,
      wallpaper_count: u.wallpaper_count,
      created_at: u.created_at,
    }
  }

  private isFollowing(viewerId: string | null, targetId: string): boolean {
    if (!viewerId || viewerId === targetId) return false
    return (this.followingMap.get(viewerId) ?? []).includes(targetId)
  }

  private toWallpaperSummary(wp: WallpaperDetail): WallpaperSummary {
    const viewerId = this.currentUserId
    const isLiked = viewerId ? (this.likesMap.get(viewerId) ?? []).includes(wp.id) : false
    const isFavorited = viewerId ? (this.favoritesMap.get(viewerId) ?? []).includes(wp.id) : false
    const authorRecord = this.users.find((u) => u.id === wp.author.id)
    const author = authorRecord
      ? {
          id: authorRecord.id,
          username: authorRecord.username,
          nickname: authorRecord.nickname,
          avatar_url: authorRecord.avatar_url,
        }
      : wp.author

    return {
      id: wp.id,
      title: wp.title,
      thumb_url: wp.thumb_url,
      width: wp.width,
      height: wp.height,
      orientation: wp.orientation,
      is_4k: wp.is_4k,
      like_count: wp.like_count,
      fav_count: wp.fav_count,
      download_count: wp.download_count,
      comment_count: wp.comment_count,
      is_liked: isLiked,
      is_favorited: isFavorited,
      category: wp.category,
      author,
      created_at: wp.created_at,
    }
  }

  private toWallpaperDetail(wp: WallpaperDetail): WallpaperDetail {
    const summary = this.toWallpaperSummary(wp)
    return {
      ...summary,
      description: wp.description,
      raw_url: wp.raw_url,
      size_bytes: wp.size_bytes,
      mime: wp.mime,
      tags: wp.tags.map((t) => ({ ...t })),
    }
  }

  /** 供导航栏演示态开关调用：无缝切换游客态 / 默认演示账号 */
  setDemoSession(loggedIn: boolean): UserProfile | null {
    this.currentUserId = loggedIn ? DEMO_USER_ID : null
    if (!loggedIn) return null
    const user = this.users.find((u) => u.id === DEMO_USER_ID)!
    return this.toUserProfile(user)
  }

  setCurrentUserByToken(token: string | null): void {
    if (!token) {
      this.currentUserId = null
      return
    }
    const match = /^mock_access_(\d+)$/.exec(token)
    if (match && this.users.some((u) => u.id === match[1])) {
      this.currentUserId = match[1]!
    } else {
      this.currentUserId = DEMO_USER_ID
    }
  }

  // ==================== Auth & Profile ====================

  async login(payload: LoginRequest): Promise<AuthResult> {
    await delay(180)
    const username = payload.username.trim()
    const user = this.users.find((u) => u.username.toLowerCase() === username.toLowerCase())
    if (!user || user.password !== payload.password) {
      throw new ApiError(ErrorCode.INVALID_CREDENTIALS, '用户名或密码错误', 401)
    }
    this.currentUserId = user.id
    return {
      access_token: `mock_access_${user.id}`,
      refresh_token: `mock_refresh_${user.id}.demo`,
      token_type: 'Bearer',
      expires_in: 7200,
      user: this.toUserProfile(user),
    }
  }

  async register(payload: RegisterRequest): Promise<AuthResult> {
    await delay(220)
    const username = payload.username.trim()
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(username)) {
      throw new ApiError(ErrorCode.BAD_REQUEST, '用户名需为 3~32 位字母、数字或下划线', 400)
    }
    if (this.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      throw new ApiError(ErrorCode.USERNAME_EXISTS, '用户名已存在', 409)
    }
    const id = String(this.nextUserId++)
    const nickname = payload.nickname?.trim() || username
    const created: MockUserRecord = {
      id,
      username,
      nickname,
      avatar_url: '',
      bio: '',
      following_count: 0,
      follower_count: 0,
      wallpaper_count: 0,
      created_at: new Date().toISOString(),
      password: payload.password,
    }
    this.users.push(created)
    this.followingMap.set(id, [])
    this.likesMap.set(id, [])
    this.favoritesMap.set(id, [])
    this.currentUserId = id
    return {
      access_token: `mock_access_${id}`,
      refresh_token: `mock_refresh_${id}.demo`,
      token_type: 'Bearer',
      expires_in: 7200,
      user: this.toUserProfile(created),
    }
  }

  async logout(): Promise<void> {
    await delay(80)
    this.currentUserId = null
  }

  async getMe(): Promise<UserProfile> {
    await delay(90)
    const user = this.requireAuth()
    return this.toUserProfile(user)
  }

  async patchMe(payload: PatchProfileRequest): Promise<UserProfile> {
    await delay(180)
    const user = this.requireAuth()
    if (payload.nickname !== undefined) {
      const trimmed = payload.nickname.trim()
      if (!trimmed || trimmed.length > 32) {
        throw new ApiError(ErrorCode.BAD_REQUEST, '昵称长度需在 1~32 字符之间', 400)
      }
      user.nickname = trimmed
    }
    if (payload.bio !== undefined) {
      if (payload.bio.length > 200) {
        throw new ApiError(ErrorCode.BAD_REQUEST, '简介不能超过 200 字符', 400)
      }
      user.bio = payload.bio.trim()
    }
    if (payload.avatar_key !== undefined) {
      if (payload.avatar_key === '') {
        user.avatar_url = ''
      } else {
        const uploaded = this.pendingUploads.get(payload.avatar_key)
        if (uploaded) {
          user.avatar_url = uploaded.objectUrl
        }
      }
    }
    return this.toUserProfile(user)
  }

  // ==================== Categories & Tags ====================

  async listCategories(): Promise<CategoryItem[]> {
    await delay(70)
    return this.categories.map((c) => ({ ...c }))
  }

  async listTags(params?: { q?: string; limit?: number }): Promise<TagItem[]> {
    await delay(80)
    const q = params?.q?.trim().toLowerCase() ?? ''
    const limit = Math.min(50, Math.max(1, params?.limit ?? 20))
    const filtered = q
      ? this.tags.filter((t) => t.name.toLowerCase().includes(q))
      : [...this.tags].sort((a, b) => b.use_count - a.use_count)
    return filtered.slice(0, limit).map((t) => ({ ...t }))
  }

  // ==================== Upload (Mock) ====================

  async createUploadToken(req: UploadTokenRequest): Promise<UploadTokenResult> {
    await delay(120)
    const user = this.requireAuth()
    const ext = req.content_type === 'image/png' ? 'png' : req.content_type === 'image/jpeg' ? 'jpg' : 'webp'
    const randHex = Math.random().toString(16).slice(2, 14)
    const folder = req.scene === 'avatar' ? 'avatars' : 'wallpapers'
    const objectKey = `${folder}/${user.id}/20261123/${randHex}.${ext}`
    return {
      upload_token: `mock-qiniu-token-${randHex}`,
      upload_url: 'https://upload.qiniup.com',
      object_key: objectKey,
      expires_in: 600,
      max_size_bytes: req.scene === 'avatar' ? 5 * 1024 * 1024 : 20 * 1024 * 1024,
    }
  }

  async simulateDirectUpload(params: {
    objectKey: string
    file: File
    width: number
    height: number
    onProgress?: (percent: number) => void
  }): Promise<void> {
    const user = this.requireAuth()
    const steps = [18, 42, 68, 89, 100]
    for (const pct of steps) {
      await delay(110)
      params.onProgress?.(pct)
    }
    const objectUrl = URL.createObjectURL(params.file)
    const mime = (
      params.file.type === 'image/png' || params.file.type === 'image/jpeg' || params.file.type === 'image/webp'
        ? params.file.type
        : 'image/webp'
    ) as 'image/jpeg' | 'image/png' | 'image/webp'

    this.pendingUploads.set(params.objectKey, {
      objectUrl,
      width: params.width || 3840,
      height: params.height || 2160,
      sizeBytes: params.file.size,
      mime,
      ownerId: user.id,
    })
  }

  // ==================== Wallpapers & Feeds ====================

  async listWallpapers(params?: ListWallpapersParams): Promise<PageData<WallpaperSummary>> {
    await delay(170)
    if (params?.category_id && params?.tag_id) {
      throw new ApiError(ErrorCode.BAD_REQUEST, 'category_id 与 tag_id 不可同时传入', 400)
    }
    let list = [...this.wallpapers]
    if (params?.category_id) {
      list = list.filter((w) => w.category.id === params.category_id)
    } else if (params?.tag_id) {
      list = list.filter((w) => w.tags.some((t) => t.id === params.tag_id))
    }
    const page = paginate(list, params)
    return {
      ...page,
      items: page.items.map((w) => this.toWallpaperSummary(w)),
    }
  }

  async listHotFeed(params?: CursorPageParams & { ifNoneMatch?: string; forceBump?: boolean }): Promise<HotFeedResult> {
    await delay(160)
    const limit = Math.min(50, Math.max(1, params?.limit ?? DEFAULT_LIMIT))
    const viewerPart = this.currentUserId ?? '0'
    if (params?.forceBump) {
      this.hotSnapshotVersion += 300000
    }
    const etag = `W/"hot-${this.hotSnapshotVersion}-l${limit}-u${viewerPart}"`

    if (!params?.cursor && params?.ifNoneMatch && params.ifNoneMatch === etag) {
      return { notModified: true }
    }

    const now = Date.now()
    const ranked = [...this.wallpapers]
      .map((w) => {
        const ageHours = Math.max(0.5, (now - new Date(w.created_at).getTime()) / 3600000)
        const rawScore = w.like_count * 3 + w.fav_count * 5 + w.download_count * 0.6 + w.comment_count * 8
        const gravityScore = rawScore / Math.pow(ageHours + 6, 0.85)
        return { w, gravityScore }
      })
      .sort((a, b) => b.gravityScore - a.gravityScore)
      .slice(0, 100)
      .map((item) => item.w)

    const page = paginate(ranked, params)
    return {
      notModified: false,
      etag: params?.cursor ? '' : etag,
      page: {
        ...page,
        items: page.items.map((w) => this.toWallpaperSummary(w)),
      },
    }
  }

  async listFollowingFeed(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    await delay(170)
    const me = this.requireAuth()
    const followingIds = new Set(this.followingMap.get(me.id) ?? [])
    const list = this.wallpapers.filter((w) => followingIds.has(w.author.id))
    const page = paginate(list, params)
    return {
      ...page,
      items: page.items.map((w) => this.toWallpaperSummary(w)),
    }
  }

  async getWallpaperDetail(id: string): Promise<WallpaperDetail> {
    await delay(130)
    const wp = this.wallpapers.find((w) => w.id === id)
    if (!wp) {
      throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    }
    return this.toWallpaperDetail(wp)
  }

  async createWallpaper(req: CreateWallpaperRequest): Promise<WallpaperDetail> {
    await delay(240)
    const me = this.requireAuth()
    const category = this.categories.find((c) => c.id === req.category_id)
    if (!category) {
      throw new ApiError(ErrorCode.CATEGORY_OR_TAG_INVALID, '分类不存在', 400)
    }
    const firstKey = req.object_keys?.[0] ?? req.object_key ?? ''
    const uploaded = this.pendingUploads.get(firstKey)
    if (!uploaded) {
      throw new ApiError(ErrorCode.UPLOAD_INVALID, '上传文件不存在或核验未通过', 400)
    }

    const resolvedTags: TagItem[] = []
    for (const rawName of (req.tags ?? []).slice(0, 5)) {
      const normalized = rawName.trim().toLowerCase()
      if (!normalized) continue
      let found = this.tags.find((t) => t.name === normalized)
      if (!found) {
        found = { id: String(this.nextTagId++), name: normalized, use_count: 1 }
        this.tags.push(found)
      } else {
        found.use_count += 1
      }
      if (!resolvedTags.some((t) => t.id === found!.id)) {
        resolvedTags.push({ ...found })
      }
    }

    const newWp: WallpaperDetail = {
      id: String(this.nextWallpaperId++),
      title: req.title.trim(),
      description: req.description?.trim() ?? '',
      thumb_url: uploaded.objectUrl,
      raw_url: uploaded.objectUrl,
      width: uploaded.width,
      height: uploaded.height,
      orientation: computeOrientation(uploaded.width, uploaded.height),
      is_4k: computeIs4K(uploaded.width, uploaded.height),
      size_bytes: uploaded.sizeBytes,
      mime: uploaded.mime,
      like_count: 0,
      fav_count: 0,
      download_count: 0,
      comment_count: 0,
      is_liked: false,
      is_favorited: false,
      category,
      tags: resolvedTags,
      author: {
        id: me.id,
        username: me.username,
        nickname: me.nickname,
        avatar_url: me.avatar_url,
      },
      created_at: new Date().toISOString(),
    }

    this.wallpapers.unshift(newWp)
    this.recomputeUserWallpaperCounts()
    this.hotSnapshotVersion += 1000
    return this.toWallpaperDetail(newWp)
  }

  async deleteWallpaper(id: string): Promise<void> {
    await delay(160)
    const me = this.requireAuth()
    const idx = this.wallpapers.findIndex((w) => w.id === id)
    if (idx === -1) {
      throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    }
    if (this.wallpapers[idx]!.author.id !== me.id) {
      throw new ApiError(ErrorCode.FORBIDDEN, '无权执行该操作', 403)
    }
    this.wallpapers.splice(idx, 1)
    this.comments = this.comments.filter((c) => c.wallpaper_id !== id)
    this.recomputeUserWallpaperCounts()
  }

  // ==================== User & Follow ====================

  async getUserPublicProfile(id: string): Promise<PublicUserProfile> {
    await delay(120)
    const target = this.users.find((u) => u.id === id)
    if (!target) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    return {
      ...this.toUserProfile(target),
      is_following: this.isFollowing(this.currentUserId, target.id),
    }
  }

  async listUserWallpapers(id: string, params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    await delay(140)
    if (!this.users.some((u) => u.id === id)) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    const list = this.wallpapers.filter((w) => w.author.id === id)
    const page = paginate(list, params)
    return {
      ...page,
      items: page.items.map((w) => this.toWallpaperSummary(w)),
    }
  }

  async followUser(targetId: string): Promise<FollowActionResult> {
    await delay(140)
    const me = this.requireAuth()
    if (me.id === targetId) {
      throw new ApiError(ErrorCode.CANNOT_FOLLOW_SELF, '不能关注自己', 400)
    }
    const target = this.users.find((u) => u.id === targetId)
    if (!target) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    const list = this.followingMap.get(me.id) ?? []
    if (!list.includes(targetId)) {
      list.unshift(targetId)
      this.followingMap.set(me.id, list)
      me.following_count += 1
      target.follower_count += 1
    }
    return {
      is_following: true,
      follower_count: target.follower_count,
    }
  }

  async unfollowUser(targetId: string): Promise<FollowActionResult> {
    await delay(140)
    const me = this.requireAuth()
    const target = this.users.find((u) => u.id === targetId)
    if (!target) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    const list = this.followingMap.get(me.id) ?? []
    const idx = list.indexOf(targetId)
    if (idx !== -1) {
      list.splice(idx, 1)
      me.following_count = Math.max(0, me.following_count - 1)
      target.follower_count = Math.max(0, target.follower_count - 1)
    }
    return {
      is_following: false,
      follower_count: target.follower_count,
    }
  }

  private toFollowUserItem(u: MockUserRecord): FollowUserItem {
    return {
      id: u.id,
      username: u.username,
      nickname: u.nickname,
      avatar_url: u.avatar_url,
      bio: u.bio,
      follower_count: u.follower_count,
      is_following: this.isFollowing(this.currentUserId, u.id),
    }
  }

  async listUserFollowing(id: string, params?: CursorPageParams): Promise<PageData<FollowUserItem>> {
    await delay(130)
    if (!this.users.some((u) => u.id === id)) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    const ids = this.followingMap.get(id) ?? []
    const items = ids
      .map((fid) => this.users.find((u) => u.id === fid))
      .filter((u): u is MockUserRecord => Boolean(u))
      .map((u) => this.toFollowUserItem(u))
    return paginate(items, params)
  }

  async listUserFollowers(id: string, params?: CursorPageParams): Promise<PageData<FollowUserItem>> {
    await delay(130)
    if (!this.users.some((u) => u.id === id)) {
      throw new ApiError(ErrorCode.USER_NOT_FOUND, '用户不存在', 404)
    }
    const followers: MockUserRecord[] = []
    for (const [uid, followees] of this.followingMap.entries()) {
      if (followees.includes(id)) {
        const found = this.users.find((u) => u.id === uid)
        if (found) followers.push(found)
      }
    }
    return paginate(
      followers.map((u) => this.toFollowUserItem(u)),
      params,
    )
  }

  // ==================== Interaction & Comments ====================

  async likeWallpaper(id: string): Promise<LikeActionResult> {
    await delay(100)
    const me = this.requireAuth()
    const wp = this.wallpapers.find((w) => w.id === id)
    if (!wp) throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    const list = this.likesMap.get(me.id) ?? []
    if (!list.includes(id)) {
      list.unshift(id)
      this.likesMap.set(me.id, list)
      wp.like_count += 1
    }
    return { is_liked: true }
  }

  async unlikeWallpaper(id: string): Promise<LikeActionResult> {
    await delay(100)
    const me = this.requireAuth()
    const wp = this.wallpapers.find((w) => w.id === id)
    const list = this.likesMap.get(me.id) ?? []
    const idx = list.indexOf(id)
    if (idx !== -1) {
      list.splice(idx, 1)
      if (wp) wp.like_count = Math.max(0, wp.like_count - 1)
    }
    return { is_liked: false }
  }

  async favoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    await delay(100)
    const me = this.requireAuth()
    const wp = this.wallpapers.find((w) => w.id === id)
    if (!wp) throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    const list = this.favoritesMap.get(me.id) ?? []
    if (!list.includes(id)) {
      list.unshift(id)
      this.favoritesMap.set(me.id, list)
      wp.fav_count += 1
    }
    return { is_favorited: true }
  }

  async unfavoriteWallpaper(id: string): Promise<FavoriteActionResult> {
    await delay(100)
    const me = this.requireAuth()
    const wp = this.wallpapers.find((w) => w.id === id)
    const list = this.favoritesMap.get(me.id) ?? []
    const idx = list.indexOf(id)
    if (idx !== -1) {
      list.splice(idx, 1)
      if (wp) wp.fav_count = Math.max(0, wp.fav_count - 1)
    }
    return { is_favorited: false }
  }

  async recordDownload(id: string): Promise<void> {
    const wp = this.wallpapers.find((w) => w.id === id)
    if (wp) {
      wp.download_count += 1
    }
  }

  async listMyFavorites(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    await delay(140)
    const me = this.requireAuth()
    const ids = this.favoritesMap.get(me.id) ?? []
    const list = ids
      .map((wid) => this.wallpapers.find((w) => w.id === wid))
      .filter((w): w is WallpaperDetail => Boolean(w))
    const page = paginate(list, params)
    return {
      ...page,
      items: page.items.map((w) => this.toWallpaperSummary(w)),
    }
  }

  async listMyLikes(params?: CursorPageParams): Promise<PageData<WallpaperSummary>> {
    await delay(140)
    const me = this.requireAuth()
    const ids = this.likesMap.get(me.id) ?? []
    const list = ids
      .map((wid) => this.wallpapers.find((w) => w.id === wid))
      .filter((w): w is WallpaperDetail => Boolean(w))
    const page = paginate(list, params)
    return {
      ...page,
      items: page.items.map((w) => this.toWallpaperSummary(w)),
    }
  }

  async listComments(wallpaperId: string, params?: CursorPageParams): Promise<PageData<CommentItem>> {
    await delay(120)
    if (!this.wallpapers.some((w) => w.id === wallpaperId)) {
      throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    }
    const list = this.comments
      .filter((c) => c.wallpaper_id === wallpaperId)
      .map((c) => {
        const u = this.users.find((item) => item.id === c.author.id)
        return u
          ? {
              ...c,
              author: {
                id: u.id,
                username: u.username,
                nickname: u.nickname,
                avatar_url: u.avatar_url,
              },
            }
          : c
      })
    return paginate(list, params)
  }

  async createComment(wallpaperId: string, content: string): Promise<CommentItem> {
    await delay(150)
    const me = this.requireAuth()
    const wp = this.wallpapers.find((w) => w.id === wallpaperId)
    if (!wp) throw new ApiError(ErrorCode.WALLPAPER_NOT_FOUND, '壁纸不存在或已被删除', 404)
    const trimmed = content.trim()
    if (!trimmed || trimmed.length > 500) {
      throw new ApiError(ErrorCode.COMMENT_INVALID, '评论内容不能为空且不超过 500 字符', 400)
    }
    const item: CommentItem = {
      id: String(this.nextCommentId++),
      wallpaper_id: wallpaperId,
      content: trimmed,
      author: {
        id: me.id,
        username: me.username,
        nickname: me.nickname,
        avatar_url: me.avatar_url,
      },
      created_at: new Date().toISOString(),
    }
    this.comments.unshift(item)
    wp.comment_count += 1
    return { ...item }
  }

  async deleteComment(commentId: string): Promise<void> {
    await delay(130)
    const me = this.requireAuth()
    const idx = this.comments.findIndex((c) => c.id === commentId)
    if (idx === -1) {
      throw new ApiError(ErrorCode.COMMENT_NOT_FOUND, '评论不存在或已被删除', 404)
    }
    const target = this.comments[idx]!
    const wp = this.wallpapers.find((w) => w.id === target.wallpaper_id)
    const canDelete = target.author.id === me.id || wp?.author.id === me.id
    if (!canDelete) {
      throw new ApiError(ErrorCode.FORBIDDEN, '无权执行该操作', 403)
    }
    this.comments.splice(idx, 1)
    if (wp) {
      wp.comment_count = Math.max(0, wp.comment_count - 1)
    }
  }
}

export const mockEngine = new MockEngine()
