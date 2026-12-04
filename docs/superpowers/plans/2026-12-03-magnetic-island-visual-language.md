# 《磁力浮岛》视觉语言重做 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改玩法、关卡规则与数值的前提下，把《磁力浮岛》的视觉层替换成「任意角度 90% 的低模粉彩 diorama」：代理用 Blender Python 生成岛体与英雄件，Cocos 程序化做小件与背景，自定义哑光 shader + 烘焙 AO 统一光照，24 角度验收。

**Architecture:** 新增纯数据层 `core/visual-palette.ts`、`core/camera-config.ts`、`core/visual-manifest.ts` 作为色板、相机与资产契约；新增 `runtime/visual/diorama/` 负责 `diorama-lit` 材质、glTF 资产加载、360° 背景与风格实验室；Blender 脚本放 `tools/blender/`，产物放 `assets/magnetic/art/`；现有 `GameBootstrap`、`SuckKit`、`SuckItemView`、`CameraRig` 做替换与回退。

**Tech Stack:** Cocos Creator 3.8.8 LTS、TypeScript、Blender 4.x Python、GLSL ES 1.0（WebGL1）、微信小游戏、Node test runner。

**Spec:** `docs/superpowers/specs/2026-12-03-magnetic-island-visual-language-design.md`

## Global Constraints

- 不改玩法：质量、吸附半径、磁力等级、崩塌阈值、星级线、关卡目标全部保持现状。
- 不改关卡数量；允许移动/聚集可吸件与装饰件的位置，允许小件成簇；不改 `SuckItemDef` 的规则字段。
- 资产由代理用 Blender Python 生成；脚本、`.blend`、`.glb` 一起入库，改参数可重跑。
- 颜色全部来自 `VISUAL_PALETTE`；3D 材质禁止 metallic、specular、envmap、rim、outline；不加后处理。
- 主包 ≤4MB（目标 3.9MB）；低端机 ≥30fps、中端 60fps；draw calls ≤80（硬上限 120）；三角面 ≤60k。
- 所有视觉验收用 1080×1920、8 yaw（0/45/…/315）× 3 pitch（22/26/30）、无 UI。
- 每个 TypeScript 任务结束运行 `npm test --workspace=magnetic-island`；能跑 Creator 时再跑 `npm run typecheck --workspace=magnetic-island` 与 `npm run check --workspace=magnetic-island`。
- 每个任务只暂存本任务文件再 commit；不要把 `build/`、`temp/`、`library/` 或截图临时文件提交。

## Review Focus

1. **WebGL1 着色器编译与阴影宏**：`diorama-lit` 在微信 WebGL1 下必须编译通过，且能接收一盏方向光阴影；失败时退回 `builtin-standard` 哑光参数。由 Task 2 与 Task 7 的验证步骤覆盖。
2. **glTF 顶点色/AO 导入**：Cocos 可能丢 `COLOR_0`；必须验证「顶点色」与「16×16 色板 + UV」两条路，至少一条在微信下稳定。由 Task 3 与 Task 5 覆盖。
3. **主包 4MB**：英雄件 GLB 与旧贴图替换后不能超 3.9MB；超了先移 `art` 分包/远程包。由 Task 3、Task 5、Task 9 覆盖。
4. **220 个物件的 draw call**：小件各自 MeshRenderer 可能超 120；先测量，超了再做簇 + 池化，不要提前过度设计。由 Task 8 覆盖。
5. **相机取景与拖动手感**：FOV 42–45、pitch 24–26、岛占屏 68–72% 可能压缩可拖范围；先按目标做，手感不过就回 28–30° pitch 并加厚崖壁。由 Task 1 与 Task 4 覆盖。
6. **360° 背面穿帮**：任何 yaw 不能出现空板、未着色背面、缺 AO、背景缺口。由 Task 4、Task 6、Task 9 的背台检查覆盖。

## File Structure

