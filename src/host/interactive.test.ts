/**
 * 互动碎碎念的契约测试：环境变量解析、回复收敛、视觉接口的两段式调用与去重、以及「写回气泡」的编排。
 *
 * 钉住三件事：
 *   ① Key 的优先级（配置 > 环境变量 > .env）与缺 Key 时的显式失败；
 *   ② 两段式（先分类、再生成）与「和上一句太像就安静一轮」——不伪造文案、不刷屏；
 *   ③ 一次识屏只写一次 `say` 叶子（`anim:false`：只弹气泡，不顶掉正在播的动画）。
 *
 * 用 Node 内置 test runner；fetch 用手写 stub 顶替（只跑假数据，不联网）。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createInteractiveService,
  generateScreenComment,
  parseEnvText,
  resolveVisionSettings,
  trimComment,
} from './interactive/index.ts';
import type { InteractiveService } from './interactive/index.ts';
import type { PollStateStore } from './state.ts';
import type { FileLogger } from './log-file.ts';
import type { EnvironmentFacts } from './environment.ts';

/** 极简 Response 替身：被测代码只用到 ok / status / json() / text()。 */
function res(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

/** 装上 fetch stub（返回记录与卸载函数）；按调用顺序回放给定应答。 */
function stubFetch(handler: (url: string, call: number) => Response): {
  calls: string[];
  bodies: Record<string, unknown>[];
  restore: () => void;
} {
  const calls: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(String(input));
    bodies.push(init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {});
    return Promise.resolve(handler(String(input), calls.length));
  }) as unknown as typeof fetch;
  return {
    calls,
    bodies,
    restore: () => {
      globalThis.fetch = real;
    },
  };
}

/** 视觉接口的两种应答：分类 JSON 与生成正文。 */
const sceneBody = { choices: [{ message: { content: '{"activity":"coding","detail":"在写测试"}' } }] };
const sayBody = (text: string) => ({ choices: [{ message: { content: text } }] });

const SETTINGS = {
  model: 'glm-4.6v',
  baseUrl: 'https://example.invalid/api/paas/v4',
  apiKey: 'test-key',
  maxChars: 60,
  intervalSec: 30,
  envFile: '',
  style: 'soft' as const,
};

describe('parseEnvText —— KEY=VALUE 解析', () => {
  test('忽略注释与空行，去掉成对引号', () => {
    const env = parseEnvText(
      ['# 注释', '', 'ZHIPU_API_KEY="abc"', "ARK_API_KEY='def'", '  SPACED = ghi  '].join('\r\n'),
    );
    assert.deepEqual(env, { ZHIPU_API_KEY: 'abc', ARK_API_KEY: 'def', SPACED: 'ghi' });
  });

  test('非法行不抛错，也不产生键', () => {
    assert.deepEqual(parseEnvText('不是 KEY=VALUE\n=空键\n'), {});
  });
});

describe('trimComment —— 收敛成 1~2 句、限长', () => {
  test('最多两句：第三句起丢掉', () => {
    assert.equal(trimComment('第一句。第二句！第三句？', 200), '第一句。第二句！');
  });

  test('超长时在最近的句读处截断', () => {
    const text = trimComment('一二三四五六七八九十，后面还有很多很多字但装不下了', 12);
    assert.ok(text.length <= 12);
    assert.ok(text.endsWith('，'));
  });

  test('空输入 → 空串（调用方据此判失败，不写空气泡）', () => {
    assert.equal(trimComment('   ', 60), '');
  });
});

