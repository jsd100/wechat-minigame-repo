# 《一刀两断》A 水墨金线视觉可还原性审计与 90% 技术方案

- 日期：2026-12-04
- 审计对象：`docs/superpowers/specs/2026-12-04-one-cut-ink-design.md`、`docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md`
- 参考资产：`docs/superpowers/specs/assets/one-cut/concepts/` 下 6 张 A 概念图
- 引擎：Cocos Creator 3.8.8（仓库 `.tooling/apps/CocosCreator.app` 已确认 3.8.8）
- 结论：**引擎没有硬阻塞；审计时计划不能保证 90%。本轮已补 90% 契约/材质与 rig 规格/Task 0 HARD GATE，但尚未实测，仍不能宣称保证；必须先做 3 天视觉技术预研，通过后再进入 25 任务全量开发。**

## 1. 结论摘要

### 1.1 能做到的部分

Cocos Creator 3.8.8 已具备实现 A 方案的核心能力：

- 2D Sprite 自定义材质，可写溶解、外发光、描边、纸纹叠加等 effect。
- `Graphics` 支持 `lineCap` / `lineJoin`，可画金色线芯和圆头折线。
- `MotionStreak` 支持自定义材质/贴图，可做干笔刷拖尾。
- `ParticleSystem2D` 支持 2D 粒子，适合墨爆、金粉、纸片。
- `Camera + RenderTexture` 支持半分辨率裂屏，再作为 Sprite 使用。
- Spine 3.8/4.2 可用；但也可以不用 Spine，用 Cocos 节点层级 + Tween/Animation 做 4-6 部件纸偶。
- 微信小游戏主包 4MB、分包/远程资源、iOS 高性能模式都有官方路径。

### 1.2 审计时不能保证 90% 的部分

> 下表是审计时（本轮修改前）的状态；本轮已按 9.3 修复文档，但“文档已补”不等于“实机已过”。

| 缺口 | 为什么会影响 90% | 审计时状态 |
| --- | --- | --- |
| 没有 2D 水墨材质任务 | 纯 Sprite + Graphics 只能得到“干净线条 + 贴图”，很难有纸纹、墨边、金边、溶解 | Task 18 只写“导入资产”，没有 `.effect` / `.mtl` / 材质库 |
| 没有角色分层动画管线 | 概念图是整身三姿势，不能直接拆 8 部件；AI 也生成不了稳定骨骼 | spec 写“8 Sprite/4-6 骨骼”，plan 没有 rig、AnimationClip、Pose 库任务 |
| 没有 VFX 生产管线 | VFX 板是黑底概念图，不是透明分层素材；不接 ParticleSystem2D 就只是贴图 | Task 11 只有 4 个基础 VFX，Task 18 说 8 个但没有粒子配置 |
| UI 板不是生产稿 | UI 板文字是“周”占位；没有字体、9-slice、印章、按钮状态 | Task 18 只说“UI 图集”，Task 17 只做面板逻辑 |
| 概念图本身违反色板 | 背景门楣/竹叶有金线；key art/hero sheet 有红色飞溅，容易被读成血 | spec 6.2 说“金不能出现在背景/敌人”，但锚图没有同步修正 |
| 没有 90% 的可测定义 | “3 秒能看懂”“30% 可读”是定性，不足以作为红线 | spec 6.12 是 checklist；Task 18 验收没有分数、没有一票否决 |
| 包体/性能未验证 | 1024 英雄、1024 Boss、4×3 背景、2048 UI 图集、8 VFX 很容易超过 4MB 主包 | Task 21 才做分包；Task 18 没有字节预算 |
| 模块裁剪未配置 | 现有工程默认 `particle-2d=false`、`animation=false`、`spine=false`；不打开会构建缺模块 | Task 1 没有 engine module 配置步骤 |

### 1.3 最终判断

- **按审计时 plan 直接做：不能保证 90%，大概率 70-85%。** 因为 Task 18 是“资产导入”，不是“视觉管线实现”。
- **按本报告的 Hybrid A 方案 + 3 天 spike：可以达到 90-93%。**
- **如果要求 95% 以上、接近 key art 的笔触密度：需要 Spine/专业动画 + 手绘清理，个人全职约 2-3 周，或外包。**
- **纯 Graphics 程序化：不建议作为 90% 主方案，预估 70-80%。**