```
assets/magnetic/
  core/
    visual-palette.ts          新增  色板唯一数据源（纯数据，无 cc）
    camera-config.ts           新增  FOV/pitch/取景系数（纯数据）
    visual-manifest.ts         新增  英雄件清单、三角面预算、动态/静态、视觉缩放
  runtime/
    visual/
      material-lib.ts          修改  接入 diorama 材质；保留旧接口与 standard 回退
      diorama/
        material.ts            新增  DioramaMaterialLibrary：lit/hero/sky/cloud/glow/fog
        asset-kit.ts           新增  art bundle / resources 的 glTF 预加载与 Mesh 缓存
        background.ts          新增  360° 远岛/云环/雾带
        style-lab.ts           新增  360° 风格实验室（无玩法）
    CameraRig.ts               修改  使用 CAMERA_CONFIG；支持 setView(yaw,pitch)
    GameBootstrap.ts           修改  环境/材质/岛体接入；STYLE_LAB 模式
  runtime/suck/
    SuckKit.ts                 修改  SuckMeshes 增加 hero；meshesFor 优先用 GLB
    SuckItemView.ts            修改  去掉 gear sprite；视觉缩放读 manifest
    SuckCluster.ts             新增  条件任务：小件簇 + 池化（draw call 超标才做）
  levels/
    suck-levels.ts             修改  只动位置/簇，不动质量与规则（Task 8 可选）
  art/                         新增  Blender 产物（GLB + .meta），设为 Bundle `art`
  resources/effects/
    diorama-lit.effect         新增  自定义哑光着色器（resources 保证进包）
tools/blender/
  style_kit.py                 新增  色板、倒角、flat、AO、导出
  gen_island.py                新增  岛体
  gen_tower.py                 新增  塔段
  gen_props.py                 新增  齿轮/板/梁/基座/岩石/木箱/桶/板/灌木/草/花/根须
  gen_background.py            新增  远岛/云
  render_preview.py            新增  三视图预览
  README.md                    新增  安装与运行
tests/
  visual-contract.test.cjs     新增  色板/相机/清单/材质契约
docs/superpowers/specs/assets/magnetic-island/
  style-sheet-v1.png           新增  P2 产出
  acceptance/                  新增  24 角度截图、评分、盲测记录
```

**依赖顺序：** Task 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10。Task 5/6 可并行，但都要等 Task 3 的管线验证。Task 8 是条件任务，draw call 没超就跳过实现、只留测量记录。

---

### Task 1: 视觉契约数据与测试

**Files:**
- Create: `assets/magnetic/core/visual-palette.ts`
- Create: `assets/magnetic/core/camera-config.ts`
- Create: `assets/magnetic/core/visual-manifest.ts`
- Test: `tests/visual-contract.test.cjs`

**Interfaces:**
- Consumes: 无。
- Produces: `VISUAL_PALETTE`（19 个角色，hex 字符串）、`CAMERA_CONFIG`（`fovDeg/pitchDeg/framingScale/islandWidthRatio`）、`VisualAssetId`（`island|tower|gear|panel|beam|base|rock|screw|crate|plank|bush|grass|flower|roots|distant-island|cloud`）、`HERO_ASSETS`（`VisualAssetSpec[]`）、`ITEM_VISUAL_SCALE: number`。

- [ ] **Step 1: 写失败测试**

