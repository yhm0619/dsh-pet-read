/**
 * 互动碎碎念的对外出口：视觉生成（./comment）与状态编排（./store）。
 *
 * 路由层只依赖 {@link createInteractiveService}，不直接碰视觉接口细节；
 * 测试读纯函数时从这里取，避免深路径引用。
 * @module dsh-pet/src/host/interactive
 */
export {
  generateScreenComment,
  isVisionProvider,
  parseEnvText,
  resolveVisionSettings,
  trimComment,
  type ScreenCommentResult,
  type VisionProvider,
  type VisionSettings,
} from './comment.ts';
export {
  appendInteractiveMessage,
  createInteractiveService,
  INTERACTIVE_LOG_MAX,
  readInteractiveLog,
  type InteractiveDeps,
  type InteractiveLog,
  type InteractiveService,
  type InteractiveTickInput,
} from './store.ts';