## 2. “90%”到底指什么

### 2.1 不是逐像素复制

概念图是 788×1400 的静态插画，游戏是 750×1334 的动态画面；构图、敌人数量、UI 都会变。90% 应定义为 **对 spec 6.15 生产规格的视觉还原度**，不是对原始 AI 概念图的像素相似度；概念图仅作风格锚。

必须同时满足：

1. 剪影/造型能读出同一个角色/敌人。
2. 水墨纸感、墨块层次、金线/朱砂系统成立。
3. 构图留白、背景对比、核心可读性成立。
4. 动画/打击感达到“快、狠、清楚”。
5. UI/字体/印章不拖后腿。
6. 低端机仍能跑 45fps。

### 2.2 概念图色板实测

用最近色分类（容差 70）对 4 张概念图做像素统计，结果如下：

| 图 | 宣纸 | 墨黑+焦墨 | 金 | 朱砂 | 其他 |
| --- | ---: | ---: | ---: | ---: | ---: |
| key art | 42.6% | 33.2% | 1.2% | 0.2% | 22.9% |
| hero sheet | 77.2% | 16.9% | 0.1% | 0.1% | 5.6% |
| background | 78.2% | 4.8% | 0.1% | 0.0% | 17.0% |
| UI board | 55.4% | 19.2% | 2.9% | 2.1% | 20.4% |

对照 spec 6.2 的目标：

- 宣纸 50-55%
- 墨黑+焦墨 33-40%（spec 写 25-30% 墨黑 + 8-10% 焦墨）
- 金 3-5%
- 朱砂 1-2%

结论：

- **key art 本身也不完全符合 spec 的色板比例**：金只有 1.2%，低于 3-5%；宣纸 42.6%，低于 50-55%。
- **background 有 0.1% 金**：像素比例很小，但门楣/竹叶的金线在画面里可见，违反“背景不能有金”。
- **hero sheet/key art 有红色飞溅**：虽然只占 0.1-0.2%，但形态像血，违反“不血腥”。
- 因此：**概念图只能作为风格锚，不能作为逐像素验收目标；验收以本报告第 8 节的游戏内 rubric 为准。**

### 2.3 必须先修正的参考图问题

| 问题 | 位置 | 处理 |
| --- | --- | --- |
| 背景金线 | `ink-background.jpg` 门楣、竹叶、石阶 | 生产版去金，改成墨灰/纸白；金只留给玩家线/核心 |
| 红色飞溅像血 | `ink-key-art.jpg`、`ink-hero-sheet.jpg` 脚边 | 改成墨点/朱砂小点，去掉喷溅形状；朱砂只给核心/危险预警 |
| UI 文字占位 | `ink-ui-board.jpg` 的“周” | 只当布局参考；所有文字手动排版，不裁图 |
| 英雄整身不可拆 | `ink-hero-sheet.jpg` 是 3 个整身姿势 | 需重绘/描摹成 6-8 个部件，或改用“整身姿势切换”降级方案 |
| 敌人细节偏多 | `ink-enemies.jpg` 有尖刺/甲片细节 | 生产版压成 2-3 个墨块层次；30% 缩略图仍可读 |

## 3. Cocos 3.8.8 技术能力核对

