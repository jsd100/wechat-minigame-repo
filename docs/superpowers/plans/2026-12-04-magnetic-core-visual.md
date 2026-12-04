# 磁核 C 方案 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改吸附判定、质量、半径、结算与关卡规则的前提下，把磁核换成「C · 流体核 + 极光外环」：实体青釉核、内部白星、双极光带、断弧魔法阵，以及 0.20–0.30 秒绷紧 → 0.12 秒拽脱 → 0.9 秒回弹的纯视觉手感。

**Architecture:** 纯状态机 `magnet-feel.ts` 负责时间包络，不依赖 `cc`，可直接进 Node 测试；`magnet-geometry.ts` 负责程序化网格；`magnet-visuals.ts` 负责节点、材质与每帧形变；`MagnetCore.ts` 只保留移动、阻挡、范围缩放，并把视觉事件转给前两者；`SuckScene.ts` 只在真实吸附状态变化时打点，不改变任何玩法计时。

**Tech Stack:** Cocos Creator 3.8.8、TypeScript、GLSL ES 1.0（WebGL1）、微信小游戏、Node test runner。

**Spec:** `docs/superpowers/specs/2026-12-04-magnetic-core-visual-design.md`

## Global Constraints

- 不改玩法：质量、吸附半径、磁力等级、崩塌阈值、星级线、关卡目标、`beginStruggle`/`pullSpeed`/`effRadius`/`absorbMass` 全部保持现状。
- 0.20–0.30 秒是视觉包络，不是物理延迟；重物实际拉得更久时保持 90% 绷紧姿态，直到真实 `absorb`。
- 轻物 0.06–0.08 秒是视觉起手，不提前结算；连吸时不能让每次轻物都重置重物绷紧。
- 地面亮弧外径必须严格等于当前 `fieldTarget`；断口、节点、snap 外扩都不能改变可读半径。
- 颜色只用 `#79CEC0`、`#1B6565`、`#FAE3A2`、`#FFFDF4`、`#E9B85C`；基础态不出现粗金环，`combo >= 8` 才让地面亮弧转金。
- 不加后处理、不加贴图、不改 HUD/岛/塔/道具；WebGL1 兼容，`additive` 层 `depthWrite=false`。
- 磁核视觉预算：MeshRenderer ≤10、三角形 ≤2.5k；微信主包 ≤4MB（基线 4,003,538 bytes）。
- 每个 TypeScript 任务结束运行 `npm test --workspace=magnetic-island`；可跑 Creator 时再跑 `npm run check --workspace=magnetic-island`。
- 每个任务只暂存本任务文件再 commit；不提交 `build/`、`temp/`、`library/` 或临时截图。

## Review Focus

1. **重物拉得比 0.28 秒更久**：视觉必须停在 90% 绷紧，不能提前 snap、不能松回去；由 Task 1 的 `hold` 测试和 Task 4 的 `MagnetCore` 契约覆盖。
2. **轻物先被吸走、重物还在绷紧**：轻物的 `absorb` 不能触发重物 snap；由 Task 1 的 `absorb` 归属测试覆盖。
3. **绷紧中又进入一个物件**：更重的可以接管方向，更轻的不能重置计时；由 Task 1 的 `attract` 抢占测试覆盖。
4. **combo 掉到 8 以下或重开关卡**：地面必须从金色回到青色，不能卡住；由 Task 5 的 `setCombo` 接线和 Task 6 的连击验收覆盖。
5. **`fieldTarget` 在绷紧/外扩时改变**：亮弧仍等于真实半径，不能被 snap 缩放带偏；由 Task 4 的 `fieldNode` 缩放契约和 Task 6 的范围可读性截图覆盖。
6. **极端 yaw 下透明层排序**：草地、极光带、核壳、白星不能出现黑边或穿帮；由 Task 2 的 additive 测试和 Task 6 的 8 yaw 截图覆盖。

---

### Task 1: 纯视觉手感状态机

**Files:**
- Create: `games/magnetic-island/assets/magnetic/runtime/suck/magnet-feel.ts`
- Create: `games/magnetic-island/tests/magnet-feel.test.cjs`
- Modify: `games/magnetic-island/tools/test-rules.cjs`