```js
// tests/visual-contract.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { join } = require('node:path');
const root = process.env.MAGNETIC_TEST_DIR;
const { VISUAL_PALETTE } = require(join(root, 'core/visual-palette.js'));
const { CAMERA_CONFIG } = require(join(root, 'core/camera-config.js'));
const { HERO_ASSETS, ITEM_VISUAL_SCALE } = require(join(root, 'core/visual-manifest.js'));

test('色板：关键角色与参考图一致', () => {
    assert.equal(VISUAL_PALETTE.skyTop, '#9DD2DD');
    assert.equal(VISUAL_PALETTE.skyHorizon, '#EBF1E3');
    assert.equal(VISUAL_PALETTE.grassLit, '#B6CF62');
    assert.equal(VISUAL_PALETTE.rockLit, '#C9A96E');
    assert.equal(VISUAL_PALETTE.tealLit, '#79CEC0');
    assert.equal(VISUAL_PALETTE.fog, '#F5F7EB');
    assert.equal(Object.keys(VISUAL_PALETTE).length, 19);
});

test('相机：在任意角度口径内', () => {
    assert.ok(CAMERA_CONFIG.fovDeg >= 42 && CAMERA_CONFIG.fovDeg <= 45);
    assert.ok(CAMERA_CONFIG.pitchDeg >= 24 && CAMERA_CONFIG.pitchDeg <= 26);
    assert.ok(CAMERA_CONFIG.framingScale >= 1.20 && CAMERA_CONFIG.framingScale <= 1.30);
    assert.ok(CAMERA_CONFIG.islandWidthRatio >= 0.68 && CAMERA_CONFIG.islandWidthRatio <= 0.72);
});

test('英雄件清单：数量、预算、动态标记齐全', () => {
    assert.ok(HERO_ASSETS.length >= 12);
    for (const a of HERO_ASSETS) {
        assert.ok(a.file.endsWith('.glb'), `${a.id} 必须是 glb`);
        assert.ok(a.triBudget[0] <= a.triBudget[1]);
        assert.equal(typeof a.dynamic, 'boolean');
    }
    assert.ok(ITEM_VISUAL_SCALE >= 1.3 && ITEM_VISUAL_SCALE <= 1.6);
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，`Cannot find module .../core/visual-palette.js`。

- [ ] **Step 3: 实现三个纯数据文件**

`visual-palette.ts` 必须包含设计稿第五节的 19 个角色，键名与 hex 完全一致（`skyTop/skyHorizon/cloudLit/cloudShade/grassLit/grassMid/grassShade/grassDeep/rockLit/rockMid/rockShade/tealLit/tealDeep/creamGold/brassGold/woodBrown/fog/ink/coral`）。`camera-config.ts` 用 `fovDeg: 43, pitchDeg: 25, framingScale: 1.25, islandWidthRatio: 0.70`。`visual-manifest.ts` 先导出 `VisualAssetId` 联合类型，再导出 `HERO_ASSETS`，至少包含岛体、塔、齿轮、板、梁、基座、岩石、木箱、桶、木板、灌木、草、花、根须；每项给 `id/file/triBudget/dynamic`，`ITEM_VISUAL_SCALE = 1.4`。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: PASS，新增 3 个测试全过。

- [ ] **Step 5: Commit**

```bash
git add assets/magnetic/core/visual-palette.ts assets/magnetic/core/camera-config.ts assets/magnetic/core/visual-manifest.ts tests/visual-contract.test.cjs
git commit -m "feat(visual): add palette, camera and asset contracts"
```

---

### Task 2: `diorama-lit` 着色器与材质库

**Files:**
- Create: `assets/resources/effects/diorama-lit.effect`
- Create: `assets/magnetic/runtime/visual/diorama/material.ts`
- Modify: `assets/magnetic/runtime/visual/material-lib.ts`
- Test: `tests/visual-contract.test.cjs`（追加着色器源码契约）

**Interfaces:**
- Consumes: `VISUAL_PALETTE`。
- Produces: `createDioramaMaterials(effect: EffectAsset): DioramaMaterialLibrary`；`MaterialLibrary.hero(): Material`；`MaterialLibrary.diorama: boolean`。

- [ ] **Step 1: 写失败测试**

追加：读取 `assets/resources/effects/diorama-lit.effect` 源码，断言包含 `a_color`、`cc_fog` 或 `fogColor`，且不包含 `specular`、`metallic`、`envMap`、`rim`。

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，文件不存在。

- [ ] **Step 3: 写着色器**

`diorama-lit.effect` 用 GLSL ES 1.0，属性：`a_position/a_normal/a_texCoord/a_color`；uniform：`mainColor`、`shadeTint`、`lightDir`、`lightColor`、`ambientSky`、`ambientGround`、`aoStrength`、`fogColor`、`fogStart`、`fogEnd`、`useVertexColor`。片元做 half-Lambert + `smoothstep(0.35,0.65)` 三段、`mix(ground,sky,N.y*0.5+0.5)` 环境、`color *= mix(1.0, v_color.a, aoStrength)`、距离雾；不写 specular。

- [ ] **Step 4: 实现材质库并接入 `loadMaterials`**

`material.ts` 提供 `lit(colorHex, { vertexColor, ao })`、`hero()`、`sky()`、`cloud(alpha)`、`glow(colorHex,intensity)`、`fog(m)`；`material-lib.ts` 的 `brass/enamel/grass/rock/stone/flat` 全部改走 `diorama-lit`，`metallic=0`、`specularIntensity=0`、无 emissive；`loadMaterials` 从 `resources.load('effects/diorama-lit', EffectAsset)` 取 effect，失败时退回 `standard` 并把 `metallic=0/roughness=1/specularIntensity=0`。新增 `hero()` 用顶点色；旧 `sprite()` 保留但 suck 模式不再调用。

- [ ] **Step 5: 验证编译与视觉**

Run: `npm test --workspace=magnetic-island` → PASS。
在 Creator 预览放一个立方体 + 球，截图检查：三段明暗、无高光、AO 可见、雾正常；若着色器编译失败，记录报错并切回 `standard` 保底，不算通过。

- [ ] **Step 6: Commit**

```bash
git add assets/resources/effects/diorama-lit.effect assets/magnetic/runtime/visual/diorama/material.ts assets/magnetic/runtime/visual/material-lib.ts tests/visual-contract.test.cjs
git commit -m "feat(visual): add diorama lit shader and material library"
```

---

### Task 3: Blender style kit + 单件齿轮 spike

**Files:**
- Create: `tools/blender/style_kit.py`
- Create: `tools/blender/gen_gear.py`
- Create: `tools/blender/README.md`
- Create: `assets/magnetic/art/heroes/gear.glb`（生成物）
- Create: `docs/superpowers/specs/assets/magnetic-island/asset-previews/gear.png`（生成物）

**Interfaces:**
- Consumes: `VISUAL_PALETTE` 的 hex（Python 侧同名常量，测试对比两边）。
- Produces: `gear.glb`（60–140 tris、倒角 0.02–0.04、flat、Color Attribute + AO）；`style_kit.py` 的 `bevel/flat/assign_color/bake_ao/export_glb` 可被后续脚本复用。

- [ ] **Step 1: 安装/验证 Blender**

下载 Blender 4.x LTS macOS arm64 便携版到 `~/.local/blender`，记录 URL 到 `tools/blender/README.md`；运行 `~/.local/blender/Blender.app/Contents/MacOS/Blender --background --python-expr "import bpy; print(bpy.app.version_string)"`，Expected: 打印 4.x 版本。

- [ ] **Step 2: 写 `style_kit.py` 与 `gen_gear.py`**

`style_kit.py` 固定：单位 1.0、倒角 0.02–0.05/1 段、`shade_flat`、Color Attribute、Cycles AO（半径 0.25、64 samples）、GLB 导出 `+Y up`、不导出相机/灯光/贴图。`gen_gear.py` 生成 10 齿、轮辋 12 段、厚 0.1、轮毂凹、辐条的齿轮；输出 `gear.glb` 与三视图 `gear.png`。

- [ ] **Step 3: 生成并检查**

Run: `~/.local/blender/Blender.app/Contents/MacOS/Blender --background --python tools/blender/gen_gear.py`
Expected: `gear.glb` 存在；三角面 60–140；预览图里 10 齿、倒角、flat 面、AO 可见。
在 `tests/visual-contract.test.cjs` 追加：读 `tools/blender/style_kit.py`，断言 `VISUAL_PALETTE` 的 19 个 hex 都在文件里；`npm test --workspace=magnetic-island` Expected: PASS。

- [ ] **Step 4: 导入 Cocos 并替换材质**

把 `gear.glb` 放 `assets/magnetic/art/heroes/`，在 Creator 里设 `assets/magnetic/art` 为 Bundle `art`；运行时 `assetManager.loadBundle('art')` 取 Prefab/Mesh，取第一个 `MeshRenderer.mesh`，换 `lib.hero()`；截 3 个 yaw。Expected: 无贴图、颜色来自顶点色、无高光。

- [ ] **Step 5: 量包体与 draw call**

Run: `npm run build:playtest --workspace=magnetic-island`
Expected: 构建成功；记录主包大小、gear 资源大小、draw call。若 `art` bundle 在微信 `loadBundle` 失败，记录并改走 `resources` 直载，不进入批量生成。

- [ ] **Step 6: Commit**

```bash
git add tools/blender/style_kit.py tools/blender/gen_gear.py tools/blender/README.md assets/magnetic/art/heroes/gear.glb docs/superpowers/specs/assets/magnetic-island/asset-previews/gear.png
git commit -m "feat(visual): add blender style kit and gear spike"
```

---

### Task 4: 360° 风格实验室 + 24 角度基线

**Files:**
- Create: `assets/magnetic/runtime/visual/diorama/style-lab.ts`
- Create: `assets/magnetic/runtime/visual/diorama/background.ts`
- Modify: `assets/magnetic/runtime/CameraRig.ts`
- Modify: `assets/magnetic/runtime/GameBootstrap.ts`

**Interfaces:**
- Consumes: `CAMERA_CONFIG`、`VISUAL_PALETTE`、`createDioramaMaterials`。
- Produces: `CameraRig.setView(yawDeg: number, pitchDeg?: number): void`；`GameBootstrap` 的 `?styleLab=1` 模式；`buildDioramaBackground(parent, lib)`。

- [ ] **Step 1: 相机接入 `CAMERA_CONFIG`**

`CameraRig.ts` 用 `CAMERA_CONFIG.fovDeg/pitchDeg/framingScale` 替换本地常量；`pitch` 改为实例字段；`setView(yaw,pitch)` 直接设置 yaw/pitch 并 `apply()`；`fitDistance` 乘 `framingScale`。保留 yaw 无限旋转与 `FULL_SWIPE_DEG=150` 的灵敏度。

- [ ] **Step 2: 加 `STYLE_LAB` 模式**

`GameBootstrap.start()` 开头读 `location.search`（浏览器预览）或 `sys.localStorage`（微信）里的 `styleLab=1`；命中则只建岛体 blockout + 背景 + 材质，不建关卡、不建磁核。`?yaw=45&pitch=26` 传给 `rig.setView`。

- [ ] **Step 3: 建 360° 背景**

`background.ts` 建三层：近浮石 6–10、中远岛 8–12、远云带 8–12；全部绕 Y 轴均布，`attachMesh(..., false)` 不投影；雾色 `#F5F7EB`，start 28/end 75。

