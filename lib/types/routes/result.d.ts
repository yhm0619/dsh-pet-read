/**
 * 路由应答的两种结论：业务失败一律 200，协议失败保留真实状态码，体永远是同一个实体。
 *
 * 「请求进了处理器」之后的判断（缺参、未知宠物、被占用、生成失败）是业务结论，用 {@link failResult}；
 * 请求没进业务（方法不对、JSON 坏了、体超限）用 {@link methodNotAllowed} 一类的协议构造器。
 * 不判断业务、不解析输入：只把 reason 与文案包成 RouteResult，状态码由结论类型决定。
 * @module dsh-pet/src/host/routes/result
 */
import type { RouteResult } from '../http.ts';
/**
 * 失败原因（wire 词汇）：域层各自的窄联合必须能赋值到这里。
 * 新增取值等同接口变更——消费方按 reason 分支，漏处理会拿到未命中的分支。
 */
export type ResultReason = 'bad-request' | 'vision-missing' | 'config-error' | 'duplicate' | 'generate-error' | 'internal-error' | 'invalid-json' | 'invalid-label' | 'invalid-labels' | 'invalid-owner' | 'invalid-target' | 'lock-lost' | 'lock-required' | 'locked' | 'method-not-allowed' | 'no-sleep-animations' | 'payload-too-large' | 'pet-not-displayed' | 'pet-required' | 'pose-unavailable' | 'provider-missing' | 'sleeping' | 'todo-not-found' | 'too-many-items' | 'too-many-owners' | 'unknown-animation' | 'unknown-entry' | 'unknown-image' | 'unknown-owner' | 'unknown-pet' | 'unknown-playback' | 'unsupported' | 'user-config-unparsable' | 'voice-busy';
/** 失败实体：状态码不参与判断，200 与 4xx 共用这个形状。 */
export interface FailureEntity {
    readonly ok: false;
    readonly reason: ResultReason;
    readonly message: string;
}
/**
 * 构造失败实体。
 *
 * @param reason - 失败原因，由处理器决定，不接受从状态码反推。
 * @param message - 给人看的说明。
 * @param extra - 附加字段（如 `cause`、`needConfirm`）；不能覆盖 `ok`/`reason`/`message`。
 */
export declare function failureBody(reason: ResultReason, message: string, extra?: Record<string, unknown>): FailureEntity;
/** 成功应答：状态码 200，响应体就是结果本身（不包一层 data）。 */
export declare function okResult(obj?: unknown, headers?: Record<string, string>): RouteResult;
/**
 * 业务失败：请求已进到处理器并给出了结论，一律 200 + 失败实体。
 *
 * @param reason - 失败原因，由处理器决定，不接受从状态码反推。
 * @param message - 给人看的说明。
 * @param extra - 附加字段（如 `cause`、`needConfirm`）；不能覆盖 `ok`/`reason`/`message`。
 */
export declare function failResult(reason: ResultReason, message: string, extra?: Record<string, unknown>): RouteResult;
/** 请求体不是合法 JSON：400。 */
export declare function invalidJson(message?: string): RouteResult;
/** 该路径不接受这个方法：405。 */
export declare function methodNotAllowed(message?: string): RouteResult;
/** 请求体超过上限：413。 */
export declare function payloadTooLarge(message?: string): RouteResult;
/** 未预期异常：500。文案固定，真实原因只进日志，不外泄路径与内部细节。 */
export declare function internalError(): RouteResult;
