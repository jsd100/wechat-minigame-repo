# Blender 低模粉彩资源管线

## 安装

本机使用 Blender 4.5.3 LTS macOS arm64 便携版：

- 官方页面：https://download.blender.org/release/Blender4.5/
- 实际下载镜像（官方 Cloudflare 会拦 curl，清华镜像可用）：
  https://mirrors.tuna.tsinghua.edu.cn/blender/release/Blender4.5/blender-4.5.3-macos-arm64.dmg
- 安装位置：`~/.local/blender/Blender.app`

验证：

```bash
~/.local/blender/Blender.app/Contents/MacOS/Blender --background \
  --python-expr "import bpy; print(bpy.app.version_string)"
```

## 生成齿轮 spike

```bash
cd games/magnetic-island
~/.local/blender/Blender.app/Contents/MacOS/Blender --background \
  --python tools/blender/gen_gear.py
```

输出：

- `assets/magnetic/art/heroes/gear.glb`：10 齿、136 tris、倒角 0.02、flat、COLOR_0（RGB 反照率 + A AO），无材质/贴图/灯光/相机。
- `docs/superpowers/specs/assets/magnetic-island/asset-previews/gear.png`：正/四分之三/顶三视图（仓库根目录）。

## 约定

- 单位 1.0；倒角 0.02–0.05、1 段；`shade_flat`。
- 颜色只走 `Color Attribute`，名称 `Col`；RGB 为反照率，A 为 AO。
- AO 半径 0.25；当前用固定种子半球射线近似（Blender 内可换成 Cycles bake，接口不变）。
- 导出 `+Y up`、应用修改器、不导出相机/灯光/贴图/材质。
- 所有色值与 `assets/magnetic/core/visual-palette.ts` 的 `VISUAL_PALETTE` 一致，测试会逐项比对。
- 资产放在 `assets/magnetic/art`，该目录是 `art` Bundle；运行时用 `assetManager.loadBundle('art')` 加载。
