# 磁力浮岛三关原型实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `games/magnetic-island/` 建成《磁力浮岛》三关可丢弃原型，验证「拆解是否影响零件、磁吸是否可控制、重建是否有真实取舍」三个问题。

**Architecture:** 纯逻辑（关卡数据、装配状态机、磁吸规则、离散结构判定）全部放在 `assets/magnetic/core/`，Node 测试直接编译验证，不依赖 Creator；运行时 `assets/magnetic/runtime/` 只做程序化低模渲染、受控相机、输入分层与演出，规则一律调用 core。三关用数据驱动，运行时按 LevelData 程序化生成场景。

**Tech Stack:** Cocos Creator 3.8.8 LTS + TypeScript；Node 24 + node:test（纯逻辑）；微信开发者工具（构建与模拟器，原型期测试号）。

**Spec:** [2026-12-01-magnetic-island-design.md](../specs/2026-12-01-magnetic-island-design.md)（规则边界、三关定义、验收与止损线以该文档为准）

## Global Constraints

- Cocos Creator 版本固定 3.8.8；TypeScript 纯逻辑以 `--strict` 编译。
- 原型一律不引入 Cocos 物理模块；全部运动用 Tween 或自写轻量位移。
- 原型期 AppID 用测试号 `touristappid`；正式 AppID `wxfe75abd39720dee6` 不进原型构建配置。
- 竖屏 `portrait`；主包 ≤4M；原型素材全部程序化生成，`resources/` 不放大文件。
- 结构判定用离散规则（连接点、跨度、配重比的确定性计算），禁止随机碰撞决定胜负。
- 每次错误操作可撤销；只有按下启动才做功能检验；检验失败回到编辑状态且已拆结构保留。
- 不复制《早点凑一单》的玩法、素材、启动页、云账号；工具链脚本（tools/*.cjs 模式）可适配，但身份检查必须换成 magnetic-island 自己的 UUID 与断言。
- 从仓库根 `npm test`、`npm run typecheck`、`npm run check` 必须覆盖新工程（`games/*` 已在 workspaces 内）。
- 原型美术为程序化低模 + 珐琅配色（黄铜/搪瓷青/奶油/珊瑚红 + 青色磁力线）；90% 还原硬约束不适用于原型，仅适用于量产前的视觉小样。

## Review Focus

1. **手势冲突**：单指拖动零件与旋转镜头同指竞争——期望：拖动命中零件时镜头锁定，空处拖动才旋转。由 Task 7 `InputRouter` 的分层规则测试覆盖。
2. **连接点被永久遮挡**：拆解顺序使某可拆连接在任何后续状态都被其他零件挡住——期望：关卡校验拒绝这种关卡。由 Task 2 `validateLevel` 的可及性检查覆盖。
3. **动画中输入**：拆解/吸附 Tween 播放中玩家继续点选——期望：输入被忽略或排队，状态机不出现半拆状态。由 Task 3 `assembly` 的 busy 守卫测试覆盖。
4. **关卡数据悬空引用**：连接端点、接口宿主、目标引用了不存在的零件——期望：校验返回全部错误而非首错即停。由 Task 2 测试覆盖。
5. **微信真机性能**：同屏零件 + 磁力线效果在中低端 iOS 掉帧/发热——期望：原型记录帧率与零件数基线。由 Task 9 真机验证步骤覆盖（无通过线，只记录基线）。

---

### Task 1: 工程骨架与工具链

**Files:**
- Create: `games/magnetic-island/package.json`、`tsconfig.json`、`build.wechatgame.json`
- Create: `games/magnetic-island/tools/scaffold-project.cjs`、`check-project.cjs`、`test-rules.cjs`、`typecheck.cjs`、`open-creator.cjs`、`build-wechatgame.cjs`
- Create: `games/magnetic-island/tests/types/cc.d.ts`、`games/magnetic-island/settings/v2/`（Creator 设置目录）
- Create: `games/magnetic-island/README.md`
- Modify: `package.json`（根，加 `build:magnetic`、`dev:cocos:magnetic` 别名）
- Modify: `README.md`、`docs/getting-started.md`、`docs/repository-layout.md`、`AGENTS.md`（按仓库契约登记新游戏）

**Interfaces:**
- Produces: `games/magnetic-island` npm workspace 名 `magnetic-island`；根命令 `npm run test --workspace=magnetic-island`、`npm run typecheck --workspace=magnetic-island`、`npm run check --workspace=magnetic-island`、`npm run build:magnetic`、`npm run dev:cocos:magnetic`；`MAGNETIC_TEST_DIR` 环境变量（编译产物目录，仿 BREAKFAST_TEST_DIR）。

- [ ] **Step 1: 写 scaffold 脚本与失败检查**

`scaffold-project.cjs` 生成：新 Creator UUID（`crypto.randomUUID()`，写入 package.json `uuid` 与工程设置）、`tsconfig.json`（extends `./temp/tsconfig.cocos.json`，与早餐同模式）、`build.wechatgame.json`（`platform: wechatgame`、`appid: touristappid`、`orientation: portrait`、`debug: true`）、空目录 `assets/magnetic/{core,runtime,levels}` 及 `.meta`、`settings/`、`tests/`。`check-project.cjs` 仿早餐 `tools/check-project.cjs` 但断言改为：工程 UUID 等于 package.json 的 uuid、Creator 版本 3.8.8、构建配置 appid 为 `touristappid`、源码与配置中不出现字符串 `breakfast`、`wx136b6cd4db8ee9c0`。

- [ ] **Step 2: 运行 scaffold 并验证 check 通过**

Run: `node games/magnetic-island/tools/scaffold-project.cjs && node games/magnetic-island/tools/check-project.cjs`
Expected: exit 0，输出工程 UUID 与 appid 检查结果。

- [ ] **Step 3: 适配 test-rules.cjs 与 typecheck.cjs**

复制早餐 `tools/test-rules.cjs`/`typecheck.cjs` 模式：sourceDir 改为 `assets/magnetic`，环境变量改 `MAGNETIC_TEST_DIR`，runtime 模块清单初始为空数组（后续任务逐个追加）。`tests/types/cc.d.ts` 初始只声明 `export {};`（core 纯逻辑不引用 cc 时不需要声明，引用什么补什么）。

- [ ] **Step 4: 根编排与文档登记**

根 `package.json` 加 `"build:magnetic": "npm run build:wechatgame --workspace=magnetic-island"` 与 `"dev:cocos:magnetic": "npm run dev:cocos --workspace=magnetic-island"`。在 `README.md`、`docs/getting-started.md`、`docs/repository-layout.md`、`AGENTS.md` 的多游戏目录段落登记 `games/magnetic-island/`（一句话：游戏 id、题材、原型状态）。新建 `games/magnetic-island/README.md` 说明工程所有权与稳定入口（仿早餐 README 的「工程与所有权」「稳定入口」两节）。

- [ ] **Step 5: GUI 导入与空场景（人工步骤）**

用 Cocos Creator 3.8.8 打开 `games/magnetic-island/` 完成首次导入；新建空场景保存为 `assets/main.scene`。验证：`npm run dev:cocos:magnetic` 能打开工程且无报错弹窗。

- [ ] **Step 6: 根级回归与提交**

Run: `npm test && npm run typecheck && npm run check`（仓库根）
Expected: 全部通过（早餐测试不得受影响）。
Commit: `git add games/magnetic-island package.json README.md docs/getting-started.md docs/repository-layout.md AGENTS.md && git commit -m "feat: scaffold magnetic-island creator project"`

### Task 2: 关卡数据模型与校验

**Files:**
- Create: `games/magnetic-island/assets/magnetic/core/level-types.ts`
- Create: `games/magnetic-island/assets/magnetic/core/level-schema.ts`
- Test: `games/magnetic-island/tests/level-schema.test.cjs`

**Interfaces:**
- Produces:
```typescript
export type Material = 'brass' | 'enamel';
export type PartStatus = 'attached' | 'detached' | 'carried' | 'installed';
export interface PartDef { id: string; kind: 'panel' | 'beam' | 'gear' | 'weight'; material: Material; mass: number; shielded: boolean }
export interface ConnectionDef { id: string; a: string; b: string; detachable: boolean }
export interface SocketDef { id: string; host: string; accepts: PartDef['kind'][]; distance: number }
export interface GoalDef { id: string; type: 'bridge' | 'counterweight' | 'power'; required: number; socketIds: string[]; sourceSocketId?: string; targetSocketId?: string }
export interface LevelData { id: string; title: string; minDetach: number; parts: PartDef[]; connections: ConnectionDef[]; sockets: SocketDef[]; goals: GoalDef[] }
export function validateLevel(level: LevelData): string[];
```
- Consumes: 无（首个 core 模块）。`validateLevel` 同时被 Task 6 关卡数据与 Task 7 运行时加载处使用。
- 规则：连接端点 `a`/`b`、接口 `host`、目标 `socketIds`/`sourceSocketId`/`targetSocketId` 必须引用存在的 id；`minDetach >= 1`；每个 `detachable` 连接存在一个拆解序列使其所在零件变为不遮挡状态（用 Task 3 的 `detachableConnections` 不动点迭代验证）；错误收集全部返回，不首错即停。

- [ ] **Step 1: 写失败测试**

```javascript
// tests/level-schema.test.cjs（node:test，从 MAGNETIC_TEST_DIR 加载编译产物）
// 用例1：connection.b 引用不存在的 'ghost' → errors 含 "connection c1: endpoint b 'ghost' not found"
// 用例2：socket.host 与 goal.socketIds 各引用一个不存在 id → 一次返回两条错误（验证不首错即停）
// 用例3：零件 p1 被 p2 永久遮挡（p2 不可拆且 shielded=false 的连接依赖 p1 先拆）→ errors 含遮挡描述
// 用例4：合法关卡 fixture → errors 为空数组
```

- [ ] **Step 2: 运行确认失败**

Run: `npm run test --workspace=magnetic-island`
Expected: FAIL，模块 `level-schema` 不存在。

- [ ] **Step 3: 实现 level-types.ts 与 level-schema.ts**

纯类型 + 校验函数；可及性检查用「反复计算当前可拆集合 → 拆 → 直到不动点」验证所有 detachable 连接最终都可达。校验不 import 任何 cc 模块。

- [ ] **Step 4: 运行确认通过**

Run: `npm run test --workspace=magnetic-island`
Expected: PASS 4/4。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "feat: magnetic-island level schema validation"`

### Task 3: 装配状态机与撤销

**Files:**
- Create: `games/magnetic-island/assets/magnetic/core/assembly.ts`
- Test: `games/magnetic-island/tests/assembly.test.cjs`

**Interfaces:**
- Consumes: Task 2 的 `LevelData`、`PartStatus`、`SocketDef`。
- Produces:
```typescript
export type Action =
  | { type: 'detach'; connectionId: string }
  | { type: 'attract'; partIds: string[] }
  | { type: 'repel'; partId: string }
  | { type: 'attach'; partId: string; socketId: string };
export interface AssemblyState { level: LevelData; status: Record<string, PartStatus>; detachedConnections: string[]; installed: Array<{ partId: string; socketId: string }>; repelled: string[]; busy: boolean; history: Action[] }
export function createAssembly(level: LevelData): AssemblyState;
export function detachableConnections(state: AssemblyState): string[];
export function detach(state: AssemblyState, connectionId: string): AssemblyState;
export function legalSocketsFor(state: AssemblyState, partId: string): SocketDef[];
export function attach(state: AssemblyState, partId: string, socketId: string): AssemblyState;
export function undo(state: AssemblyState): AssemblyState;
export function reset(state: AssemblyState): AssemblyState;
export function metrics(state: AssemblyState): { detachedCount: number; minDetach: number };
```
- 规则：所有函数纯数据不可变更新（返回新 state）；`detach` 拆连接后，仅剩该连接固定的零件变 `detached`；`attach` 要求零件为 `carried` 且接口 `accepts` 包含零件 kind 且接口未被占用；`busy=true` 时 detach/attach/attract/repel 抛错（Review Focus #3）；`undo` 回退最后一个 Action（含 repel/attract）；`reset` 回到 `createAssembly`。

- [ ] **Step 1: 写失败测试**

用例：① detach 合法连接后孤儿零件变 `detached`，`metrics.detachedCount` +1；② detach 不可拆/不存在连接抛错；③ `attach` 拒绝 kind 不匹配与已占用接口，接受合法装入且 status 变 `installed`；④ `legalSocketsFor` 对同一零件返回 ≥2 个接口（多合法连接点规则）；⑤ busy 守卫：busy 时四个动作全部抛错；⑥ undo 链 3 步逐层回退到初始；⑦ reset 复原。

- [ ] **Step 2: 运行确认失败**

Run: `npm run test --workspace=magnetic-island`
Expected: FAIL，`assembly` 模块不存在。

- [ ] **Step 3: 实现 assembly.ts**

不可变更新（结构化展开即可，不引第三方库）；孤儿判定：零件的所有未拆连接都被拆掉 → detached。

- [ ] **Step 4: 运行确认通过**

Run: `npm run test --workspace=magnetic-island`
Expected: PASS（含 Task 2 既有用例）。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "feat: assembly state machine with undo"`

### Task 4: 离散结构判定

**Files:**
- Create: `games/magnetic-island/assets/magnetic/core/structure.ts`
- Test: `games/magnetic-island/tests/structure.test.cjs`

**Interfaces:**
- Consumes: Task 2 `LevelData`/`GoalDef`，Task 3 `AssemblyState`。
- Produces:
```typescript
export interface SegmentResult { goalId: string; ok: boolean; reason?: string }
export const MATERIAL_VALUE: Record<Material, number>; // { brass: 2, enamel: 1 }
export function evaluateStructure(state: AssemblyState): SegmentResult[];
```
- 规则（写进测试的精确数值）：
  - `bridge`：goal.socketIds 上已安装零件的 `MATERIAL_VALUE` 之和 ≥ `required` → ok，否则 reason `capacity X < required Y`。
  - `counterweight`：Σ(零件.mass × socket.distance) ≥ `required` → ok，否则 reason `torque X < required Y`。
  - `power`：从 `sourceSocketId` 到 `targetSocketId` 沿「接口被安装零件占用」的连通路径存在 → ok，否则 reason `no conduction path`。
- 三个规则互不影响，逐段返回结果（驱动启动时的逐段点亮与失败指示）。

- [ ] **Step 1: 写失败测试**

用例（fixture 手工构造 AssemblyState）：① 桥：brass beam(2)+brass beam(2) 对 required 4 → ok；少一块板 → reason `capacity 3 < required 4`。② 配重：mass 2 × distance 3 = 6 ≥ 6 → ok；同零件放 distance 1 → `torque 2 < required 6`。③ 供电：source→relay→target 全装好 → ok；relay 空 → `no conduction path`。④ 三段混合：两过一不过 → 返回 3 条结果且顺序与 goals 一致。

- [ ] **Step 2: 运行确认失败**

Run: `npm run test --workspace=magnetic-island`
Expected: FAIL，`structure` 模块不存在。

- [ ] **Step 3: 实现 structure.ts**

- [ ] **Step 4: 运行确认通过**

Run: `npm run test --workspace=magnetic-island`
Expected: PASS。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "feat: discrete structure evaluation rules"`

### Task 5: 磁吸规则

**Files:**
- Create: `games/magnetic-island/assets/magnetic/core/magnet.ts`
- Test: `games/magnetic-island/tests/magnet.test.cjs`

**Interfaces:**
- Consumes: Task 2/3 的类型与状态。
- Produces:
```typescript
export function exposedParts(state: AssemblyState): string[];
export function attractableParts(state: AssemblyState): string[];
export function attract(state: AssemblyState, partIds: string[]): AssemblyState;
export function repel(state: AssemblyState, partId: string): AssemblyState;
```
- 规则：`exposedParts` = status `detached` 且 `shielded=false` 的零件（shielded 零件须先拆走遮挡它的零件——遮挡关系由连接结构推导：仍与不可拆外壳相连的零件视为被遮挡）；`attractableParts` = exposed 且不在 `repelled` 中；`attract` 把给定零件集合（必须全部 attractable，否则抛错）变为 `carried`；`repel` 把一个 attractable 或 carried 零件标记进 `repelled`（carried 中的被排斥后回到 `detached`），repelled 零件在 reset 前不可再吸引。

- [ ] **Step 1: 写失败测试**

用例：① 外壳未拆时内部齿轮不在 exposedParts；拆壳后出现。② attract 非 attractable 零件抛错。③ repel 后再 attract 该零件抛错。④ 吸引含杂质的两个零件 → 都变 carried（集群）；repel 其中一个 → 它回 detached 且进 repelled，另一个保持 carried。⑤ busy 守卫沿用 Task 3。

- [ ] **Step 2: 运行确认失败**

Run: `npm run test --workspace=magnetic-island`
Expected: FAIL，`magnet` 模块不存在。

- [ ] **Step 3: 实现 magnet.ts**

- [ ] **Step 4: 运行确认通过**

Run: `npm run test --workspace=magnetic-island`
Expected: PASS。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "feat: magnet attract/repel rules"`

### Task 6: 三关关卡数据与可解性

**Files:**
- Create: `games/magnetic-island/assets/magnetic/levels/level1.ts`、`level2.ts`、`level3.ts`、`index.ts`
- Test: `games/magnetic-island/tests/levels.test.cjs`
- Modify: `games/magnetic-island/tools/test-rules.cjs`（runtime 模块清单不变，levels 属 core 目录树则直接纳入编译）

**Interfaces:**
- Consumes: Task 2-5 全部 core 接口。
- Produces: `export const level1: LevelData; export const level2: LevelData; export const level3: LevelData; export const LEVELS: LevelData[]`（`levels/index.ts`）。运行时只 import `LEVELS`。

- [ ] **Step 1: 写失败测试（三关的可观察通过条件即设计稿第六节）**

精确断言：
- 三关 `validateLevel` 均返回空。
- **Level 1（风机拆桥板）**：goal `bridge required=4`。解法 A：拆 2 处外壳连接取 2 根 brass 梁装入 → `evaluateStructure` 全 ok，`metrics.detachedCount = 2`；解法 B：用 1 梁 + 2 搪瓷板（2+1+1=4）→ 同样全 ok。两条序列互不相同。
- **Level 2（磁吸顺序）**：goal `power`（source→relay→target，relay 装 gear）。零件：gear（shielded=true，被不可拆盖板遮挡前不可见——盖板连接可拆）+ 杂质 J1/J2（shielded=false）。乱序：拆盖 → attract([J1,J2,gear]) → attach(gear) 抛错（集群中 gear 不可单独装——attach 要求集合中唯一指定件，实现为集群内零件可单独 attach 但杂质仍在 carried 占用吸引容量）→ 需 repel J1、repel J2 后才能装好，总步数 8；正序：拆盖 → repel J1 → repel J2 → attract([gear]) → attach → 全 ok，总步数 5。两条路径都必须可达全 ok（无死局），仅步数不同。
- **Level 3（长桥 vs 配重）**：双 goal：方案一 `bridge required=6`（2 brass 梁 + 2 搪瓷板 = 6）；方案二 `counterweight required=6`（W1 mass 2 放 distance 3 → 6 ≥ 6）。关卡 goals 数组按玩家选择只激活其一——用 `evaluateStructure` 对两个独立 fixture 各验证一次：桥方案全 ok 且配重方案全 ok；W1 放 distance 1（torque 2 < 6）失败的反例也断言。
- 每关 `minDetach` 与设计值一致（L1=2，L2=1 只拆盖，L3=2 拆配重支架两处）。

- [ ] **Step 2: 运行确认失败**

Run: `npm run test --workspace=magnetic-island`
Expected: FAIL，`levels` 模块不存在。

- [ ] **Step 3: 实现三关数据**

只写数据与导出，不写新规则；若测试暴露规则缺口，回到对应 core 任务修规则（并补该任务的测试）。

- [ ] **Step 4: 运行确认通过**

Run: `npm run test --workspace=magnetic-island`
Expected: 全部 PASS。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "feat: three prototype levels with solvability tests"`

### Task 7: 运行时程序化场景、相机与输入分层

**Files:**
- Create: `games/magnetic-island/assets/magnetic/runtime/GameBootstrap.ts`、`CameraRig.ts`、`InputRouter.ts`、`PartView.ts`、`ConnectionView.ts`、`palette.ts`
- Modify: `games/magnetic-island/tools/test-rules.cjs`（runtime 清单追加本批模块名）
- Modify: `games/magnetic-island/tests/types/cc.d.ts`（按实际引用补最小声明）

**Interfaces:**
- Consumes: `LEVELS`（Task 6）、`AssemblyState` 与 core 动作函数（Task 3/5）。
- Produces:
```typescript
export class GameBootstrap extends Component { levelIndex: number; /* 加载 LEVELS[i]，程序化生成场景 */ }
export class CameraRig extends Component { snapRotate(direction: 1 | -1): void; lock(): void; unlock(): void }
export class InputRouter extends Component { /* 输出三个回调：onTapConnection(id)、onDragPart(id, worldDelta)、onRotate(direction) */ }
export class PartView extends Component { setStatus(status: PartStatus): void; playDetach(onDone: () => void): void }
```
- 视觉：程序化低模——梁/板用 `utils.primitives` 盒体，齿轮用圆环+辐条组合，配重用圆柱；材质来自 `palette.ts`（brass `#b08d57` 金属度 0.9、enamel 青 `#17a398`/奶油 `#f3ead3`/珊瑚红 `#e4572e`、磁力青 `#19e3ff` 发光）；主光源一盏平行光 + 环境光，不开后处理。`resources/` 不使用。
- 相机：固定俯仰约 35°、距离按场景包围盒自适应；水平旋转 8 档（45° 步进）Tween 吸附；`lock()` 期间忽略旋转手势。
- 输入分层（Review Focus #1）：触摸起点命中零件碰撞体 → 本指后续为拖动零件并 `CameraRig.lock()`；命中连接点标记 → 点选拆解；都未命中 → 拖动旋转相机。优先级：零件 > 连接点 > 旋转。

