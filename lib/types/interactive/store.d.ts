import type { EnvironmentFacts } from '../environment.ts';
import type { PollStateStore } from '../state.ts';
import type { FileLogger } from '../log-file.ts';
import { type ScreenCommentResult } from './comment.ts';
/** 每只宠物保留的互动记录条数（窗口只展示尾部；全量落盘但截断）。 */
export declare const INTERACTIVE_LOG_MAX = 40;
/** 互动记录：{ <petId>: { messages: [{text, ts}] } }。 */
export type InteractiveLog = Record<string, {
    messages: Array<{
        text: string;
        ts: number;
    }>;
}>;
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
    tick(input: InteractiveTickInput): Promise<ScreenCommentResult & {
        ts?: number;
    }>;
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
    readonly environment: (opts?: {
        fresh?: boolean;
        city?: string;
    }) => Promise<EnvironmentFacts>;
}
/** 读互动记录；文件不存在/损坏 → 空记录（不阻塞窗口打开）。 */
export declare function readInteractiveLog(path: string): Promise<InteractiveLog>;
/** 追加一条互动消息并落盘（每只宠物只保留尾部 INTERACTIVE_LOG_MAX 条）。 */
export declare function appendInteractiveMessage(path: string, petId: string, text: string, ts: number): Promise<void>;
/**
 * 造识屏服务。
 *
 * @param deps - 用户数据根、快照、日志与环境查询。
 * @returns 只有 {@link InteractiveService.tick} 与记录路径。
 */
export declare function createInteractiveService(deps: InteractiveDeps): InteractiveService;
