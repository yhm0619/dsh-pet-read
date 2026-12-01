/**
 * 互动碎碎念（桌面端渲染层）：按配置间隔截一帧屏幕，交给宿主识屏，宿主把结果写进 S.say，
 * 头顶气泡由现有的 /state 长轮询链路自动展示——这里不自己弹气泡（否则同一条会显示两次）。
 *
 * 方法挂在 PetSprite 原型上，必须在其后加载（index.html 里排在 sprite/menu.js 之后）。
 * 只有桌面模式有静默截屏能力；浏览器端没有本文件。
 * @module dsh-pet/runtime/electron-helper/sprite-interactive
 */
'use strict';

/** 第一轮延迟（ms）：先让菜单收起、确认气泡落下，再开始识屏。 */
const INTERACTIVE_FIRST_DELAY_MS = 2500;

/** 单次识屏请求的等待上限（ms）：视觉模型最慢会拖到十几秒，90s 足够且不会一直挂着。 */
const INTERACTIVE_REQUEST_TIMEOUT_MS = 90_000;

/** 确认/关闭提示气泡的时长（ms）。 */
const INTERACTIVE_NOTICE_MS = 4000;

Object.assign(PetSprite.prototype, {
  /** 互动节奏（秒）：成品配置的条目级 interactiveIntervalSec；读不到按 30 兜底。 */
  chatInteractiveIntervalSec() {
    const n = Number(this.pet && this.pet.interactiveIntervalSec);
    return Number.isFinite(n) && n >= 5 ? Math.floor(n) : 30;
  },

  /** 右键菜单「互动碎碎念」：开 ↔ 关。 */
  toggleChatInteractive() {
    if (this.chatInteractiveOn) {
      this.stopChatInteractive(true);
      return;
    }
    this.startChatInteractive();
  },

  /** 开启识屏循环：能力缺失（浏览器端 / 老 Helper）时只提示，不改状态。 */
  startChatInteractive() {
    if (!window.petBridge || typeof window.petBridge.captureScreen !== 'function') {
      this.showWhisper('互动碎碎念要在桌面模式才能识屏哦～', undefined, undefined, INTERACTIVE_NOTICE_MS, false);
      return;
    }
    if (this.chatInteractiveOn) return;
    this.chatInteractiveOn = true;
    this.chatInteractiveErrShown = false;
    // 开启确认：立刻给一句反馈，否则用户点完菜单看不到任何变化（第一次识屏还有 2.5s 延迟）
    this.showWhisper('好哦，我会时不时偷看一眼屏幕～', undefined, undefined, INTERACTIVE_NOTICE_MS, false);
    this.scheduleChatInteractive(INTERACTIVE_FIRST_DELAY_MS);
  },

  /** 关闭识屏循环；tell = 要不要说一句「不偷看啦」。 */
  stopChatInteractive(tell) {
    this.chatInteractiveOn = false;
    this.chatInteractiveBusy = false;
    if (this.chatInteractiveTimer !== null) {
      window.clearTimeout(this.chatInteractiveTimer);
      this.chatInteractiveTimer = null;
    }
    if (tell) this.showWhisper('不偷看啦。', undefined, undefined, INTERACTIVE_NOTICE_MS, false);
  },

  /** 排下一轮（自排 setTimeout，不用 setInterval：一轮跑完再算间隔，视觉调用慢时不会叠拍）。 */
  scheduleChatInteractive(ms) {
    if (!this.chatInteractiveOn) return;
    if (this.chatInteractiveTimer !== null) window.clearTimeout(this.chatInteractiveTimer);
    this.chatInteractiveTimer = window.setTimeout(() => void this.runChatInteractiveTick(), Math.max(1000, ms));
  },

  /** 一轮识屏：截屏 → POST 宿主 → 成功什么都不做（等 /state 把气泡送回来）。 */
  async runChatInteractiveTick() {
    if (!this.chatInteractiveOn || this.chatInteractiveBusy) return;
    // 睡着时跳过：宿主对识屏端点有睡觉闸门，硬发只会每轮换回一句「我在睡觉」的拒绝台词。
    // 醒来后下一拍自然接着看，不需要补一轮。
    if (this.sleeping) {
      this.scheduleChatInteractive(this.chatInteractiveIntervalSec() * 1000);
      return;
    }
    this.chatInteractiveBusy = true;
    const ctrl = new AbortController();
    const abortTimer = window.setTimeout(() => ctrl.abort(), INTERACTIVE_REQUEST_TIMEOUT_MS);
    try {
      const shot = await window.petBridge.captureScreen();
      if (!shot || !shot.data) {
        this.notifyInteractiveFailure({ reason: 'capture', message: '没有取到屏幕画面' });
        return;
      }
      const res = await fetch(BASE + '/interactive/tick?pet=' + encodeURIComponent(this.pet.id) + '&surface=desktop', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          image: 'data:' + shot.mediaType + ';base64,' + shot.data,
          sceneHash: shot.sceneHash || '',
        }),
        signal: ctrl.signal,
      });
      const body = await res.json().catch(() => null);
      if (body && body.ok === false) this.notifyInteractiveFailure(body);
    } catch (error) {
      this.notifyInteractiveFailure({
        reason: 'network',
        message: error && error.message ? error.message : String(error),
      });
    } finally {
      window.clearTimeout(abortTimer);
      this.chatInteractiveBusy = false;
      // 无论成功失败都排下一轮：一次接口抖动不该让识屏停摆
      if (this.chatInteractiveOn) this.scheduleChatInteractive(this.chatInteractiveIntervalSec() * 1000);
    }
  },

  /**
   * 失败提示只弹一次：每轮都弹会变成刷屏。
   * duplicate（这一轮和上一句太像）/ busy（上一轮还没跑完）是正常节奏，静默。
   */
  notifyInteractiveFailure(body) {
    const reason = body && body.reason ? String(body.reason) : '';
    if (reason === 'duplicate' || reason === 'busy') return;
    if (this.chatInteractiveErrShown) return;
    this.chatInteractiveErrShown = true;
    const text =
      reason === 'vision-missing'
        ? '还没配视觉模型 Key，先到设置页「互动碎碎念」里填一下～'
        : '看屏幕失败：' + (body && body.message ? String(body.message) : reason || '未知原因');
    this.showWhisper(text, undefined, undefined, 8000, false);
  },
});
