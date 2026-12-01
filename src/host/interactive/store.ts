/**
 * 互动碎碎念的状态与编排：串行闸门、画面指纹“发呆”判定、最近记录落盘、写回气泡。
 *
 * 纯生成逻辑在 ./comment；这里只管「一次识屏」的完整流程与进程内状态。
 * 依赖显式传入（配置路径、用户数据根、轮询快照、日志、环境查询），模块内不读全局。
 * 必须始终成立：同一只宠物同一时刻只有一次识屏在跑；记录只保留尾部若干条；
 * 写盘失败不影响气泡展示（记录只用于避免复读，不是功能本身）。
 * @module dsh-pet/src/host/interactive/store
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { composeSystemPrompt, petPersona } from '../persona.ts';
import type { EnvironmentFacts } from '../environment.ts';
import type { PollStateStore } from '../state.ts';
import type { FileLogger } from '../log-file.ts';
import { generateScreenComment, resolveVisionSettings, type ScreenCommentResult } from './comment.ts';

/** 每只宠物保留的互动记录条数（窗口只展示尾部；全量落盘但截断）。 */
export const INTERACTIVE_LOG_MAX = 40;

/** 互动记录：{ <petId>: { messages: [{text, ts}] } }。 */
export type InteractiveLog = Record<string, { messages: Array<{ text: string; ts: number }> }>;

/** 画面指纹「没明显变化」允许的位差（鼠标/光标闪一下不算换了画面）。 */
const IDLE_HASH_DISTANCE = 12;

/** 指纹持续不变到这个秒数，就按「发呆 / 看入神」处理。 */
const IDLE_SECONDS_THRESHOLD = 90;

/** 一次识屏请求的输入（宠物定位与配置由路由层取好）。 */
export interface InteractiveTickInput {
  /** 宠物 id（记录与状态叶子的键）。 */
  readonly petId: string;
  /** 所属条目的成品配置（人设、节奏、视觉接口都从这里读）。 */
  readonly conf: Record<string, unknown>;
  /** 该宠物的成品实例（实例级人设优先）。 */
  readonly pet: Record<string, unknown>;
  /** 截图 data URL（`data:image/...;base64,...`）。 */
  readonly imageDataUrl: string;
  /** 16×9 画面指纹；缺省 = 不做发呆判定。 */
  readonly sceneHash?: string;
}

/** 识屏服务：路由层只依赖这一个方法。 */
export interface InteractiveService {
  /** 跑一次识屏：生成 1~2 句写进气泡，并记录；失败给出可读原因。 */
  tick(input: InteractiveTickInput): Promise<ScreenCommentResult & { ts?: number }>;
  /** 互动记录文件路径（排障用）。 */
  readonly logPath: string;
}

/** {@link createInteractiveService} 的依赖。 */
export interface InteractiveDeps {
  /** 用户数据根（记录文件落这里）。 */
  readonly userRoot: string;
  /** 轮询快照：识屏结果写 `pets.<id>.say`，与碎碎念/对话共用同一个气泡叶子。 */
  readonly state: PollStateStore;
  /** 插件日志出口。 */
  readonly log: FileLogger;
  /** 查此刻城市与天气；失败不影响识屏（只是少了环境背景）。 */
  readonly environment: (opts?: { fresh?: boolean; city?: string }) => Promise<EnvironmentFacts>;
}

/** 读互动记录；文件不存在/损坏 → 空记录（不阻塞窗口打开）。 */
export async function readInteractiveLog(path: string): Promise<InteractiveLog> {
  try {
    const raw = await readFile(path, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as InteractiveLog) : {};
  } catch {
    return {};
  }
}

/** 互动写操作串行队列（窗口 tick 与历史读并发时防交错写盘）。 */
let interactiveQueue: Promise<void> = Promise.resolve();

/** 把一次写操作排进串行队列；失败不打断后续。 */
function withInteractiveLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = interactiveQueue.then(fn, fn);
  interactiveQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** 追加一条互动消息并落盘（每只宠物只保留尾部 INTERACTIVE_LOG_MAX 条）。 */