- [ ] **Step 1: 输入分层的可测部分下沉 core**

新增 `core/input-policy.ts` 纯函数：`export function resolveGesture(hit: 'part' | 'connection' | 'none'): 'drag-part' | 'tap-connection' | 'rotate'`（三行映射，但要固定为可测契约）。先写失败测试 `tests/input-policy.test.cjs`（三条断言），运行确认失败，实现后确认通过。

- [ ] **Step 2: 实现 runtime 组件并通过类型检查**

Run: `npm run typecheck --workspace=magnetic-island`
Expected: PASS（需先 `npm run dev:cocos:magnetic` 完成导入生成 cc 声明）。

- [ ] **Step 3: 模拟器冒烟（人工步骤）**

构建并在微信模拟器打开：场景显示第 1 关程序化模型；双指/拖动空处旋转 8 档吸附；无 console 报错。

- [ ] **Step 4: Commit**

`git add games/magnetic-island && git commit -m "feat: runtime scene bootstrap, camera rig and input router"`

### Task 8: 交互闭环与启动点亮演出

**Files:**
- Create: `games/magnetic-island/assets/magnetic/runtime/LevelController.ts`、`MagnetController.ts`、`InstallPreview.ts`、`HudController.ts`、`ActivationSequence.ts`
- Modify: `games/magnetic-island/tools/test-rules.cjs`（清单追加）