- [ ] **Step 4: 截 24 角度并评分**

按 8 yaw × 3 pitch 截图 1080×1920：`?styleLab=1&yaw=0&pitch=22` … `315/30`。用设计稿 12.1 评分表打分。
Expected: 中位数 ≥80；任何角度 <70 记录问题；不到 80 停止，不进入 Task 5。

- [ ] **Step 5: Commit**

```bash
git add assets/magnetic/runtime/visual/diorama/style-lab.ts assets/magnetic/runtime/visual/diorama/background.ts assets/magnetic/runtime/CameraRig.ts assets/magnetic/runtime/GameBootstrap.ts
git commit -m "feat(visual): add 360 style lab and camera presets"
```

---

### Task 5: 岛体 GLB 与接入

**Files:**
- Create: `tools/blender/gen_island.py`
- Create: `assets/magnetic/art/heroes/island.glb`（生成物）
- Create: `assets/magnetic/runtime/visual/diorama/asset-kit.ts`
- Modify: `assets/magnetic/runtime/GameBootstrap.ts`（`buildIsland('suck')`）

**Interfaces:**
- Consumes: `style_kit.py`、`VISUAL_PALETTE`。
- Produces: `loadDioramaAssets(bundle): Promise<DioramaAssetKit>`；`DioramaAssetKit.mesh(id: VisualAssetId): Mesh | null`；`buildIsland('suck')` 优先用 `mesh('island')`，失败回退现有程序化岛。