| 能力 | 官方结论 | 对本项目的用法 | 风险 |
| --- | --- | --- | --- |
| 2D 自定义材质 | Sprite/UI 支持 1 个 CustomMaterial；可做溶解、外发光；自定义 uniform 会打断合批 | `ink-sprite.effect`：纸纹、墨边、金边、溶解；共享材质，少用 per-node uniform | 每个敌人一个材质实例会把 drawcall 拉高；需材质库/共享 |
| Graphics 线 | 支持 `lineCap`（BUTT/ROUND/SQUARE）、`lineJoin`（MITER/BEVEL/ROUND）、`lineWidth` | 画线预览、金线芯、必杀 8 线；圆头避免断线 | 线条太“干净”，没有干笔刷边缘；需 MotionStreak/贴图补 |
| MotionStreak | 支持自定义材质、FadeTime、MinSeg、Stroke、Texture、FastMode | 突进拖尾、金色干笔刷；比 Graphics 更像 key art | 只适合拖尾，不适合静态预览线 |
| ParticleSystem2D | 支持 plist + 图片、CustomMaterial、TotalParticles | 墨爆、金粉、纸片、朱砂碎；8 个 VFX prefab | 需要开启 `particle-2d` 模块；低端机要减半 |
| RenderTexture | Camera TargetTexture，可作为 SpriteFrame；支持 2D/UI | 半分辨率裂屏 540×960；完美/Boss 处决 | 微信 iOS 内存/性能需真机验证；低端回退裂纹贴图 |
| Spine | 3.8/4.2；支持挂点、合批、缓存模式 | 可选：英雄/Boss 骨骼；不是必须 | 需要 Spine 编辑器/动画师；AI 不能生成 rig |
| 节点动画 | Cocos Tween/Animation 可驱动节点位移/旋转/缩放 | 不用 Spine 的 6 部件纸偶；更符合 solo | 动作流畅度低于 Spine；靠关键姿势/拖尾/粒子补 |
| 微信包体 | 主包 4MB；可分包/远程资源 | 主包只放首屏；Boss/后 3 背景/音频/皮肤进分包 | 高分辨率素材必须压缩/分包，不能等 W5 |

### 3.1 模块裁剪必须先改

现有 `games/magnetic-island/settings/v2/packages/engine.json` 默认：

- `2d: true`
- `graphics: true`
- `ui: true`
- `tween: true`
- `particle-2d: false`
- `animation: false`
- `spine: false`

《一刀两断》如果使用 ParticleSystem2D，必须在 Task 1 打开 `particle-2d`；如果用 `AnimationClip`，打开 `animation`；如果用 Spine，打开 `spine-3.8`。否则会出现“编辑器能预览、构建缺模块”的问题。

### 3.2 合批与 drawcall

官方 2D 合批规则要求：同 Layer、同材质、同 BlendState/DepthStencilState、同顶点 buffer。自定义材质设置 uniform 后会实例化，实例化材质不能合批。

对本项目的直接约束：

- 不要给每个敌人创建独立材质；用共享 `ink-sprite.mtl` + `Sprite.color` 做明暗/染色。
- 溶解/金边如果必须 per-node 参数，限制在 Boss/英雄，普通敌人用预烘贴图。
- 目标：普通战斗 ≤60 drawcall，Boss ≤80；超过先查材质实例/图集。
- 8 敌人 × 2 部件 = 16 drawcall 可接受；不要 8 敌人 × 4 材质。

## 4. 差距逐条分析

### G1：没有水墨材质，画面会“平”

只有 Sprite + Graphics 时：

- 纸纹只能靠背景贴图，角色/敌人边缘没有墨渗。
- 金边只能靠描边图/缩放复制，形状复杂时粗细不均。
- 死亡只能缩放/淡出，没有“墨化/纸化”的溶解边缘。
- 完美切割没有纸裂/金余烬的层次。

**解决：** `ink-sprite.effect` + `gold-additive.effect` + `paper-crack.effect`，三个材质覆盖 90% 视觉。

### G2：没有角色动画管线，动作会“僵”

spec 写“8 Sprite/4-6 骨骼”，但：

- 概念图是整身三姿势，不能直接拆 8 部件。
- AI 生成部件会出现透视/比例/笔触不一致。
- Spine 需要骨骼绑定和动画制作，AI 不能替代。
- 没有 rig/AnimationClip/PoseLibrary 任务，Task 18 只导入资产。

**解决：** 二选一：

- **A（推荐）7-8 节点纸偶 rig**：root/hips/torso/head+hat/arm_front/arm_back/blade；每个动作 2-3 个关键姿势，Tween/Animation 过渡；不做 IK。
- **B（高配）Spine 3.8**：4-6 骨骼，6 个动作；需要 Spine 编辑器/动画师。