**Interfaces:**
- Consumes: Task 7 的 InputRouter 回调、PartView；core 全部动作函数与 `evaluateStructure`、`metrics`。
- Produces:
```typescript
export class LevelController extends Component { /* 唯一持有 AssemblyState；所有手势回调在这里翻译成 core Action；动画期间 state.busy=true */ }
export class MagnetController extends Component { showAttractables(ids: string[]): void; showRepelled(ids: string[]): void }
export class InstallPreview extends Component { showSockets(sockets: SocketDef[]): void; clear(): void }
export class HudController extends Component { /* 撤销/重开/启动按钮；显示 metrics 的 detachedCount 与结算星级 */ }
export class ActivationSequence extends Component { play(results: SegmentResult[]): void }
```
- 闭环映射：点连接点→`detach`（PartView.playDetach 期间 busy）；拖动零件→`attract`/`attach`（拖到合法接口附近 2 单位内显示 InstallPreview，松手 attach）；磁极按钮切换吸引/排斥模式（排斥模式点零件→`repel`）；HUD 按钮→`undo`/`reset`/`evaluateStructure`。
- 启动演出（A 珐琅 + D 点亮）：按下启动 → 环境光 0.5s 内压暗 → 按 SegmentResult 顺序逐段：ok 段磁力青发光 ramp + 对应机构 Tween 运转（风叶旋转/闸门上抬）；fail 段红色脉冲一次并停留在编辑状态。全部 ok → 结算面板显示 detachedCount vs minDetach 与「替代构筑」标记。
- 失败回退（设计稿规则）：检验失败不清空已拆结构，仅返回编辑状态。