- [ ] **Step 1: 生成岛体**

`gen_island.py`：草顶 12–16 边、半径 3.2 ±8%、草唇 0.25、崖壁 3–4 层错台、倒锥底到 -2.4、2–3 根青绿根须；3–5k tris；输出 `island.glb` + 8 角度预览。

- [ ] **Step 2: 写 `asset-kit.ts`**

`loadDioramaAssets` 先 `assetManager.loadBundle('art')`，失败退回 `resources`；按 `HERO_ASSETS` 的 `file` 加载 Prefab，实例化后取第一个 `MeshRenderer.mesh`，缓存 `Map<id, Mesh>`；提供 `clear()` 供测试。

- [ ] **Step 3: 接入 `buildIsland('suck')`**

`suck` 分支：在 `startSuck` 的 `loadMaterials` 之后、`buildIsland` 之前 `await loadDioramaAssets()`；`buildIsland('suck')` 加载 `island.glb`，挂 `lib.hero()`；不再建 56 段草顶/5 层岩板/草边/草丛/铆钉。碰撞半径仍用 `ISLAND_RADIUS=3.2`；草顶高度仍 `GRASS_TOP_Y=0.18`。`legacy` 分支不动。

- [ ] **Step 4: 验证**

Run: `npm test --workspace=magnetic-island` → PASS。
截 8 yaw：岛不是正圆、崖壁有 3–4 层、倒锥底可见、根须在；碰撞与吸件落点不变。若顶点色丢失，改用 16×16 色板 + UV，记录选择。

