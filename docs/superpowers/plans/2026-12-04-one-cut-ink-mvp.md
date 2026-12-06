# 《一刀两断》微信小游戏 MVP 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `games/one-cut/` 建成《一刀两断》微信小游戏 V0.5 MVP：单手画线→突进→切开，A 水墨金线，3 波 + 1 Boss，3 刀/12 词条/6 敌人/4 背景，可上线候选。

**Architecture:** 纯规则（数学、线采样、碰撞、伤害、波次、词条、经济、存档、主题配置）全部放 `assets/scripts/core|data`，Node + `node:test` 直接编译验证，不依赖 Creator；Cocos 运行时只做输入、渲染、动画、音频、广告和场景编排。A 主题通过 `ThemeConfig + themes/ink/` 注入，首版不实现第二主题。

**Tech Stack:** Cocos Creator 3.8.8 LTS + TypeScript；Node 24 + `node:test`；微信开发者工具（构建/模拟器/真机）；Seedream/即梦（概念图）；TinyPNG（压缩）。

**Spec:** [2026-12-04-one-cut-ink-design.md](../specs/2026-12-04-one-cut-ink-design.md)（所有数值、范围、验收以该文档为准；本计划只拆执行顺序）

## Global Constraints

- Cocos Creator 固定 3.8.8；TypeScript `strict`；Node `>=24 <25`。
- 竖屏 `750×1334`，`Fit Width`；UI 用 `Widget` + 安全区；按钮 ≥88×88px。
- 主包 ≤4MB；总包 ≤30MB；首屏 ≤5s；中低端安卓 ≥45fps；iPhone 60fps。
- 同屏普通敌人 ≤8；技术上限 40；子弹 ≤80；粒子 ≤150；drawcall ≤80；纹理 ≤30MB。
- 不用 3D、物理引擎、ECS、行为树、通用技能编辑器；不做逐帧动画。
- 不用全屏 Bloom/景深/动态模糊/实时阴影；金光是叠加贴图；裂屏是半分辨率 RenderTexture。
- 首版只实现 `ink` 主题；不写 B/C/D/E 资源，不做切换 UI。
- 首版内容固定：1 英雄、6 敌人、1 Boss（铁处女）、3 波、12 词条、3 刀、4 背景、3 皮肤。
- 玩家 3 生命；所有敌人伤害 1；Boss HP 80，玩家普通伤害 10/完美 15。
- 3 把刀首发全部可用；广告只有复活/翻倍/刷新 + 第 3 局后插屏 + 菜单 Banner；首局不弹插屏。
- 首版不做千手 Boss、6 刀、每日挑战、排行榜、后端、云存档、内购。
- 不生成/使用 AI 中文、Logo、印章文字；所有文字手动排版。
- 不出现血腥/断肢/政治/宗教敏感/日本和服/鸟居/浮世绘/真实 IP。
- 不复制 `breakfast-stall`/`magnetic-island` 的 AppID、UUID、场景、启动图；原型期 `touristappid`。
- 视觉规则：Task 0/18/22/23 开工前必须重读 spec 6.13、6.14、6.15；不得凭记忆实现材质/rig/VFX；视觉分数 <90 或任一维度 <80% = P0。
- **Task 0R 起，90 分证据必须来自真实触摸的可交互构建**；自动循环、静态拼图、只改参数的录屏不能作为 3 秒测试/E 项证据。
- **英雄 rig 必须精确为 spec 6.15.2 的 8 节点**：`Hips/SkirtBack/Torso/SkirtFront/ArmBack/Head/ArmFront/Blade`；禁止 `LegL/LegR/Hat` 独立节点，禁止一张贴图两只手/两条腿/靴子长在披风上。
- **击杀必须包含五层**：hitstop 40-60ms、1 帧闪白、方向性切开、墨滴/纸屑、镜头反馈；`shards` 不得为空；普通击杀缺 hitstop 或完美/Boss 缺慢动作 = E 项 ≤9；缺方向性切开 = E 项 ≤10。
- 所有纯规则必须在 `assets/scripts/core|data`，Node 测试不得 import `cc`。
- 每个任务结束必须跑测试并提交；改核心数值必须更新设计文档第 16 节决策日志。

## File Structure

| 路径 | 责任 |
| --- | --- |
| `games/one-cut/package.json` | workspace、scripts、Creator 版本、UUID |
| `games/one-cut/tsconfig.json` | 继承 Creator 临时 tsconfig；strict |
| `games/one-cut/build.wechatgame.json` | 微信构建：portrait、touristappid、debug |
| `games/one-cut/build.wechatgame.playtest.json` | 真机预览构建；正式 AppID 上线前填 |
| `games/one-cut/tools/scaffold-project.cjs` | 生成工程 UUID/目录/空配置 |
| `games/one-cut/tools/check-project.cjs` | 断言 UUID/版本/appid/无其他游戏身份 |
| `games/one-cut/tools/test-rules.cjs` | 编译 core/data 并跑 Node 测试 |
| `games/one-cut/tools/typecheck.cjs` | Creator 工程类型检查 |
| `games/one-cut/tools/open-creator.cjs` | 打开 Creator |
| `games/one-cut/tools/build-wechatgame.cjs` | 构建微信小游戏 |
| `games/one-cut/assets/scenes/Boot.scene` | 启动/主题加载 |
| `games/one-cut/assets/scenes/Menu.scene` | 菜单/选刀/设置 |
| `games/one-cut/assets/scenes/Game.scene` | 战斗/HUD/升级/结算 |
| `games/one-cut/assets/scripts/core/` | 纯规则：数学/线/碰撞/战斗/波次/经济/存档 |
| `games/one-cut/assets/scripts/data/` | 刀/敌人/波次/词条/主题配置 |
| `games/one-cut/assets/scripts/boot/` | BootLoader/ThemeService |
| `games/one-cut/assets/scripts/gameplay/` | 输入/角色/敌人/Boss/波次/词条/VFX |
| `games/one-cut/assets/scripts/ui/` | HUD/菜单/三选一/结算/暂停/安全区 |
| `games/one-cut/assets/scripts/services/` | 广告/音频/存档/埋点/回放/分享 |
| `games/one-cut/assets/themes/ink/` | 主题配置、英雄/敌人/Boss/背景/VFX/UI/音频 |
| `games/one-cut/assets/effects/` | `ink-sprite`/`gold-additive`/`paper-crack` 三个 2D effect |
| `games/one-cut/assets/materials/` | 共享材质；禁止 per-node 实例 |
| `games/one-cut/assets/spike/` | Task 0 验证资产；正式构建前移出 `assets/`，不得进包 |
| `games/one-cut/tests/` | Node 测试；文件名 `*.test.cjs` |
| `games/one-cut/README.md` | 工程所有权/稳定入口/构建说明 |
| 根 `package.json` | `build:onecut`、`dev:cocos:onecut` 别名 |
| 根 `README.md`/`docs/getting-started.md`/`docs/repository-layout.md`/`AGENTS.md` | 登记新游戏 |

## Review Focus

1. **1800px/s 突进穿过 20px 敌人**：期望扫掠线段命中，不穿透。由 Task 3 的 `sweepCircle` 测试、Task 9 的突进集成覆盖。
2. **触摸取消/暂停/UI 按钮穿透**：期望取消画线返还 50% 墨、UI 点击不进入 Drawing。由 Task 8 的 `LineModel.cancel` 测试、Task 7/8 的 UI 分层手测覆盖。
3. **Boss 核心 0.8s 暴露但被装甲挡住**：期望线穿过装甲只命中核心，不命中身体。由 Task 13 的 `BossBrain` 核心窗口测试覆盖。
4. **激励视频关闭未看完/无填充**：期望不发奖励、不崩溃、按钮恢复。由 Task 20 的 `AdService` mock 测试覆盖。
5. **低端机裂屏 + 粒子 + 8 敌人**：期望自动降级为裂纹贴图、粒子减半，仍 ≥45fps。由 Task 21 的 `PerformanceTier` 测试、Task 22 真机记录覆盖。
6. **视觉 90% 红线**：Task 0 spike 与 Task 18 均按 spec 6.13 打分；总分 <90、任一维度 <80% 或一票否决 = P0，阻塞后续任务/提审。由 Task 0/18/22/23 覆盖。
7. **视觉抢救回归**：Task 0R 后仍出现“滑动无输入/轨迹不跟手/四肢融合/击杀无顿帧”任一，直接判 0R 失败，不得进入 Task 1。由 0R-A/0R-B/0R-C 的截图与 3 秒测试覆盖。

## Milestones

| 周 | 任务 | 交付 | 验收 |
| --- | --- | --- | --- |
| W1 | Task 0R-A/B | 真实触摸/教学层 + 8 节点重切纸偶 | 滑动跟手；30% 剪影 ≥5 块 |
| W2 | Task 0R-C/D + Task 1 | 五层击杀 + 0R 复评 + 工程骨架 | 0R ≥90；真机/3 秒/3 人过 |
| W3 | Task 2-7 | 纯规则/线模型/UI 骨架 | 规则测试全过 |
| W4 | Task 8-11 | 输入/突进/3 敌人/30-45s 切片 | 5 人测试；画线跟手 |
| W5 | Task 12-14 | 6 敌人/Boss/12 词条 | 一局完整；Boss 可打 |
| W6 | Task 15-19 | 3 刀/4 背景/结算/皮肤/分享卡/正式美术/音频 | 3 局不重复；3 秒测试通过 |
| W7 | Task 20-24 | 广告/埋点/回放/低端机/真机/包体/提审 | 45fps；广告正确；材料齐全 |

> 2026-12-05 调整：P1 视觉抢救净增 5-9 个工作日；原 6 周排期无法同时满足“真实输入 + 8 节点重切 + 五层击杀 + 90 分复评”，故 MVP 调整为 7 周。压缩回 6 周等于放弃 90 红线，不允许。

---

### Task 0: 视觉技术预研（HARD GATE，3 天；不通过不进入全量开发）

**Files:**
- Create: `games/one-cut/package.json`（最小 Creator 3.8.8 工程；UUID 在 Task 1 保留）
- Create: `games/one-cut/assets/scenes/VisualSpike.scene`
- Create: `games/one-cut/assets/effects/ink-sprite.effect`、`gold-additive.effect`、`paper-crack.effect`
- Create: `games/one-cut/assets/materials/ink-sprite.mtl`、`gold-additive.mtl`、`paper-crack.mtl`
- Create: `games/one-cut/assets/spike/hero/*`、`enemy/*`、`background/*`、`vfx/*`、`ui/*`
- Create: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Verification: `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-report.md`

**Interfaces:**
- Produces: 一个 10 秒可循环的 `VisualSpike.scene`；不接产品玩法、不接广告/存档。
- Produces: `ink-sprite` 材质参数：`paperTex`、`inkEdge`、`goldRim`、`dissolve`；`gold-additive` 参数：`intensity`；`paper-crack` 参数：`split`。
- Consumes: `docs/superpowers/specs/assets/one-cut/concepts/` 作为风格锚，不直接裁图。
- 规则：Task 1 的 scaffold 必须检测已存在 `package.json`/UUID 并保留；不得覆盖 `assets/effects`、`assets/materials`、`assets/spike`。

- [ ] **Step 1: 建最小工程并配引擎模块**

创建 `games/one-cut/` 最小 Creator 3.8.8 工程；`settings/v2/packages/engine.json` 开启 `2d`、`ui`、`graphics`、`tween`、`particle-2d`、`animation`；路线 B 才开 `spine` 并把 `_option` 设为 `spine-3.8`；关 3D/物理。

- [ ] **Step 2: 写 3 个 effect 和材质**

`ink-sprite.effect`：严格按 spec 6.15.1 的纸纹/墨边/单侧金边/溶解/混合；`gold-additive.effect`：透明叠加金线/金粉；`paper-crack.effect`：半分辨率 RenderTexture 左右偏移 8px。每个材质只保留 1-2 个共享实例，避免 per-node 实例打断合批。

- [ ] **Step 3: 做 10 秒 spike 内容**

1 英雄（**2026-12-05 后只允许 spec 6.15.2 的精确 8 节点**；历史上的“3 张整身姿势”不再作为 90 分路线）、1 墨鬼（body+core）、1 竹墨山门背景（3 层，去金）、HUD（墨量/连击/必杀）、3 VFX（画线/墨爆/纸裂）。循环：画线→突进→切死→完美→裂屏。spike 资产只作验证，正式构建前移出 `assets/` 或明确排除，不得进主包。**Task 0 历史产物若未满足 8 节点/真实触摸/五层击杀，进入 Task 0R，不得直接放行。**

- [ ] **Step 4: 出证据并真机测**

1080×1920 截图 5 张、30% 缩略图 2 张、10 秒录屏；微信开发者工具构建；iPhone + 中低端安卓记录 fps/drawcall/包体/内存。截图/数据存 `docs/superpowers/verification/2026-12-04-one-cut-visual/spike/`。

- [ ] **Step 5: 按 6.13 打分并 gate**

按 spec 6.13 的 100 分表打分（至少 3 人独立评分）；总分 ≥90、任一维度 ≥80%、一票否决全过、中低端 ≥45fps。通过才进入 Task 1；不通过进入 **Task 0R**：先重切 8 节点纸偶与五层击杀，0R 仍不过再上 Spine 或外包，**不得直接进入 Task 1，也不得用整身姿势降级绕过 90 红线**。

```bash
git add games/one-cut docs/superpowers/verification
git commit -m "spike: one-cut visual feasibility gate"
```

> **2026-12-05 裁决：** Task 0 复评约 80-82，未过 90；不重开 Task 0，插入 Task 0R。Task 0R 未过，Task 1 不得开工。

---

### Task 0R: 视觉抢救（P1，8-12 天；Task 1 阻塞）

**Goal:** 在不改核心玩法的前提下，把 Task 0 的“自动视觉片”升级为“真实触摸 + 可读纸偶 + 五层击杀”的 90 分证据。