**Interfaces:**
- Consumes: 无。
- Produces: `FEEL`（`HEAVY_TENSION: 0.28`、`MID_TENSION: 0.22`、`LIGHT_TENSION: 0.07`、`SNAP: 0.12`、`SETTLE: 0.9`、`HOLD: 0.9`、`SNAP_OVERSHOOT: 1.25`、`CORE_SQUASH: 1.12`、`RIBBON_STRETCH: 1.14`、`GROUND_MIN: 0.90`、`GROUND_MAX: 1.04`）；`MagnetFeel`，方法 `attract(mass: number): boolean`、`absorb(mass: number): boolean`、`reset(): void`、`update(dt: number): void`；只读 `phase: 'idle'|'tension'|'hold'|'snap'|'settle'`、`tension: number`、`snap: number`、`settle: number`、`mass: number`。

- [ ] **Step 1: 写失败测试**

```js
// tests/magnet-feel.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { join } = require('node:path');
const root = process.env.MAGNETIC_TEST_DIR;
const { FEEL, MagnetFeel } = require(join(root, 'runtime/suck/magnet-feel.js'));

test('重物 0.28 秒绷紧，0.28 秒后保持 90%，真实吸附才 snap', () => {
    const f = new MagnetFeel();
    assert.equal(f.attract(6), true);
    assert.equal(f.phase, 'tension');
    f.update(0.14);
    assert.ok(Math.abs(f.tension - 0.5) < 0.05);
    f.update(0.14);
    assert.equal(f.phase, 'hold');
    assert.equal(f.tension, FEEL.HOLD);
    assert.equal(f.snap, 0);
    assert.equal(f.absorb(6), true);
    assert.equal(f.phase, 'snap');
    assert.equal(f.snap, 1);
    f.update(FEEL.SNAP);
    assert.equal(f.phase, 'settle');
    f.update(FEEL.SETTLE);
    assert.equal(f.phase, 'idle');
});

test('中件 0.22 秒、轻件 0.07 秒；轻件不拉长', () => {
    const mid = new MagnetFeel();
    mid.attract(2);
    mid.update(FEEL.MID_TENSION);
    assert.equal(mid.phase, 'hold');
    const light = new MagnetFeel();
    light.attract(0.4);
    light.update(FEEL.LIGHT_TENSION);
    assert.equal(light.phase, 'hold');
});

test('提前吸走立即 snap，不补等 0.28 秒', () => {
    const f = new MagnetFeel();
    f.attract(6);
    f.update(0.05);
    assert.equal(f.absorb(6), true);
    assert.equal(f.phase, 'snap');
    assert.equal(f.snap, 1);
});

test('重物绷紧时，轻物不能抢占、不能触发 snap', () => {
    const f = new MagnetFeel();
    f.attract(6);
    assert.equal(f.attract(0.4), false);
    assert.equal(f.mass, 6);
    f.update(FEEL.HEAVY_TENSION);
    assert.equal(f.phase, 'hold');
    assert.equal(f.absorb(0.4), false);
    assert.equal(f.phase, 'hold');
});

test('reset 回到 idle，之后可重新开始', () => {
    const f = new MagnetFeel();
    f.attract(6);
    f.update(0.1);
    f.reset();
    assert.equal(f.phase, 'idle');
    assert.equal(f.tension, 0);
    assert.equal(f.attract(0.4), true);
});
```

- [ ] **Step 2: 运行并确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，`Cannot find module .../runtime/suck/magnet-feel.js`。

- [ ] **Step 3: 实现状态机并接入测试编译**

`magnet-feel.ts` 只写纯逻辑，不 import `cc`。`attract` 在 `idle` 或新物件更重时接受；`tension` 到时长后进入 `hold`，轻物 `hold` 用 0.25、重/中物用 `FEEL.HOLD`；`absorb` 只在当前 `mass` 不小于活动质量时返回 true 并进入 `snap`；`update` 依次推进 `tension → hold → snap → settle → idle`。

`tools/test-rules.cjs` 的 `runtimeModules` 从 `['palette']` 改为 `['palette', 'suck/magnet-feel']`。

- [ ] **Step 4: 运行并确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: 新增 5 项测试 PASS，原有 78 项仍 PASS。