### G3：没有 VFX 管线，打击感会“轻”

VFX 板是黑底概念图，不能直接当透明素材。需要：

- 8 个 VFX prefab：`drawLine`、`dashGhost`、`inkBurst`、`paperTear`、`bulletReflect`、`ultimate`、`bossDeath`、`enemyDeath`。
- 每个 2-4 层：线/墨/金粉/纸裂。
- `ParticleSystem2D` + `MotionStreak` + `Graphics` + `RenderTexture` 组合。
- 低端机：粒子减半、裂屏贴图、必杀 4 线。

**解决：** Task 18 增加 VFX prefab/粒子配置/材质任务；Task 21 做降级。

### G4：UI 板不是生产稿

UI 板：

- 文字是“周”占位，不能直接用。
- 没有 9-slice 纸卡/按钮/印章的切图规则。
- 没有字体授权/字库/位图字体。
- 没有按钮按下/禁用/广告 loading 状态。

**解决：** UI 图集 + 9-slice + 位图字体 + 手动排版；UI 板只当布局/色彩参考。

### G5：参考图与 spec 自相矛盾

- 背景有金线，spec 说背景不能有金。
- key art/hero sheet 有红色喷溅，spec 说不血腥。
- UI 板有占位中文，spec 说不能 AI 中文。

**解决：** 以 spec 6.2/6.3/6.12 为准；参考图只取风格，不取违规元素；生产版重新清理/生成。

### G6：没有 90% 的可测定义

当前 Task 18 验收：

- 3 秒无声测试 5 人/4 人答对
- 30% 缩略图核心可读
- 无 AI 中文/日本元素/血腥

这些是必要条件，不是充分条件。没有分数、没有分项、没有一票否决，无法判断“90%”。

**解决：** 第 8 节 100 分 rubric；总分 ≥90，且每项 ≥80%；硬 gate 一票否决。

### G7：包体/性能没有前置验证

高风险资产：

- 英雄单部件 512/图集 2048、Boss 装甲 512/核心 256、4 组背景 1152×2048、UI 2048 图集、8 VFX 256-512 序列。
- 主包 4MB；如果首屏要放英雄/背景/UI/字体，很容易超。
- RenderTexture 375×667 在 iOS 微信高性能模式下的内存/帧率未测。

**解决：** Task 0 用 spike 资产称重；Task 1 配分包；Task 21/22 真机验证。

### G8：Task 18 太大、太晚

Task 18 在 W4，才做“资产集成”；如果到那时才发现材质/动画/包体不行，已经写完 17 个任务，返工成本高。

**解决：** 把视觉 spike 提前到 Task 0；Task 18 拆成 18A 材质/18B 角色/18C 背景/UI/VFX/18D 验收。

## 5. 三条技术路线

### 方案 A：Hybrid 纸偶 + 2D 水墨材质 + 粒子（推荐）

**组成：**

- 英雄：7-8 节点纸偶 rig；6 个动作；2-3 关键姿势；Tween/Animation。
- 敌人：body + core 两个节点；特殊敌人加盾/锚点/引线；Tween。
- Boss：6 片装甲 + 3 核心；节点旋转/开合；Tween。
- 材质：`ink-sprite.effect`（纸纹/墨边/金边/溶解）、`gold-additive.effect`（拖尾/金粉）、`paper-crack.effect`（裂屏）。
- VFX：8 个 ParticleSystem2D prefab + MotionStreak + Graphics。
- 背景：3 层 Sprite + 纸纹；不使用 3D/后处理。

**优点：**

- 不依赖 Spine 编辑器/动画师；节点动画可控。
- 与 Cocos 2D 合批/包体兼容最好。
- 视觉上限 90-93%；动作比纯贴图切换自然。
- 个人 + AI + 2-3 天清理可完成。

**缺点：**

- 动作流畅度不如 Spine；需要关键姿势设计。
- 需要写 2-3 个 effect；需要调材质。

**成本：**