- [ ] **Step 1: LevelController 的动作翻译下沉 core 测试**

新增纯函数 `core/controller-map.ts`：`export function gestureToAction(...)` 把（手势类型, 目标id, 当前state）映射为 Action 或 null（非法手势），测试覆盖：拖 carried 零件到占用接口 → null；启动前有 carried 零件 → 允许检验（carried 不算装入）；排斥模式点非 attractable → null。TDD 三步（失败→实现→通过）。

- [ ] **Step 2: 实现 runtime 组件与演出**

Run: `npm run typecheck --workspace=magnetic-island`
Expected: PASS。

- [ ] **Step 3: 模拟器交互验证（人工步骤）**

三关逐一验证设计稿通过条件：L1 两种拆法都能过桥；L2 乱序可恢复、正序步数更少；L3 双方案各自成立。启动演出逐段点亮、失败段有明确指示；撤销/重开全程可用；无 console 报错。

- [ ] **Step 4: Commit**

`git add games/magnetic-island && git commit -m "feat: gameplay loop with activation sequence"`

### Task 9: 微信构建、真机验证与试玩测试包

**Files:**
- Modify: `games/magnetic-island/tools/build-wechatgame.cjs`（接通 Creator CLI 构建）
- Create: `games/magnetic-island/docs/playtest-guide.md`（8–12 人试玩脚本、问卷与记录表）
- Modify: `games/magnetic-island/README.md`（验收记录段落）

