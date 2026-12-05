# 《一刀两断》Task 0 复评：8 节点纸偶 rig + RenderTexture 纸裂

- 日期：2026-12-05
- 分支：`one-cut-task0`
- 工程：`games/one-cut/`（Cocos Creator 3.8.8）
- 场景：`games/one-cut/assets/scenes/VisualSpike.scene`，UUID `813674ae-f2ab-4817-acc3-6feb3886765c`
- 对照规格：`docs/superpowers/specs/2026-12-04-one-cut-ink-design.md` 6.13 / 6.14 / 6.15
- 对照计划：`docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md` Task 0
- 报告性质：**执行者自评，不是 3 人独立评分，不是 gate 通过证明**

> **2026-12-05 用户复评裁决（优先于本报告正文）：** 用户指出“滑动无提示/人物四肢粘在一起/击杀不震撼”三项成立。按 spec 6.13 重新打分，本报告 87 分撤回，实际约 **80-82/100**（A 16/20、E 9.5/15）。原因：当前是自动循环，无真实触摸；8 部件语义错误（披风当左臂、一只手臂两只手、两条裤腿叠黑柱）；击杀无 hitstop/慢动作/推镜，`shards` 为空，敌人半片固定横移。Task 0 继续 HOLD，进入 **Task 0R**；本报告只保留为历史证据，不再作为放行依据。详见 `spike-0R-report.md` 与 plan Task 0R。

---

## 0. 结论（先看这一段）

**Task 0 仍然 HOLD，不进入 Task 1。**

- 最新自评：**87 / 100**（比旧版 82 提升 5 分）。
- 已经补齐并跑通：
  1. **8 节点纸偶 rig**：`Hat / Head / Torso / ArmL / ArmR / Sword / LegL / LegR`，运行时 `count=8`；
  2. **RenderTexture 纸裂**：375×667 半分辨率、左右各 8px 偏移、真实快照捕获成功，`captured=true`；
  3. **Web 1080×1920 10 秒循环**：完整跑通，无控制台报错；
  4. **微信 release 包**：`3,855,868 bytes`（约 3.677 MiB），低于 4 MiB；
  5. **AppID**：`build/wechatgame/project.config.json` 已写入 `wxfe75abd39720dee6`，`game.json` 为 portrait。
- 仍然未闭合：
  1. 总分未到 **90**；
  2. **真机 fps / 内存 / drawcall** 未测；
  3. **3 秒无声测试、3 人独立评分**未执行；
  4. 背景门楼高光已用 238/234/226 的中间调压暗；Web 截图像素量化 gate max 222.97 vs gold peak 223.02，已不再高于金线，但仅限 Web 截图，真机需复测；
  5. 纸偶仍有袖口/肩部接缝、腿部合并偏宽、纸裂快照在测试起点包含印章等视觉瑕疵；
  6. 微信开发者工具模拟器已跑通；真机预览二维码已生成，仍需用户扫码做真机确认。

**因此：不能写“达到 90%”，不能启动 Task 1。本报告只作为 HOLD 证据。**

---

## 1. 本轮实际改动

### 1.1 8 节点纸偶 rig

`SpikeController.ts` 新增 `buildHeroRig()`，节点层级：

```text
HeroRig
└─ Hip
   ├─ LegL
   ├─ LegR
   └─ Torso
      ├─ Head
      │  └─ Hat
      ├─ ArmL
      └─ ArmR
         └─ Sword
```

运行时 `getRigStats()` 返回：

```json
{
  "count": 8,
  "nodes": ["Hat","Head","Torso","ArmL","ArmR","Sword","LegL","LegR"]
}
```

关键参数：

