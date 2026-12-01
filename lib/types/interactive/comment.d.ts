/** 配置里与视觉接口/节奏有关的字段（resolveVisionSettings 的成品）。 */
export interface VisionSettings {
    model: string;
    baseUrl: string;
    apiKey: string;
    maxChars: number;
    intervalSec: number;
    envFile: string;
    /** 互动风格：soft=软萌（默认）/ sharp=毒舌搭子 / persona=完全跟随人设 */
    style: 'soft' | 'sharp' | 'persona';
}
/** 视觉服务商白名单（与设置页下拉框同一套取值）。 */
export type VisionProvider = 'zhipu' | 'doubao' | 'openai' | 'custom';
/** 解析 KEY=VALUE 形式的 .env（忽略注释/空行/引号；不覆盖已存在的 process.env）。 */
export declare function parseEnvText(raw: string): Record<string, string>;
/** 服务商是否在白名单内。 */
export declare function isVisionProvider(value: unknown): value is VisionProvider;
/** 把配置 / 环境变量 / 本地 .env 收敛成一次视觉调用所需的设置（key 缺失时显式失败，不伪造）。 */
export declare function resolveVisionSettings(conf: Record<string, unknown>): Promise<VisionSettings>;
/**
 * 把模型回复收敛成「1~2 句、maxChars 字以内」：
 * 去换行/首尾引号；最多保留两句（避免小窗口装不下）；超长时优先在最近的句读处截断。
 */
export declare function trimComment(input: string, maxChars: number): string;
/** 视觉模型生成的失败原因：key 缺失单独区分（提示去配置），其余为接口/解析错误。 */
export type ScreenCommentResult = {
    ok: true;
    text: string;
} | {
    ok: false;
    reason: 'vision-missing' | 'config-error' | 'generate-error' | 'duplicate';
    message?: string;
};
/**
 * 调一次视觉模型，直接产出「随口吐槽」（不再描述画面）。
 * @param opts.system 人设（composeSystemPrompt 的成品）
 * @param opts.imageDataUrl 截图 data URL
 * @param opts.settings 视觉接口设置
 * @param opts.recent 最近几条互动（追加进 system，避免连续重复同一句）
 * @param opts.idleSeconds 画面指纹持续不变的秒数；>=90 秒按「发呆/看入神」处理
 */
export declare function generateScreenComment(opts: {
    system: string;
    imageDataUrl: string;
    settings: VisionSettings;
    recent: string[];
    idleSeconds?: number;
}): Promise<ScreenCommentResult>;
