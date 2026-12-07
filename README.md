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

## 部署

仓库已配置 GitHub Actions：推送到 `main` 后自动 `npm ci && npm test && npm run build`，并把 `dist/` 发布到 GitHub Pages。

## 原版

- 大一小组合项目：[xyzhang90/25-9-snake](https://github.com/xyzhang90/25-9-snake)（C 语言，Windows 控制台，含课程报告与小组互评材料）