**Interfaces:**
- Consumes: Task 1 构建配置；Task 8 完成的游戏。

- [ ] **Step 1: 本地构建**

Run: `npm run build:magnetic`（仓库根）
Expected: `games/magnetic-island/build/wechatgame/` 产物生成，主包 ≤4M（程序化素材应远低于此），构建日志无错误。

- [ ] **Step 2: 模拟器运行**

用 `wechatide-skill` 打开产物目录（只传产物目录，不传仓库根）：三关完整跑通一遍，记录 console 无报错。

- [ ] **Step 3: 真机验证（人工步骤）**

预览二维码真机运行，验证启动、触控（拆解/磁吸/装入/撤销/启动）、帧率与切后台恢复；记录同屏零件数与帧率基线（Review Focus #5，只记录不设通过线）；截图与日志写入 README 验收记录。

- [ ] **Step 4: 试玩测试包**

`docs/playtest-guide.md` 包含：三个验证问题对应的观察表（玩家能否说出拆取与结果的关系、磁吸是否可控、双方案取舍）、8–12 人招募话术、试玩脚本（先自由玩 10 分钟再按关卡清单操作）、记录表模板（首次卡住位置、主动重试次数、能否复述因果）。交付给用户组织测试。

- [ ] **Step 5: Commit**

`git add games/magnetic-island && git commit -m "test: wechat build, device verification and playtest kit"`

---

## Self-Review 记录

- **Spec coverage**：设计稿 §3 核心循环 → Task 7/8；§4 操作规则（含撤销/启动检验/失败回退）→ Task 3/8；§6 三关原型与通过条件 → Task 6；§8 技术风险（无物理模块、测试号、包体）→ Task 1/9；§10 验收 1/2 → Task 9。§5 视觉的 90% 约束按 Global Constraints 明确不适用于原型，视觉小样不在本计划范围（原型通过、用户确认后另行计划）。§7 短视频不依赖原型，不在范围。
- **Type consistency**：core 接口在 Task 2-5 定义，Task 6-8 只消费不重复定义；`PartStatus`/`Material` 等类型唯一来源为 `level-types.ts`。
- **Review Focus**：5 条均已落到对应任务的测试或验证步骤（#1→Task7 Step1，#2→Task2，#3→Task3 busy 守卫，#4→Task2，#5→Task9 Step3）。
