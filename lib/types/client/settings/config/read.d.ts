import type { FontConfig, ModelSelection, Pet, PhysicsParams, Weights } from '../../../shared/types.ts';
/** 宿主返回的成品聚合：`main` 是大配置条目，其余键是文件定义的其他宠物条目。 */
export type MergedConfig = Record<string, Record<string, unknown>>;
/** 表单要吃的补丁；字段缺省表示「这次响应里没有可信值」。 */
export interface MainConfigPatch {
    /** main 条目的宠物列表（已深拷贝位置，可直接进编辑列表）。 */
    pets?: Pet[];
    /** 条目级人设正文，作为实例人设「留空时跟随什么」的预览。 */
    entryPrompt?: string;
    notificationsEnabled?: boolean;
    /** 前台聚焦时也提醒；缺省表示这次响应里没有可信值。 */
    notifyWhenFocused?: boolean;
    clickSoundEnabled?: boolean;
    whisperImageEnabled?: boolean;
    chatImageEnabled?: boolean;
    /** 对话动作联动开关；缺省表示这次响应里没有可信值。 */
    chatAnimationEnabled?: boolean;
    confineToScreen?: boolean;
    trayEnabled?: boolean;
    /** 手动播报开关：手动触发的碎碎念与对话回复；缺省表示这次响应里没有可信值。 */
    voiceEnabled?: boolean;
    /** 语音音色（`provider/音色` 限定 id；宿主只验形态，客户端原样展示）。 */
    voiceName?: string;
    /** 播放音量系数（0–1）；缺省表示这次响应里没有可信值。 */
    voiceVolume?: number;
    /** 周期碎碎念的语音开关；缺省表示这次响应里没有可信值。 */
    voiceWhisperEnabled?: boolean;
    /** 待办提醒的语音开关；缺省表示这次响应里没有可信值。 */
    voiceTodoEnabled?: boolean;
    /** 工作状态播报开关；缺省表示这次响应里没有可信值。 */
    voiceNotifyEnabled?: boolean;
    /** 语音识别实现 id；缺省表示这次响应里没有可信值。 */
    speechProvider?: string;
    /** 天气城市覆盖；空串 = 跟随 IP 自动定位（与缺省不同，空串是可信值）。 */
    environmentCity?: string;
    /** 物理参数：成品已按「内置默认 ← 用户层」填满，缺子键再用内置默认兜底一次。 */
    physics?: PhysicsParams;
    /** 字体：同物理参数。 */
    font?: FontConfig;
    /** 动作频率权重（main 条目）：缺省表示这次响应里没有可信值。 */
    animationWeights?: Weights;
    whisperModel?: ModelSelection;
    chatModel?: ModelSelection;
    chatMemoryRounds?: number;
    chatImageLimit?: number;
    /** 互动碎碎念：看屏幕间隔（秒）、风格、视觉接口（全局默认）。 */
    interactiveIntervalSec?: number;
    interactiveStyle?: 'soft' | 'sharp' | 'persona';
    interactiveVisionProvider?: 'zhipu' | 'doubao' | 'openai' | 'custom';
    interactiveVisionModel?: string;
    interactiveVisionBaseUrl?: string;
    interactiveVisionApiKey?: string;
}
/**
 * 从成品聚合里读出 main 条目的表单补丁。
 *
 * @param merged - `GET /config` 的响应体。
 * @returns 表单补丁；`main.pets` 缺失或不是数组时返回 `null`（响应本身坏了，调用方应报错）。
 */
export declare function readMainConfig(merged: MergedConfig): MainConfigPatch | null;
/** 一个条目（种类）与它的全部实例；`key` 即素材根。 */
export interface ConfigEntry {
    /** 条目名：`main`，或 `pet/<前缀>-config.json(c)` 的前缀。 */
    readonly key: string;
    /** `main` 由设置页连同全局字段整包写；`pack` 单独写回自己的配置文件。 */
    readonly kind: 'main' | 'pack';
    /** 条目级人设正文：实例人设留空时跟随的就是它（pack 各自一份，不共用 main 的）。 */
    readonly entryPrompt?: string;
    /** 该条目的实例；位置已深拷贝，`assetRoot` 即条目名。 */
    readonly pets: Pet[];
}
/**
 * 从成品聚合里读出全部条目及其实例（`main` 在前，其余按文件名顺序）。
 *
 * 只带实例字段：条目级的动画池、人设等大对象不挂到每只宠物上——设置页的提交体会被整包
 * 序列化，挂上去等于把动画池复制 N 份。
 *
 * @param merged - `GET /config` 的响应体。
 * @returns 条目列表；`main.pets` 缺失或不是数组时返回 `null`（响应本身坏了，调用方应报错）。
 */
export declare function readConfigEntries(merged: MergedConfig): ConfigEntry[] | null;