- `rigRoot.scale = 0.42`；
- `Hip` 在 rig 内 `y=425`；
- 腿、双臂、刀 `anchorY=1`，从关节点向下伸展；
- 躯干、头、斗笠 `anchorY=0`，从下向上堆叠；
- 刀挂在 `ArmR` 下 `y=-314*0.84`，`Sword` 角度 22°，`ArmR` 在斩击帧从 52° 到 68°，刀锋向右；
- 旧 `hero_idle` / `hero_slash` 已移出 `assets/resources`，只保留 `hero_dash` 作为残影贴图；`heroIdle/heroSlash` 节点已删除，避免主包重复占重。

### 1.2 RenderTexture 纸裂

`paper-crack.effect` 从“烘焙裂屏贴图”改为：

- 采样半分辨率 `RenderTexture`（375×667）；
- 采样独立 `crackMask`（`vfx/paper_crack`），只负责裂缝/纸纤维；
- 左右各偏移 8px（按 375 宽度换算 UV）；
- 输出暗墨裂缝、纸白纤维边、纸纹颗粒。

`setupPaperCrackRT()` 创建：

- `RenderTexture` 375×667；
- `SnapshotCamera`，`projection=ORTHO`，`priority=100`，`targetTexture=rt`，默认关闭；
- 全屏 `PaperCrackRT` 节点，使用 `paper-crack` 材质，初始隐藏；
- 捕获时隐藏 HUD、线、弧、印章、墨爆、残影等，启用相机，`scheduleOnce(0.06)` 后关闭并生成 `SpriteFrame`。

已修的关键问题：

1. **RT 全黑**：SnapshotCamera 最初只渲染 `UI_2D`，场景节点实际是 `DEFAULT`；改为 `Layers.Enum.DEFAULT | Layers.Enum.UI_2D` 后正常。
2. **快照上下翻转**：RenderTexture 采样是 bottom-up；shader 改为 `vec2(uv0.x, 1.0 - uv0.y)` 后方向正确。
3. **快照缩放不一致**：SnapshotCamera 原来固定 `orthoHeight=667`，主相机是 636.458；改为读取 `Canvas.cameraComponent.orthoHeight` 后对齐。
4. **测试起点重复印章**：从 `t=4.2` 直接起播时，捕获发生在印章已经激活的帧，快照会带印章；正常从 0 播放时捕获在 3.7s（印章未出现）。这是测试入口问题，正式时间线不是必现，但仍需在 Task 1 加“捕获期间冻结隐藏状态”的保护。

### 1.3 资产瘦身

- 纸偶图集拆件后，旧 `torso.png`、`leg_l.png`、`leg_r.png`、`hero_idle.png`、`hero_slash.png` 已移到
  `docs/superpowers/specs/assets/one-cut/spike-src/archive/`，不再进 `assets/resources`。
- `paper_tex.png` 从 512×512 降到 256×256。
- 所有进包 PNG 保持 RGBA，未使用调色板量化（调色板 PNG 在 Cocos/微信下会把透明区读成黑色，本轮已实测出现大面积黑椭圆，已回退）。
- 微信 release 总包：**3,855,868 bytes = 3.677 MiB**，低于 4 MiB。
- 资源 PNG 合计约 2.17 MB；最大单件 `torso_core.png` 约 236KB。

---

## 2. 当前视觉证据

证据目录：`docs/superpowers/verification/2026-12-04-one-cut-visual/spike-rig/`

| 文件 | 内容 | 状态 |
|---|---|---|
| `shot-idle.png` | 1080×1920 idle，8 部件可辨 | 可用 |
| `shot-dash.png` | 1080×1920 突进 + 3 残影 | 可用 |
| `shot-slash.png` | 1080×1920 斩击，刀锋向右，金线穿核心 | 可用 |
| `shot-crack.png` | 1080×1920 RT 纸裂 + 完美印章 + 敌人分裂 | 可用 |
| `shot-loop.png` | 10 秒循环结束回到 idle | 可用 |
| `contact-sheet.png` | 四帧 2×2 对照板 | 可用 |

### 2.1 成立的部分