- 代码/材质 3-5 天；资产清理 8-12 天；总计 2-3 周（与 6 周 MVP 并行）。
- 如果外包清理/动画，约 0.8-1.5 万元（按国内个人外包估算，需实际询价）。

### 方案 B：Spine 骨骼（高配）

**组成：**

- 英雄 4-6 骨骼，6 个动作；Boss 6 装甲/3 核心；敌人可不用 Spine。
- Spine 3.8 导出 JSON/atlas；Cocos `sp.Skeleton`。

**优点：**

- 动作最流畅；英雄/Boss 上限 93-96%。
- 可复用骨骼做皮肤/换色。

**缺点：**

- 需要 Spine 编辑器（付费）和动画师；AI 不能生成 rig。
- 资产/动画制作 2-3 周；调试成本高。
- 微端包体/合批需注意。

**适合：** 有外包预算、或用户愿意学 Spine。

### 方案 C：整身姿势切换（最低成本）

**组成：**

- 英雄 4-6 张整身姿势（idle/draw/dash/slash/hit/death），Tween 缩放/位移/旋转；不拆部件。
- 敌人 2-3 张姿势；Boss 6 装甲仍用节点。
- 材质/VFX 同 A。

**优点：**

- 最快；AI 生成 6 张姿势 + 清理即可；不需要 rig。
- 成本最低；适合先上线。

**缺点：**

- 动作“跳”，缺少关节细节；高速突进时可能可接受。
- 视觉上限 85-90%；是否过 90 取决于姿势设计和拖尾/粒子。
- 与 spec“4-6 骨骼”不完全一致；需要把 spec 改成“实现方式不限，验收看动作结果”。

### 方案 D：纯 Graphics 程序化（不推荐）

**组成：**

- 全部用 Graphics 画墨块/金线/敌人；不用贴图。

**优点：**

- 包体最小、风格最统一、换色容易。

**缺点：**

- 很难复刻 key art 的笔触/墨渗/纸张质感；预估 70-80%。
- 复杂敌人/Boss 的轮廓和层次难画；动画僵硬。
- 不适合作为 90% 主方案。

### 5.1 路线对比

| 维度 | A Hybrid | B Spine | C 姿势切换 | D 纯 Graphics |
| --- | ---: | ---: | ---: | ---: |
| 视觉上限 | 90-93% | 93-96% | 85-90% | 70-80% |
| 个人可执行 | 高 | 低 | 最高 | 高 |
| 需要美术清理 | 8-12 天 | 12-18 天 | 5-8 天 | 2-4 天 |
| 需要 Spine | 否 | 是 | 否 | 否 |
| 动作流畅 | 中高 | 高 | 中 | 低 |
| 包体/性能 | 好 | 中 | 好 | 最好 |
| 主要风险 | 材质/关键姿势 | 动画师/成本 | 动作跳 | 画面平 |
| 建议 | **首选** | 有预算再做 | 保底 | 不做主方案 |

## 6. 3 天视觉 spike（HARD GATE）

在写 25 任务产品代码前，先做 10 秒垂直切片。**不通过就不进入 Task 1 全量开发。**

### 6.1 范围

- 1 个英雄：idle + draw + dash + slash 四个状态；7-8 节点纸偶或 3 张整身姿势。
- 1 个敌人：墨鬼；body + core 两个节点；idle/chase/windup/lunge/death。
- 1 张背景：竹墨山门 3 层；去掉金线。
- 1 套 HUD：墨量/连击/必杀印章；真实中文排版。
- 3 个 VFX：画线、命中墨爆、完美裂纸。
- 1 个 10 秒循环：画线→突进→切死→完美→裂屏。

### 6.2 技术验证项

1. `ink-sprite.effect`：纸纹叠加、alpha 边缘墨化、单侧金边、溶解。
2. `gold-additive.effect`：MotionStreak 金线拖尾 + 金粉粒子；不用 Bloom。
3. `paper-crack.effect`：半分辨率 RenderTexture 裂屏；低端回退裂纹贴图。
4. 英雄 7-8 节点 rig：Tween/Animation 过渡；无 IK。
5. 敌人 body/core 独立节点；核心 30% 缩略图可读。
6. HUD 9-slice + 位图字体；无 AI 中文。
7. 微信开发者工具构建 + 真机预览；记录 fps/drawcall/包体。