- [ ] **Step 5: 提交**

```bash
git add games/magnetic-island/assets/magnetic/runtime/suck/magnet-feel.ts \
  games/magnetic-island/tests/magnet-feel.test.cjs \
  games/magnetic-island/tools/test-rules.cjs
git commit -m "feat(magnetic): add magnet feel state machine"
```

---

### Task 2: 磁核着色器与材质预设

**Files:**
- Modify: `games/magnetic-island/assets/resources/effects/diorama-lit.effect`
- Modify: `games/magnetic-island/assets/magnetic/runtime/visual/diorama/material.ts`
- Modify: `games/magnetic-island/assets/magnetic/runtime/visual/material-lib.ts`
- Test: `games/magnetic-island/tests/visual-contract.test.cjs`

**Interfaces:**
- Consumes: 现有 `diorama-lit` effect 与 `MaterialLibrary`。
- Produces: `MagnetMaterialKind = 'core'|'shell'|'star'|'seam'|'ribbon'|'field'|'thread'|'spark'`；`MaterialLibrary.magnet(kind: MagnetMaterialKind): Material`。材质必须带 `magnetTension`、`magnetDir`、`magnetTime` 三个可写 uniform。

- [ ] **Step 1: 写失败测试**

在 `tests/visual-contract.test.cjs` 增加：

```js
test('磁核着色器：additive、极光形变、无高光', () => {
    const src = readFileSync(join(__dirname, '../assets/resources/effects/diorama-lit.effect'), 'utf8');
    assert.ok(src.includes('additive'));
    assert.ok(src.includes('USE_MAGNET_RIBBON'));
    assert.ok(src.includes('USE_MAGNET_WOBBLE'));
    assert.ok(src.includes('magnetTension'));
    assert.ok(src.includes('magnetDir'));
    for (const banned of ['specular', 'metallic', 'envMap', 'rim']) {
        assert.ok(!src.includes(banned), `着色器不得包含 ${banned}`);
    }
});
test('材质库：磁核预设齐全', () => {
    const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/visual/material-lib.ts'), 'utf8');
    for (const kind of ['core', 'shell', 'star', 'seam', 'ribbon', 'field', 'thread', 'spark']) {
        assert.ok(src.includes(`'${kind}'`), `缺少磁核材质 ${kind}`);
    }
});
```

- [ ] **Step 2: 运行并确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，effect 缺少 `additive` 或材质缺少预设。

- [ ] **Step 3: 扩展 effect 与材质**

`diorama-lit.effect` 增加第三个 technique `additive`（`blendSrc: src_alpha`、`blendDst: one`、`depthWrite: false`、`cullMode: none`），保留现有 opaque/transparent。顶点着色器增加：

```glsl
#if USE_MAGNET_RIBBON
  vec2 dir = normalize(magnetDir.xz + vec2(0.0001));
  float facing = max(0.0, dot(normalize(local.xz + vec2(0.0001)), dir));
  local.xz += dir * facing * magnetTension * 0.06;
#endif
#if USE_MAGNET_WOBBLE
  local += normalize(In.normal) * sin(local.y * 18.0 + magnetTime * 2.0 + local.x * 9.0) * 0.012;
#endif
```

`DioramaMaterialOptions` 增加 `additive?: boolean`、`magnetRibbon?: boolean`、`magnetWobble?: boolean`；`makeRaw` 用 `options.additive ? 2 : options.transparent ? 1 : 0` 选 technique，并设置 `USE_MAGNET_RIBBON`/`USE_MAGNET_WOBBLE` define。

`MaterialLibrary` 增加 `magnet(kind)`，按 kind 返回缓存的 `diorama.lit`：
- `core`：`#79CEC0`，transparent、unlit、alpha 0.90；
- `shell`：`#79CEC0`，transparent、unlit、alpha 0.12、magnetWobble；
- `star`：`#FFFDF4`，additive、unlit；
- `seam`：`#FAE3A2`，additive、unlit；
- `ribbon`：白底 + vertexColor、additive、unlit、magnetRibbon；
- `field`：白底 + vertexColor、additive、unlit；
- `thread`：白底 + vertexColor、additive、unlit；
- `spark`：`#FFFDF4`，additive、unlit。
`diorama` 不可用时退回现有 `fallback`，但保持 `mainColor`/alpha。

