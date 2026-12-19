# punishment-nyannyan-r-tyrano-android-enhancements

面向《おしおき娘々Ｒ》/ Punishment NyanNyan R 的 Android 竖屏增强代码、界面重绘分层资产与生成脚本集合（非官方同人增强）。

> **不含游戏本体与上游模板**：本仓库不提供原作视频/音频/剧本/引擎文件，也不包含上游 MIT 打包模板（`TyranoBuilder Game To Android APK`）。请在自备合法原作资源与 Android 打包模板后按下方说明接入。

## 目录结构

- `assets/web/`：移动端竖屏交互与视觉增强层
  - `portrait.js` / `portrait.css`：竖屏动态布局、空白处双击暂停（联动原版上方暂停钮高亮）、空白处横划相对调进度（无底半透时间 + 3 px 磨砂胶囊细线）、右侧空白长按 2 倍速
  - `exit-panel.js` / `exit-panel.css` / `tactile-ui.css`：硬角磨砂退出/回标题弹窗与状态保护
  - `title-tips.js` / `title-tips.css`：标题菜单手势提示
  - `continuity.js`：切段画面保持与 QTE 后续帧预备
  - `local-resample.js`：可选 WebGL Catmull–Rom 本地视频缩放（默认关闭，clamp 权重 `0.8`）
  - `CREDITS.txt`：署名文件
- `assets/data/portrait/reflow/`：运行时重绘 HUD 贴图（224 张 PNG）
- `tools/hud_layers/`：分层源文件（266 个文件，含 `main` / `queen-1` / `queen-2` / `pre` / `post`）
- `tools/*.py`：基于原版图集重新生成 HUD 贴图的脚本（`make_reflow.py`、`make_strip_art.py`、`portrait_grid.py` 等）
- `docs/`：[`portrait-controls.md`](./docs/portrait-controls.md)（操作与测试说明）、[`portrait-layered-reflow.md`](./docs/portrait-layered-reflow.md)（分层排版说明）
- `patches/`：后续可存放针对 Android 宿主或 `index.html` 的接入补丁/差异片段

## 接入方式（配合自备模板与原作资源）

1. 自行准备 `TyranoBuilder Game To Android APK`（MIT License，Copyright (c) 2025 Yunbierdika）工程与已购原作的 `data/`、`tyrano/`、`index.html`。
2. 将本仓库 `assets/web/*` 复制到 Android 工程的 `app/src/main/assets/`，将 `assets/data/portrait/reflow/` 复制到 `app/src/main/assets/data/portrait/reflow/`。
3. 在 `index.html` 的 `</head>` 前按以下顺序引入：

```html
<link rel="stylesheet" type="text/css" href="portrait.css" />
<link rel="stylesheet" href="tactile-ui.css" />
<link rel="stylesheet" href="exit-panel.css" />
<link rel="stylesheet" href="title-tips.css" />
<script src="exit-panel.js"></script>
<script src="title-tips.js"></script>
<script src="continuity.js"></script>
<script type="text/javascript" src="portrait.js"></script>
<script type="text/javascript" src="local-resample.js"></script>
```

4. Android 宿主建议保持 `AndroidManifest.xml` 中 `android:screenOrientation="user"`（遵循系统旋转锁定，不使用强制 `FULL_SENSOR`）。若需接入返回键弹窗，请在 `MainActivity` 中通过 JS 接口调用 `window.NyanExit`。
5. 如需重跑贴图生成脚本：将 `tools/` 复制到含 `app/src/main/assets/data/fgimage/default/controller_*.png` 的工程根目录下，安装 Pillow 与 NumPy 后执行 `python tools/make_reflow.py`。

## 许可协议与版权声明

- **代码与脚本**（`assets/web/`、`tools/*.py`、`docs/`）：[PolyForm Noncommercial License 1.0.0](./LICENSE)（允许学习、修改与非商业分享；禁止商用；无 AGPL 传染要求）。
- **重绘与分层资产**（`assets/data/portrait/reflow/`、`tools/hud_layers/`）：我方原创改动按 [CC BY-NC 4.0](./LICENSE-ASSETS) 授权参考，并受 [`ASSETS_NOTICE.md`](./ASSETS_NOTICE.md) 中的原作版权边界约束。
- 本仓库非官方出品，原作《おしおき娘々Ｒ》及相关素材权利归 **ぬるぬる坊主** 所有。