export async function appendInteractiveMessage(path: string, petId: string, text: string, ts: number): Promise<void> {
  await withInteractiveLock(async () => {
    const log = await readInteractiveLog(path);
    const list = Array.isArray(log[petId]?.messages) ? log[petId].messages : [];
    list.push({ text, ts });
    log[petId] = { messages: list.slice(-INTERACTIVE_LOG_MAX) };
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(log, null, 2), 'utf8');
  });
}

/** 两个画面指纹的汉明距离；长度不同视为换了画面（返回 Infinity）。 */
function hashDistance(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d += 1;
  return d;
}

/**
 * 造识屏服务。
 *
 * @param deps - 用户数据根、快照、日志与环境查询。
 * @returns 只有 {@link InteractiveService.tick} 与记录路径。
 */
export function createInteractiveService(deps: InteractiveDeps): InteractiveService {
  const logPath = join(deps.userRoot, 'interactive.json');
  /** 同一只宠物的识屏串行：定时器与手动触发重叠时第二个请求直接 busy。 */
  const inflight = new Set<string>();
  /** 画面指纹 → 首次出现时间：用于判断「屏幕太久没明显变化」（发呆/看入神）。 */
  const idle = new Map<string, { hash: string; since: number }>();

  /** 人设 + 名字 + 时间 + 环境：与碎碎念/对话同一个拼装点。 */
  async function systemPromptFor(input: InteractiveTickInput): Promise<string> {
    let env: EnvironmentFacts | undefined;
    try {
      env = await deps.environment();
    } catch {
      // 环境查不到只是少了「你在哪、外面什么天」，不带也能说
    }
    return composeSystemPrompt({
      prompt: petPersona(input.conf, input.pet),
      name: String(input.pet.name ?? ''),
      id: input.petId,
      now: new Date(),
      ...(env === undefined ? {} : { env }),
    });
  }

  return {
    logPath,
    async tick(input) {
      const { petId } = input;
      // 让出的第一条判定放在最前：重复请求不该再花一次视觉调用（也不该写第二次气泡）
      if (inflight.has(petId)) {
        return { ok: false, reason: 'duplicate', message: '上一次识屏还没结束' };
      }
      inflight.add(petId);
      try {
        const settings = await resolveVisionSettings(input.conf);
        if (!settings.apiKey) {
          return {
            ok: false,
            reason: 'vision-missing',
            message: '未配置视觉模型 API Key（设置页「视觉模型 API Key」/ ZHIPU_API_KEY / interactiveVisionEnvFile）',
          };
        }
        let idleSeconds = 0;
        if (input.sceneHash) {
          const prev = idle.get(petId);
          if (prev && hashDistance(prev.hash, input.sceneHash) <= IDLE_HASH_DISTANCE) {
            idleSeconds = Math.max(0, Math.round((Date.now() - prev.since) / 1000));
          } else {
            idle.set(petId, { hash: input.sceneHash, since: Date.now() });
          }
        } else {
          idle.delete(petId);
        }
        const log = await readInteractiveLog(logPath);
        const recent = (Array.isArray(log[petId]?.messages) ? log[petId].messages : []).slice(-5).map((m) => m.text);
        const result = await generateScreenComment({
          system: await systemPromptFor(input),
          imageDataUrl: input.imageDataUrl,
          settings,
          recent,
          idleSeconds: idleSeconds >= IDLE_SECONDS_THRESHOLD ? idleSeconds : 0,
        });
        if (!result.ok) return result;
        const ts = Date.now();
        // 与碎碎念/对话共用同一个 say 叶子 → 前端现有的气泡链路直接展示。
        // anim:false = 只弹气泡，不联动 events.whisper 动画（识屏吐槽不该把宠物正在做的事顶掉）。
        deps.state.writePet(petId, 'say', { text: result.text, anim: false });
        await appendInteractiveMessage(logPath, petId, result.text, ts).catch(() => {
          /* 记录只用于避免连续重复；写失败不影响本次展示 */
        });
        deps.log.info('[dsh-pet] 互动碎碎念 pet=' + petId + ' idle=' + idleSeconds + 's：' + result.text);
        return { ok: true, text: result.text, ts };
      } catch (e) {
        return { ok: false, reason: 'generate-error', message: e instanceof Error ? e.message : String(e) };
      } finally {
        inflight.delete(petId);
      }
    },
  };
}