- **整体风格**：宣纸底、黑墨剪影、单侧暗金边、朱砂印章、竖排宋体标题，A 水墨金线方向稳定。
- **构图**：左刀客、右墨鬼、中央山门；1080×1920 下主体位置稳定，30% 缩略图仍可读。
- **斩击帧**：刀锋向右，金色干笔线从手部穿到核心，墨爆 + 左右分离 + 红核形成明确“一刀两断”读法。
- **纸裂**：真实 RT 快照 + 垂直错位 + 黑色裂缝 + 纸纤维边，已经不是一张静态裂纹贴图；`getRigStats().crack` 返回 `mode=render-texture, 375×667, captured=true`。
- **性能（Web）**：1080×1920、freeze 固定帧下 `drawCalls=18–24`、`tris=36–76`、`fps=60`（Chrome 非真机）；比旧版 13–15 drawcalls 高，但仍低于 80 的否决线。
- **包体**：微信 release 3.677 MiB，低于 4 MiB；AppID 已写入。

### 2.2 明显不足

- **纸偶肩袖接缝**：`ArmL` 是镜像的弯臂，`ArmR` 持刀；静止帧两臂在胸前交叠，近看像“抱臂”，不是自然垂臂。
- **腿部偏宽**：左右腿来自同一套裤子的左右半切，静止帧合并成较宽的裤裙；能读成两条腿，但轮廓不够利落。
- **躯干裁剪**：`torso_core` 是从原图中央裁出的 263×543，保留了腰带与下摆，但肩部边缘是直切；远看成立，近看有纸片切边。
- **纸裂快照**：`t=4.2` 测试入口会把“完美”印章烘进快照；正常 0 起播不会。正式版需要在捕获期间锁定隐藏状态，或把捕获提前到 3.7s 前。
- **背景高光**：门楼已压暗；Web 截图量化 gate max 222.97 vs gold peak 223.02，不再高于金线；真机需复测。
- **真机未测**：已有微信模拟器 56fps/21 drawcalls 数据，但仍不能代表中低端安卓。

---

## 3. 6.13 自评（100 分制）

| 维度 | 权重 | 自评 | 百分比 | 说明 |
|---|---:|---:|---:|---|
| 造型 / 剪影 | 20 | 18 | 90% | 8 节点纸偶成立，部件可辨；肩袖/腿部仍有接缝 |
| 水墨材质 / 纸感 | 15 | 13 | 87% | 宣纸、墨爆、RT 纸裂成立；纸偶切边偏硬 |
| 金线 / 朱砂 | 15 | 13.5 | 90% | 画线、斩击、印章成立；核心仍偏平 |
| 构图 / 背景层次 | 15 | 12.5 | 83% | 三层背景与门楼成立；门楼高光偏亮，中景偏空 |
| 动画 / 打击感 | 15 | 13.5 | 90% | 残影、斩击、墨爆、分裂、纸裂节奏完整；缺少肩肘腕次级动作 |
| UI / 字体 / 印章 | 10 | 8.5 | 85% | 标题/印章/连击卡成立；墨条语义仍弱 |
| 性能 / 小屏可读 | 10 | 8 | 80% | 微信模拟器 56fps/21 drawcalls/42 tris；真机未测 |
| **合计** | **100** | **87** | **87%** | **低于 90，未过 gate** |

> 这是执行者自评，不是 3 人独立评分；3 人评分未执行，不能替代 gate 结论。

---

## 4. 一票否决检查