### 6.3 通过标准

- 100 分 rubric ≥90；任一维度 ≥80%。
- 3 秒无声测试：5 人至少 4 人说“画线砍人/切东西”。
- 30% 缩略图：5 人至少 4 人能指出敌人核心。
- 金线是画面最亮；背景无金/无更亮高光。
- 色板：宣纸 45-60%、墨黑+焦墨 25-35%、金 2-6%、朱砂 0.5-2.5%。
- 中低端安卓 ≥45fps；drawcall ≤80；spike 资产主包 ≤4MB。
- 无 AI 中文/Logo/血/日本元素。

### 6.4 不通过时

- 如果材质/画面不达标：改方案 A 的 shader/资产，或降级方案 C。
- 如果动作不达标：上 Spine（方案 B）或增加关键姿势。
- 如果性能不达标：减粒子/背景层/裂屏，或把 Boss/背景分包。
- **不允许**在 spike 未通过时直接进入 Task 1，否则 90% 只是口号。

## 7. 资产生产管线

### 7.1 英雄

**A 方案（推荐）：**

1. 用 `ink-hero-sheet.jpg` 作为姿势/比例参考，不直接裁。
2. 重绘/描摹 7 个部件：hat、head、torso、robe_front、robe_back、arm_front、arm_back、blade（8 个也可）。
3. 每个部件单独透明 PNG，统一 Pivot；刀/手臂的 Pivot 在关节。
4. 6 个动作：Idle、Draw、Dash、Slash、Hit、Death；每个 2-3 个关键姿势。
5. 用 Cocos 节点层级 + Tween/Animation；不写 IK。
6. 金边用 shader 单侧 rim，不烘进贴图；皮肤只换色/拖尾。

**C 方案（保底）：**

- 生成 6 张整身姿势；透明底；统一比例；Tween 切换；靠拖尾/粒子补动作。
- 需要 6-8 张，不是 3 张；否则死亡/受击会缺。

### 7.2 敌人

- 每个敌人 body + core 两个节点；特殊敌人加 shield/anchor/fuse。
- 2-3 个墨块层次；不要细节纹理。
- 核心独立，朱砂半径 ≥18px；30% 缩略图可见。
- 6 个敌人各 2-3 张姿势；死亡用 shader 溶解 + 粒子，不用倒地。

### 7.3 Boss

- 6 片装甲 + 3 核心；装甲独立节点，Pivot 在铰链。
- 开甲/旋转/激光用 Tween；核心暴露时放大 20% + 脉冲。
- 死亡：慢动作→黑屏→白线→裂屏→墨雨；用 RenderTexture + 粒子。
- 装甲 512、核心 256，图集 2048；装甲可拆；核心独立。

### 7.4 背景

- 4 组 ×3 层；远/中 1152×2048，近景 512 平铺。
- 只保留 2-3 个墨块层次；留白 ≥40%。
- **去金、去红、去文字、去人脸/神像细节。**
- Boss 同背景压暗 20% + 金线；金线只作为 Boss 场地的“边界提示”，不能比玩家线亮。

### 7.5 UI

- 9-slice 纸卡/按钮/印章；2048 图集。
- 标题：自制字形/开源书法字体，导出 PNG；正文：思源宋体/系统宋体；数字位图字体。
- 所有中文手动排版；UI 板只当布局参考。
- 按钮 ≥88×88；广告/重开间距 ≥80；安全区。

### 7.6 VFX

- 8 个 prefab；每个 2-4 层；透明底。
- `ParticleSystem2D` 做墨爆/金粉/纸片；`MotionStreak` 做拖尾；`Graphics` 做线芯；`RenderTexture` 做裂屏。
- 低端：粒子减半、必杀 4 线、裂屏贴图。
- VFX 贴图 512×512；序列 4-8 帧；总纹理预算 ≤8MB。

### 7.7 资产验收