- [ ] **Step 4: 运行并确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: 新增 2 项 PASS，原有测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add games/magnetic-island/assets/resources/effects/diorama-lit.effect \
  games/magnetic-island/assets/magnetic/runtime/visual/diorama/material.ts \
  games/magnetic-island/assets/magnetic/runtime/visual/material-lib.ts \
  games/magnetic-island/tests/visual-contract.test.cjs
git commit -m "feat(magnetic): add magnet glow shader presets"
```

---

### Task 3: 程序化磁核网格与视觉节点

**Files:**
- Create: `games/magnetic-island/assets/magnetic/runtime/suck/magnet-geometry.ts`
- Create: `games/magnetic-island/assets/magnetic/runtime/suck/magnet-visuals.ts`
- Test: `games/magnetic-island/tests/magnet-visual-contract.test.cjs`

**Interfaces:**
- Consumes: `MaterialLibrary.magnet(kind)`、`MagnetFeel`、`FEEL`、`hexToSrgb`。
- Produces: `buildAuroraRibbon(radius: number, width: number, segments: number): Mesh`、`buildMagnetField(): Mesh`、`buildThreadStrip(width: number): Mesh`、`buildSparkRing(count: number, radius: number): Mesh`；`MagnetVisuals`，构造 `new MagnetVisuals(parent: Node, lib: MaterialLibrary)`，公开 `root: Node`、`fieldRoot: Node`，方法 `update(dt: number, feel: MagnetFeel, dir: Vec3, fieldScale: number): void`、`setCombo(combo: number): void`、`pulse(strength: number): void`、`burst(mass: number): void`、`destroy(): void`。

- [ ] **Step 1: 写失败测试**

```js
// tests/magnet-visual-contract.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = (p) => readFileSync(join(__dirname, '../assets/magnetic/runtime/suck', p), 'utf8');

test('磁核网格：五个构建器与色板齐全', () => {
    const src = read('magnet-geometry.ts');
    for (const name of ['buildAuroraRibbon', 'buildMagnetField', 'buildThreadStrip', 'buildSparkRing']) {
        assert.ok(src.includes(name), `缺少 ${name}`);
    }
    for (const hex of ['#79CEC0', '#1B6565', '#FAE3A2', '#FFFDF4', '#E9B85C']) {
        assert.ok(src.includes(hex), `缺少色值 ${hex}`);
    }
    assert.ok(src.includes('colors: new Float32Array'));
});

test('磁核视觉：节点、材质与形变入口齐全', () => {
    const src = read('magnet-visuals.ts');
    for (const token of ['fieldRoot', 'magnet(\'core\')', 'magnet(\'ribbon\')', 'magnet(\'field\')', 'setCombo', 'burst', 'magnetTension']) {
        assert.ok(src.includes(token), `缺少 ${token}`);
    }
});
```

- [ ] **Step 2: 运行并确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，`magnet-geometry.ts` 不存在。

- [ ] **Step 3: 实现网格与视觉节点**

`magnet-geometry.ts` 用 `positions/normals/uvs/colors/indices` 手写网格：
- `buildAuroraRibbon`：XZ 平面环带，48/36 段，宽 0.055/0.035，颜色沿角度做 `#FAE3A2 → #2F9E97 → #FFFDF4` 渐变；
- `buildMagnetField`：半径 1 的 70% 断弧 + 0.82 内断弧 + 8 个菱形节点 + 0.25 alpha 的完整淡边界；
- `buildThreadStrip`：沿 +X 的 1 单位长窄带；
- `buildSparkRing`：16 个菱形围绕半径 0.4。

`magnet-visuals.ts` 构建：
- `root` 下 `body`（球 0.28，16×12）、`star`（球 0.12）、`seam`（torus 0.30/0.006）、两层 `shell`（0.31/0.35）、`ribbonA`（0.46/0.055/48，倾斜 15°）、`ribbonB`（0.54/0.035/36，倾斜 65°）；
- `fieldRoot` 放在 `RING_Y - CORE_Y`，内含 `fieldPulse` 与 `buildMagnetField()`；
- `thread` 与 `spark` 池化节点，默认隐藏；
- `update` 把 `feel.tension` 写入 ribbon 材质 `magnetTension`，`dir` 写入 `magnetDir`，`magnetTime += dt`；按 `feel.snap` 做核压扁、ribbon 过冲、fieldPulse 外扩和 spark 收缩；
- `setCombo` 只在跨过 8 时切换 `field` 材质 `mainColor`（青/金），不要每帧 new Material。