| 否决项 | 状态 | 证据 / 说明 |
|---|---|---|
| 3 秒无声测试 <4/5 能说出“画线/砍人/切东西” | **未执行** | 没有 5 名真实用户；不能用开发者自述替代 |
| 30% 缩略图 <4/5 能找到敌人核心 | **自测通过，用户测试未做** | `contact-sheet.png` 中红核可辨；未做 4/5 人测试 |
| 背景有金线，或比玩家金线更亮的高光 | **Web 量化通过，真机待复测** | 背景已去金；门楼 tint 为 238/234/226，Web 截图像素 gate max 222.97 vs gold peak 223.02 |
| AI 中文 / Logo / 水印 / 血 / 断肢 / 日本和服 / 鸟居 / 浮世绘 / 真实 IP | **通过** | 标题、印章、提示均为本地宋体/手绘位图；无血、断肢、和服、鸟居；敌人是墨鬼 |
| 中低端安卓 <45fps | **未测** | 没有真机数据；Web 60fps 不能作为真机结论 |
| drawcall >80 | **通过（spike）** | 1080×1920：18–24 drawcalls、36–76 tris |
| 主包 >4MB | **通过（当前 release）** | 3,855,868 bytes = 3.677 MiB |
| manifest 不完整 / 概念图/UI 板直接进包 | **spike 通过，产品未开始** | `assets/resources/spike/manifest.json` 为 spike 资产清单；概念图在 `docs/superpowers/specs/assets/`，不直接进包 |
| AI 概念图/UI 板直接进包 | **通过（spike）** | 概念图只作风格锚；进包的是清洗后的 spike 资产 |

**结论：至少 3 项未闭合（3 秒测试、真机 fps、3 人评分）；背景高光已在 Web 截图上量化通过，但仍需真机复测。gate 不能通过。**

---

## 5. 微信小游戏包与测试状态

### 5.1 已完成的包配置

- 构建命令：

```bash
./.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project games/one-cut \
  --build "platform=wechatgame;debug=false;startScene=813674ae-f2ab-4817-acc3-6feb3886765c;outputName=wechatgame;appid=wxfe75abd39720dee6"
```

- 产物：`games/one-cut/build/wechatgame/`
- 总大小：`3,855,868 bytes`（预览工具报告包体 `3,829,181 bytes`）
- `game.json`：`"deviceOrientation": "portrait"`
- `project.config.json`：`"appid": "wxfe75abd39720dee6"`
- 注意：Cocos 构建仍会写入项目里旧的 `wx6ac3f5090a6b99c5`，本轮构建后已手动覆写为 `wxfe75abd39720dee6`；下次重建后需要再次校验这一行。

### 5.2 微信开发者工具模拟器（已执行）

- 通过 `wechatide -c Doubao open_project_window --project .../build/wechatgame --window-mode fullMode` 打开项目。
- 登录用户：`空阶听雨`；AppID：`wxfe75abd39720dee6`。
- 首次运行报错：`ReferenceError: URLSearchParams is not defined`；原因是 spike 用 `URLSearchParams(location.search)` 读调试参数，微信小游戏运行时没有该 Web API。
- 已改为本地 `getQuery()` 解析 `location.search`；重新构建后 console 无 error。
- 模拟器 12 帧连拍覆盖了 idle → 画线 → 斩击 → 完美印章/纸裂 → 回到 idle；纸裂 RenderTexture 在微信模拟器里实际显示，不是只在 Web 生效。
- 微信模拟器性能日志：`{"fps":56,"drawCalls":21,"tris":42,"nodes":9,"time":2.57}`。
- 证据：`docs/superpowers/verification/2026-12-04-one-cut-visual/wechat-sim/`（`shot-idle.jpg`、`shot-slash-crack.jpg`、`contact.jpg`）。

### 5.3 仍未完成的测试

- **真机 fps / drawcall / 内存**：微信模拟器 56fps 不等于中低端安卓；仍需真机。已生成预览二维码 `games/one-cut/preview-qr.png`，可扫码预览。
- **3 秒无声测试**：未执行 5 人语义测试；只验证了 3 秒无输入不会崩溃。
- **3 人独立评分**：未执行。

---

## 6. 技术复盘

### 6.1 RenderTexture 方向与缩放

