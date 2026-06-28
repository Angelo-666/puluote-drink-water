# CLAUDE.md · 普罗特爱喝水（喝水小助手）

Electron 写的 Windows 桌面宠物喝水助手。宠物常驻桌面（无边框透明置顶窗口，单形态），按毫升记录喝水，待机随机动作+台词，托盘兜底，温馨治愈日系插画风 UI（暖奶油底 #fff6ee + 蜜桃珊瑚强调 #f4a59b + 可可棕字），动效走 cubic-bezier 非线性缓动。无进化机制（2026-06-28 应用户要求取消，原五阶进化已移除）。

## 结构

- `src/main/main.js`：主进程。窗口调度（宠物窗口 + 设置窗口 + 托盘）、配置持久化、喝水记录、调度提醒、IPC、宠物素材扫描（`buildPetAssets` 扫描扁平 `assets/pet/`）。
- `src/main/pet-logic.js`：纯函数（历史增删裁剪、近 N 天取数），有测试 `test/pet-logic.test.js`（`node test/pet-logic.test.js`）。
- `src/pet/`：宠物窗口。`pet.html` 结构样式、`placeholder.js` 单形态矢量占位、`lines.js` 台词库（单池）、`pet.js` 行为（渲染/待机引擎/喝水面板/合成音效）。
- `src/settings/`：设置窗口，今日进度环 + 今日概览 + 近 30 天柱状图 + 各项配置。
- `assets/pet/`：单套真实素材（idle/idle2/idle3/drink/call 的 webp，idle3 是点击宠物的反应动作），规格见该目录 README，缺省回落占位。源 gif 备份在 `assets/pet/stage2/`，`assets/process_assets.py` 负责抠白底转透明 webp。

## 跑 / 打包

```bash
npm start            # 开发运行，无主窗口，最小化在系统托盘
npm run dist         # 打 NSIS 安装包，输出 dist/
```

调试视觉：设 `WR_DEBUG=1` 启动，会自动弹浮窗+设置窗口，并用 `webContents.capturePage` 把两个窗口（含透明通道）存到 `.debug/*.png` 直接读图验证。比 computer-use 可靠，因为 computer-use 按进程名匹配不到 electron 开发应用。

## 国内环境硬约束（每次装依赖/打包都要带）

1. **npm 默认源会 ECONNRESET**，装依赖必须挂淘宝镜像：
   `npm install --registry=https://registry.npmmirror.com`
2. **Electron 二进制走专用镜像**：`$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"`
   - postinstall 偶尔解压不全（dist 只剩 locales）。补救：手动把缓存 zip（`%LOCALAPPDATA%\electron\Cache\*.zip`）解到 `node_modules/electron/dist`，再写 `path.txt` 内容为 `electron.exe`
3. **打包必踩 winCodeSign 符号链接坑**：electron-builder 下的 `winCodeSign-2.6.0.7z` 含 macOS .dylib 符号链接，7za 解压要"创建符号链接"特权，普通用户没有 → exit 2 中断。Windows 打包根本用不到 darwin 文件。
   - 解法：手动 `7za x` 该包到 `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`（忽略那 2 个 darwin 符号链接报错，windows-10/windows-6 下的工具会正常解出），再 `$env:CSC_IDENTITY_AUTO_DISCOVERY="false"` 重跑，命中缓存跳过该步
   - 打包二进制镜像：`$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"`

## 部署约定

软件一律部署到 **D 盘**，不放 C 盘（用户全局偏好）。oneClick 安装包不支持选目录，用免安装版（`dist/win-unpacked`）拷到 `D:\Programs\普罗特爱喝水\`，桌面建 .lnk 指过去。productName 为「普罗特爱喝水」，但 package.json 的 name 仍是 water-reminder（userData 路径据此，改名会丢配置，勿动）。

## 配置数据

存在 Electron userData：`%APPDATA%\water-reminder\config.json`（按 package.json 的 name 命名）。与安装位置无关，迁移程序不影响配置。结构：`{ config:{dailyGoalMl,presetAmounts,intervalMinutes,workStart,workEnd,snoozeMinutes,soundEnabled,autoLaunch,autoDismissSeconds,petPos,petHidden}, stats:{date,ml}, history:[{date,ml,goal}] }`，history 每条存当天目标 goal，保留最近 40 天。旧版按杯计数的数据启动时自动按 250ml/杯 迁移；旧的 `shownStage` 字段启动时清除。

## 注意点

- 提醒并入宠物：到点由宠物播招呼动作 + 气泡 + 喝水面板，没有独立提醒窗口
- 宠物窗口透明置顶。拖动是自定义实现（pet.js mousedown/move/up，靠 window.screenX + e.screenX 算位移，IPC `pet-move` 让主进程 setPosition），不是 app-region drag——因为要区分点击和拖动。位置存 `config.petPos`，托盘可显隐
- 点击宠物（非拖动）触发 idle3 反应动作 + 弹出工具条（💧喝水/⚙设置/✕隐藏，6s 后自动收起）；不再用 hover 触发
- 提醒模式（startReminder/stopReminder）：提示音只响一次，宠物循环播 call 招呼动画（setCall 持久不回退），每 4.5s 弹一条 urge 催促台词，喝水面板持久不自动消失；直到用户点面板里的 喝水/稍后/关闭 才结束。面板下移到宠物下方不挡宠物（窗口 300×440，pet top56，panel bottom）。喝水动画 PLAY_MS.drink=6000（6s）
- 调度用 setTimeout，活跃时段外的提醒顺延到下一个时段开始；跨天清零今日 ml
- 真实素材按 `assets/pet/<状态>.<格式>` 放（扁平），主进程 `buildPetAssets` 扫描，缺省回落矢量占位
- 近 30 天图是「完成率」（当天 ml ÷ 当天目标），历史每条存当天 `goal`，目标日后改变不影响历史曲线
- 素材若为白底，用 `assets/process_assets.py` 抠白底转透明 webp（边界 flood-fill，白底白宠物靠深色描边区分内外）

## 写作

遵循全局 no_ai_style：不自我标榜、不解释用意、不结尾反问、不用破折号和双引号、中英文间不加空格。