- [ ] **Step 4: 运行并确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: 新增 2 项 PASS，原有测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add games/magnetic-island/assets/magnetic/runtime/suck/magnet-geometry.ts \
  games/magnetic-island/assets/magnetic/runtime/suck/magnet-visuals.ts \
  games/magnetic-island/tests/magnet-visual-contract.test.cjs
git commit -m "feat(magnetic): build procedural magnet visuals"
```

---

### Task 4: 重接 MagnetCore，保留移动与范围语义

**Files:**
- Modify: `games/magnetic-island/assets/magnetic/runtime/suck/MagnetCore.ts`

**Interfaces:**
- Consumes: `MagnetFeel`、`MagnetVisuals`、`FEEL`。
- Produces: `MagnetCore.attract(mass: number, x: number, z: number): boolean`、`MagnetCore.absorb(mass: number): boolean`、`MagnetCore.setCombo(combo: number): void`、`MagnetCore.reset(): void`；保留 `setTarget`、`setBlockers`、`setFieldRadius`、`pulse`、`update`、`x`、`z`、`node`。

- [ ] **Step 1: 写失败测试**

```js
// tests/magnet-core-contract.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/suck/MagnetCore.ts'), 'utf8');

test('MagnetCore：移动与范围语义原样保留', () => {
    assert.ok(src.includes('CORE_Y = 0.52'));
    assert.ok(src.includes('RING_Y = 0.195'));
    assert.ok(src.includes('maxSpeed = 15.5'));
    assert.ok(src.includes('accel = 120'));
    assert.ok(src.includes('setBlockers('));
    assert.ok(src.includes('setTarget('));
    assert.ok(src.includes('setFieldRadius('));
    assert.ok(src.includes('this.visuals.fieldRoot.setScale'));
});