describe('resolveVisionSettings —— Key 优先级与缺省', () => {
  test('配置里的 Key 优先于环境变量', async () => {
    const prev = process.env.ZHIPU_API_KEY;
    process.env.ZHIPU_API_KEY = 'from-env';
    try {
      const s = await resolveVisionSettings({ interactiveVisionApiKey: 'from-config' });
      assert.equal(s.apiKey, 'from-config');
      assert.equal(s.model, 'glm-4.6v');
      assert.equal(s.baseUrl, 'https://open.bigmodel.cn/api/paas/v4');
    } finally {
      if (prev === undefined) delete process.env.ZHIPU_API_KEY;
      else process.env.ZHIPU_API_KEY = prev;
    }
  });

  test('没配任何 Key → apiKey 为空串（调用方显式报 vision-missing，不伪造文案）', async () => {
    const prev = process.env.ZHIPU_API_KEY;
    const prevGlm = process.env.GLM_API_KEY;
    delete process.env.ZHIPU_API_KEY;
    delete process.env.GLM_API_KEY;
    try {
      const s = await resolveVisionSettings({});
      assert.equal(s.apiKey, '');
    } finally {
      if (prev !== undefined) process.env.ZHIPU_API_KEY = prev;
      if (prevGlm !== undefined) process.env.GLM_API_KEY = prevGlm;
    }
  });

  test('节奏与字数有界钳制；风格白名单外回落 soft', async () => {
    const s = await resolveVisionSettings({
      interactiveVisionApiKey: 'k',
      interactiveIntervalSec: 1,
      interactiveMaxChars: 9999,
      interactiveStyle: 'nope',
    });
    assert.equal(s.intervalSec, 5);
    assert.equal(s.maxChars, 200);
    assert.equal(s.style, 'soft');
  });

  test('baseUrl 末尾斜杠不影响拼出的地址', async () => {
    const stub = stubFetch(() => res(sayBody('好呀。')));
    try {
      await generateScreenComment({
        system: '人设',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        settings: { ...SETTINGS, baseUrl: 'https://example.invalid/v1/' },
        recent: [],
      });
      assert.equal(stub.calls[0], 'https://example.invalid/v1/chat/completions');
    } finally {
      stub.restore();
    }
  });
});

describe('generateScreenComment —— 两段式与去重', () => {
  test('先分类再生成：把活动写进 system，正文随响应返回', async () => {
    const stub = stubFetch((_url, call) => res(call === 1 ? sceneBody : sayBody('又在写测试呀，这段还顺吗？')));
    try {
      const r = await generateScreenComment({
        system: '你是小女仆',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        settings: SETTINGS,
        recent: [],
      });
      assert.equal(r.ok, true);
      assert.equal(stub.calls.length, 2, '两段式 = 两次请求');
      const secondSystem = String((stub.bodies[1].messages as Array<{ content: string }>)[0].content);
      assert.match(secondSystem, /主人在屏幕上：写代码/);
    } finally {
      stub.restore();
    }
  });

  test('缺 Key 直接失败，不发请求', async () => {
    const stub = stubFetch(() => res(sayBody('不该被调用')));
    try {
      const r = await generateScreenComment({
        system: '人设',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        settings: { ...SETTINGS, apiKey: '' },
        recent: [],
      });
      assert.equal(r.ok, false);
      assert.equal(r.ok === false ? r.reason : '', 'vision-missing');
      assert.equal(stub.calls.length, 0);
    } finally {
      stub.restore();
    }
  });

  test('和最近说过的太像 → 重试一次仍撞车就安静一轮（duplicate）', async () => {
    const same = '又在写代码呀，这段还顺利吗？';
    let call = 0;
    const stub = stubFetch(() => {
      call += 1;
      // 1 分类、2 生成、3 撞车重试、4 仍撞车
      return res(call === 1 ? sceneBody : sayBody(same));
    });
    try {
      const r = await generateScreenComment({
        system: '人设',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        settings: SETTINGS,
        recent: [same],
      });
      assert.equal(r.ok, false);
      assert.equal(r.ok === false ? r.reason : '', 'duplicate');
    } finally {
      stub.restore();
    }
  });

  test('模型硬说「密密麻麻」→ 重试一次仍不改，就按活动换成具体兜底句', async () => {
    let n = 0;
    const stub = stubFetch(() => {
      n += 1;
      // 1 分类；2 生成（含糊）；3 重试（仍含糊）
      return res(n === 1 ? sceneBody : sayBody('屏幕上是密密麻麻的字，好难懂。'));
    });
    try {
      const r = await generateScreenComment({
        system: '人设',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        settings: SETTINGS,
        recent: [],
      });
      assert.equal(r.ok, true);
      assert.equal(r.ok === true ? r.text : '', '又在写代码呀，这段还顺利吗？');
    } finally {
      stub.restore();
    }
  });
});