- 每张图有 manifest：prompt/model/seed/refs/license。
- 30% 缩略图；1 秒找核心；无白边/多余肢体/文字。
- 颜色落在色板 ±5%；背景无金；敌人无金边（除盾兵盾面 1 道，spec 允许）。
- UI 文字 100% 手动；无 AI 中文。

## 8. 90% 视觉验收 rubric（红线）

### 8.1 评分表

| 维度 | 权重 | 评分点 | 最低分 |
| --- | ---: | --- | ---: |
| A 造型/剪影还原 | 20 | 英雄/敌人/Boss 比例、轮廓、30% 缩略图识别 | 16 |
| B 水墨材质/纸感 | 15 | 纸纹、墨边、2-3 层墨块、无塑料/3D 感 | 12 |
| C 金线/朱砂系统 | 15 | 金线最亮、干笔刷、无 Bloom、核心朱砂、背景无金 | 12 |
| D 构图/背景层次 | 15 | 留白 ≥40%、3 层视差、背景对比 ≤60%、无文字/人脸 | 12 |
| E 动画/打击感 | 15 | 6 状态、2-3 关键姿势、hitstop/震屏/慢动作/墨化 | 12 |
| F UI/字体/印章 | 10 | 9-slice、手动中文、按钮尺寸、安全区 | 8 |
| G 性能/小屏可读 | 10 | 45fps、drawcall ≤80、30% 核心可读、包体 | 8 |
| **总分** | **100** |  | **≥90** |

### 8.2 一票否决

任一项不通过，即使总分 ≥90 也不得发布：

- 3 秒无声测试 <4/5 能说出“画线/砍人/切东西”。
- 30% 缩略图 <4/5 能找到核心。
- 背景有金线/比玩家线更亮的高光。
- 出现 AI 中文/Logo/水印/血/断肢/日本和服/鸟居/浮世绘/真实 IP。
- 中低端安卓 <45fps；drawcall >80；主包 >4MB。
- 资产 manifest 不完整；概念图直接进包。

### 8.3 评审方法

- 同一构建、同一局、同一分辨率 1080×1920 截图；不用 styleLab 代替实际关卡。
- 至少 3 名评审：用户（美术拍板）+ 2 名未看过的人；独立打分，取平均。
- 同时看 100% 和 30% 缩略图；金线亮度用截图取色/亮度排序验证。
- 分差 >10 分：重新评审；仍 >10：以用户分为准，但一票否决不变。
- 评分表、截图、设备、fps、包体存 `docs/superpowers/verification/2026-12-04-one-cut-visual/`。

### 8.4 自动检查（建议）

`tools/visual-check.cjs`（后续实现）：

- 读取战斗截图，统计纸/墨/金/红像素比例；超出范围报警。
- 计算金色像素最大亮度 vs 背景最大亮度；背景更亮则 fail。
- 检查 manifest 是否覆盖所有 prefab 引用。
- 检查包体大小/纹理尺寸。

自动检查不能替代人眼，但能防“颜色跑偏/背景金线/漏资产”。

## 9. 对 spec/plan 的具体修改建议

### 9.1 spec

1. 新增 **6.13 90% 视觉验收契约**：8.1 评分表 + 8.2 一票否决 + 8.3 评审方法。
2. 新增 **6.14 技术管线与资产可行性**：A/B/C 路线、spike gate、模块裁剪、材质/动画/VFX 要求。
3. 6.2 加一句：概念图中的背景金线/红色飞溅是生成误差，生产版必须清除；以 6.2 为准。
4. 6.4 把“8 Sprite/4-6 骨骼”改成“实现方式不限；推荐 7-8 节点纸偶或 Spine；验收看动作结果”。
5. 13.1 把 Jest/Vitest 改成 node:test（与仓库一致）。
6. 13.6 V0.1/V0.5 加“视觉 rubric ≥90，且无维度 <80%”作为发布阻塞项。
7. 9.3 资产清单加“VFX 透明分层/粒子 prefab”“UI 9-slice/位图字体”“英雄 rig/姿势库”。

### 9.2 plan