- [ ] **Step 5: Commit**

```bash
git add tools/blender/gen_island.py assets/magnetic/art/heroes/island.glb assets/magnetic/runtime/visual/diorama/asset-kit.ts assets/magnetic/runtime/GameBootstrap.ts
git commit -m "feat(visual): add blender island and runtime asset kit"
```

---

### Task 6: 英雄件 GLB 与 `SuckKit` 映射

**Files:**
- Create: `tools/blender/gen_tower.py`
- Create: `tools/blender/gen_props.py`
- Create: `assets/magnetic/art/heroes/*.glb`（生成物）
- Modify: `assets/magnetic/runtime/suck/SuckKit.ts`
- Modify: `assets/magnetic/runtime/suck/SuckItemView.ts`
- Modify: `assets/magnetic/core/visual-manifest.ts`（如需补 id）

**Interfaces:**
- Consumes: `DioramaAssetKit`、`VISUAL_PALETTE`、`HERO_ASSETS`。
- Produces: `SuckMeshes.hero?: Mesh | null`；`meshesFor(item)` 优先 `assetKit.mesh(item.kind)`；`attachItemVisual` 用 `lib.hero()`；`SPRITE_KINDS` 为空。

- [ ] **Step 1: 生成塔段与道具**

`gen_tower.py` 生成塔身段（搪瓷箱 + 四角黄铜 + 上下箍 + 窗）与塔顶段（四坡顶 + 檐口），每段 300–600 tris，独立 pivot。`gen_props.py` 生成齿轮、搪瓷板、格构梁、基座/桶、岩石、木箱、木板、灌木、草、花、根须；每件按 `HERO_ASSETS.triBudget` 控制，倒角/flat/顶点色/AO 统一走 `style_kit`。

- [ ] **Step 2: 扩展 `SuckMeshes` 与 `meshesFor`**

```ts
export interface SuckMeshes { hero?: Mesh | null; brass: Mesh | null; enamel: Mesh | null; ink: Mesh | null; }
```
`meshesFor` 先查 `assetKit.mesh(item.kind)`；命中返回 `{ hero, brass:null, enamel:null, ink:null }`；未命中走现有 switch。`attachItemVisual` 先处理 `hero`，否则旧路径。

- [ ] **Step 3: 去掉 gear sprite，调视觉缩放**

`SPRITE_KINDS` 改为空集；`SuckItemView` 的 `spin.setScale(1.3)` 改为 `ITEM_VISUAL_SCALE`；保留接地阴影，颜色改 `#4F6B3A` 一类的草影色。

- [ ] **Step 4: 静态装饰按八扇区落地**

在 `GameBootstrap.buildIsland('suck')` 增加 `buildDioramaDecor(island, lib, assetKit)`：按设计稿 9.1 的八扇区表放静态装饰（木箱、木板、灌木、草、花、根须、浮石）；不参与吸附、不改关卡规则。可吸的桶/齿轮/板/梁仍由 `suck-levels.ts` 提供。

- [ ] **Step 5: 逐件验收**

每件在风格实验室截 3 yaw，按设计稿 12.1 打分；每件 ≥90 才进入下一件。塔段要检查 4 个面都有细节；齿轮检查 8–12 齿；箱/桶检查倒角与厚度。

- [ ] **Step 6: 验证与 Commit**

Run: `npm test --workspace=magnetic-island` → PASS；`npm run build:playtest --workspace=magnetic-island` → 成功。
```bash
git add tools/blender/gen_tower.py tools/blender/gen_props.py assets/magnetic/art/heroes assets/magnetic/runtime/suck/SuckKit.ts assets/magnetic/runtime/suck/SuckItemView.ts assets/magnetic/runtime/GameBootstrap.ts assets/magnetic/core/visual-manifest.ts
git commit -m "feat(visual): replace suck props with blender hero assets"
```