/** 假的轮询快照：只记录 writePet 调用。 */
function fakeState(): { state: PollStateStore; writes: Array<{ petId: string; leaf: string; data: unknown }> } {
  const writes: Array<{ petId: string; leaf: string; data: unknown }> = [];
  return {
    writes,
    state: {
      writePet: (petId: string, leaf: string, data: unknown) => {
        writes.push({ petId, leaf, data });
      },
    } as unknown as PollStateStore,
  };
}

/** 假日志：测试只关心不抛错。 */
const silentLog = { info: () => undefined, warn: () => undefined } as unknown as FileLogger;

/** 造一个临时用户根的识屏服务。 */
async function serviceWith(root: string, state: PollStateStore): Promise<InteractiveService> {
  return createInteractiveService({
    userRoot: root,
    state,
    log: silentLog,
    environment: async (): Promise<EnvironmentFacts> => ({}),
  });
}

describe('createInteractiveService —— 编排', () => {
  test('成功：写一次 say 叶子（anim:false）并追加互动记录', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-pet-interactive-'));
    const { state, writes } = fakeState();
    const stub = stubFetch(() => res(sayBody('又在写测试呀，记得起身走两步。')));
    try {
      const service = await serviceWith(root, state);
      const conf = { interactiveVisionApiKey: 'k', interactiveIntervalSec: 30 };
      const r = await service.tick({
        petId: 'main',
        conf,
        pet: { id: 'main', name: '蓝毛' },
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
      });
      assert.equal(r.ok, true);
      assert.equal(writes.length, 1);
      assert.equal(writes[0].leaf, 'say');
      assert.deepEqual(writes[0].data, { text: '又在写测试呀，记得起身走两步。', anim: false });
      const log = JSON.parse(await readFile(join(root, 'interactive.json'), 'utf8')) as Record<string, unknown>;
      assert.ok(Array.isArray((log.main as { messages: unknown[] }).messages));
    } finally {
      stub.restore();
      await rm(root, { recursive: true, force: true });
    }
  });

  test('缺 Key：不写气泡、不发请求，reason=vision-missing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-pet-interactive-'));
    const { state, writes } = fakeState();
    const stub = stubFetch(() => res(sayBody('不该被调用')));
    try {
      const service = await serviceWith(root, state);
      const r = await service.tick({
        petId: 'main',
        conf: { interactiveVisionApiKey: '' },
        pet: { id: 'main' },
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
      });
      assert.equal(r.ok, false);
      assert.equal(r.ok === false ? r.reason : '', 'vision-missing');
      assert.equal(writes.length, 0);
      assert.equal(stub.calls.length, 0);
    } finally {
      stub.restore();
      await rm(root, { recursive: true, force: true });
    }
  });

  test('同一只宠物并发：第二次直接 duplicate（不花第二次视觉调用）', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-pet-interactive-'));
    const { state } = fakeState();
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const real = globalThis.fetch;
    globalThis.fetch = (async () => {
      await gate;
      return res(sceneBody);
    }) as unknown as typeof fetch;
    try {
      const service = await serviceWith(root, state);
      const input = {
        petId: 'main',
        conf: { interactiveVisionApiKey: 'k' },
        pet: { id: 'main' },
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
      };
      const first = service.tick(input);
      const second = await service.tick(input);
      assert.equal(second.ok, false);
      assert.equal(second.ok === false ? second.reason : '', 'duplicate');
      release?.();
      await first;
    } finally {
      globalThis.fetch = real;
      await rm(root, { recursive: true, force: true });
    }
  });
});
