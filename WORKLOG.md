# 工作日志 · 喝水小助手

## 2026-06-27 22:24

从零搭起喝水小助手（Electron 桌面应用）。

做了什么：
- 技术栈选 Electron（本机有 Node 24，无 Rust 排除 Tauri），提醒方式定为自定义浮窗 + 托盘常驻
- 用 Python 标准库（zlib/struct 手绘 PNG）生成水滴图标 `assets/icon.png`，无第三方依赖
- 主进程 `src/main/main.js`：单实例锁、托盘菜单、setTimeout 调度（含活跃时段顺延、跨天清零）、配置持久化到 userData/config.json、IPC
- 提醒浮窗：右下角弹性滑入（cubic-bezier spring）、波浪水位填充、自动关闭进度环、点击涟漪、WebAudio 轻提示音
- 设置窗口：间隔/活跃时段/稍后时长/每日目标/自动关闭/提示音/开机自启，今日进度卡 + 清零
- 设计系统统一在 `src/shared/tokens.css`，深色玻璃 + 水蓝强调

关键产出：可 `npm start` 运行的完整应用，打包配置走 electron-builder NSIS。

踩坑/待验证：
- 浮窗 transparent + alwaysOnTop("screen-saver") + focusable:false 的组合在本机表现需实测
- 入场动画靠 ready-to-show 后 send data 触发，时序需跑一次确认

## 2026-06-27 22:45

跑通并实测视觉。

踩坑：
- npm 默认源 ECONNRESET，改淘宝镜像 + ELECTRON_MIRROR 才装上；postinstall 解压不完整，手动用 Expand-Archive 把缓存 zip 解到 node_modules/electron/dist 并补 path.txt
- 验证手段：加 WR_DEBUG=1 调试开关，主进程用 webContents.capturePage 把两个窗口存 PNG 直接读图（含透明通道），绕开 computer-use 对 electron 进程名匹配不到的问题

修复：
- 设置窗口时间输入框 84px→116px（原生时钟图标挤占导致 09:00 被裁成 09:1）
- 窗口高 620→700、content gap 调小，让开机自启行不被 footer 盖住

结论：浮窗（水位/波浪/进度环/按钮）与设置窗口渲染均正常，风格统一。

## 2026-06-27 22:50

打包出 Windows 安装包。

踩坑：electron-builder 打包时下 winCodeSign-2.6.0.7z，里面含 macOS .dylib 符号链接，7za 解压需"创建符号链接"特权，普通用户没有 → exit 2 中断，重试 4 次全挂。Windows 打包根本用不到 darwin 文件。
解法：手动用 7za 把 winCodeSign 解到缓存期望目录 `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`（windows-10/windows-6 下的 signtool/rcedit 全部解出，只有 2 个 darwin 符号链接失败，忽略），再加 CSC_IDENTITY_AUTO_DISCOVERY=false 重跑，命中缓存跳过该步，成功出包。

产物：
- 安装包 dist\喝水小助手 Setup 1.0.0.exe（74.66 MB，NSIS）
- 免安装 dist\win-unpacked\喝水小助手.exe（连同目录文件直接运行）

## 2026-06-27 23:30

桌面宠物版改造（方案见 ~/.claude/plans/temporal-snuggling-dawn.md，已批准）。

做了什么：
- 数据层升级：喝水从"杯"改"毫升"，config schema 换成 {dailyGoalMl, presetAmounts, ...} + stats:{date,ml} + history:[{date,ml}] 保留 40 天；旧数据按 250ml/杯 迁移
- 进化逻辑 src/main/pet-logic.js（纯函数 + 8 项测试全过）：月度循环，当月切 4 周块，某周 ≥5 天达标进化一次，stage=当月达标周数封顶 4（5 形态），月初自动归零
- 宠物窗口 src/pet/：透明置顶可拖窗口，5 阶矢量占位（蛋/雏鸡/中鸡/成年鸡/金鸡），待机引擎（随机动作+台词气泡+眨眼），喝水面板（250/500/自定义），喝水/进化动效，WebAudio 合成音效（提示/喝水/进化），台词库 lines.js
- 提醒并入宠物：删除 src/reminder，到点宠物招呼+气泡+面板
- 设置窗口重做：今日进度环、近 30 天柱状图、当前形态+本月四周达标、毫升目标、快捷量、各项配置
- 素材接入：assets/pet/stageN/ + README 规格说明，主进程扫描 manifest，缺省回落占位

验证：WR_DEBUG=1/2 用 capturePage 截图自检，蛋/金鸡/设置仪表盘/满月图表都正确；pet-logic 测试 8/8 过；正常启动无报错。

待用户：提供 5 阶真实素材（规格见 assets/pet/README.md）；live 交互（点喝水→动效→进化、拖动、真实提醒）建议本人跑 npm start 眼过一遍。下一版需重新打包部署到 D:\Programs。

## 2026-06-28 21:20

