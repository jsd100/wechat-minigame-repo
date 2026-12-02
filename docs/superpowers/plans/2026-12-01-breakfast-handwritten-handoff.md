# 《早点凑一单》便签贴袋与出餐反馈实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把粗糙的黄色几何袋和独立“齐”牌，改成符合早餐摊暖光材质的折口纸袋、微斜手写“出餐啦”便签，以及连贯的食物落袋反馈。

**Architecture:** 保持 Cocos Creator 3.8.8、TypeScript 和现有规则事件不变。用版本化工具制作本地透明便签图片，纸袋使用现有轻量网格／材质体系；新增无引擎的表现计算模块，供 Cocos 渲染与 Node 行为测试共同使用。

**Tech Stack:** Cocos Creator 3.8.8、TypeScript、Node 24 / node:test、ImageMagick、微信开发者工具 wechatide。

**Spec:** 本会话已确认的设计：A2 便签贴袋＋街角老早餐铺的自然手写“出餐啦”；纸袋为 A 的折边、侧褶、暖米纸色，便签为 C 的暖白小票与克制的墨绿标题。用户于 2026-12-01 批准完整方向，并选择直接在当前仓库实现，不自动提交。

## Global Constraints

- 不改关卡规则、订单需求、存档键、底部按钮和“齐单／续单”逻辑。
- 朱红“出餐啦”是唯一醒目的完成文案；移除独立“齐／热乎出摊”牌，不再叠加大印章。
- 手写只服务于“出餐啦”，自然、干净、略有笔锋；小屏可读，不使用夸张书法。
- 采用本地资源，不运行时下载字体，不依赖用户设备安装字体；许可随素材维护脚本保留。
- 精简动效直接呈现终态；重开、撤回、换关、切后台不能留下旧便签或 tween。
- 保护未跟踪的 `docs/research/`、`temp.md`；不自动提交，不上传、不发布。
- 保留已有资源、`.meta`、Creator UUID 与启动页配置；新增资源保留对应 `.meta`。
- 验收使用本次构建、微信截图和日志，不把草图或历史截图当作游戏效果。

## Review Focus

- A、B 两单完成顺序不同：食物必须进入对应纸袋，完成提示不能串单。
- 自动换单后暂存食物立即补给下一单：便签不能提前宣告整关完成。
- 动画途中撤回、重开、切后台或开启精简动效：回到真实状态，不留下第二份提示。
- 手机缩放：纸袋不遮食物、暂存碟、底部按钮；文字不能因缩小不可辨认。
- 素材许可与包体：字形只取必要内容，随资源保留许可；检查构建产物包含本地图片。
  每项分别在任务 1、2、4 的测试或实机验收中覆盖。

---

### Task 1: 纸袋与本地手写便签

**Files:**
- Create: `games/breakfast-stall/tools/bake-breakfast-note.py`
- Create: `games/breakfast-stall/tools/assets/long-cang/OFL.txt`
- Create: `games/breakfast-stall/tools/assets/long-cang/long-cang.ttf`
- Create: `games/breakfast-stall/assets/resources/breakfast-art/breakfast-note.png` 及 `.meta`
- Modify: `games/breakfast-stall/assets/breakfast/runtime/BreakfastMesh.ts`
- Modify: `games/breakfast-stall/assets/breakfast/runtime/StallArt.ts`
- Test: `games/breakfast-stall/tools/tests/breakfast-note.test.cjs`

**Interfaces:**
- Produces: `kraftBag(): primitives.IGeometry`（保持导出名），消除随机顶点明暗，保留折袋结构。
- Produces: `StallArt.note(parent: Node): Node`，挂接朝向相机的本地便签纹理；资源加载失败不阻断关卡。

- [ ] **Step 1: 先写素材生成器的失败测试**
  用固定、微型测试字形／路径调用生成器，断言命令参数使用本地字体、只绘制“出餐啦”、输出 RGBA PNG、缺失字体时非零退出且不留下貌似成功的产物。
- [ ] **Step 2: 运行测试，确认因生成器尚不存在而失败**
  Run: `node --test games/breakfast-stall/tools/tests/breakfast-note.test.cjs`
- [ ] **Step 3: 生成并接入素材**
  从已确认的 SIL OFL Long Cang 获取必要字形，保存许可，使用 ImageMagick 输出透明、微斜的暖白便签。实际运行生成器并查看 PNG；去掉 `kraftBag` 的随机明暗，构建明确侧褶与折边的轻量纸袋。
- [ ] **Step 4: 验证素材和现有网格测试**
  Run: `node --test games/breakfast-stall/tools/tests/breakfast-note.test.cjs && npm run test --workspace=breakfast-stall`
  Expected: 新生成器测试通过，原有规则／几何测试不回归。

