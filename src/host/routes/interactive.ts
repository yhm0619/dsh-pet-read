/**
 * 互动碎碎念：桌面 Helper 每 N 秒发来一张截图，宿主让视觉模型看一眼并随口说 1~2 句。
 *
 * 不决定语气与画面理解（归 host/interactive）；不自己截图（只有桌面 Helper 有静默截屏能力）。
 * 文本写进 S 的 `pets.<id>.say`——与碎碎念 / 投喂 / 对话回复共用同一个气泡叶子，前端不需要新通道。
 * @module dsh-pet/src/host/routes/interactive
 */
import { readAllConfig } from '../config.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';
import type { RouteResult } from '../http.ts';
import { failResult, invalidJson, methodNotAllowed, okResult } from './result.ts';

/** data URL 的长度上限：接近宿主请求体上限，再大的图也不会是屏幕截图。 */
const MAX_IMAGE_CHARS = 8_000_000;

/** 只看 data URL 头，不接受任意字符串（防止被当成文件路径或远程地址）。 */
const IMAGE_PREFIX = /^data:image\/(?:jpeg|jpg|png|webp);base64,/i;

/** 互动碎碎念领域：未命中返回 undefined，命中返回应答。 */
export async function handleInteractiveRoutes(deps: PetRouteDeps, input: RouteInput): Promise<RouteResult | undefined> {
  const { body, method, rest, url } = input;
  if (rest !== 'interactive/tick') return undefined;
  if (method !== 'POST') return methodNotAllowed();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body ?? 'null');
  } catch {
    return invalidJson();
  }
  const o = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  const image = typeof o.image === 'string' ? o.image : '';
  if (!image || !IMAGE_PREFIX.test(image)) {
    return failResult('bad-request', '缺少截图：image 必须是 data:image/... 的 data URL');
  }
  if (image.length > MAX_IMAGE_CHARS) return failResult('bad-request', '截图过大');
  try {
    // surface 必填且由 requirePet 校验：只有桌面端能静默截屏，浏览器端发这个请求没有意义，
    // 也不该让它替桌面宠物写气泡。
    const who = deps.requirePet(url.searchParams, () => readAllConfig(deps.configPaths), { surface: true });
    if (!who.ok) return who.res;
    // 占用门禁：有锁时只有持锁者能驱动这只宠物，识屏气泡不该顶掉别人的演出。
    const blocked = deps.lockBlocked(who.petId, url.searchParams);
    if (blocked) return blocked;
    const sceneHash = typeof o.sceneHash === 'string' ? o.sceneHash : '';
    const result = await deps.interactive.tick({
      petId: who.petId,
      conf: who.conf,
      pet: who.pet,
      imageDataUrl: image,
      ...(sceneHash ? { sceneHash } : {}),
    });
    if (!result.ok) {
      // 视觉 key 没配 / 配置错 / 本轮与上一句太像：如实回失败实体，不伪造文案
      return failResult(result.reason === 'duplicate' ? 'duplicate' : result.reason, result.message ?? '识屏失败');
    }
    return okResult({ ok: true, text: result.text, ...(result.ts === undefined ? {} : { ts: result.ts }) });
  } catch (e) {
    return failResult('generate-error', e instanceof Error ? e.message : String(e));
  }
}
