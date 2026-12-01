/**
 * 「互动碎碎念」设置卡：看屏幕间隔、互动风格、视觉服务商 / 模型 / 接口地址 / API Key。
 *
 * 这些是**全局默认**（写在 main 条目顶层，写一次对所有宠物生效，含 pet pack），不随选中的宠物走；
 * 切换只改本地状态，随「保存」整包 PUT /config —— 保存后宿主会重启桌面 Helper，
 * 新间隔由 Helper 重新拉配置时生效（没有单独的「重排定时器」接口）。
 * 服务商预设与 host/interactive/comment.ts 的 VISION_PRESETS 是同一套默认值（客户端不能 import 宿主），
 * 改一处必须同步另一处。
 * @module dsh-pet/src/client/settings/interactive-card
 */
import type { FunctionComponent } from 'react';
import type { SettingsRuntime } from './runtime.ts';
/** 视觉服务商（与宿主白名单同一套取值）。 */
export type VisionProvider = 'zhipu' | 'doubao' | 'openai' | 'custom';
/** 换服务商时自动填的默认接口地址与模型；`custom` 留空让用户自己填。 */
export declare const VISION_PRESETS: Record<VisionProvider, {
    baseUrl: string;
    model: string;
}>;
/** 互动风格取值（与宿主校验同一套）。 */
export type InteractiveStyle = 'soft' | 'sharp' | 'persona';
/** 卡片的当前值。 */
export interface InteractiveValues {
    /** 看屏幕间隔（秒）：5~3600，宿主校验同一区间。 */
    intervalSec: number;
    style: InteractiveStyle;
    provider: VisionProvider;
    model: string;
    baseUrl: string;
    /** 视觉模型 API Key：空串 = 清除已保存的那把，回退环境变量 / .env。 */
    apiKey: string;
}
/** 卡片的输入。 */
export interface InteractiveCardProps {
    /** 保存中或配置未就绪：全部控件禁用。 */
    busy: boolean;
    values: InteractiveValues;
    /** 回传要改的字段（整段替换语义，只带改动的键）。 */
    onChange: (patch: Partial<InteractiveValues>) => void;
}
/**
 * 造「互动碎碎念」设置卡。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @returns 卡片组件。
 */
export declare function makeInteractiveCard(rt: SettingsRuntime): FunctionComponent<InteractiveCardProps>;