### Task 2: 食物落袋与对应订单的封袋反馈

**Files:**
- Create: `games/breakfast-stall/assets/breakfast/runtime/packaging-presentation.ts` 及 `.meta`
- Modify: `games/breakfast-stall/assets/breakfast/runtime/StallBoard.ts`
- Modify: `games/breakfast-stall/tools/test-rules.cjs`
- Test: `games/breakfast-stall/tests/packaging-presentation.test.cjs`

**Interfaces:**
- Consumes: 既有 `GameEvent` 的 `toOrder`、`sealed` 顺序和订单 ID。
- Produces: 纯函数包装目标与表现状态，例如 `packageTarget(orderId: 'A' | 'B')` 和 `packagePhase(events, reducedMotion)`，不包含引擎 Node 或 tween。

- [ ] **Step 1: 写失败测试**
  断言 A／B 食物终点不同且对应台面纸袋，而不是上方订单；最后一件食物之后才封袋；自动续单不能把两张单一起宣告完成；精简动效直接到可见终态。
- [ ] **Step 2: 运行并确认失败原因**
  Run: `npm run test --workspace=breakfast-stall`
  Expected: 新模块不存在，测试失败。
- [ ] **Step 3: 最小实现并接入真实时间线**
  纸袋在首次装入时可见、仍有未装食物时不提前显示完成便签；食物向对应袋口缩小，袋口折动，便签随后落下并轻微回弹。终态与原状态一致，整关胜利不另出现大牌。
- [ ] **Step 4: 验证行为与全套测试**
  Run: `npm run test --workspace=breakfast-stall`
  Expected: 新测试通过，全部旧测试通过。

### Task 3: 完成状态、帮助示例与清理一致性

**Files:**
- Modify: `games/breakfast-stall/assets/breakfast/runtime/OrderHud.ts`
- Modify: `games/breakfast-stall/assets/breakfast/runtime/BreakfastGame.ts`（仅在纹理装载／生命周期确有需要时）
- Modify: `games/breakfast-stall/tests/packaging-presentation.test.cjs`

**Interfaces:**
- Consumes: Task 2 的表现阶段和 `StallBoard.cancelAnimations()`。
- Produces: 同一便签视觉语言，保留帮助试玩的封袋教学。

- [ ] **Step 1: 写清理与终态失败测试**
  对撤回、重开、切后台、精简动效切换断言表现回到真实状态；终态只有完成纸袋和便签，不显示旧“齐”提示。
- [ ] **Step 2: 运行并确认失败原因**
  Run: `npm run test --workspace=breakfast-stall`
- [ ] **Step 3: 实现一致清理与帮助示意**
  停止纸袋、折边、便签全部相关 tween，恢复终态变换；帮助试玩也改成手写“出餐啦”，不改规则与关闭逻辑。
- [ ] **Step 4: 完整静态验证**
  Run: `npm test && npm run typecheck && npm run check`
  Expected: 全部通过；若已有声明缺失或基线故障，先单独记录原因，不掩盖。

### Task 4: 本次微信构建与核心交互验收

**Files:**
- Modify: `games/breakfast-stall/README.md`（素材维护与实际验收入口）
- Create: `.tooling/local/` 下本轮截图、日志证据（忽略目录）

**Interfaces:**
- Consumes: 前三个任务的源码与本地素材。
- Produces: 本次 `build/wechatgame-breakfast-release/` 和可复核的截图／日志。

- [ ] **Step 1: 构建前资源检查**
  检查 PNG 尺寸、透明通道、字库许可和新增 `.meta`；构建后确认便签资源进入本地包，记录大小。
- [ ] **Step 2: 本次本地构建**
  Run: `npm run build:breakfast`
  Expected: 保留既有 AppID、竖屏、输出名和启动页，构建成功。
- [ ] **Step 3: 微信内实际验收**
  仅传 `games/breakfast-stall/build/wechatgame-breakfast-release/`。完成第 1 关，核对食物落袋、便签落位和按钮；用多订单关验证两袋与自动续单，再验证精简动效、撤回、重开和切后台恢复。
- [ ] **Step 4: 截图审查并更新游戏文档**
  保存本次完成态、交互中和精简动效截图及日志；确认文字、光影、落点和遮挡。记录素材生成命令与真实验收路径。
- [ ] **Step 5: 最终回归与差异审查**
  Run: `npm test && npm run check && git diff --check && git status --short`
  Expected: 通过，差异仅限批准范围及草图忽略项；不自动提交，报告未覆盖项。
