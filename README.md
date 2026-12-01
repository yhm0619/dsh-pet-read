# dsh-pet-read 🐾

> **基于 [dsh-pet 0.4.9](https://github.com/PC2005-cloud/dsh-pet) 的「互动碎碎念」修改版**：保留上游 0.4.9 的全部桌宠能力（语音、对话、待办、睡觉、桌面模式、独立模式、八种语言……），
> 新增「互动碎碎念」——桌面端每隔一段时间截一帧屏幕，交给视觉模型（默认智谱 GLM）随口说 1~2 句，
> 接到宠物头顶气泡里（不需要回复、不带表情包）。

本仓库是 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 的 fork，遵循 MIT 许可；
原始版权归 PC2005-cloud 所有，修改部分版权归 yhm0619。包名仍是 `dsh-pet`，安装本仓库会替换同名的上游包。

## 🆕 本 fork 改了什么（0.4.9-read.1）

- **互动碎碎念（桌面端）**：右键宠物 →「互动碎碎念」开启 / 关闭。开启后按 `interactiveIntervalSec`
  （默认 30 秒）截一帧**宠物所在那块屏**，宿主调视觉模型生成 1~2 句吐槽，写进上游统一的
  `pets.<id>.say` 气泡叶子——不回复、不写对话记忆、不带表情包、不联动动画（`anim:false`）。
- **两段式识屏，不说「密密麻麻的字」**：先让视觉模型把画面归类成「写代码 / 调代码看报错 / 打游戏 /
  看视频 / 逛网页 / 看文档 / 聊天 / 刷评论 / 学习 / 办公 / 发呆」，再按活动生成；代码编辑器/终端不会被
  笼统说成“密密麻麻的字”。模型硬要这么说会重试一次，仍不改就按活动换具体兜底句。
- **递进与去重**：每只宠物保留最近 40 条互动记录、只带最近 5 条进提示词；和最近说过的太像会重试一次，
  仍撞车就安静一轮（不刷屏、不复读）。
- **发呆判定**：桌面 Helper 在截图时顺带算一个 16×9 画面指纹；连续 90 秒无明显变化时，这一轮按
  「盯着屏幕好一会儿没动」说，而不是继续复述内容。
- **设置页「互动碎碎念」卡片**：看屏幕间隔（5~3600 秒）、互动风格（软萌 / 毒舌搭子 / 完全跟随人设）、
  视觉服务商（智谱 GLM / 豆包·火山方舟 / OpenAI / 自定义 OpenAI 兼容）、模型、接口地址、API Key。
  换服务商会自动填该家的默认地址与模型，仍可手改。
- **新增配置键**（写在 main 条目顶层；全局默认，pet pack 也生效）：
  `interactiveIntervalSec` / `interactiveMaxChars` / `interactiveStyle` / `interactiveVisionProvider` /
  `interactiveVisionModel` / `interactiveVisionBaseUrl` / `interactiveVisionEnvFile` / `interactiveVisionApiKey`。
  API Key 优先级：设置页输入（明文存本机 `main-config.jsonc`）> 环境变量（`ZHIPU_API_KEY` 等）> `.env`；
  仓库内不含任何 Key。
- **限制**：只有桌面模式能静默截屏，浏览器端不提供这个入口（浏览器截屏必须用户手势 + 系统选择器，
  不能用于定时）。

## 📝 更新记录

- **0.4.9-read.1**：升级上游 dsh-pet **0.4.9**（跨过 0.4.0 大重构：语音播报与识别、侧栏对话面板、
  待办事项、睡觉、桌面绿色包、独立模式、八语言、余额/天气等全部并入）；「互动碎碎念」按新架构重写：
  宿主拆出 `src/host/interactive/`（视觉调用 + 编排）与 `POST /dsh-pet-7340/interactive/tick` 路由，
  桌面端在 `runtime/electron-helper/sprite/interactive.js` 排定时器并复用上游的 `pet:capture-screen`，
  截图指纹在 `runtime/electron-helper/main/ipc.js` 计算；设置页改为独立卡片；新增 16 条单测。
- **0.3.8-read.6**：设置页新增「看屏幕间隔（秒）」，5~3600，默认 30。
- **0.3.8-read.5**：新增「学习」分类；桌面 Helper 每 30 秒算 16×9 画面指纹，连续 90 秒无明显变化判为
  「发呆 / 看入神」。
- **0.3.8-read.4**：抖音 / 快手 / 小红书 / 微博 / B站 / 知乎等评论信息流归为「刷评论」；全局过滤
  「密密麻麻 / 一堆字」。
- **0.3.8-read.3**：两段式识屏 + 最近 5 条递进 + 撞车重试。
- **0.3.8-read.2**：设置页「互动风格」。
- **0.3.8-read.1**：升级上游 0.3.8；新增看屏幕间隔 / 视觉服务商 / 模型 / 接口地址 / API Key 设置。

## 安装本 fork

```sh
dsh plugin --profile web add github:yhm0619/dsh-pet-read
```

> 桌面端把 `--profile web` 换成 `--profile desktop`。
>
> 包名仍是 `dsh-pet`：已安装上游时会被替换；安装前建议备份 `$DSH_HOME/dsh-pet/main-config.jsonc`。
>
> **从 0.3.8-read.x 升级**：上游 0.4.0 改了语音 / 对话 / 待办 / 桌面端等一大批内部结构，但配置文件格式兼容；
> 互动碎碎念的 8 个配置键沿用原名，旧配置里的视觉 Key 与间隔会继续生效。
> 设置页里那几项从「宠物卡片内」挪到了独立的「互动碎碎念」卡片。

互动碎碎念需要视觉模型 Key：重启后在设置页 →「互动碎碎念」→「视觉模型 API Key」直接填，
或启动前设置 `ZHIPU_API_KEY` / 把 `interactiveVisionEnvFile` 指到本地 `.env`。

## 🔌 互动碎碎念的接口（给第三方 / 排障）

- `POST /dsh-pet-7340/interactive/tick?pet=<id>&surface=desktop`
  请求体 `{ "image": "data:image/jpeg;base64,...", "sceneHash": "0101..." }`；
  成功 `{ "ok": true, "text": "...", "ts": 1730000000000 }`；
  失败 `{ "ok": false, "reason": "vision-missing | config-error | duplicate | bad-request | generate-error", "message": "..." }`。
  只有 `surface=desktop` 且该宠物的 `display` 覆盖桌面时放行；睡着 / 被占用锁时会拒绝。
- 结果写进 `/state` 的 `pets.<id>.say` 叶子（`anim: false`），前端照旧轮询即可，不需要新通道。
- 互动记录落 `$DSH_HOME/dsh-pet/interactive.json`（每只宠物尾 40 条，只用于避免复读）。

## 🛠 开发 / 构建

```sh
pnpm install
pnpm run build      # tsdown → lib/ + runtime/electron-helper/shared-core.js + lib/types
pnpm run typecheck
pnpm test
```

> `scripts/prepare.js` 用 `npm run ...` 调后续三步；本机没装 npm 时，把 `pnpm` 伪装成 `npm` 放进 PATH
> （或在装有 npm 的环境构建）即可。构建产物 `lib/` 与 `runtime/electron-helper/shared-core.js` **要一起提交**，
> 否则 `github:` 安装拿不到可运行代码。

## 🧾 上游

- 上游仓库与完整文档：<https://github.com/PC2005-cloud/dsh-pet>
- 本 fork 只改「互动碎碎念」相关代码；其余功能、文档与素材版权归上游。
- 许可：代码 MIT（见 `LICENSE`）；素材禁止商用；二创在公开渠道须署名上游。
