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
import { INPUT_CLASS, makeUiKit, numberInputProps } from './ui.ts';
import { makeSelect } from './panel/select.ts';

/** 视觉服务商（与宿主白名单同一套取值）。 */
export type VisionProvider = 'zhipu' | 'doubao' | 'openai' | 'custom';

/** 换服务商时自动填的默认接口地址与模型；`custom` 留空让用户自己填。 */
export const VISION_PRESETS: Record<VisionProvider, { baseUrl: string; model: string }> = {
  zhipu: { baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.6v' },
  doubao: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-1.5-vision-pro' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  custom: { baseUrl: '', model: '' },
};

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

/** 风格与服务商的展示顺序。 */
const STYLES: InteractiveStyle[] = ['soft', 'sharp', 'persona'];
const PROVIDERS: VisionProvider[] = ['zhipu', 'doubao', 'openai', 'custom'];

/**
 * 造「互动碎碎念」设置卡。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @returns 卡片组件。
 */
export function makeInteractiveCard(rt: SettingsRuntime): FunctionComponent<InteractiveCardProps> {
  const { h, t } = rt;
  const { cardHead, field } = makeUiKit({ h, t });
  const Select = makeSelect(rt);

  /** 文本框：受控 + 直接回传（这些字段没有「空框是中间态」的问题）。 */
  const textInput = (value: string, disabled: boolean, setter: (v: string) => void, extra = {}) =>
    h('input', {
      type: 'text',
      className: INPUT_CLASS,
      value,
      disabled,
      spellCheck: false,
      ...extra,
      onChange: (e: { target: { value: string } }) => setter(e.target.value),
    });

  return function InteractiveCard(props: InteractiveCardProps) {
    const { busy, values, onChange } = props;

    /** 换服务商：自动填该家的默认地址与模型，之后仍可手改。 */
    const pickProvider = (id: string): void => {
      const provider = id as VisionProvider;
      const preset = VISION_PRESETS[provider];
      onChange({
        provider,
        ...(preset.model === '' ? {} : { model: preset.model }),
        ...(preset.baseUrl === '' ? {} : { baseUrl: preset.baseUrl }),
      });
    };

    return h('div', {
      className: 'dsh-pet-cfg__card',
      children: [
        cardHead(t('interactiveTitle'), t('interactiveHint')),
        h('div', {
          className: 'dsh-pet-cfg__grid2',
          children: [
            field(
              t('interactiveIntervalLabel'),
              h(
                'input',
                numberInputProps(values.intervalSec, (v) => onChange({ intervalSec: v }), {
                  step: '5',
                  min: '5',
                  max: '3600',
                  disabled: busy,
                }),
              ),
              t('interactiveIntervalHint'),
            ),
            field(
              t('interactiveStyleLabel'),
              h(Select, {
                label: t('interactiveStyleLabel'),
                value: values.style,
                options: STYLES.map((s) => ({ id: s, label: t('interactiveStyle.' + s) })),
                disabled: busy,
                onChange: (id: string) => onChange({ style: id as InteractiveStyle }),
              }),
              t('interactiveStyleHint'),
            ),
            field(
              t('visionProviderLabel'),
              h(Select, {
                label: t('visionProviderLabel'),
                value: values.provider,
                options: PROVIDERS.map((p) => ({ id: p, label: t('visionProvider.' + p) })),
                disabled: busy,
                onChange: pickProvider,
              }),
              t('visionProviderHint'),
            ),
            field(
              t('visionModelLabel'),
              textInput(values.model, busy, (v) => onChange({ model: v })),
              t('visionModelHint'),
            ),
          ],
        }),
        field(
          t('visionBaseUrlLabel'),
          textInput(values.baseUrl, busy, (v) => onChange({ baseUrl: v }), { inputMode: 'url' }),
          t('visionBaseUrlHint'),
        ),
        field(
          t('visionApiKeyLabel'),
          // 密码框：Key 明文存在本机配置里（与上游的语音 Key 同一套做法），不额外加密也不回显。
          h('input', {
            type: 'password',
            className: INPUT_CLASS,
            value: values.apiKey,
            disabled: busy,
            maxLength: 512,
            autoComplete: 'off',
            placeholder: t('visionApiKeyPlaceholder'),
            onChange: (e: { target: { value: string } }) => onChange({ apiKey: e.target.value }),
          }),
          t('visionApiKeyHint'),
        ),
      ],
    });
  };
}
