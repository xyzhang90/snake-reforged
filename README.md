# 贪吃蛇 · 重制版 (Snake Reforged)

大一时和小组做的 C 语言控制台贪吃蛇（[原仓库](https://github.com/xyzhang90/25-9-snake)，Windows `conio` + `gotoxy` + `Sleep` 的字符画版本），现在用 TypeScript + Canvas 重制为可直接在浏览器里玩的网页版。

在线试玩：https://xyzhang90.github.io/snake-reforged/

## 相比原版改了什么

| 维度 | 原版（C 控制台） | 重制版（Web） |
| --- | --- | --- |
| 画面 | `#` `@` `O` `*` 字符画 | Canvas 霓虹风格，蛇身渐变、发光、圆角，网格背景 |
| 移动 | 每 tick 瞬移一格 | 位置插值，60fps 平滑移动 |
| 转向 | 只能缓存一次输入 | 转向队列（最多缓存 2 次），快速连按不丢键 |
| 玩法 | 吃食物加分、升速 | 额外加入金果、连击倍率、穿墙模式 |
| 障碍 | 困难/地狱档 4 处 2×2 障碍 | 保留同样位置与机制 |
| 音效 | 无 | WebAudio 实时合成（吃、金果、死亡、按钮） |
| 存档 | `scoreBoard.txt`（用户名 + 最高分 + 次数） | `localStorage` 排行榜（前 10 名，含难度与日期） |
| 交互 | 键盘 | 键盘 + 手机滑动 + 暂停/重开/静音 |

## 玩法

- **四档难度**：简单 6.7 格/秒、普通 9.5、困难 12.8（带 4 处障碍）、地狱 18.2（带障碍）。
- **加速**：每吃一个食物，整体速度略微提升，最低到基础速度的 60%。
- **金果**：每吃 5 个食物出现一次，限时 7 秒；吃到得 5 倍分数并多长两节，外圈环形条是剩余时间。
- **连击**：3.5 秒内连续进食，倍率 ×2 → ×5，分数按倍率结算。
- **穿墙模式**：撞到边缘从对侧穿出，而不是立刻结束。
- **死亡**：撞墙（未开穿墙时）、撞障碍、咬到自己。

## 操作

| 操作 | 按键 |
| --- | --- |
| 移动 | `W A S D` / 方向键 / 手机在画面上滑动 |
| 暂停 / 继续 | `空格` |
| 重开 | `R` |
| 静音 | `M` |
| 返回菜单 | `Esc` |

## 本地运行

```bash
npm install
npm run dev      # 本地开发，默认 http://localhost:5173
npm run build    # 类型检查 + 生产构建，产物在 dist/
npm run preview  # 预览构建产物
npm test         # 运行核心逻辑单元测试
```

## 项目结构

```
src/
  game.ts        # 纯逻辑：蛇、食物、障碍、计分、碰撞，可直接单测
  renderer.ts    # Canvas 绘制：插值、粒子、拖尾、屏幕震动
  audio.ts       # WebAudio 合成音效
  storage.ts     # localStorage 封装：排行榜 / 玩家信息 / 设置
  main.ts        # 状态机、输入、HUD、界面切换
  styles.css     # 界面样式
  game.test.ts   # 17 个逻辑单测（移动、进食、连击、金果、三种死亡）
.github/workflows/deploy.yml  # 推送到 main 自动构建并发布 GitHub Pages
```

核心逻辑与渲染完全解耦：`SnakeGame` 不依赖 DOM 与 Canvas，`tick()` 只接受一个时间戳并返回本步发生了什么（是否吃到、加了多少分、是否死亡），因此可以脱离浏览器做确定性测试。

## 抖音小游戏版

同一套核心逻辑（`src/game.ts` + `src/renderer.ts`）另出了一份竖屏小游戏工程，放在 `douyin/`，可直接用抖音开发者工具打开投稿。

```bash
npm run build:douyin   # 打包成 douyin/game.js（单文件 IIFE）
npm run dev:douyin     # 打包并在浏览器打开竖屏预览（http://localhost:5174/dev/preview.html）
npm run test:douyin    # 打包 + 无头冒烟：没有 window/document 的 Node 里模拟 tt 运行时跑一遍
```

```
douyin/
  game.js             # 构建产物，抖音开发者工具直接加载
  game.json           # 竖屏配置（deviceOrientation: portrait）
  project.config.json # 工程配置，appid 需换成自己的
  icon-600.png        # 600×600 应用图标，创建应用与提审时上传
  src/main.ts         # 小游戏入口：Canvas 自绘 UI、触摸转向、菜单/暂停/结算/排行榜
  src/platform.ts     # tt API 封装：屏幕尺寸、本地存储、震动、音效
  src/tt.d.ts         # tt API 的最小类型声明
  dev/preview.html    # 浏览器预览页
  dev/tt-shim.js      # 浏览器里模拟 tt 运行时（含 ?tap=x,y 调试参数）
  dev/shot.html       # 固定 390×844 视口的导出页，用于截图/软著说明书配图（?seed=1 预置排行榜）
  dev/shot-shim.js    # shot.html 对应的固定视口 tt 桩件
  dev/smoke.mjs       # 无头冒烟脚本：桩件模拟 tt，验证构建产物能启动并点进游戏
```

与网页版的差异：竖屏 20×30 网格（手机单手握持更好点），全部界面用 Canvas 手绘（小游戏没有 DOM），输入改为滑动转向 + 点按按钮，音效在宿主不支持 WebAudio 时自动静音降级。

应用图标：`douyin/icon-600.png`（600×600 PNG，符合平台头像要求，创建应用和提审时都会用到）。

<img src="douyin/icon-600.png" width="160" alt="小游戏图标" />

### 上传到抖音（完整流程）

1. **构建**：`npm run build:douyin`，确认 `douyin/game.js` 已更新。
2. **装工具**：下载安装[抖音开发者工具](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/developer-tool/download)，用抖音账号扫码登录。
3. **建工程**：新建项目 → 选择「小游戏」→ 目录选到本仓库的 `douyin/` → AppID 填自己的（没有就先去[抖音开放平台](https://developer.open-douyin.com/)注册个人开发者并创建小游戏应用，拿到 `tt` 开头的 AppID）。
4. **本地预览**：工具里能直接看到画面；点「预览」会生成二维码，用抖音扫码即可真机调试（测试号只能预览，不能上传）。
5. **上传**：确认 `douyin/project.config.json` 里的 `appid` 是自己的，点工具右上角「上传」→ 选择图标 `douyin/icon-600.png`（600×600）→ 填版本号（如 `1.0.0`）和更新说明。
6. **提审发布**：登录开放平台控制台 → 版本管理 → 找到刚上传的版本 → 提交审核（选好类目「游戏」，填测试账号/说明）→ 审核通过后点击发布。

### 上线前的资质清单（个人主体也能做，但要提前办）

- **计算机软件著作权登记证书**：小游戏类目必需，建议项目定稿前就去申请（普通通道通常要一两个月，可加急）。
- **ICP 备案 / 网站／App 核准**：抖音小游戏需要主体完成 ICP 备案（个人可办）。
- **游戏备案（小游戏备案）**：无版号的休闲小游戏按平台要求走小游戏备案流程；有版号则直接提交版号信息。具体材料以开放平台「资质要求」页的最新说明为准。
- **内容合规**：无抽奖、无诱导分享、无第三方支付，广告需接入平台流量主。

卡点通常不在代码而在资质，代码侧现在就能跑通「预览 → 真机调试 → 上传」三步。

## 部署

仓库已配置 GitHub Actions：推送到 `main` 后自动 `npm ci && npm test && npm run build`，并把 `dist/` 发布到 GitHub Pages。

## 原版

- 大一小组合项目：[xyzhang90/25-9-snake](https://github.com/xyzhang90/25-9-snake)（C 语言，Windows 控制台，含课程报告与小组互评材料）