- WebGL RenderTexture 采样是 bottom-up；Cocos Sprite 默认 UV 是 top-down，直接采样会上下翻转。
- 修复：shader 中 `vec2(uv0.x, 1.0 - uv0.y)`；`crackMask` 仍用 `uv0`，避免裂缝也翻转。
- SnapshotCamera 的 `orthoHeight` 必须与主相机一致；固定 667 会导致快照缩放/位移不一致。
- SnapshotCamera 的 `visibility` 必须包含场景节点实际 layer（本工程是 `DEFAULT`），不能只开 `UI_2D`。

### 6.2 调色板 PNG 的坑

- 用 PIL `quantize(256)` 把 PNG 压到 50–70KB 后，Web 构建出现巨大黑色椭圆：调色板 PNG 的透明索引在 Cocos/微信纹理导入链路里没有被正确识别，透明区变成黑色。
- 已回退为 RGBA PNG；不要为了压包体对带 alpha 的 sprites 做调色板量化。
- 当前压包体靠“删除未引用资产 + 缩小 paper_tex + 裁剪部件”，而不是有损调色板。

### 6.3 纸偶拆件

- 原始 8 部件板里 #7/#8 是两套**完整裤子**，不是左右腿；早期把每条裤子裁一半，导致两条腿都带完整裤裆，静止帧合并成裤裙。
- 现在用同一套裤子的左右半切：`leg_l_half` = 左半，`leg_r_half` = 右半，左右腿才有独立轮廓。
- `ArmL` 当前是 `ArmR` 的水平镜像；视觉上两臂都弯在胸前，后续应重新生成“自然垂臂”的左臂，或把左臂改为下垂角度。

### 6.4 性能

| 场景 | drawcalls | tris | fps | 说明 |
|---|---:|---:|---:|---|
| Web 1080×1920 | 18–24 | 36–76 | 60 | Chrome，非真机 |
| 旧版 3 姿势 | 13–15 | 26–34 | 22（headless） | 不能与新版直接比 |

- 8 节点纸偶 + RT 全屏 pane 使 drawcalls 从 13–15 升到 24，仍低于 80 否决线。
- 真机需要重点看：RT 创建/销毁、375×667 纹理内存、18–24 drawcalls 在中低端安卓的稳定性。

---

## 7. 距离 90% 的差距与下一步

### 7.1 必须先闭合的 gate 项

1. **真机测试**：iPhone + 一台中低端安卓，记录 fps / drawcall / 内存 / 包体；目标中低端 ≥45fps。
2. **3 秒无声测试**：5 名非项目成员，看 3 秒无声画面，至少 4/5 说出“画线/砍人/切东西”。
3. **30% 缩略图核心识别**：至少 4/5 能找到敌人红核。
4. **3 人独立评分**：按 6.13 权重打分，取平均；执行者自评不能替代。
5. **背景高光**：把门楼天光压到低于金色斩击线的亮度；需要像素亮度对比，而不是肉眼判断。

### 7.2 视觉打磨优先级

1. **左臂自然下垂**：重新生成/裁一条不弯在胸前的左臂，或在 idle 帧把 `ArmL` 角度改为 -8°～-12°，减少“抱臂”感。
2. **腿部收窄**：`LegL/LegR` 再各裁 10–15px，或 `scaleX=0.9`，让裤裙不显得过宽。
3. **肩袖接缝**：给 `Torso` 肩部加 1–2px 暗金边/墨线，遮住直切边。
4. **纸裂捕获保护**：捕获期间锁定隐藏状态，禁止 `renderAt` 在 0.06s 内重新激活印章/HUD；避免测试起点重复印章。
5. **核心细节**：给红核加朱砂裂纹/金边/呼吸缩放，解决“偏平”。

### 7.3 结论

**当前是“可运行的 86 分 spike”，不是“90 分可交付视觉”。**
在真机、3 秒测试、3 人评分、背景高光四项闭合前，Task 0 保持 HOLD，不进入 Task 1。