**Files:**
- Create: `games/one-cut/assets/scripts/spike/SpikeTouchInput.ts`、`SpikeLinePreview.ts`
- Create: `games/one-cut/assets/scripts/core/KillImpact.ts`（纯时序，供 0R 与 Task 11 共用）
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Create: `games/one-cut/assets/resources/spike/hero/rig_v2/{head_hat,torso,arm_front,arm_back,skirt_front,skirt_back,blade,foot_l,foot_r}.png`
- Create: `games/one-cut/tools/build_rig_v2.py`、`check_rig_v2.cjs`
- Modify: `games/one-cut/assets/effects/paper-crack.effect`（3 条锯齿 + 纸白纤维）
- Create: `.superpowers/sdd/2026-12-04-one-cut-ink-mvp/task-0R-brief.md`
- Verification: `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-0R-report.md`

**Interfaces:**
- Produces:
```ts
export class SpikeTouchInput {
  beginScreen(p: Vec2): void;
  moveScreen(p: Vec2): void;
  endScreen(p: Vec2): void;
  cancel(): void;
  isDrawing(): boolean;
}
export class SpikeLinePreview {
  begin(p: Vec2): void;
  move(p: Vec2): void;
  end(): void;
  cancel(): void;
  render(): void;
  setGhostVisible(v: boolean): void;
}
export class KillImpact {
  phaseAt(ms: number, perfect: boolean): {
    hitstopMs: number; flash: boolean; split: number;
    shardCount: number; inkCount: number; slowMo: boolean;
  };
}
```
- Consumes: `SpikeController` 的现有 10s 时间轴只作为 `mode=auto` 的演示；`mode=play` 必须由触摸驱动。
- 规则：0R 的输入/预览代码只留在 `assets/scripts/spike/`，不得进正式主包；`KillImpact` 是无 `cc` 的纯时序模块，放 `core/` 供 Task 11 复用。正式输入仍在 Task 8。

#### Task 0R-A: 真实触摸与首次三秒手势层（3-4 天）

**Files:**
- Create: `games/one-cut/assets/scripts/spike/SpikeTouchInput.ts`
- Create: `games/one-cut/assets/scripts/spike/SpikeLinePreview.ts`
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`

- [x] **Step 1: 写输入接线（不写自动线）**

`SpikeTouchInput` 用 `input.on(Input.EventType.TOUCH_START/MOVE/END/CANCEL)`，只跟踪第一根手指；坐标用 `uiTransform.convertToNodeSpaceAR(new Vec3(touch.getUILocation().x, touch.getUILocation().y, 0))`；`touches.length > 1` 时只保留第一根。禁止使用 `URLSearchParams`。

- [x] **Step 2: 写预览线**

`SpikeLinePreview` 用 `Graphics`：2px 白芯 + 当前刀 `lineWidth × 0.75` 金身；`TOUCH_MOVE` 每 ≥10px 加一点，最多 80 点；线尾 0.2s 淡出；终点画 32px 环；线尾画 6px 方向箭头；经过核心 60px 内核心亮 40px 金环。

- [x] **Step 3: 接首次手势 ghost**

未触摸时在屏幕下 1/3 播放半透明手指 1.2s，最多 3 次；手指从 `(0.32w,0.78h)` 到 `(0.60w,0.52h)`，同时画金色笔迹；第一次 `TOUCH_START` 立刻隐藏；第一次成功 Dash 后永久隐藏。

- [x] **Step 4: 把 release 接到现有 Dash**

`SpikeController` 增加 `mode=play`（gate 默认）与 `mode=auto`（旧演示保留）。`mode=play` 下禁止自动画线；`TOUCH_END` 且线长 ≥80px 才启动现有 3.2-4.55s 的 dash/slash 段；松手到 Dash 的延迟 ≤100ms；线长 <80px 只塌成墨点。

- [x] **Step 5: 模拟器手测与截图**

微信开发者工具模拟器：按下→画一条穿过核心的曲线→松手；预期线跟手、ghost 消失、0.1s 内角色突进、出现斩击。存 `shot-0R-ghost.jpg`、`shot-0R-draw.jpg`、`shot-0R-release.jpg` 到 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/`。

- [x] **Step 6: 提交**

```bash
git add games/one-cut/assets/scripts/spike docs/superpowers/verification/2026-12-04-one-cut-visual/0R
git commit -m "spike: add real touch line and first-run gesture"
```

**0R-A gate:** 模拟器里必须能用鼠标/触摸画出线；不触摸时 3 秒内能看到 ghost finger；`mode=play` 下没有任何自动金线。