---

### Task 7: 光照、天空、雾、云海统一

**Files:**
- Modify: `assets/magnetic/runtime/GameBootstrap.ts`（`buildEnvironment`、`buildCloudSea`）
- Modify: `assets/magnetic/runtime/visual/material-lib.ts`（`makeSkyTexture`）
- Modify: `assets/magnetic/runtime/visual/diorama/background.ts`
- Modify: `assets/magnetic/runtime/HudController.ts`（仅配色）
- Modify: `assets/magnetic/runtime/suck/MagnetCore.ts`（仅配色）

**Interfaces:**
- Consumes: `VISUAL_PALETTE`、`MaterialLibrary`。
- Produces: `buildEnvironment()` 的新光照/天空/雾；`buildCloudSea()` 的新云色；背景三层与雾带。

- [ ] **Step 1: 主光/环境/阴影**

主光暖白 `#FFF1D6`、约 50,000 lx、世界方向 `(-0.45,1,0.35)`；环境 sky `#BFE3E6` / ground `#E8D9B8`、0.55；补光可选 `#CFE8FF` 8,000 lx 不投影；阴影 1024/2048、PCF soft、distance 20、bias 0.0005、normal bias 0.01。

- [ ] **Step 2: 天空与雾**

`makeSkyTexture` 换 `#9DD2DD → #EBF1E3`，太阳光晕 ≤15%；所有 `diorama-lit` 材质设 `fogColor #F5F7EB / start 28 / end 75`；远岛材质雾更强。

- [ ] **Step 3: 云海与背景**

`buildCloudSea` 的云色改 `#F7F5E5/#DCE8DD`，底面不压黑；`background.ts` 的远岛/云环按 8–12 个均布，任何 yaw 无缺口。

- [ ] **Step 4: 24 角度检查**

重点看：阴影是否青灰、AO 是否进缝隙、雾带是否硬边、天空球接缝、远岛是否穿帮。Expected: 光照/AO 维度 ≥90，背景维度 ≥90。

- [ ] **Step 5: UI 只做配色统一**

`HudController.ts` 的奶油/青/墨改到 palette：奶油底 `#F7F5E5`、文字 `#2E3A38`、强调 `#79CEC0`；不改布局、不改交互、不加新面板。

- [ ] **Step 6: 磁核与 VFX 配色**

`MagnetCore.ts` 的 `CYAN` 改用 `#79CEC0`；外圈金环用 `#E9B85C`；吸附环 combo 金、凹坑 `#4F6B3A`。只改颜色/材质，不改磁力判定、半径、动画时长；不加 bloom。

- [ ] **Step 7: Commit**

```bash
git add assets/magnetic/runtime/GameBootstrap.ts assets/magnetic/runtime/visual/material-lib.ts assets/magnetic/runtime/visual/diorama/background.ts assets/magnetic/runtime/HudController.ts assets/magnetic/runtime/suck/MagnetCore.ts
git commit -m "feat(visual): unify diorama lighting, sky, fog and fx palette"
```

---

### Task 8: 小件簇与性能（条件任务）

**Files:**
- Create: `assets/magnetic/runtime/suck/SuckCluster.ts`（仅当 draw call >80）
- Modify: `assets/magnetic/runtime/suck/SuckScene.ts`
- Modify: `assets/magnetic/levels/suck-levels.ts`（只动位置/簇，不动规则）

**Interfaces:**
- Consumes: `SuckScene` 的 `items`、`SuckItemView` 的 `pos`。
- Produces: `SuckCluster` 的 `absorbNear(core, radius)`；`SuckScene` 在 `update` 里调用；不改变 `canSuck`/质量/半径。

- [ ] **Step 1: 先测量**

在真机/模拟器记录：draw calls、三角面、帧率、同屏物件数。若 draw calls ≤80，跳过 Step 2–3，只把测量写进验收记录。

- [ ] **Step 2: 实现簇**