1. **Task 0：视觉技术预研（HARD GATE）**，放在 Task 1 前；不通过不进入全量开发。
2. Task 1 加 engine modules：`particle-2d`、`animation`、`spine`（按路线）、`2d/ui/graphics/tween`；`check-project.cjs` 断言。
3. Task 11 的 VFX 从 4 个基础扩到 8 个；加 `ParticleSystem2D`/`MotionStreak` 配置。
4. Task 18 拆成：
   - 18A：2D 材质库（`ink-sprite`/`gold-additive`/`paper-crack`）+ 合批测试。
   - 18B：英雄 7-8 节点 rig / 敌人部件 / Boss 装甲 + 6 动作。
   - 18C：4 背景 ×3 层、UI 9-slice/字体、8 VFX prefab。
   - 18D：90% rubric 验收 + 截图 + 评分表。
5. Task 22 真机测试加视觉 rubric 复测；Task 23 提审前加“视觉 gate 通过”材料。
6. Review Focus 加“90% rubric 未过 = P0 阻塞”。

### 9.3 本轮已同步状态（2026-12-04）

- spec 已加入 6.2 参考图纠偏、6.4 实现方式弹性、6.13 90% 契约、6.14 HARD GATE、13.1 `node:test`、13.6 视觉 gate、9.3 资产清单补充；5.5 的“8 Sprite/纯 Alpha、不用 Shader”已改为 7-8 节点 + `ink-sprite` 自定义材质。
- plan 已加入 Task 0（HARD GATE）、Task 1 engine modules、Task 18 的 18A/18B/18C/18D 拆分、Task 22/23 视觉复测与提审 gate；任务总数 25。
- 尚未执行：Task 0 spike、`games/one-cut/` 工程、任何实机截图或评分；因此“已完成 90%”不成立，当前只是把 gate 写进文档。

## 10. 建议的下一步

**不要立刻进入 Task 1 全量开发。** 先做 Task 0：

1. 用 Cocos 3.8.8 建最小 spike 工程/场景。
2. 写 `ink-sprite.effect` + `gold-additive.effect` + `paper-crack.effect`。
3. 做 1 英雄 + 1 墨鬼 + 1 背景 + HUD + 3 VFX。
4. 出 1080×1920 截图/10 秒录屏；真机测 fps/drawcall/包体。
5. 按 8.1 打分；≥90 才进入 Task 1。

如果 3 天 spike 不通过，按以下顺序降级：

1. 先改材质/资产（A 方案）。
2. 再改动作（C 方案整身姿势）。
3. 仍不达标，考虑 Spine（B 方案）或外包。
4. **不要**用“先做玩法、美术后补”推进；视觉是红线，后补会返工。

## 11. 来源

- Cocos Creator 3.8 2D Sprite 自定义材质/渐变：https://docs.cocos.com/creator/3.8/manual/zh/shader/write-effect-2d-sprite-gradient.html
- Cocos Creator 3.8 2D 渲染组件合批规则：https://docs.cocos.com/creator/3.8/manual/zh/ui-system/components/engine/ui-batch.html
- Cocos Creator 3.8 RenderTexture：https://docs.cocos.com/creator/3.8/manual/zh/asset/render-texture.html
- Cocos Creator 3.8 MotionStreak：https://docs.cocos.com/creator/3.8/manual/zh/editor/components/motion-streak.html
- Cocos Creator 3.8 ParticleSystem2D：https://docs.cocos.com/creator/3.8/manual/zh/particle-system/2d-particle/2d-particle.html
- Cocos Creator 3.8 Spine：https://docs.cocos.com/creator/3.8/manual/zh/asset/spine.html
- Cocos Creator 3.8 Graphics API（lineCap/lineJoin）：https://docs.cocos.com/creator/3.8/api/en/class/GraphicsComponent
- Cocos Creator 3.8 微信小游戏发布/4MB：https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html
- Cocos Creator 3.8 iOS 微信性能/内存：https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/wechat-ios-optimize.html
- 项目内既有 3D 视觉验收先例（100 分 rubric / 实际关卡截图）：`docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/report.md`
