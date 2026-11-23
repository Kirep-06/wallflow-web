/**
 * 业务错误码字典与前端统一错误类（对齐 docs/api/errors.md）
 */

export const ErrorCode = {
  // 1xxxx 通用与鉴权
  INTERNAL_ERROR: 10001,
  BAD_REQUEST: 10002,
  UNAUTHORIZED: 10003,
  FORBIDDEN: 10004,
  NOT_FOUND: 10005,
  RATE_LIMITED: 10007,

  // 2xxxx 用户与账号
  USERNAME_EXISTS: 20001,
  INVALID_CREDENTIALS: 20002,
  USER_NOT_FOUND: 20003,
  REFRESH_TOKEN_INVALID: 20004,

  // 3xxxx 壁纸与上传
  UPLOAD_INVALID: 30001,
  WALLPAPER_NOT_FOUND: 30002,
  CATEGORY_OR_TAG_INVALID: 30003,
  WALLPAPER_DUPLICATE: 30004,

  // 4xxxx 关注关系
  CANNOT_FOLLOW_SELF: 40001,
  FOLLOW_LIMIT_EXCEEDED: 40002,

  // 5xxxx Feed 与热榜
  INVALID_CURSOR: 50001,

  // 6xxxx 互动体系
  COMMENT_NOT_FOUND: 60001,
  COMMENT_INVALID: 60002,
} as const

export class ApiError extends Error {
  readonly code: number
  readonly httpStatus: number

  constructor(code: number, msg: string, httpStatus = 400) {
    super(msg)
    this.name = 'ApiError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

const DEFAULT_ERROR_MESSAGES: Record<number, string> = {
  [ErrorCode.INTERNAL_ERROR]: '服务开小差了，请稍后重试',
  [ErrorCode.BAD_REQUEST]: '请求参数不合法',
  [ErrorCode.UNAUTHORIZED]: '未登录或登录已过期',
  [ErrorCode.FORBIDDEN]: '无权执行该操作',
  [ErrorCode.NOT_FOUND]: '资源不存在',
  [ErrorCode.RATE_LIMITED]: '请求过于频繁，请稍后再试',
  [ErrorCode.USERNAME_EXISTS]: '用户名已存在',
  [ErrorCode.INVALID_CREDENTIALS]: '用户名或密码错误',
  [ErrorCode.USER_NOT_FOUND]: '用户不存在',
  [ErrorCode.REFRESH_TOKEN_INVALID]: '登录已失效，请重新登录',
  [ErrorCode.UPLOAD_INVALID]: '图片校验未通过（格式、体积或分辨率不符合要求）',
  [ErrorCode.WALLPAPER_NOT_FOUND]: '壁纸不存在或已被删除',
  [ErrorCode.CATEGORY_OR_TAG_INVALID]: '分类或标签不合法',
  [ErrorCode.WALLPAPER_DUPLICATE]: '该壁纸已发布，请勿重复提交',
  [ErrorCode.CANNOT_FOLLOW_SELF]: '不能关注自己',
  [ErrorCode.FOLLOW_LIMIT_EXCEEDED]: '关注人数已达上限（最多 2000 人）',
  [ErrorCode.INVALID_CURSOR]: '列表已更新，正在重新加载',
  [ErrorCode.COMMENT_NOT_FOUND]: '评论不存在或已被删除',
  [ErrorCode.COMMENT_INVALID]: '评论内容不能为空且不超过 500 字符',
}

export function getFriendlyErrorMessage(err: unknown, fallback = '操作失败，请稍后重试'): string {
  if (err instanceof ApiError) {
    if (err.httpStatus === 503 && !err.message) {
      return '图片存储服务暂未开启，请先配置对象存储'
    }
    return err.message || DEFAULT_ERROR_MESSAGES[err.code] || fallback
  }
  if (err instanceof Error && err.message) {
    return err.message
  }
  return fallback
}