test('MagnetCore：视觉事件与旧金环拆除', () => {
    for (const token of ['MagnetFeel', 'MagnetVisuals', 'attract(', 'absorb(', 'setCombo(', 'reset(']) {
        assert.ok(src.includes(token), `缺少 ${token}`);
    }
    assert.ok(!src.includes('lib.brass('), '旧黄铜环必须移除');
    assert.ok(!src.includes('makeRing('), '旧 makeRing 必须移除');
});
```

- [ ] **Step 2: 运行并确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，旧 `MagnetCore.ts` 仍含 `lib.brass(`。

- [ ] **Step 3: 重写 MagnetCore 的组合层**

保留 `setTarget`/`setBlockers`/`setFieldRadius`/`pulse` 与 `update` 的软跟随数学；删除 body/inner/ringA/ringB/field 的直接构建，改为 `this.visuals = new MagnetVisuals(this.node, lib)`。`setFieldRadius` 仍只写 `fieldTarget`；`update` 仍平滑 `fieldNode` 的缩放，但 `fieldNode` 改为 `this.visuals.fieldRoot`，并把 `feel.update(dt)` 与 `visuals.update(dt, feel, pullDir, fieldScale)` 放在移动之后。`attract` 只在 `feel.attract(mass)` 接受时更新 `pullDir`；`absorb` 把结果转给 `visuals.burst`；`pulse` 仍叠加 `fieldScale`，不要和 snap 弹簧混用。

- [ ] **Step 4: 运行并确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: 新增 2 项 PASS，原有测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add games/magnetic-island/assets/magnetic/runtime/suck/MagnetCore.ts \
  games/magnetic-island/tests/magnet-core-contract.test.cjs
git commit -m "feat(magnetic): rebuild magnet core on visual kit"
```

---

### Task 5: 接入真实吸附事件与 combo

**Files:**
- Modify: `games/magnetic-island/assets/magnetic/runtime/suck/SuckScene.ts`
- Test: `games/magnetic-island/tests/magnet-integration.test.cjs`

**Interfaces:**
- Consumes: `MagnetCore.attract/absorb/setCombo`。
- Produces: 三个视觉打点；不产生新的玩法状态。

- [ ] **Step 1: 写失败测试**

```js
// tests/magnet-integration.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/suck/SuckScene.ts'), 'utf8');

test('SuckScene：进入吸附态打 attract，真实吸走打 absorb', () => {
    assert.match(src, /core\.attract\(it\.mass, it\.pos\.x, it\.pos\.z\)/);
    assert.match(src, /core\.absorb\(it\.mass\)/);
});

test('SuckScene：combo 变化同步给磁核，且不改玩法计时', () => {
    assert.match(src, /core\.setCombo\(this\.combo\)/);
    assert.ok(src.includes('it.mass >= 4) it.beginStruggle()'));
    assert.ok(src.includes('this.core.setFieldRadius(effRadius(this.level_, this.combo))'));
});
```

- [ ] **Step 2: 运行并确认失败**

Run: `npm test --workspace=magnetic-island`
Expected: FAIL，`SuckScene.ts` 尚未调用 `attract/absorb/setCombo`。

- [ ] **Step 3: 接入三处打点**

在 `if (it.state === 'idle' && !it.locked)` 分支中，`beginStruggle/beginPull` 之前调用 `this.core.attract(it.mass, it.pos.x, it.pos.z)`；在 `it.update(...)` 返回 true 后调用 `this.core.absorb(it.mass)`；在 combo 增加/衰减后调用 `this.core.setCombo(this.combo)`。不要改 `gained`、`absorbMass`、`effRadius`、`beginStruggle`、`beginPull`、`stepSink` 的任何数值或顺序。

- [ ] **Step 4: 运行并确认通过**

Run: `npm test --workspace=magnetic-island`
Expected: 新增 2 项 PASS，原有测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add games/magnetic-island/assets/magnetic/runtime/suck/SuckScene.ts \
  games/magnetic-island/tests/magnet-integration.test.cjs
git commit -m "feat(magnetic): wire magnet visual events"
```

---

### Task 6: 构建、实机视觉验收与调平

**Files:**
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/report.md`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/style-000.jpg`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/style-090.jpg`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/style-180.jpg`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/style-270.jpg`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/contact-sheet.jpg`
- Create: `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/actual-level.jpg`

**Interfaces:**
- Consumes: 前面全部任务。
- Produces: 可复核的视觉证据、评分与残余差距；不改产品代码，除非调平需要且重新跑测试。

- [ ] **Step 1: 跑规则与项目检查**

Run: `npm test --workspace=magnetic-island`
Expected: 全部 PASS。

Run: `npm run check --workspace=magnetic-island`
Expected: `Magnetic Island project checks passed.`

- [ ] **Step 2: 构建试玩包**

Run: `npm run build:magnetic:playtest`
Expected: 生成 `games/magnetic-island/build/wechatgame-playtest`，退出码 36 被构建脚本视为成功。

Run: `du -sb games/magnetic-island/build/wechatgame-playtest`
Expected: ≤ 4,194,304 bytes；记录与基线 4,003,538 的差值。

- [ ] **Step 3: 截 8 yaw + 3 pitch + 实际关卡**

用 `npm run dev:cocos:magnetic` 打开预览，进入 `?styleLab=1&yaw=0&pitch=26`，按 0/45/90/135/180/225/270/315 截图；再在 yaw 0 截 22/26/30 三个 pitch。实际关卡截一张含 HUD 的 0°。所有图 1080×1920，存到 `acceptance/magnet-core/`。

- [ ] **Step 4: 评分并写报告**

报告按 25/25/20/15/15 打分：造型与重量 25、绷紧/拽脱手感 25、地面范围可读性 20、色板与材质 15、性能与鲁棒性 15；目标总分 ≥90，且“范围可读性”和“玩法回归”为一票否决。报告必须列出：
- 与 `magnet-core-c-mockup.png` 的并排差异；
- 8 yaw 中最低分的角度；
- 重物、轻物连吸、combo 掉档三段的观察；
- 残余差距与是否值得再改。

- [ ] **Step 5: 提交验收**

```bash
git add docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core
git commit -m "test(magnetic): accept magnet core visual"
```