把小件（screw/gear）按空间网格分簇，每簇合并成一个 Mesh；磁核进入簇半径时隐藏簇网格，池化生成单个小件飞向磁核，飞完回收。簇只影响渲染，不影响 `items` 的规则状态。

- [ ] **Step 3: 验证**

Expected: draw calls ≤80；低端 ≥30fps；吸件反馈仍是「一颗颗飞走」，不是整簇消失。

- [ ] **Step 4: Commit（按是否实现二选一）**

若实现了簇：
```bash
git add assets/magnetic/runtime/suck/SuckCluster.ts assets/magnetic/runtime/suck/SuckScene.ts assets/magnetic/levels/suck-levels.ts
git commit -m "perf(visual): cluster small suck items when draw calls exceed budget"
```
若跳过实现，只提交测量记录：
```bash
git add docs/superpowers/specs/assets/magnetic-island/acceptance/performance.md
git commit -m "docs(visual): record draw call and frame rate baseline"
```

---

### Task 9: 90% 验收

**Files:**
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/`（24 张截图、评分表、盲测记录、剪影、背台清单）
- Modify: `docs/superpowers/specs/2026-12-03-magnetic-island-visual-language-design.md`（如验收口径有调整）

**Interfaces:**
- Consumes: 全部前序任务。
- Produces: 验收记录与结论；若不过，列出失败角度/维度与修复任务。

- [ ] **Step 1: 24 角度截图**

8 yaw × 3 pitch，1080×1920，无 UI；文件名 `yaw000_pitch22.png` … `yaw315_pitch30.png`。

- [ ] **Step 2: 评分**

按设计稿 12.1 八维表，至少 3 人独立打分（用户 + 2 名未参与制作的人）；取中位数。Expected: 加权 ≥90、每维 ≥80、每角 ≥85。

- [ ] **Step 3: 盲测/剪影/背台**

24 张游戏图 + 12 张干扰图，6–10 人盲测（不足 6 人按 3 人、只作参考）；8 张剪影 8/8；背台清单 0 critical。

- [ ] **Step 4: 性能/包体**

低端 ≥30fps、中端 60fps；draw calls ≤80；三角面 ≤60k；主包 ≤4MB（目标 3.9MB）；真机启动/旋转/吸件/塔倒/岛沉/切后台。

- [ ] **Step 5: 结论与 Commit**

若通过：写 `acceptance/report.md`，更新游戏 README 的视觉状态；若不通过：写失败清单，回到对应 Task，不带病宣布完成。
```bash
git add docs/superpowers/specs/assets/magnetic-island/acceptance docs/superpowers/specs/2026-12-03-magnetic-island-visual-language-design.md
git commit -m "docs(visual): add 90 percent acceptance report"
```

---

### Task 10: 文档、清理与交付

**Files:**
- Modify: `games/magnetic-island/README.md`
- Modify: `tools/blender/README.md`
- Create: `docs/superpowers/specs/assets/magnetic-island/style-sheet-v1.png`（P2 产出，若未生成则补）
- Delete/Stop using: 旧贴图与 gear sprite 资源（确认无引用后再删）

**Interfaces:**
- Consumes: 全部前序任务。
- Produces: 可复现的生成/构建/验收说明；旧资源清理记录。

- [ ] **Step 1: 写生成与验收说明**

README 增加：Blender 安装、`gen_all` 命令、GLB 输出路径、art bundle 设置、24 角度截图命令、90% 评分表位置。

- [ ] **Step 2: 清理旧资源**

确认 `textures/grass/rock/brass/grass-tuft/cloud`、gear sprite 不再被引用后，移出 `resources` 或删除；记录包体变化。

- [ ] **Step 3: 最终检查**

Run: `npm test --workspace=magnetic-island`、`npm run typecheck --workspace=magnetic-island`（Creator 已导入时）、`npm run check --workspace=magnetic-island`、`npm run build:playtest --workspace=magnetic-island`。
Expected: 全绿；主包 ≤4MB；验收记录齐全。

- [ ] **Step 4: Commit**

```bash
git add games/magnetic-island/README.md tools/blender/README.md docs/superpowers/specs/assets/magnetic-island/style-sheet-v1.png
git add -u assets/resources   # 仅当确认旧贴图/gear sprite 已无引用并删除
git commit -m "docs(visual): document blender pipeline and acceptance"
```