> 2026-12-05：0R-A PASS。证据 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/`；报告 `spike-0R-report.md`。0R-B/C/D 未开工，Task 0R 仍 HOLD。

#### Task 0R-B: 8 节点纸偶重切（4-6 天）

**Files:**
- Create: `games/one-cut/tools/build_rig_v2.py`、`games/one-cut/tools/check_rig_v2.cjs`
- Create: `games/one-cut/assets/resources/spike/hero/rig_v2/*.png`
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Create: `.superpowers/sdd/2026-12-04-one-cut-ink-mvp/task-0R-brief.md` 的 rig 章节

- [x] **Step 1: 重画/重切 8 部件**

按 spec 6.15.2 生成 `head_hat / torso / arm_front / arm_back / skirt_front / skirt_back / blade` 7 张主贴图 + `foot_l/foot_r` 2 张静态脚贴片。禁止复用 `arm_l/arm_r/leg_l_half/leg_r_half`；这三类旧资产语义错误，不能靠旋转修正。

- [x] **Step 2: 写 `check_rig_v2.cjs`**

断言：7 张主贴图存在；尺寸与 spec 6.15.2 表一致（允许 ±10%）；`getRigStats().nodes` 精确等于 `Hips, SkirtBack, Torso, SkirtFront, ArmBack, Head, ArmFront, Blade`；不存在 `LegL/LegR/Hat`；每张主贴图 alpha bbox 非空。

Run: `node games/one-cut/tools/check_rig_v2.cjs`
Expected: exit 0；输出 8 节点名称与贴图尺寸。

- [x] **Step 3: 改 `buildHeroRig()`**

按 spec 6.15.2 的树重建：`Hips` 为无 Sprite 根；`SkirtFront` 是 `Torso` 子节点并做 `-torso.angle + skirtSwing` 补偿；`Head` 是头+斗笠合并；`ArmBack` 在 `Torso` 下、`Head` 前；`ArmFront` 在 `Head` 后；`Blade` 为 `ArmFront` 子节点。`FootL/FootR` 挂在 `SkirtFront` 下，静态。

- [x] **Step 4: 设 pivot / z-order / 角度**

按 spec 表设置 pivot；绘制顺序 `SkirtBack→Torso→SkirtFront→ArmBack→Head→ArmFront→Blade`；肩口 8-12px 重叠、髋部由 `SkirtFront` 盖住、手腕 18×10 遮盖；角度限制按表执行，禁止 360° 旋转。

- [x] **Step 5: 三档剪影验收**

同一次构建截 100%/50%/30% 三张；30% Combat 截图必须能数出 ≥5 个块，且前臂-躯干、两脚/衣摆、头-肩有可见负空间。存 `shot-0R-rig-100.png`、`shot-0R-rig-50.png`、`shot-0R-rig-30.png`。

- [x] **Step 6: 提交**

```bash
git add games/one-cut/tools games/one-cut/assets/resources/spike/hero/rig_v2 games/one-cut/assets/scripts/spike docs/superpowers/verification/2026-12-04-one-cut-visual/0R
git commit -m "spike: rebuild 8-node paper puppet rig"
```

**0R-B gate:** 8 节点名称精确；30% 剪影 ≥5 块；无“披风当手臂/一只手两只手/两条裤腿叠黑柱”；任一失败，停止 0R-C，先重切。

> 2026-12-05：0R-B gate PASS（8 节点精确；30% combat 剪影 10 块；旧节点清零）。证据 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/`，报告 `spike-0R-report.md` §9。注意：50%/30% 为同一 100% 截图的高质量缩放，非独立分辨率截图；肩口/左后臂仍有断臂风险，0R-C 继续修。90 分未评，Task 0R 仍 HOLD。

#### Task 0R-C: 五层击杀（3-4 天）

**Files:**
- Create: `games/one-cut/assets/scripts/core/KillImpact.ts`
- Create: `games/one-cut/tests/kill-impact.test.cjs`
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Modify: `games/one-cut/assets/effects/paper-crack.effect`

- [x] **Step 1: 写纯时间轴测试**

```javascript
test('normal kill: 50ms hitstop, 6 shards, no slow-mo', () => {
  const k = new KillImpact();
  const p = k.phaseAt(0, false);
  assert.equal(p.hitstopMs, 50); assert.equal(p.shardCount, 6); assert.equal(p.slowMo, false);
});
test('perfect kill: 60ms hitstop, slow-mo starts at 60ms', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(0, true).hitstopMs, 60);
  assert.equal(k.phaseAt(80, true).slowMo, true);
});
test('flash only first 16ms', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(0, false).flash, true);
  assert.equal(k.phaseAt(20, false).flash, false);
});
```

Run: `npm test --workspace=one-cut`
Expected: FAIL（KillImpact 未实现）。

- [x] **Step 2: 实现 `KillImpact`**

按 spec 6.8.1：0-50ms hitstop；0-16ms flash；0-120ms split 0→1；0-200ms 普通 `shardCount=6/inkCount=10`、完美 `8/12`；完美 0.18s slow-mo；普通无 slow-mo。纯 TS，不 import `cc`，放 `assets/scripts/core/KillImpact.ts`。

- [x] **Step 3: 补节点与五层**

`SpikeController` 里创建 8 个纸屑节点池（当前 `shards` 为空是 bug；普通用 6、完美用 8）；增加 `Flash` 全屏白 1 帧；`BladeArc` 用 3 层（白芯/金身/干笔）+ 3 残影；敌人两半按**刀线法线**分离并旋转 ±8-18°；不再用固定横向半片。

- [x] **Step 4: 接 hitstop 与镜头**

`SpikeController` 的 `update` 改为 `this.time += dt * gameClock.scale`；命中时 `gameClock.hitStop(50/60)`；普通震 2-3px；完美/Boss 推近 3-5% 并慢动作；HUD 不缩放。禁止用 `freeze` 查询冒充 hitstop。

- [x] **Step 5: 纸裂重做**

`paper-crack.effect` 改为 3 条锯齿 + 纸白纤维 + 金余烬；裂纹从命中点扩散，不横穿角色脸；普通击杀不裂屏；完美/Boss 才开。RT 仍 375×667；低端回退裂纹贴图。

- [x] **Step 6: 六帧对照与提交**

截 0/50/120/200/300/450ms 六帧到 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/kill-contact.jpg`；必须肉眼看到 hitstop、闪白、方向切开、纸屑、镜头/纸裂五层。

Run: `npm test --workspace=one-cut`
Expected: PASS。

```bash
git add games/one-cut/assets/scripts/spike games/one-cut/tests games/one-cut/assets/effects docs/superpowers/verification/2026-12-04-one-cut-visual/0R
git commit -m "spike: add five-layer kill impact"
```

**0R-C gate:** 六帧里至少四层可见；`shards` 数量 8（完美池 8，普通激活 6）；敌人两半沿刀线法线分离；刀光有白芯/收锋；纸裂不是一条黑色闪电。

> 2026-12-05 执行结果：**机械 gate PASS，视觉质量仍 HOLD；23:20 完成再修正一轮，自评 89/100**。
> - `npm test --workspace=one-cut` 6/6 PASS；`KillImpact` 纯规则覆盖 hitstop/flash/split/shard/blade/crack/slow-mo。
> - Web 六帧与微信 fullMode 日志均有证据；微信真实 swipe 触发 `SPIKE dash 401px 14points`、`SPIKE kill impact 60ms 8shards`，无 error。
> - 23:20 再修正：纸裂改为近垂直宽纸裂（28px 暖褐暗缝 + 16px 纸白裂唇 + 分叉 + 纤维），`paper-crack.effect` seam 改为 `vec3(0.22,0.17,0.12)`、opacity 0.62；墨爆改为不规则多孔墨溅并把生命周期压到 180ms；红核心碎片 96×96/scale 0.72，并强制隐藏旧 `enemyCore`；敌人两半 `enemyX=100, enemyY=-250`、scale 0.55、`sep=40+60k`，120ms 两半均在画面内；`white_stroke.png` 染金，刀光由白束变金线。
> - 仍扣分：纸裂白唇偏亮、敌人两半仍偏黑块/右半贴边、墨爆被刀光抢走、人物肩口/腿部纸片感；自评 89，**未到 90**，Task 0R 仍 HOLD，Task 1 阻塞。
> - 证据 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-C/kill-6frame-contact.png`；报告 `spike-0R-report.md` §10。

#### Task 0R-E: 源图三姿势保真（0R-D 前置，0.5-1 天）

> **2026-12-06 执行结果：** Step 1–5 已完成并出 Web/微信证据；Step 6 未完成（自评 88/100，未过 90，未提交 gate）。ghost 起点仍未精确到剑手，纸裂偏细，真机/3 人评分未做。详细见 `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-0R-report.md` §11。0R-E 状态为 **部分 PASS**，Task 0R 继续 HOLD，下一步 0R-F 收口后再进 0R-D。

**背景：** AI 16 节点拆件合成未过 A 项（12-14/20），且出现手脚粘连/黑柱。设计稿同源的三张全身姿势 `hero_idle/slash/dash` 可达 A1-A3 18-19/20。0R-E 用源图三姿势作为可见英雄，先把 A 项拉回 90 红线，再复评；这是 spec 6.14-C 的有证据例外，不是取消 90 红线。

**Files:**
- Create: `games/one-cut/assets/resources/spike/hero/rig_v3/pose_idle.png`
- Create: `games/one-cut/assets/resources/spike/hero/rig_v3/pose_dash.png`
- Create: `games/one-cut/assets/resources/spike/hero/rig_v3/pose_slash.png`
- Create: 同名 `.meta`（subMetas 384×512、type sprite、`packageName: one-cut`）
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Modify: `games/one-cut/assets/scripts/spike/SpikeLinePreview.ts`（若提示 ghost 在本文件）
- Modify: `docs/superpowers/specs/2026-12-04-one-cut-ink-design.md` §6.13/§6.14/§6.15.2
- Modify: `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-0R-report.md`

**Step 1: 源图预处理（保留原始 1330×1773，不覆盖）**

- `hero_idle_src.png`：已透明底，直接 `trim`；按 alpha bbox `(125,185)-(1184,1672)` 裁到 1059×1487，再等比缩到高 600。
- `hero_slash_src.png` / `hero_dash_src.png`：RGB 白底，先四角 floodfill 去白（tolerance 18），再 trim；三张统一高 600，短边不放大，透明留白保留。
- 产物只写 `assets/resources/spike/hero/rig_v3/`；不得把 `/tmp` 中间图直接当最终资产；每张必须在 100% 棋盘格上人工看边缘无白边/纸底。
- 归一化尺寸期望：idle≈429×600、dash≈722×600、slash≈689×600；宽差异是姿势的自然投影，不得强行同宽。

- [x] **Step 2: 控制器装配**

- 新增 `poseIdle/poseDash/poseSlash` 三个 Sprite，Anchor `(0.5,0)`，同一 `HeroRoot`（`heroBaseX=-176, heroBaseY=-560`），scale `0.92`。
- `HeroRig` 根节点**必须 `active=false`**；`rig_v2` 资源可以保留诊断，但不得双渲染。可见英雄只允许三姿势之一 active。
- 状态：
  - Idle：y=0，angle=-0.8°，bob ±1.8px，周期 2s；
  - Dash 3.2-3.55s：切 `pose_dash`，angle -4°→-9°，scaleX 1.035/scaleY 0.975；
  - Slash 3.55-4.55s：切 `pose_slash`，angle 1.5°，scale 1.025/0.985；
  - Slash 结束回 Idle；任何输入/impact 只切一次，禁止两张全身图同时 active。
- 残影：Dash 3 层（3.22/3.30/3.38s，alpha 0.16/0.10/0.06，金色墨影）；Slash 2 层（3.55/3.62s，alpha 0.12/0.07）；残影由同一 pose 复制，不得再用 rig。
- 清掉 `compose()`/`renderAt()` 对 `rigRoot` 的可见依赖：保留无副作用的历史函数，或显式 `rigRoot.active=false` 后只更新姿势节点。

- [x] **Step 3: 三秒手势提示**

- `SpikeLinePreview` ghost 常驻：起点≈(-198,-280)，终点≈(93,-68)，与真实命中核心一致；不得画到敌人身体中心。
- 轨道三层：墨底 alpha 0.38/宽 13、金身 7、暖白芯 2.6；叠 `按住起笔` / `松手` 两个标签；再画一次方向箭与起终点环。
- 真实触摸预览线保留干笔 10/7px、金身 5.6px、白芯 2.6px；开始画线隐藏 ghost 与 `按住起笔`；`impactStarted`/击杀/松手后全部隐藏，不得在击杀帧残留提示。
- 竖屏小屏复核：750×1334 设计宽度下标签不重叠；30% 缩略仍能看出“起点-终点-方向”。

- [x] **Step 4: 击杀收紧（只动必要的五层）**

- 纸屑改用短竖条/斜条（宽 8-16、高 26-54），纸白+暖灰，低 alpha 金边；不得再用大圆片。
- 纸裂角度跟随 `lastSlashAngle` 的法线（斜裂），宽度收窄到 18-22px；保留分叉/纤维。
- 金色刀光收成窄弧，峰值 alpha≤0.78；墨爆峰值 alpha≤0.6，避免盖住敌人两半。
- 击杀尾帧仍须可见：两半 + 两枚核心碎片 + 8 纸屑 + 斜向纸裂 + 完美印章；`impactStarted=true` 后隐藏提示。

- [x] **Step 5: 构建与证据**

```bash
npm run build:one-cut:web
npm run build:one-cut:wechat
```

- 1080×1920 截图：idle、hint、dash、slash、120/200/300/450ms 击杀。
- 微信：`open_project_window` → `simulator_refresh` → `simulator_screenshot` → `automation_game_action` swipe → `get_simulator_console`；console 必须有 `SPIKE dash` 与 `SPIKE kill impact`，`grep -i error` 为空。
- 截图/console 写 `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-E/`，报告 §11 记录构建号/时间。

- [ ] **Step 6: 自评与提交**

- 先自评 A-G；A≥18、E≥12；未做 3 人评分前只能写“自评 92，待 0R-D”，不得写“gate PASS”。
- 提交：

```bash
git add games/one-cut/assets games/one-cut/assets/scripts docs/superpowers
git commit -m "spike: source-pose hero and readable gesture hint"
```

**0R-E gate:** 三姿势切换无双渲染；提示 3 秒内可读；击杀五层可见；微信 console 无 error；A≥18/E≥12。通过后进入 0R-D 复评；不通过先修本任务，不得直接 Task 1。

#### Task 0R-F: 0R-E 收口 — 剑手提示、纸裂重做、90 复测包（0.5 天）

**背景：** 0R-E 自评 88，用户要求继续 0R-F。只做三件事：起点环真正落到剑手；纸裂不再像单根棕色枝条；准备 3 秒盲测/3 人评分/真机性能的复测包。不扩展玩法，不改关卡规则。

**Files:**
- Modify: `games/one-cut/assets/scripts/spike/SpikeController.ts`
- Modify: `games/one-cut/assets/effects/paper-crack.effect`
- Modify: `games/one-cut/assets/resources/spike/vfx/paper_crack.png`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/README.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/3s-test.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/reviewer-template.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/device-performance.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/*.png`
- Modify: `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-0R-report.md`

**Step 1: 找起点环根因**

- [x] 记录：`SpikeRoot` 是普通 Node，没有 `UITransform`；旧 `anchorGhostToActors()` 用 `this.root.getComponent(UITransform)` 得到 null 后直接 return，导致所有起点坐标修改都没执行。
- [x] 改成 `this.root.inverseTransformPoint(new Vec3(), handWorld)`；保留 `SPIKE ghost anchor` 日志作为可验证证据。
- [x] 期望微信 console 出现 `SPIKE ghost anchor s=..., e=...`，不再缺失。

**Step 2: 剑手锚点**

- [x] 起点 = `heroRoot.worldPosition + (64,336)`，再转 SpikeRoot local；终点 = `enemyCore.worldPosition` 转 local。
- [x] 目视：起点 24px 环落在英雄右手剑柄，`按住起笔` 在环上方，线到红核心。
- [x] 不改变真实触摸线的起点逻辑；只改 ghost。

**Step 3: 纸裂重做**

- [x] 重画 `paper_crack.png`：暗缝 16px、暖白纸唇 34px、5 根分叉，750×1334。
- [x] `paper-crack.effect`：`lip` 0.08→0.58，`effect` 的 lip 项 0.06→0.26；暗缝更黑，白唇更窄。
- [x] `crackPane.scaleX` 0.68→0.78；120ms 不裂，200ms 裂。
- [x] 目视：200ms 是暗缝+纸白边+分叉，不再是单根棕色枝条。

**Step 4: 构建与证据**

- [x] Web 构建；截图 idle、120ms、200ms 到 `0R-F/`。
- [x] 微信构建 + AppID 覆写 + `simulator_refresh`；console 有 `SPIKE ghost anchor`、`SPIKE dash`、`SPIKE kill impact`；`grep -i error` 为空。
- [x] 微信 idle 截图，起点环在剑手。
- [ ] 微信击杀中段截图（`simulator_screenshot` 延迟约 1s，kill 0.45s 已结束；用 console + Web 帧证据，不伪造）。

**Step 5: 复测包**

- [x] 写 `3s-test.md`：5 人、不教、3 秒、第一句原话、≥4/5 动作词。
- [x] 写 `reviewer-template.md`：6.13 七维权重/最低分/一票否决。
- [x] 写 `device-performance.md`：iPhone + 中低端安卓、fps/drawcall/包体。
- [ ] 执行 5 人 3 秒测试（需要 5 名未预训练的人）。
- [ ] 执行 3 人独立评分（用户 + 2 名未看过的人）。
- [ ] 真机性能（当前只有模拟器）。

**Step 6: 自评与 gate**

- [x] 自评：A18/B13/C13/D14/E15/F9/G8 = **90/100**；但 G 的 8 是按“真机未测 80% 计”，不是实测。
- [ ] 3 秒 ≥4/5、30% 核心 ≥4/5、3 人平均 ≥90、真机 ≥45fps 全部有数据后，才能写 0R-F PASS。
- [ ] 未完成前 Task 0R 继续 HOLD，不得进入 0R-D / Task 1。

**0R-F gate:** 起点环在剑手、200ms 纸裂可读、微信 console 无 error、自评 ≥90；外部测试三项完成后才算 PASS。未过只改提示/纸裂，不扩大范围。

#### Task 0R-D: 0R 复评与 gate（1-2 天）

> 2026-12-06：0R-D 之前插入 0R-E（源图三姿势保真）；0R-E 未过不得复评。

**Files:**
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/spike-0R-report.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/reviewer-template.md`
- Create: `docs/superpowers/verification/2026-12-04-one-cut-visual/0R/3s-test.md`

- [x] **Step 1: 构建可交互包**（仅 Web + 微信 debug 构建，AppID 本地覆写；真机未验）

Web + 微信都构建；微信 `project.config.json` 的 appid 只在本地测试时覆写 `wxfe75abd39720dee6`，源码 `build.wechatgame.json` 仍保持 `touristappid`；不得把测试 appid 提交进正式配置。

- [ ] **Step 2: 5 人 3 秒无声测试**

不教、不解释，展示前 3 秒；记录每人第一句描述；≥4/5 说出“画线/滑动/砍/切”才算过。结果写 `3s-test.md`。

- [ ] **Step 3: 3 人独立评分**

用户 + 2 名未看过的人，按 spec 6.13 打分；同一构建、同一 1080×1920 截图；记录 A-G、总分、一票否决；分差 >10 重评。模板写 `reviewer-template.md`。

- [ ] **Step 4: 真机性能**

iPhone + 中低端安卓：fps、drawcall、内存、包体；中低端 ≥45fps；模拟器 56fps 不能替代。记录设备型号与系统版本。

- [ ] **Step 5: 判定与 fallback**

通过线：总分 ≥90、任一维度 ≥80%、一票否决全过、真机 ≥45fps。未过：先重切/调击杀，再考虑 Spine/外包；不得直接进入 Task 1，不得改 6.13 红线。

- [ ] **Step 6: 提交**

```bash
git add docs/superpowers/verification/2026-12-04-one-cut-visual .superpowers/sdd/2026-12-04-one-cut-ink-mvp
git commit -m "docs: gate one-cut visual rescue"
```

**0R-D gate:** 0R-A/B/C 全过 + 5 人 3 秒 ≥4/5 + 3 人评分 ≥90 + 真机 ≥45fps。全过才进入 Task 1；否则 Task 0R 继续 HOLD。

---





### Task 1: 工程骨架、工具链与空场景

**Files:**
- Create: `games/one-cut/package.json`、`tsconfig.json`、`build.wechatgame.json`、`build.wechatgame.playtest.json`、`README.md`
- Create: `games/one-cut/tools/scaffold-project.cjs`、`check-project.cjs`、`test-rules.cjs`、`typecheck.cjs`、`open-creator.cjs`、`build-wechatgame.cjs`
- Create: `games/one-cut/tests/types/cc.d.ts`、`games/one-cut/settings/`（Creator 设置目录）
- Modify: 根 `package.json`、`README.md`、`docs/getting-started.md`、`docs/repository-layout.md`、`AGENTS.md`
- GUI: `games/one-cut/assets/scenes/Boot.scene`、`Menu.scene`、`Game.scene`

**Interfaces:**
- Produces: workspace 名 `one-cut`；命令 `npm test --workspace=one-cut`、`npm run typecheck --workspace=one-cut`、`npm run check --workspace=one-cut`、`npm run build:onecut`、`npm run dev:cocos:onecut`。
- Produces: 环境变量 `ONECUT_TEST_DIR`（`tools/test-rules.cjs` 编译产物目录）。
- Produces: `package.json.uuid` 为本工程唯一 UUID；`creator.version = "3.8.8"`；原型 `appid = "touristappid"`。

- [ ] **Step 1: 写 scaffold/check 脚本并生成工程**

`scaffold-project.cjs` 生成/保留：若 Task 0 已存在 `package.json.uuid` 则保留，不重新生成；`tsconfig.json` 继承 `./temp/tsconfig.cocos.json`；`build.wechatgame.json`（`platform: wechatgame`、`appid: touristappid`、`orientation: portrait`、`debug: true`）；空目录 `assets/{scenes,scripts,themes/ink}`、`tests/types`、`settings`。**不得覆盖** `assets/effects/`、`assets/materials/`、`assets/spike/`。
`settings/v2/packages/engine.json` 必须开启 `2d`、`ui`、`graphics`、`tween`、`particle-2d`、`animation`；路线 B 才开 `spine` 并把 `_option` 设为 `spine-3.8`；关 `3d`、`physics`、`physics-2d`。
`check-project.cjs` 断言：工程 UUID 等于 `package.json.uuid`；Creator 版本 3.8.8；appid 为 `touristappid`；`assets`/`settings` 不含 `breakfast`、`magnetic`、`wxfe75abd39720dee6`、`wx136b6cd4db8ee9c0`；`particle-2d`/`animation` 为 true。

Run: `node games/one-cut/tools/scaffold-project.cjs && node games/one-cut/tools/check-project.cjs`
Expected: exit 0，输出 UUID/版本/appid/module 检查通过。

- [ ] **Step 2: 适配 test-rules/typecheck/open/build 脚本**

`test-rules.cjs` 仿磁力浮岛模式：sourceDir `assets/scripts`；编译 `core/**/*.ts`、`data/**/*.ts`、`tests/types/cc.d.ts`；环境变量 `ONECUT_TEST_DIR`；运行 `tests/*.test.cjs`。
`typecheck.cjs` 用 Creator 临时 tsconfig；`open-creator.cjs` 打开工程；`build-wechatgame.cjs` 调 Creator CLI 构建微信包，产出 `build/wechatgame`。
`tests/types/cc.d.ts` 初始 `export {};`。

- [ ] **Step 3: 根编排与文档登记**

根 `package.json` 加：
```json
"build:onecut": "npm run build:wechatgame --workspace=one-cut",
"dev:cocos:onecut": "npm run dev:cocos --workspace=one-cut"
```
在根 `README.md`、`docs/getting-started.md`、`docs/repository-layout.md`、`AGENTS.md` 登记 `games/one-cut/`（游戏 id、题材、状态）。`games/one-cut/README.md` 写“工程与所有权”“稳定入口”“构建命令”。

- [ ] **Step 4: GUI 创建三个空场景**

用 Cocos Creator 3.8.8 打开 `games/one-cut/` 完成首次导入；新建空场景：
- `Boot.scene`：Canvas + Camera + Loading 节点。
- `Menu.scene`：Canvas + Camera + 背景占位 + 开始按钮。
- `Game.scene`：Canvas + Camera + GameplayLayer + UILayer。
保存后 `npm run dev:cocos:onecut` 能打开工程、无报错弹窗。

- [ ] **Step 5: 根级回归与提交**

Run: `npm test && npm run check --workspace=one-cut && npm run typecheck --workspace=one-cut`
Expected: 全部通过；早餐/磁力浮岛测试不受影响。根 `npm run typecheck` 仍可能出现磁力浮岛 3 个既有错误（`DioramaAssetKit` 缺字段、`SuckItemView` 两处私有字段转换），本任务不修。
Commit:
```bash
git add games/one-cut package.json README.md docs/getting-started.md docs/repository-layout.md AGENTS.md
git commit -m "feat: scaffold one-cut creator project"
```

### Task 2: 纯逻辑数学、RDP、线模型

**Files:**
- Create: `games/one-cut/assets/scripts/core/Math2D.ts`
- Create: `games/one-cut/assets/scripts/core/Rdp.ts`
- Create: `games/one-cut/assets/scripts/core/LineModel.ts`
- Test: `games/one-cut/tests/math2d.test.cjs`、`rdp.test.cjs`、`line-model.test.cjs`

**Interfaces:**
- Produces:
```ts
export interface Vec2 { x: number; y: number }
export function distance(a: Vec2, b: Vec2): number;
export function lerp(a: Vec2, b: Vec2, t: number): Vec2;
export function segmentCircle(a: Vec2, b: Vec2, c: Vec2, r: number): { hit: boolean; t: number; dist: number };
export function simplify(points: Vec2[], epsilon: number): Vec2[];

export interface LineData { points: Vec2[]; rawPoints: Vec2[]; length: number; inkCost: number; }
export type LineEndResult =
  | { kind: 'cancel'; inkCost: number }
  | { kind: 'quick'; line: LineData }
  | { kind: 'dash'; line: LineData };

export class LineModel {
  begin(p: Vec2, ink: number): boolean;
  move(p: Vec2): void;
  end(p: Vec2, blade: { maxLength: number; inkMultiplier: number }): LineEndResult;
  cancel(): LineEndResult;
  getPreview(): LineData | null;
}
```
- Consumes: 无。Task 3/8/9 使用 `Vec2`、`segmentCircle`、`LineData`。
- 规则：采样 10px 一点；最多 80 点；线长按简化后累计；墨耗 `length/12 * blade.inkMultiplier`；线长超过 `maxLength` 截断并 `points.length = i + 1`；取消返还 50%。

- [ ] **Step 1: 写失败测试**

```javascript
// tests/math2d.test.cjs
test('distance 3-4-5', () => assert.equal(distance({x:0,y:0},{x:3,y:4}), 5));
test('segment circle hit', () => {
  const r = segmentCircle({x:0,y:0},{x:10,y:0},{x:5,y:2},2);
  assert.equal(r.hit, true); assert.equal(r.dist, 2);
});
test('segment circle miss', () => {
  assert.equal(segmentCircle({x:0,y:0},{x:10,y:0},{x:5,y:2},1.9).hit, false);
});
// tests/rdp.test.cjs
test('rdp removes jitter', () => {
  const pts = [{x:0,y:0},{x:5,y:1},{x:10,y:0},{x:15,y:1},{x:20,y:0}];
  assert.equal(simplify(pts, 4).length, 2);
});
// tests/line-model.test.cjs
test('120px line costs 10 ink', () => {
  const m = new LineModel(); m.begin({x:0,y:0},100);
  m.move({x:60,y:0}); m.move({x:120,y:0});
  const r = m.end({x:120,y:0},{maxLength:720,inkMultiplier:1});
  assert.equal(r.kind,'dash'); assert.equal(r.line.length,120); assert.equal(r.line.inkCost,10);
});
test('800px line truncated to 720', () => {
  const m = new LineModel(); m.begin({x:0,y:0},100);
  for (let x=10; x<=800; x+=10) m.move({x,y:0});
  const r = m.end({x:800,y:0},{maxLength:720,inkMultiplier:1});
  assert.equal(r.line.length,720);
});
test('cancel refunds 50%', () => {
  const m = new LineModel(); m.begin({x:0,y:0},100);
  m.move({x:120,y:0});
  assert.equal(m.cancel().inkCost, 5);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL，模块/类不存在。

- [ ] **Step 3: 实现 Math2D/Rdp/LineModel**

`LineModel` 内部维护 `rawPoints`/`simplified`/`drawing`；`move` 仅在距离 ≥10px 时加点，最多 80 点；`end` 先简化（epsilon 4），再截断，再算长度/墨耗；`cancel` 返回 `{kind:'cancel', inkCost: cost*0.5}`（在 `LineEndResult` 里用可选 `inkCost` 字段或单独返回；实现时保持测试可读）。

- [ ] **Step 4: 运行确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS（math2d/rdp/line-model 全绿）。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/tests
git commit -m "feat: add pure line math and line model"
```

### Task 3: 碰撞、空间哈希与高速扫掠

**Files:**
- Create: `games/one-cut/assets/scripts/core/SpatialHash.ts`
- Create: `games/one-cut/assets/scripts/core/Sweep.ts`
- Test: `games/one-cut/tests/spatial-hash.test.cjs`、`sweep.test.cjs`

**Interfaces:**
- Produces:
```ts
export interface CircleCollider { id: string; x: number; y: number; radius: number; }
export class SpatialHash {
  constructor(cellSize: number);
  clear(): void;
  insert(c: CircleCollider): void;
  querySegment(a: Vec2, b: Vec2, padding: number): CircleCollider[];
}
export function sweepCircle(from: Vec2, to: Vec2, c: Vec2, r: number): { hit: boolean; t: number; dist: number };
```
- Consumes: `Vec2`、`segmentCircle`（Task 2）。
- 规则：网格 128px；线段包围盒覆盖的格子查询；去重；`sweepCircle` 等价于 `segmentCircle(from,to,c,r)`，但单独命名以便突进代码可读。

- [ ] **Step 1: 写失败测试**

```javascript
test('sweep catches fast pass-through', () => {
  const r = sweepCircle({x:0,y:0},{x:100,y:0},{x:50,y:0},10);
  assert.equal(r.hit, true); assert.equal(r.t, 0.5);
});
test('sweep misses above', () => {
  assert.equal(sweepCircle({x:0,y:0},{x:100,y:0},{x:50,y:30},10).hit, false);
});
test('spatial hash returns nearby only', () => {
  const h = new SpatialHash(128); h.insert({id:'a',x:10,y:10,radius:20});
  h.insert({id:'b',x:900,y:900,radius:20});
  const r = h.querySegment({x:0,y:0},{x:100,y:0},32);
  assert.deepEqual(r.map(c=>c.id), ['a']);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 SpatialHash/Sweep**

`SpatialHash` 用 `Map<string, Set<CircleCollider>>`；`querySegment` 遍历线段包围盒格子，`Set` 去重；`sweepCircle` 直接复用 `segmentCircle`。

- [ ] **Step 4: 运行确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/tests
git commit -m "feat: add spatial hash and swept collision"
```

### Task 4: 战斗、完美、反弹与伤害

**Files:**
- Create: `games/one-cut/assets/scripts/core/Combat.ts`
- Create: `games/one-cut/assets/scripts/core/Damage.ts`
- Test: `games/one-cut/tests/combat.test.cjs`

**Interfaces:**
- Produces:
```ts
export interface DamageInfo { amount: number; source: 'dash'|'quick'|'ultimate'|'reflected'|'burn'|'chain'; isPerfect: boolean; }
export interface HitResult { enemyId: string; t: number; isPerfect: boolean; damage: number; coreId?: string; }
export function resolveDash(line: LineData, enemies: CircleCollider[], cores: CircleCollider[], blade: { damage: number; lineWidth: number }, perfectRadius?: number): HitResult[];
export function reflectBullet(bullet: CircleCollider, line: LineData): CircleCollider[];
export function damageBoss(isPerfect: boolean, bladeDamage: number): number; // 10*damage / 15*damage
```
- Consumes: `LineData`、`segmentCircle`、`CircleCollider`。
- 规则：普通小怪 1 伤害；Boss 普通 `10*bladeDamage`/完美 `15*bladeDamage`；完美核心距离 <20px（可由词条加到 30px）；反弹子弹 ±45°、速度 260、伤害 1、对 Boss 5；每个敌人每次突进只结算一次。

- [ ] **Step 1: 写失败测试**

```javascript
test('perfect at 19px, not at 21px', () => {
  const line = { points:[{x:0,y:0},{x:100,y:0}], rawPoints:[], length:100, inkCost:8 };
  const enemy = {id:'e1',x:50,y:0,radius:20};
  const core19 = {id:'c1',x:50,y:19,radius:18};
  const core21 = {id:'c1',x:50,y:21,radius:18};
  assert.equal(resolveDash(line,[enemy],[core19],{damage:1,lineWidth:24})[0].isPerfect, true);
  assert.equal(resolveDash(line,[enemy],[core21],{damage:1,lineWidth:24})[0].isPerfect, false);
  assert.equal(resolveDash(line,[enemy],[core21],{damage:1,lineWidth:24},21)[0].isPerfect, true);
});
test('boss 10 normal, 15 perfect, 1.6x giant', () => {
  assert.equal(damageBoss(false,1),10); assert.equal(damageBoss(true,1),15);
  assert.equal(damageBoss(false,1.6),16); assert.equal(damageBoss(true,1.6),24);
});
test('bullet reflects into two at +-45', () => {
  const b = {id:'b1',x:50,y:0,radius:8};
  const line = { points:[{x:0,y:0},{x:100,y:0}], rawPoints:[], length:100, inkCost:8 };
  const out = reflectBullet(b,line);
  assert.equal(out.length,2);
  assert.ok(Math.abs(out[0].vy - (-out[1].vy)) < 1e-6);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 Combat/Damage**

`resolveDash` 遍历线段与敌人圆，命中后找最近核心判断完美；`hitSet` 去重；`reflectBullet` 按切线方向 ±45° 生成两颗；`damageBoss` 按倍率返回 10/15。

- [ ] **Step 4: 运行确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/tests
git commit -m "feat: add combat perfect and bullet reflection"
```

### Task 5: 配置数据与校验

**Files:**
- Create: `games/one-cut/assets/scripts/data/BladeConfig.ts`、`EnemyConfig.ts`、`WaveConfig.ts`、`UpgradeConfig.ts`、`RunConfig.ts`
- Create: `games/one-cut/assets/scripts/core/ConfigValidation.ts`
- Test: `games/one-cut/tests/config.test.cjs`

**Interfaces:**
- Produces:
```ts
export interface BladeConfig { id: string; maxLength: number; damage: number; dashSpeed: number; lineWidth: number; inkMultiplier: number; magnetRange: number; magnetBend: number; shape: 'straight'|'curve'|'giant'; }
export interface EnemyConfig { id: string; hp: number; damage: number; speed: number; radius: number; inkDrop: number; score: number; maxAlive: number; spawnWeight: number; }
export interface WaveConfig { id: string; enemies: Array<{id:string;count:number}>; spawnInterval: number; maxAlive: number; }
export interface UpgradeConfig { id: string; name: string; rarity: 'common'|'rare'|'epic'; maxStack: number; weight: number; element?: 'fire'|'ice'|'lightning'; }
export interface ConfigBundle { blades: BladeConfig[]; enemies: EnemyConfig[]; waves: WaveConfig[]; upgrades: UpgradeConfig[]; boss: { hp: number } }
export function validateConfigs(configs?: ConfigBundle): string[];
```
- Consumes: 无。Task 6/9/10/14/15 使用这些配置。
- 规则：3 刀、6 敌人、3 波、12 词条、Boss 80 HP；Wave 1 5 个（4 墨鬼+1 盾兵）、Wave 2 7 个（4 墨鬼+2 炮台+1 分裂）、Wave 3 8 个（2 盾兵+2 自爆+2 线偶+2 墨鬼）；错误全部返回，不首错即停。

- [ ] **Step 1: 写失败测试**

```javascript
test('config counts', () => {
  assert.equal(BLADES.length,3); assert.equal(ENEMIES.length,6);
  assert.equal(WAVES.length,3); assert.equal(UPGRADES.length,12);
});
test('boss hp and wave counts', () => {
  assert.equal(BOSS_CONFIG.hp,80);
  assert.equal(WAVES[0].enemies.reduce((s,e)=>s+e.count,0),5);
  assert.equal(WAVES[1].enemies.reduce((s,e)=>s+e.count,0),7);
  assert.equal(WAVES[2].enemies.reduce((s,e)=>s+e.count,0),8);
});
test('invalid refs return all errors', () => {
  const errs = validateConfigs({ ...fixture, waves:[{id:'w',enemies:[{id:'ghost',count:1}],spawnInterval:1,maxAlive:8}] });
  assert.ok(errs.length >= 1);
  assert.ok(errs.some(e=>e.includes('ghost')));
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现配置与校验**

按设计文档第 5.2/5.3/5.4/5.5/5.6 节填表；`validateConfigs` 检查 id 唯一、引用存在、波次数量、Boss HP、词条权重/层数。

- [ ] **Step 4: 运行确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/data games/one-cut/assets/scripts/core games/one-cut/tests
git commit -m "feat: add data configs and validation"
```

### Task 6: 波次、词条抽取、经济与存档

**Files:**
- Create: `games/one-cut/assets/scripts/core/WaveDirector.ts`、`UpgradeRoller.ts`、`Economy.ts`、`SaveData.ts`
- Test: `games/one-cut/tests/waves.test.cjs`、`upgrades.test.cjs`、`economy.test.cjs`、`save.test.cjs`

**Interfaces:**
- Produces:
```ts
export class WaveDirector {
  start(seed: number): void;
  nextSpawn(dt: number): string[]; // 返回本帧要生成的敌人 id
  onEnemyDead(id: string): void;
  isWaveClear(): boolean;
  getWaveIndex(): number;
}
export function rollUpgrades(stacks: Record<string, number>, count: number, seed: number): UpgradeConfig[];
export function calcSoul(score: number, doubled: boolean, dailyFirst?: boolean): number;
export interface SaveData {
  version: number; soul: number; highScore: number; runs: number;
  skins: string[]; selectedSkin: string;
  settings: { music: boolean; sfx: boolean };
  lastDailyDate: string;
}
export function defaultSave(): SaveData;
export function migrateSave(raw: unknown): SaveData;
```
- Consumes: 配置（Task 5）。
- 规则：每 1.2s 刷 1-2 个；同屏 ≤8；波次清空后返回空；升级 3 个不重复、未满层、元素互斥；刀魂 20+分数/100，翻倍 ×2；存档版本 1。

- [ ] **Step 1: 写失败测试**

```javascript
test('wave 1 spawns 5 and clears', () => { /* start, loop dt, assert 5 ids, clear */ });
test('upgrade roll 3 unique and respects max stack', () => { /* stacks all max except 2 -> returns 2 */ });
test('element exclusivity', () => { /* existing fire, roll ice -> card flagged replace */ });
test('soul 2500 = 45, double 90, daily +10', () => {
  assert.equal(calcSoul(2500,false),45); assert.equal(calcSoul(2500,true),90);
  assert.equal(calcSoul(2500,false,true),55);
});
test('save migration keeps soul and fills new fields', () => {
  const s = migrateSave({version:0,soul:123});
  assert.equal(s.soul,123); assert.equal(s.runs,0); assert.equal(s.selectedSkin,'default');
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 WaveDirector/UpgradeRoller/Economy/SaveData**

`WaveDirector` 用 `spawnQueue` + `alive` + `spawnTimer`；`rollUpgrades` 用种子随机；`migrateSave` 合并默认值。

- [ ] **Step 4: 运行确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/tests
git commit -m "feat: add wave upgrade economy and save logic"
```

### Task 7: 主题配置、Boot/Menu/Game 场景流

**Files:**
- Create: `games/one-cut/assets/scripts/boot/ThemeService.ts`、`BootLoader.ts`
- Create: `games/one-cut/assets/scripts/data/ThemeConfig.ts`
- Create: `games/one-cut/assets/themes/ink/theme.json`
- Test: `games/one-cut/tests/theme.test.cjs`
- GUI: `Boot.scene`/`Menu.scene`/`Game.scene` 节点树

**Interfaces:**
- Produces:
```ts
export type ThemeId = 'ink';
export interface ThemeConfig { id: ThemeId; palette: Record<'paper'|'ink'|'deepInk'|'accent'|'danger'|'text'|'textInverse', string>; assets: Record<string,string>; vfx: Record<string,string>; uiSkin: string; }
export class ThemeService {
  static load(id: ThemeId): ThemeConfig;
  static get(): ThemeConfig;
}
```
- Consumes: 无。
- 规则：`theme.json` 必须含 7 个 palette key、8 个 vfx key、hero/enemies/bosses/backgrounds/ui/fonts 路径；缺失直接抛错。

- [ ] **Step 1: 写失败测试**

```javascript
test('ink theme has palette and vfx keys', () => {
  const t = loadThemeFixture('ink');
  assert.equal(t.palette.accent, '#D8A24A');
  for (const k of ['slash','hit','death','perfect','boss','bulletReflect','ultimate','playerHit']) assert.ok(t.vfx[k]);
});
test('missing key throws', () => { assert.throws(() => validateTheme({id:'ink'})); });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 ThemeConfig/ThemeService**

`ThemeService` 读取 `themes/ink/theme.json`（Node 测试用 `fs`；Cocos 用 `resources.load`/`JsonAsset` 适配层）；Boot 场景 `BootLoader` 调 `ThemeService.load('ink')`，成功后 `director.loadScene('Menu')`。

- [ ] **Step 4: GUI 搭节点树并验证场景流**

按设计文档 8.3 建 Boot/Menu/Game 节点；Boot 有 Canvas/Camera/Loading；Menu 有 Start；Game 有 GameplayLayer/UILayer；Start 按钮 `director.loadScene('Game')`。运行预览：Boot→Menu→Game 不黑屏。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/boot games/one-cut/assets/scripts/data games/one-cut/assets/themes/ink games/one-cut/tests
git commit -m "feat: add ink theme and scene flow"
```

### Task 8: 输入、画线预览、墨量与取消

**Files:**
- Create: `games/one-cut/assets/scripts/gameplay/InputController.ts`、`LineSystem.ts`
- Test: `games/one-cut/tests/line-input.test.cjs`
- GUI: `Game.scene` 加 `LinePreview(Graphics)`、`Trail(MotionStreak)`

**Interfaces:**
- Produces:
```ts
export class InputController {
  onTouchStart(p: Vec2): void;
  onTouchMove(p: Vec2): void;
  onTouchEnd(p: Vec2): void;
  onTouchCancel(): void;
}
export class LineSystem {
  constructor(inkMax?: number); // 默认 100
  begin(p: Vec2): boolean;
  move(p: Vec2): void;
  end(p: Vec2): LineEndResult;
  cancel(): LineEndResult;
  render(g: Graphics): void;
  setBlade(id: string): void;
  setEffects(e: { maxInk: number; lineWidth: number; perfectRadius: number }): void;
  addInk(n: number): void;
}
```
- Consumes: `LineModel`、`ThemeService`、Task 0R 的 `SpikeTouchInput/SpikeLinePreview` 作为行为参考。
- 规则：只认第一根手指；UI 按钮 `BlockInputEvents`；墨量 <7 不能开始；取消返还 50%；切后台/暂停取消；线长超过当前刀上限时预览末端转朱砂红。
- **首次三秒层（强制）**：未触摸时 ghost finger 1.2s 循环，最多 3 次；按下隐藏；第一次成功 Dash 后永久隐藏。禁止用静态文字“画线·突进·斩”代替。
- **线视觉（强制）**：2px 白芯 + 当前刀 `lineWidth×0.75` 金身 + 6px 干笔边；预览线与碰撞共用同一组 RDP 点；线尾收锋，禁止等宽矩形。
- **释放**：线长 ≥80px 才进入 Dash；松手到 Dash ≤100ms；<80px 塌成墨点 + “画长一点”；未过核心灰线 0.2s。

- [ ] **Step 1: 写失败测试**

```javascript
test('ink below 7 cannot begin', () => { assert.equal(new LineSystem(6).begin({x:0,y:0}), false); });
test('cancel refunds 50%', () => { /* begin, move 120, cancel -> ink +5 */ });
test('short tap becomes quick slash', () => { /* end at 40px -> kind quick */ });
test('preview points equal collision points after RDP', () => { /* end line -> renderPoints === line.points */ });
test('release under 80px does not dash', () => { /* end at 40px -> result.kind quick, not dash */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 InputController/LineSystem**

`InputController` 注册 `input.on(Input.EventType.TOUCH_*)`；坐标用 `uiTransform.convertToNodeSpaceAR`；`LineSystem` 调 `LineModel`，`render` 用 `Graphics` 画 2px 白芯 + 金身 + 干笔边；`MotionStreak` 在突进时 `reset()`。复用 0R 的 ghost finger 结构：未触摸循环 1.2s、第一次触摸隐藏、第一次 Dash 后永久隐藏。

- [ ] **Step 4: GUI 接线并手测**

Game 场景把 `LinePreview` 放角色上方；触摸画线出现金色预览，线跟手且与碰撞点一致；松手 0.1s 内角色进入 Dash；UI 按钮点击不画线。**必须验证**：不触摸时 3 秒内能看到 ghost finger；划一条未过核心的线出现灰线反馈；短线塌成墨点。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/gameplay games/one-cut/tests games/one-cut/assets/scenes/Game.scene
git commit -m "feat: add touch line input and preview"
```

### Task 9: 玩家突进、命中停顿与镜头震动

**Files:**
- Create: `games/one-cut/assets/scripts/core/GameClock.ts`
- Create: `games/one-cut/assets/scripts/gameplay/PlayerController.ts`、`DashSystem.ts`、`CameraShake.ts`
- Test: `games/one-cut/tests/game-clock.test.cjs`、`dash.test.cjs`
- GUI: `Game.scene` 加 `Player`、`Camera`、`Trail`

**Interfaces:**
- Produces:
```ts
export class GameClock {
  scale: number; // 1 正常，0.05 命中停顿
  update(realDt: number): number; // 返回 gameplay dt
  hitStop(ms: number): void;
}
export class PlayerController {
  init(hp?: number): void; // 默认 3
  update(dt: number): void;
  takeHit(): boolean; // true=进入死亡；受击后 0.8s 无敌
  heal(n: number): void; // 不超过 3
  isInvincible(): boolean;
  getHp(): number;
}
export class DashSystem {
  start(line: LineData, blade: BladeConfig): void;
  update(dt: number): void;
  isDashing(): boolean;
  getPosition(): Vec2;
}
export class CameraShake {
  play(strength: number, duration: number): void;
  punch(zoom: number, duration: number): void;
  update(realDt: number): void;
}
```
- Consumes: `LineData`、`BladeConfig`、`SpatialHash`、`sweepCircle`。
- 规则：速度 1800/1500；前 0.2s 无敌；每敌每次突进只命中一次；普通命中 hitstop 40-60ms、震屏 2-3px、1 帧闪白；完美 hitstop 60ms、推近 3-5%、0.35x 慢动作 0.18-0.25s；Boss 处决 1.2s；突进中被击中立即中断。
- 禁止：用暂停 `director`、`freeze` 查询、整屏缩放或 HUD 跟震冒充 hitstop/镜头。

- [ ] **Step 1: 写失败测试**

```javascript
test('game clock hitstop scales gameplay dt', () => {
  const c = new GameClock(); c.hitStop(60);
  assert.ok(c.update(16) < 2);
});
test('dash advances 1800px in 1s', () => {
  const d = new DashSystem(); d.start({points:[{x:0,y:0},{x:1800,y:0}],rawPoints:[],length:1800,inkCost:100},{dashSpeed:1800});
  d.update(1/60); assert.ok(Math.abs(d.getPosition().x - 30) < 0.01);
});
test('dash stops at end', () => { /* update 2s -> position 1800, isDashing false */ });
test('player 3 hp, 0.8s invincible, heal cap 3', () => {
  const p = new PlayerController(); p.init(3);
  assert.equal(p.takeHit(), false); assert.equal(p.getHp(), 2); assert.equal(p.isInvincible(), true);
  assert.equal(p.takeHit(), false); assert.equal(p.getHp(), 2); // 无敌帧内不再扣
  p.update(0.8); assert.equal(p.takeHit(), false); assert.equal(p.getHp(), 1);
  p.update(0.8); assert.equal(p.takeHit(), true); assert.equal(p.getHp(), 0);
  p.heal(2); assert.equal(p.getHp(), 2); p.heal(2); assert.equal(p.getHp(), 3);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 GameClock/DashSystem/CameraShake**

`GameClock.hitStop` 设 `scale=0.02-0.05`，用 `elapsed` 计时恢复；`DashSystem` 沿折线维护 `segmentIndex/segmentT`，每帧用 `sweepCircle(from,to,...)` 检测；命中调用 `CombatSystem`、`CameraShake.play`；完美再调 `CameraShake.punch(1.03-1.05, 0.18-0.25)`；HUD 不缩放。

- [ ] **Step 4: GUI 接线并手测**

Game 场景放 `Player`（占位 Sprite）和 `Trail`；画线松手后角色沿线移动；普通命中必须看到 40-60ms 停顿、1 帧闪白、2-3px 震屏；完美命中追加 3-5% 推镜 + 慢动作；到终点回 Idle。用 60fps 录屏检查停顿帧数，不能只凭肉眼说“有”。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/assets/scripts/gameplay games/one-cut/tests games/one-cut/assets/scenes/Game.scene
git commit -m "feat: add dash hitstop and camera shake"
```

### Task 10: 敌人基类与三种基础敌人

**Files:**
- Create: `games/one-cut/assets/scripts/core/EnemyBrain.ts`
- Create: `games/one-cut/assets/scripts/gameplay/EnemyBase.ts`
- Create: `games/one-cut/assets/scripts/gameplay/enemies/MoGhost.ts`、`ShieldSoldier.ts`、`Cannon.ts`
- Test: `games/one-cut/tests/enemy-basic.test.cjs`
- GUI: `Enemies` 节点 + 3 个 prefab

**Interfaces:**
- Produces:
```ts
export interface EnemyBrainConfig { hp: number; speed: number; damage: number; radius: number; }
export class EnemyBrain {
  constructor(config: EnemyBrainConfig);
  update(dt: number, player: Vec2, distanceToPlayer: number): string; // 返回状态名
  takeDamage(amount: number): boolean; // true=死亡
}
export class EnemyBase extends Component {
  init(config: EnemyConfig): void;
  takeDamage(info: DamageInfo): void;
  die(): void;
  onDeath: (inkDrop: number, score: number) => void;
}
```
- Consumes: `EnemyConfig`、`CombatSystem`、`ObjectPool`。
- 规则：墨鬼 Spawn 0.3→Chase→Windup 0.4→Lunge 0.3→Recover 0.6；盾兵正面第一刀破盾、第二刀扣血；炮台每 2s 发弹；同屏上限；死亡回调 `inkDrop/score`，由 `LineSystem.addInk` 与 `RunResult` 接收。

- [ ] **Step 1: 写失败测试**

```javascript
test('mo ghost windup then lunge', () => { /* brain update timeline -> states */ });
test('shield first front hit breaks shield, second damages', () => { /* takeDamage(front) -> shieldBroken, hp stays; second -> hp-1 */ });
test('cannon fires every 2s', () => { /* update 2s -> fireCount 1 */ });
test('death emits inkDrop and score', () => { /* init ghost ink 5 score 10; kill -> callback 5/10 */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 EnemyBrain/EnemyBase/3 敌人**

`EnemyBrain` 只做状态/计时/攻击判定，不 import `cc`；`EnemyBase` 负责 Sprite/Tween/碰撞/掉落；3 个敌人各自实现 `enterState` 的动画与攻击。

- [ ] **Step 4: GUI 做 3 个 prefab 并手测**

每个 prefab：Body + Core（独立节点）+ 碰撞圆；放 `Enemies` 节点；用调试按钮刷 3 个敌人；画线能切死；盾兵正面/背面判定正确；炮台子弹可切。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/assets/scripts/gameplay games/one-cut/tests games/one-cut/assets/prefabs
git commit -m "feat: add enemy brain and three basic enemies"
```

### Task 11: 连击/必杀、VFX、HUD 与 30-45 秒可玩切片

**Files:**
- Create: `games/one-cut/assets/scripts/core/ComboSystem.ts`、`UltimateSystem.ts`
- Create: `games/one-cut/assets/scripts/gameplay/VfxService.ts`、`WaveManager.ts`
- Create: `games/one-cut/assets/scripts/ui/HUD.ts`、`SafeAreaBinder.ts`
- Test: `games/one-cut/tests/combo-ultimate.test.cjs`、`vfx-hud.test.cjs`
- GUI: `VFX` 节点、`HUD` 节点、4 个基础 VFX prefab

**Interfaces:**
- Produces:
```ts
export class ComboSystem {
  addKill(): void;
  addPerfect(): void;
  reset(): void;
  update(dt: number): void;
  getCombo(): number;
  getMultiplier(): number; // 1 + 0.05*combo，上限 3
}
export class UltimateSystem {
  addPerfect(): void; // 完美计数 +1
  canRelease(): boolean; // >=15
  release(): boolean; // 释放后清零，1s 无敌
  update(dt: number): void;
  isInvincible(): boolean;
}
export class WaveManager {
  start(runIndex: number): void;
  update(dt: number): void;
  onEnemyDead(id: string): void;
  isWaveClear(): boolean;
  getWaveIndex(): number;
}
export type VfxName = 'drawLine'|'dashGhost'|'inkBurst'|'paperTear'|'bulletReflect'|'ultimate'|'bossDeath'|'enemyDeath';
export interface KillImpactSpec { x: number; y: number; angle: number; perfect: boolean; }
export class VfxService {
  play(name: VfxName, x: number, y: number): void;
  playKillImpact(spec: KillImpactSpec): void;
}
export class HUD {
  setInk(current: number, max: number): void;
  setCombo(n: number): void;
  setUltimate(ready: boolean): void;
  setWave(text: string): void;
}
```
- Consumes: `ThemeService`、`ObjectPool`、`CombatSystem`、`WaveDirector`、`EnemyConfig`。
- 规则：击杀 +1；完美额外 +1；3s 内无击杀/完美清零；玩家被击中清零；连击倍率上限 3x。完美 15 次必杀亮；8 条 500px 金线，小怪 1/Boss 5，清空子弹，1s 无敌，不耗墨，释放后清零。
- **击杀 VFX 规则**：`playKillImpact` 必须一次触发 hitstop 40-60ms、1 帧闪白、方向性切开、普通 6 纸屑 + 10 墨滴 / 完美 8 纸屑 + 12 墨滴、镜头反馈五层；普通击杀不慢动作/不裂屏，完美/Boss 才开。`paperShard` 池至少 8 个，`shards` 数组不得为空。

- [ ] **Step 1: 写失败测试**

```javascript
test('combo increments, 3s timeout, multiplier cap', () => {
  const c = new ComboSystem(); c.addKill(); assert.equal(c.getCombo(),1);
  c.addPerfect(); assert.equal(c.getCombo(),3);
  assert.equal(c.getMultiplier(),1.15);
  c.update(3.1); assert.equal(c.getCombo(),0);
  for (let i=0;i<100;i++) c.addKill(); assert.equal(c.getMultiplier(),3);
});
test('ultimate at 15, release resets and grants 1s invincible', () => {
  const u = new UltimateSystem(); for (let i=0;i<14;i++) u.addPerfect();
  assert.equal(u.canRelease(), false); u.addPerfect(); assert.equal(u.canRelease(), true);
  assert.equal(u.release(), true); assert.equal(u.canRelease(), false); assert.equal(u.isInvincible(), true);
  u.update(1.01); assert.equal(u.isInvincible(), false);
});
test('vfx pool reuses nodes', () => { /* play 10 times, active <= pool cap */ });
test('kill impact requests 6/8 paper shards and hitstop', () => { /* normal -> 6; perfect -> 8; killImpact.hitstopMs 50/60 */ });
test('hud ink clamps', () => { /* setInk(-1,100) -> 0; 120 -> 100 */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 Combo/Ultimate/Vfx/HUD**

`ComboSystem` 用 `combo/lastEventTimer`；`UltimateSystem` 用 `perfectCount/invincibleTimer`；`VfxService` 用对象池，按 `ThemeConfig.vfx` 映射 prefab；`playKillImpact` 必须调用 `KillImpact.phaseAt` 并同时触发 `killFlash/paperShard/inkBurst/paperTear`；`HUD` 用 `Label`/`Sprite`，数字用位图字体；`SafeAreaBinder` 读 `wx.getSystemInfoSync().safeArea`，无微信环境用全屏。

- [ ] **Step 4: GUI 搭 HUD/必杀并跑切片**

按设计 6.9.2 布局；右下朱砂印章接 `UltimateSystem.release`；先接 `drawLine/inkBurst/paperTear/enemyDeath` 4 个基础 VFX，`playKillImpact` 内部自带普通 6 / 完美 8 纸屑 + 1 帧闪白 + 刀光/纸裂；用 `WaveManager.start(0)` 刷第一波 3 个敌人；录 30-45 秒；找 5 人看 3 秒无声片段，问“他在干什么”。**击杀检查**：普通击杀必须出现 40-60ms 停顿、1 帧闪白、方向切开、6 纸屑；完美 8 纸屑；没有任一，Task 11 不算完成。

- [ ] **Step 5: 记录测试与提交**

在 `docs/superpowers/verification/2026-12-04-one-cut-slice.md` 记录：5 人/4 人答对、是否愿意再玩、问题清单。
Commit:
```bash
git add games/one-cut/assets/scripts/core games/one-cut/assets/scripts/gameplay games/one-cut/assets/scripts/ui games/one-cut/assets/prefabs games/one-cut/assets/scenes/Game.scene games/one-cut/tests docs/superpowers/verification
git commit -m "feat: add combo ultimate vfx hud and playable slice"
```

### Task 12: 分裂怪、自爆怪、线偶

**Files:**
- Create: `games/one-cut/assets/scripts/gameplay/enemies/Splitter.ts`、`Bomber.ts`、`StringPuppet.ts`
- Test: `games/one-cut/tests/enemy-special.test.cjs`
- GUI: 3 个 prefab

**Interfaces:**
- Consumes: `EnemyBase`、`EnemyConfig`。
- Produces: `Splitter` 死亡生成 2 小怪；`Bomber` 距玩家 <80 时 1s 爆炸；`StringPuppet` 两锚点 + 激光，锚点 HP1。
- 规则：小怪上限 4；爆炸对敌人也 1 伤害；线偶切任一锚点激光消失；本体 HP2。

- [ ] **Step 1: 写失败测试**

```javascript
test('splitter splits into two with cap', () => { /* die -> 2 children; if cap 4 -> no more */ });
test('bomber explodes after 1s in range', () => { /* update -> explode at ~1s */ });
test('string puppet anchor cut disables laser', () => { /* anchor hp 0 -> laser false */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 3 个敌人**

`Splitter` 死亡时向左右各生成 1 个小怪；`Bomber` 用 fuse 计时；`StringPuppet` 维护两个 anchor 节点和 Laser Sprite，锚点死亡关闭激光。

- [ ] **Step 4: GUI 做 prefab 并手测**

三种敌人各刷 2 个；验证分裂/爆炸/激光；爆炸不伤玩家 2 点；线偶激光颜色为朱砂红、可读。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/gameplay games/one-cut/assets/prefabs games/one-cut/tests
git commit -m "feat: add splitter bomber and string puppet"
```

### Task 13: Boss 铁处女

**Files:**
- Create: `games/one-cut/assets/scripts/core/BossBrain.ts`
- Create: `games/one-cut/assets/scripts/gameplay/BossIronMaiden.ts`
- Test: `games/one-cut/tests/boss.test.cjs`
- GUI: `Boss` prefab + Boss 场地

**Interfaces:**
- Produces:
```ts
export type BossPhase = 1 | 2 | 3;
export class BossBrain {
  hp: number; // 80
  phase: BossPhase;
  coreExposed: boolean;
  update(dt: number): 'idle'|'rotate'|'fan'|'core'|'laser'|'transition'|'dead';
  hitCore(isPerfect: boolean, bladeDamage?: number): number;
  canHitCore(): boolean;
}
```
- Consumes: `BossBrain`、`CombatSystem`、`VfxService`。
- 规则：80 HP；50/25 阶段阈值；核心每轮 0.8s；普通 10/完美 15；三核心一线 1.5s 硬直；阶段转换 1s 无敌；装甲不挡线，只保护核心。

- [ ] **Step 1: 写失败测试**

```javascript
test('boss phases at 50 and 25', () => { /* hit to 50 -> phase2; to 25 -> phase3 */ });
test('core only hittable when exposed', () => {
  const b = new BossBrain(); assert.equal(b.canHitCore(), false);
  b.update(2.9); assert.equal(b.canHitCore(), false);
  b.update(0.2); assert.equal(b.canHitCore(), true); // 2.5s Rotate + 0.5s FanShot
});
test('triple core hits trigger stagger', () => { /* hitCore x3 -> stagger 1.5s */ });
test('normal 10 perfect 15, giant 1.6x', () => {
  const b = new BossBrain();
  assert.equal(b.hitCore(false,1),10); assert.equal(b.hitCore(true,1),15);
  assert.equal(b.hitCore(false,1.6),16); assert.equal(b.hitCore(true,1.6),24);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 BossBrain/BossIronMaiden**

`BossBrain` 只做阶段/计时/攻击状态；`BossIronMaiden` 负责 6 片装甲/3 核心节点/Tween/激光/死亡演出；装甲不参与线段碰撞，核心只在 `canHitCore()` 时加入碰撞。

- [ ] **Step 4: GUI 做 Boss prefab 并手测**

Boss 6 片装甲 + 3 核心；放场地中央；调试按钮进 Boss；验证三阶段/核心窗口/断甲/处决；录 15 秒。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/assets/scripts/gameplay games/one-cut/assets/prefabs games/one-cut/tests
git commit -m "feat: add iron maiden boss"
```

### Task 14: 12 词条与三选一 UI

**Files:**
- Create: `games/one-cut/assets/scripts/gameplay/UpgradeSystem.ts`
- Create: `games/one-cut/assets/scripts/core/UpgradeEffects.ts`
- Create: `games/one-cut/assets/scripts/ui/UpgradeUI.ts`
- Test: `games/one-cut/tests/upgrade-system.test.cjs`
- GUI: `UpgradeOverlay` + 卡片 prefab

**Interfaces:**
- Produces:
```ts
export interface UpgradeEffects {
  maxInk: number; lineWidth: number; perfectRadius: number; damageMultiplier: number;
  fire: boolean; ice: boolean; lightning: number; afterimage: boolean;
  reflectBonus: number; lifesteal: boolean; critChance: number; comboRetain: number; splitLine: boolean;
}
export function effectsFromStacks(stacks: Record<string, number>): UpgradeEffects;
export class UpgradeSystem {
  roll(count: number): UpgradeConfig[];
  apply(id: string): void;
  reroll(): UpgradeConfig[];
  getStacks(): Record<string, number>;
  getEffects(): UpgradeEffects;
}
```
- Consumes: `UpgradeConfig`、`UpgradeRoller`、`AdService`（刷新）。
- 规则：3 个不重复、未满层；元素互斥；全满给刀魂 +30；每波 1 次广告刷新；卡片 2-4 字 + 一行短效果。数值词条必须改 `LineSystem/CombatSystem/PlayerController` 的实际参数；火/冰/雷/影分身/吸血/暴击/连击保留/断句必须有运行时钩子。

- [ ] **Step 1: 写失败测试**

```javascript
test('apply respects max stack', () => { /* apply 3x max2 -> stack 2 */ });
test('element replaces existing', () => { /* fire then ice -> fire removed */ });
test('all maxed returns soul fallback', () => { /* stacks all max -> [] and soul+30 */ });
test('effects map stacks to real modifiers', () => {
  const e = effectsFromStacks({ink:2, width:2, perfect:2, giant:1});
  assert.equal(e.maxInk,140); assert.equal(e.lineWidth,36); assert.equal(e.perfectRadius,40);
});
test('element effects exclusive', () => { /* fire then ice -> e.fire false, e.ice true */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 UpgradeSystem/UpgradeEffects/UpgradeUI**

`UpgradeSystem` 用 `stacks` 记录；`apply` 处理普通/元素/史诗；`effectsFromStacks` 输出实际数值；`UpgradeUI` 生成 3 张卡片，点击应用，刷新按钮调 `AdService`。把 `maxInk/lineWidth/perfectRadius` 传给 `LineSystem`/`CombatSystem`；把 `fire/ice/lightning/afterimage/lifesteal/crit/comboRetain/splitLine` 接到 `CombatSystem`/`EnemyBase`/`ComboSystem`/`PlayerController` 的钩子。

- [ ] **Step 4: GUI 做卡片并手测**

三选一覆盖层；波次清空 0.8s 后自动弹出；卡片金边/朱砂边；选择后印章盖下并进下一波；刷新只 1 次；全满显示“刀魂 +30”。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/gameplay games/one-cut/assets/scripts/ui games/one-cut/assets/prefabs games/one-cut/tests
git commit -m "feat: add upgrades and choice ui"
```

### Task 15: 三把刀与选刀 UI

**Files:**
- Modify: `games/one-cut/assets/scripts/data/BladeConfig.ts`（填 3 把）
- Modify: `games/one-cut/assets/scripts/gameplay/LineSystem.ts`（线形/磁吸）
- Create: `games/one-cut/assets/scripts/ui/MenuUI.ts`（选刀）
- Test: `games/one-cut/tests/blades.test.cjs`

**Interfaces:**
- Consumes: `BladeConfig`、`LineModel`、`MenuUI`。
- Produces: `BladeConfig` 3 条；`LineSystem.setBlade(id)`；`MenuUI.selectBlade(id)`。
- 规则：直刃 720/1.0/1800/24/1.0；弯刃 800/0.8/1800/28/1.0，磁吸 80/40；巨刃 560/1.6/1500/36/1.4；三把全部可用。

- [ ] **Step 1: 写失败测试**

```javascript
test('three blades exact values', () => {
  assert.equal(BLADES.find(b=>b.id==='straight').maxLength,720);
  assert.equal(BLADES.find(b=>b.id==='curve').maxLength,800);
  assert.equal(BLADES.find(b=>b.id==='giant').maxLength,560);
});
test('curve bends toward core within 80px', () => { /* line with core at 50px -> bend <=40 */ });
test('giant lineWidth 36 and ink 1.4', () => { /* assert */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现三把刀与选刀**

`LineSystem` 按 `shape` 处理：straight 折线；curve 二次贝塞尔平滑 + 磁吸；giant 折线 + 粗线；`MenuUI` 三张刀卡，点击切换。

- [ ] **Step 4: GUI 手测**

三把刀各玩 3 局；确认线形/长度/伤害/墨耗不同；弯刃能绕过盾兵；巨刃短线高伤；选刀后进游戏生效。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/data games/one-cut/assets/scripts/gameplay games/one-cut/assets/scripts/ui games/one-cut/tests
git commit -m "feat: add three blades and blade select"
```

### Task 16: 四张背景、轮换与 Boss 场地

**Files:**
- Create: `games/one-cut/assets/scripts/gameplay/BackgroundController.ts`
- Create: `games/one-cut/assets/themes/ink/backgrounds/*`（4 组 × 3 层）
- Test: `games/one-cut/tests/background.test.cjs`
- GUI: `BackgroundLayer` 远/中/近

**Interfaces:**
- Produces:
```ts
export class BackgroundController {
  set(index: number): void;
  setBossMode(on: boolean): void;
  getIndex(): number;
}
```
- Consumes: `ThemeConfig.assets.backgrounds`、`RunConfig.runIndex`。
- 规则：4 张按 `runIndex % 4` 轮换；每张 3 层，视差 0.2/0.5/1.0；Boss 同背景压暗 20% + 金线。

- [ ] **Step 1: 写失败测试**

```javascript
test('background rotates by run index', () => { /* 0->0, 4->0, 5->1 */ });
test('boss mode darkens', () => { /* setBossMode(true) -> tint/opacity changed */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 BackgroundController**

3 个 Sprite 层；`set(index)` 换图；`update` 根据相机/角色位置做视差；`setBossMode` 调 `UIOpacity`/`Sprite.color`。

- [ ] **Step 4: GUI 做 4 组背景并截图**

4 张背景各截一张战斗图；检查留白 ≥40%、背景不比线亮、Boss 压暗可见；存 `docs/superpowers/verification/2026-12-04-one-cut-backgrounds/`。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/gameplay games/one-cut/assets/themes/ink/backgrounds games/one-cut/tests games/one-cut/assets/scenes/Game.scene docs/superpowers/verification
git commit -m "feat: add four backgrounds and boss arena"
```

### Task 17: 死亡/复活/结算/刀魂/存档/分享卡

**Files:**
- Create: `games/one-cut/assets/scripts/gameplay/RunResult.ts`
- Create: `games/one-cut/assets/scripts/ui/ResultUI.ts`、`PauseUI.ts`、`SkinUI.ts`
- Create: `games/one-cut/assets/scripts/services/SaveService.ts`、`ShareService.ts`、`SkinService.ts`
- Test: `games/one-cut/tests/result-save-share.test.cjs`
- GUI: `ResultOverlay`、`DeadOverlay`、`PauseOverlay`、`SkinPanel`

**Interfaces:**
- Produces:
```ts
export interface RunResult { score: number; combo: number; perfect: number; soul: number; grade: 'S'|'A'|'B'|'C'; }
export class ResultUI { show(result: RunResult): void; }
export class SaveService {
  load(): SaveData;
  save(data: SaveData): void;
  addSoul(n: number): void;
}
export class SkinService {
  constructor(save: SaveData);
  list(): Array<{ id: string; name: string; price: number; owned: boolean; selected: boolean }>;
  buy(id: string): boolean; // 扣刀魂；不足/已拥有返回 false
  equip(id: string): boolean;
}
export class ShareService { generateCard(result: RunResult): Promise<string>; } // 返回临时图片路径
```
- Consumes: `calcSoul`、`SaveData`、`ThemeService`、`SaveService`。
- 规则：死亡只弹一次结算；复活每局 1 次恢复 1 HP；翻倍只 1 次；分享卡 1080×1920；本地存档键 `onecut.save.v1`；3 皮肤焦墨 80/雪纸 120/朱砂 160，只换色/拖尾/击杀特效，不改数值；每日首局 +10 刀魂只加一次。评级阈值放 `RunConfig.gradeThresholds`，首版取 S≥3000/A≥2000/B≥1000，改动必须写设计决策日志。

- [ ] **Step 1: 写失败测试**

```javascript
test('death result only once', () => { /* show twice -> second ignored */ });
test('soul double only once', () => { /* double -> soul x2; second -> unchanged */ });
test('save migration keeps soul', () => { /* old version -> soul kept */ });
test('share card 1080x1920', () => { /* mock render -> size */ });
test('skin buy/equip', () => {
  const s = new SkinService({ ...defaultSave(), soul: 100 });
  assert.equal(s.list().length, 3);
  assert.equal(s.buy('charcoal'), true); assert.equal(s.buy('charcoal'), false);
  assert.equal(s.equip('charcoal'), true); assert.equal(s.list().find(x=>x.id==='charcoal').selected, true);
  assert.equal(s.buy('snow'), false); // 100-80=20 < 120
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 RunResult/ResultUI/SaveService/SkinService/ShareService**

`RunResult` 计算分数/评级/刀魂（结算 20 + 分数/100，每日首局 +10）；`ResultUI` 显示刀谱、翻倍、分享、重开；`SaveService` 用 `sys.localStorage`；`SkinService` 读写 `SaveData.skins/selectedSkin`；`ShareService` 用 `RenderTexture` 抓一帧 + 文字排版（手动字体）。

- [ ] **Step 4: GUI 做结算/死亡/暂停/皮肤并手测**

死亡→复活/重开；结算→翻倍→分享卡；暂停→继续/重开/设置；菜单皮肤面板买/装备；存档重启后刀魂/皮肤保留。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/gameplay games/one-cut/assets/scripts/ui games/one-cut/assets/scripts/services games/one-cut/tests games/one-cut/assets/scenes/Game.scene
git commit -m "feat: add result revive save and share card"
```

### Task 18: 2D 水墨材质、角色 rig、背景/UI/VFX 与 90% 验收

**Files:**
- Create/Replace: `games/one-cut/assets/effects/ink-sprite.effect`、`gold-additive.effect`、`paper-crack.effect`
- Create/Replace: `games/one-cut/assets/materials/ink-sprite.mtl`、`gold-additive.mtl`、`paper-crack.mtl`
- Create/Replace: `games/one-cut/assets/themes/ink/hero/*`、`enemies/*`、`bosses/*`、`backgrounds/*`、`vfx/*`、`ui/*`、`skins/*`
- Create: `games/one-cut/assets/scripts/gameplay/InkMaterialLibrary.ts`、`HeroRig.ts`、`ThemeBinder.ts`
- Create: `games/one-cut/assets/scripts/data/VisualSpec.ts`
- Create: `games/one-cut/assets/themes/ink/manifest.json`
- Test: `games/one-cut/tests/visual-pipeline.test.cjs`、`theme-assets.test.cjs`
- Verification: `docs/superpowers/verification/2026-12-04-one-cut-visual.md`

**Interfaces:**
- Consumes: `ThemeConfig`、`docs/superpowers/specs/assets/one-cut/concepts/`（只作风格锚）。
- Produces:
```ts
export class InkMaterialLibrary {
  static get(kind: 'ink'|'gold'|'crack'): Material; // 共享实例，不 per-node 创建
}
export class HeroRig {
  setState(state: 'idle'|'draw'|'dash'|'slash'|'hit'|'death'): void;
  setFacing(dir: 1|-1): void;
}
export class ThemeBinder {
  apply(theme: ThemeConfig): void; // 所有 Sprite 从 theme.assets 取路径
}
export const HERO_STATES: readonly ['idle','draw','dash','slash','hit','death'];
export const BACKGROUNDS: readonly { id: string; layers: number }[];
export const VFX_NAMES: readonly ['drawLine','dashGhost','inkBurst','paperTear','bulletReflect','ultimate','bossDeath','enemyDeath'];
```
- 规则：不直接裁 AI 图；清线/分层/拆核心/压缩；UI 文字手动；无 AI 中文/Logo；英雄精确 8 节点 rig（spec 6.15.2），整身姿势只作参考；敌人 body/core 独立；Boss 6 装甲 +3 核心；背景 4×3 层去金；VFX 8 个 ParticleSystem2D prefab；90% 按 spec 6.13 评分。

- [ ] **Step 1: 写视觉管线失败测试**

```javascript
const { readFileSync } = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const visual = require(path.join(process.env.ONECUT_TEST_DIR, 'data/VisualSpec.js'));
const manifest = JSON.parse(readFileSync(path.join(root, 'assets/themes/ink/manifest.json'), 'utf8'));

test('three effects declare CCEffect and required properties', () => {
  for (const f of ['ink-sprite','gold-additive','paper-crack']) {
    const s = readFileSync(path.join(root, `assets/effects/${f}.effect`), 'utf8');
    assert.ok(s.includes('CCEffect'));
  }
  const ink = readFileSync(path.join(root, 'assets/effects/ink-sprite.effect'), 'utf8');
  for (const p of ['paperTex','goldWidth','goldSide','dissolve','edgeSoft']) assert.ok(ink.includes(p));
});
test('hero has six states', () => {
  assert.deepEqual(visual.HERO_STATES, ['idle','draw','dash','slash','hit','death']);
});
test('manifest has 4 backgrounds x 3 layers and no gold background', () => {
  assert.equal(visual.BACKGROUNDS.length, 4);
  for (const b of visual.BACKGROUNDS) assert.equal(b.layers, 3);
  assert.equal(manifest.assets.some(a => a.tags?.includes('gold-background')), false);
});
test('eight vfx names are registered', () => {
  assert.deepEqual(visual.VFX_NAMES, ['drawLine','dashGhost','inkBurst','paperTear','bulletReflect','ultimate','bossDeath','enemyDeath']);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL（材质/rig/manifest 缺失）。

- [ ] **Step 3: 18A 材质库与视觉常量**

先实现 `VisualSpec.ts` 的 `HERO_STATES`/`BACKGROUNDS`/`VFX_NAMES`（纯数据，可被 node:test 编译）。复制 `builtin-sprite` 写 `ink-sprite.effect`：严格按 spec 6.15.1 的参数/混合/片元逻辑；`gold-additive.effect`/`paper-crack.effect` 同节。材质共享，禁止每个敌人 per-node uniform；合批测试记录在 verification。

- [ ] **Step 4: 18B 英雄/敌人/Boss rig**

英雄精确 8 节点：严格按 spec 6.15.2 的节点树/Pivot/6 状态表；6 状态各 2-3 关键姿势；`Animation` clip 过渡，不做 IK。`PlayerController`/`DashSystem` 改为调 `HeroRig.setState`，禁止在控制器里直接转 Sprite。敌人 body/core 独立；Boss 6 装甲 +3 核心，Pivot 在铰链；核心暴露放大 20% + 脉冲。

- [ ] **Step 5: 18C 背景/UI/VFX**

4 背景 ×3 层，远/中 1152×2048、近 512 平铺；严格按 spec 6.15.4 的对比/视差/去金/留白；UI 9-slice/字体/按钮尺寸按 6.15.4；8 个 VFX prefab 按 6.15.4 表；低端粒子减半/必杀 4 线/裂屏贴图。

- [ ] **Step 6: 跑视觉管线测试确认通过**

Run: `npm test --workspace=one-cut`
Expected: PASS（3 个 effect/6 状态/4×3 背景/8 VFX/manifest 全部通过）。

- [ ] **Step 7: 18D 90% 验收**

同一构建、同一局、1080×1920 截图；3 名评审按 spec 6.13 独立打分；总分 ≥90、无维度 <80%、一票否决全过；同时跑 3 秒无声测试（5 人/4 人）和 30% 缩略图核心测试（5 人/4 人）；主包按 8.21 预算 ≤4MB。截图/评分表/fps/drawcall/包体存 `docs/superpowers/verification/2026-12-04-one-cut-visual/`。

- [ ] **Step 8: 提交**

```bash
git add games/one-cut/assets/effects games/one-cut/assets/materials games/one-cut/assets/themes/ink games/one-cut/assets/scripts/gameplay games/one-cut/assets/scripts/data games/one-cut/tests docs/superpowers/verification
git commit -m "feat: add ink material animation and 90 percent visual gate"
```

### Task 19: 音频服务与 BGM/SFX

**Files:**
- Create: `games/one-cut/assets/scripts/services/AudioService.ts`
- Create: `games/one-cut/assets/themes/ink/audio/*`
- Test: `games/one-cut/tests/audio.test.cjs`

**Interfaces:**
- Produces:
```ts
export class AudioService {
  initAfterGesture(): void;
  playBgm(name: 'menu'|'combat'|'boss'): void;
  playSfx(name: string): void;
  setMute(kind: 'music'|'sfx', muted: boolean): void;
}
```
- Consumes: `ThemeConfig.audio`、`SaveData.settings`。
- 规则：用户手势后初始化；切后台暂停；同类 SFX 30ms 不重复；同时最多 8 个；失败不崩。

- [ ] **Step 1: 写失败测试**

```javascript
test('mute music does not stop sfx', () => { /* setMute music -> sfx still plays */ });
test('missing audio does not throw', () => { /* playSfx('missing') -> no throw */ });
test('same sfx throttled', () => { /* play twice within 30ms -> one */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 AudioService 并导入音频**

3 首 BGM（菜单/战斗/Boss）+ 20 个 SFX；MP3/OGG；BGM ≤1MB，SFX ≤100KB；`wx.onHide/onShow` 暂停/恢复；设置页开关。

- [ ] **Step 4: 手测**

菜单/战斗/Boss 切换；命中/完美/死亡/广告奖励有声；静音开关生效；切后台恢复不重叠。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/services games/one-cut/assets/themes/ink/audio games/one-cut/tests
git commit -m "feat: add audio service and sfx"
```

### Task 20: 广告、埋点与回放

**Files:**
- Create: `games/one-cut/assets/scripts/services/AdService.ts`、`AnalyticsService.ts`、`ReplayService.ts`
- Test: `games/one-cut/tests/ads-analytics.test.cjs`
- Verification: `docs/superpowers/verification/2026-12-04-one-cut-ads.md`

**Interfaces:**
- Produces:
```ts
export class AdService {
  showRewarded(key: 'revive'|'double'|'refresh'): Promise<boolean>;
  showInterstitial(): Promise<void>;
  showBanner(): void;
  hideBanner(): void;
}
export class AnalyticsService { track(event: string, params?: Record<string, unknown>): void; }
export class ReplayService { start(seed: number): void; record(frame: InputFrame): void; stop(): string; }
```
- Consumes: `SaveService`、`RunResult`、`AnalyticsService`。
- 规则：只在 `onClose(res.isEnded)` 发奖励；无填充/关闭未看完返回 false；首局不弹插屏；第 3 局后每 3 局 1 次；埋点不含个人信息。

- [ ] **Step 1: 写失败测试**

```javascript
test('rewarded close without end -> false', async () => { /* mock onClose({isEnded:false}) */ });
test('rewarded no fill -> false and no crash', async () => { /* mock load reject */ });
test('interstitial skipped on first run', async () => { /* runIndex 0 -> not called */ });
test('replay stops and returns compact string', () => { /* record 60 frames -> length >0 */ });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 AdService/Analytics/Replay**

`AdService` 封装 `wx.createRewardedVideoAd`/`createInterstitialAd`/`createBannerAd`；`Analytics` 用 `wx.reportAnalytics` 或本地队列；`Replay` 存输入帧/种子/时间，压缩为 JSON 字符串。

- [ ] **Step 4: 接 UI 并在开发者工具手测**

死亡面板“看视频复活”；结算“翻倍”；三选一“刷新”；第 3 局后插屏；菜单 Banner；广告失败/关闭未看完不发奖励。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/services games/one-cut/tests docs/superpowers/verification
git commit -m "feat: add ads analytics and replay"
```

### Task 21: 性能分档、降级与分包

**Files:**
- Create: `games/one-cut/assets/scripts/core/PerformanceTier.ts`
- Modify: `games/one-cut/tools/build-wechatgame.cjs`、新增 `tools/subpackage-wechat.cjs`
- Test: `games/one-cut/tests/performance-tier.test.cjs`
- Verification: `docs/superpowers/verification/2026-12-04-one-cut-performance.md`

**Interfaces:**
- Produces:
```ts
export type Tier = 'high'|'mid'|'low';
export function detectTier(benchmarkLevel: number): Tier;
export interface QualityFlags { particles: number; backgroundLayers: 2|3; splitScreen: boolean; goldDust: boolean; }
export function qualityFor(tier: Tier): QualityFlags;
```
- Consumes: `wx.getSystemInfoSync().benchmarkLevel`。
- 规则：≥20 high；10-19 mid；<10 low；low 粒子 60、背景 2 层、裂屏贴图、金粉关；分包放 Boss/后 3 背景/额外音频/皮肤。

- [ ] **Step 1: 写失败测试**

```javascript
test('tier thresholds', () => {
  assert.equal(detectTier(25),'high'); assert.equal(detectTier(15),'mid'); assert.equal(detectTier(5),'low');
});
test('low quality flags', () => {
  const q = qualityFor('low'); assert.equal(q.particles,60); assert.equal(q.splitScreen,false); assert.equal(q.backgroundLayers,2);
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test --workspace=one-cut`
Expected: FAIL。

- [ ] **Step 3: 实现 PerformanceTier 与降级**

`PerformanceTier` 纯逻辑；运行时读 `benchmarkLevel`，把 flags 传给 VFX/Background/Boss；连续 3s <45fps 降一档；启动时打印 tier。

- [ ] **Step 4: 分包与包体检查**

`subpackage-wechat.cjs` 把 Boss/后 3 背景/额外音频/皮肤放 `subpackages`；主包只首屏；跑构建，按 spec 8.21 的主包预算表逐项记录；主包 >4MB 先降分辨率/压缩/移分包，不加功能。

- [ ] **Step 5: 提交**

```bash
git add games/one-cut/assets/scripts/core games/one-cut/tools games/one-cut/tests docs/superpowers/verification
git commit -m "perf: add tiering downgrade and subpackages"
```

### Task 22: 真机测试与 10 局回归

**Files:**
- Create: `docs/superpowers/verification/2026-12-04-one-cut-device.md`
- Modify: 按问题修代码/资源

**Interfaces:**
- Consumes: 构建产物、真机、微信开发者工具。
- 规则：iPhone + 中低端安卓各 10 分钟/10 局；记录 fps/内存/启动/发热/崩溃；低端 ≥45fps；崩溃 <1%；视觉按 spec 6.13 复测，<90 或任一维度 <80% = P0 阻塞发布。

- [ ] **Step 1: 准备真机与构建**

Run: `npm run build:onecut`
Expected: 生成 `build/wechatgame`；微信开发者工具导入；真机预览。

- [ ] **Step 2: 跑 10 局并记录**

每局记录：设备/系统/帧率/内存/是否卡顿/崩溃/广告/分享；截图/录屏存 `docs/superpowers/verification/2026-12-04-one-cut-device/`。至少 1 组实际关卡 1080×1920 截图按 spec 6.13 复测，评分表一并存档。

- [ ] **Step 3: 修 P0/P1，复测**

崩溃/黑屏/存档/广告奖励/无法通关当天修；数值/显示问题本迭代修；每修一个跑回归。

- [ ] **Step 4: 更新验收报告并提交**

报告写：设备、版本、10 局结果、剩余风险、是否达到 45fps/4MB/崩溃 <1%。

```bash
git add docs/superpowers/verification games/one-cut
git commit -m "test: add device verification and fixes"
```

### Task 23: 合规、审核材料与提审

**Files:**
- Create: `docs/superpowers/verification/2026-12-04-one-cut-release.md`
- Create: `games/one-cut/assets/legal/privacy.md`、`terms.md`（或游戏内文本）
- Modify: `build.wechatgame.json`（正式 AppID，上线前）
- Verification: 微信后台截图/回执

**Interfaces:**
- Consumes: 备案信息、隐私政策、广告位、客服、截图。
- 规则：个人主体；首版不收集个人信息；首局不弹插屏；无诱导分享；无血腥/政治/日本元素；名称查重；视觉 6.13 ≥90 且一票否决全过才可提审。

- [ ] **Step 1: 填审核材料清单**

按设计 12.5：备案/隐私/用户协议/客服/截图/图标/简介/广告说明/未成年人保护/版本号。

- [ ] **Step 2: 构建正式包**

把 `touristappid` 换成正式 AppID（只在这一步）；`npm run build:onecut`；检查主包/总包/首屏/截图；真机再跑 1 局。

- [ ] **Step 3: 提交审核并记录**

提交微信后台；记录审核状态/驳回原因；驳回先修，不改设计范围。

- [ ] **Step 4: 提交**

```bash
git add docs/superpowers/verification games/one-cut/assets/legal games/one-cut/build.wechatgame.json
git commit -m "chore: add release compliance materials"
```

### Task 24: 首发素材与视频号 CPS

**Files:**
- Create: `docs/superpowers/verification/2026-12-04-one-cut-launch-assets.md`
- Create: 3 条 15 秒脚本/分镜、3 张封面、CPS brief

**Interfaces:**
- Consumes: 真实游戏画面、设计 11.4 的 5 条脚本。
- 规则：首帧结果/危机；4-7 词字幕；9:16；不用 AI 概念图冒充实机；抖音阶段不放微信 CTA。

- [ ] **Step 1: 录 3 条实机素材**

按脚本 1/2/5 录：金线亮起、裂纸、一刀穿多敌；每条 15 秒；保留原始录屏。

- [ ] **Step 2: 加字幕/封面/音效**

白字黑边；主体中间 60%；封面大字 4-7 词；BGM 用游戏内或授权音乐；导出 1080×1920。

- [ ] **Step 3: 写 CPS brief**

给创作者：3 条素材 + 3 个开头文案 + 挑战规则（“只准画一刀，你能过第几关？”）；CPS 30%；每周选 3 条加投 100-300 元。

- [ ] **Step 4: 发布/记录并提交**

视频号发布 3 条；记录 3s 留存/完播/点击/评论；抖音只发内容，不放微信 CTA。

```bash
git add docs/superpowers/verification
git commit -m "docs: add launch assets and cps brief"
```

---

## Self-Review

### 1. Spec coverage

| 设计章节 | 覆盖任务 |
| --- | --- |
| 0 文档使用/防偏离 | 全计划；每个任务结束检查 |
| 1 产品定义/成功指标 | Task 1/11/22/24 |
| 2 范围/反目标 | Task 1/5/21/23 |
| 3 约束/平台/工程 | Task 1/21/23 |
| 4 核心玩法（线/突进/完美/生命/波次） | Task 2/3/4/6/8/9/10 |
| 5 内容（英雄/敌人/Boss/词条/刀/经济） | Task 5/6/10/12/13/14/15/17 |
| 6 A 视觉规格 | Task 7/11/16/18 |
| 7 主题切换架构 | Task 7/18 |
| 8 技术架构 | Task 1-21 |
| 9 AI 资产管线 | Task 18 |
| 10 音频 | Task 19 |
| 11 变现/增长/短视频 | Task 17/20/24 |
| 12 合规/隐私/审核 | Task 23 |
| 13 QA/测试 | Task 2-22 |
| 14 排期 | 本计划任务顺序 |
| 15 风险 | Task 21/22/23 + 设计第 15 节 |
| 16 决策日志 | 每个任务改核心数值时更新 |
| 17 防偏离 | 本计划 Global Constraints + Self-Review |

### 2. Step scan

- 每个任务都有精确文件、接口、测试/验收、提交命令。
- 没有 “TBD / handle edge cases / add appropriate validation” 这类空步骤。
- 视觉/音频/广告任务用“截图/录屏/真机记录”代替纯单测；有明确通过标准。
- 纯逻辑任务全部 TDD：写失败测试→跑失败→实现→跑通过→提交。

### 3. Type consistency

- `Vec2`/`LineData`/`LineEndResult` 在 Task 2 定义，Task 3/4/8/9 复用。
- `BladeConfig` 在 Task 5 定义，Task 9/15 复用；字段 `maxLength/damage/dashSpeed/lineWidth/inkMultiplier/magnetRange/magnetBend/shape` 一致。
- `EnemyConfig` 在 Task 5 定义，Task 10/12 复用。
- `BossBrain` 在 Task 13 定义；`hp/phase/coreExposed/update/hitCore/canHitCore` 一致。
- `ThemeConfig` 在 Task 7 定义；Task 18 `ThemeBinder` 复用；palette key 一致。
- `SaveData` 在 Task 6 定义，Task 17 `SaveService/SkinService`、Task 19 音频设置、Task 20 广告局数复用；`RunResult` 在 Task 17 定义。
- `UpgradeEffects` 在 Task 14 定义；Task 8 `LineSystem.setEffects` 只依赖 `maxInk/lineWidth/perfectRadius` 三字段，Task 14 的完整对象结构可直接传入。
- `AdService.showRewarded` 返回 `Promise<boolean>`；Task 14 刷新、Task 17 复活/翻倍都用同一签名。

### 4. Review Focus mapping

| Review Focus | 测试任务 |
| --- | --- |
| 高速突进穿透 | Task 3 `sweepCircle`；Task 9 dash 集成 |
| 触摸取消/UI 穿透 | Task 8 `LineModel.cancel`；Task 7/8 手测 |
| Boss 核心被装甲挡 | Task 13 `BossBrain.canHitCore` |
| 广告未看完/无填充 | Task 20 mock 测试 |
| 低端机裂屏/粒子 | Task 21 `qualityFor('low')`；Task 22 真机 |

### 5. Proportion

本计划约 5.4 万字符，设计文档约 6 万字符；计划只写“文件/接口/测试/验收”，不抄实现体；代码块只保留算法签名和关键断言，避免变成程序转录。

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md`.

Please review the plan. Which execution approach would you prefer?

- **Subagent-driven** — a fresh subagent implements each task and a fresh reviewer checks it before the next starts, then a whole-branch review. Most thorough; best defense against context compression; costs a fresh context per task and per review.
- **Native** — I implement every task in this session, then one fresh reviewer checks the whole branch. Cheapest and fastest; no independent review until the end; the plan carries the design.

For this plan I recommend **Subagent-driven**, because 25 tasks share the line/collision/damage interfaces, and a mistake in Task 2-9 would cascade into every later task; fresh per-task context + reviewer is the best match for your “防止上下文压缩导致偏离” requirement.

Does the plan capture what you want, and which approach should we use?