按用户要求取消进化机制，改单形态宠物，用用户提供的素材。

改动：
- 素材：用户给的白底 gif（480×480，idle/idle2/drink/call，放 stage2/）。写 assets/process_assets.py 用边界 flood-fill 抠白底（白底白宠物靠深色描边区分内外），转 256×256 透明动画 webp 输出到 assets/pet/ 扁平目录。源 gif 保留 stage2/ 备份。
- 主进程：删进化（currentStage/computeStage/shownStage/evolvedTo），buildPetManifest 改 buildPetAssets 扫描单套；payload 去 stage/weeks；recordDrink 只记 ml + reachedGoal。
- pet.js：单形态渲染（idle webp），待机引擎 idle2 轮换 + CSS 兜底，喝水播 drink、提醒播 call；删进化/闪光/火花/进化音。
- lines.js：重写台词贴合白色长耳小宠物（去鸡叫），单池不分形态。
- placeholder.js：精简为单个白兔占位。
- settings：去掉形态/周达标卡片，仪表盘右侧换今日概览（今日 ml + 还差/达标）。
- pet-logic.js + 测试：去 computeStage/weekBlockIndex，保留 dateKey/upsertHistory/recentDays，测试 5 项通过。
- package.json：打包排除 stage2 源 gif 和 py 脚本，避免安装包带 22MB 无用文件。

宠物是一只白色长耳小动物（兔/犬模样带项圈），不是鸡。WR_DEBUG=1 截图验证宠物与设置页均正常，正常启动无报错。未重新打包，等用户视觉确认后再打。

## 2026-06-28 22:18

看效果后用户提的 4 项调整，全部完成。

1. 点击交互：宠物从 hover 弹图标改为点击弹。新增 idle3.webp（点击反应动作，源 idle3.gif 已抠白底转 webp）。点击宠物触发 idle3 + 弹工具条（6s 自动收起）。拖动改自定义实现（区分点击/拖动，IPC pet-move + setPosition）。
2. 提醒动画延长：PLAY_MS.call 2800→6000ms（≥5s）。
3. 配色与风格：tokens.css 整套从深色玻璃蓝改为温馨治愈日系（暖奶油 #fff6ee + 蜜桃珊瑚 #f4a59b + 可可棕字，圆角加大、暖调柔和阴影）。同步改 pet.html（气泡/工具条/面板深色渐变→奶油卡片）和 settings.html（进度环渐变、保存按钮、阴影→珊瑚）。
4. 30 天图改完成率：历史每条记当天目标 goal（upsertHistory 加 goalMl 参），图改画 当天 ml÷当天目标 的完成率，100% 虚线，达标珊瑚色。目标日后改变不影响历史曲线。

pet-logic 测试 7 项通过。WR_DEBUG 截图确认宠物面板与设置页都是统一的日系治愈风。点击交互/拖动需实机验证（capturePage 看不到点击）。

## 2026-06-29 00:43

实机后第二轮 3 项调整。

1. 点击宠物动图错了：根因是主进程 buildPetAssets 的 states 列表漏了 idle3，点击取不到 idle3.webp 回落成 CSS 假动作。states 加 idle3 修复。
2. 提醒功能重做：a) 面板下移到宠物下方不再遮挡（窗口 280×340→300×440，pet 上移 top56，panel 居底）；b) 提示音只响一次；c) 面板持久不自动消失（去掉 autoDismiss），宠物循环播 call 招呼（setCall 持久），每 4.5s 弹 urge 催促台词，直到点 喝水/稍后/关闭 任一操作才结束（startReminder/stopReminder）；d) 提醒面板新增"关闭"按钮。lines.js 加 urge 场景。
3. 喝水动画时长 PLAY_MS.drink 2800→6000ms。

另：createPet 加位置钳制，窗口尺寸变化后旧 petPos 不会顶出屏幕。WR_DEBUG 截图确认面板在宠物下方无遮挡。点击/提醒循环/催促需实机验证。

## 2026-06-29 00:54

改名 + 换图标 + 打包部署。

- 名字：productName 改「普罗特爱喝水」（package.json name 仍 water-reminder 不动，userData 据此，改了会丢配置/历史）。同步改窗口标题、托盘 tooltip、设置页 h1、version→2.0.0。
- 图标：用宠物 idle.webp 抠主体居中生成 256 透明 PNG 覆盖 assets/icon.png（托盘 + 应用 + 设置页 logo 都用它），旧蓝水滴备份为 icon_drop_backup.png。
- 打包：走 error_log #7 国内镜像 + winCodeSign 缓存绕法，出 dist\普罗特爱喝水 Setup 2.0.0.exe（97MB）+ win-unpacked。
- 部署：清掉旧 D:\Programs\喝水小助手 与旧桌面快捷方式，免安装版拷到 D:\Programs\普罗特爱喝水，桌面建「普罗特爱喝水.lnk」，已启动（4 进程）。配置/历史因 userData 名未变得以保留。
