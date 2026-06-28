# 喝水小助手 (water-reminder)

轻提醒的 Windows 桌面级小助手，定时提醒你喝水。简约深色玻璃风，动效走非线性缓动。

## 做什么

- 常驻系统托盘，按设定间隔自动弹出喝水提醒浮窗
- 提醒浮窗从屏幕右下角弹性滑入，带波浪水位填充、进度环自动收起、点击涟漪
- 记录每日喝水杯数，对照每日目标
- 可设：提醒间隔、活跃时段、稍后时长、每日目标、自动关闭秒数、提示音、开机自启

## 技术栈

Electron（主进程调度 + 托盘，渲染层纯 HTML/CSS/JS）。UI 用 CSS 变量设计系统，动效用 cubic-bezier 弹性/缓出曲线，无前端框架依赖。

## 怎么跑

```bash
cd 20260627-water-reminder
npm install        # 安装 electron（首次）
npm start          # 启动，应用最小化在系统托盘
```

启动后看右下角系统托盘的水滴图标：

- 双击托盘图标 → 打开设置
- 右键托盘 → 现在喝一杯 / 立即提醒预览 / 暂停 / 设置 / 退出

## 打包成 exe

```bash
npm install        # 需含 electron-builder
npm run dist       # 输出到 dist/，NSIS 安装包
```

## 目录结构

```
assets/
  icon.png            托盘/窗口图标（水滴）
  make_icon.py        图标生成脚本（标准库手绘 PNG，无第三方依赖）
src/
  main/
    main.js           主进程：托盘、调度、窗口、配置持久化、IPC
    preload.js        contextBridge 暴露安全 API
  shared/
    tokens.css        设计变量（颜色/字体/间距/圆角/动效）
  reminder/
    reminder.html/js  提醒浮窗
  settings/
    settings.html/js  设置窗口
```

## 数据存储

配置和当日杯数存在 Electron userData 目录下的 `config.json`（按用户隔离，不进项目目录）。

## 备注

- 调度用 setTimeout，活跃时段外的提醒会顺延到下一个活跃时段开始
- 跨天自动把杯数清零（每 5 分钟检查一次）
- 提示音用 WebAudio 合成，无音频文件依赖
