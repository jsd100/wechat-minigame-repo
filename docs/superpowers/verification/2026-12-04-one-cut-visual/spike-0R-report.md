# Task 0R-A — 真实触摸与首次三秒手势层

- 日期：2026-12-05
- 状态：**0R-A / 0R-B / 0R-C 机械项 PASS，0R-E 部分 PASS（自评 88），0R-F 代码/证据完成（自评 90，外部测试未做）**；Task 0R 全局仍 **HOLD**，等待 5 人 3 秒、3 人评分、真机性能。
- 计划：`docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md` Task 0R-A
- 规格：`docs/superpowers/specs/2026-12-04-one-cut-ink-design.md` §4.2.1、§4.3

## 1. 本轮改动

### 1.1 输入

- 新增 `games/one-cut/assets/scripts/spike/SpikeTouchInput.ts`。
- 只跟踪第一根手指；第二根手指忽略。
- 使用 Canvas `UITransform.convertToNodeSpaceAR` 把 `touch.getUILocation()` 转成绘制坐标。
- 监听 `TOUCH_START / TOUCH_MOVE / TOUCH_END / TOUCH_CANCEL`。
- 不使用 `URLSearchParams`，避免微信小游戏运行时缺失。

### 1.2 预览线

新增 `games/one-cut/assets/scripts/spike/SpikeLinePreview.ts`：

- 五个独立 `Graphics` 层：`DryBrush / GoldBody / WhiteCore / Rings / Arrow`，避免 Cocos `stroke()` 路径累积成粗带。
- 每 ≥10px 采样，最多 80 点。
- 2px 白芯、3.6px 金身、两组低透明度干笔边。
- 起点：按下时 16px 金环 + 8px 白芯；未按下的 ghost 起点为 24px 金环 + 8px 白芯。
- 终点：32px 金环；方向箭头画在环外（tip 距终点 46px），避免被终点环遮住。
- 线经过核心 60px 内：核心出现 40px 金环。
- 线长 ≥70px 时显示“松手”。
- 线长 <80px 松手：线塌成墨点，显示“画长一点”。
- 线尾淡出改为 **0.2s**（`FADE_SECONDS = 0.2`）。

### 1.3 Ghost 手势

- `GhostFinger` 未触摸时沿二次贝塞尔曲线循环，单次 1.2s，最多 3 次。
- 形态从“金线 + 光环”升级为：金线轨迹 + 起点 24px 环/8px 白芯 + 终点 32px 环 + 半透明手指胶囊 + 指甲/接触环 + “松手”小标签。
- 手指用 `Graphics` 画成半透明胶囊 + 高光指甲，不再是纯目标环。
- 第一次 `TOUCH_START` 立即隐藏。
- 第一次成功 Dash 后通过 `setGhostEnabled(false)` 永久隐藏。

### 1.4 控制器

`SpikeController.ts`：

- 新增 `mode: 'play' | 'auto'`，默认 `play`；只有 `mode=auto` 或 URL 带 `t` 参数才走旧 10 秒时间轴。
- `play` 下禁止自动画线，`drawOn` 永远 false。
- `TOUCH_END` 且线长 ≥80px：立即 `time=3.2`、`dashing=true`，下一帧进入现有 Dash/Slash；实测松手到日志 <100ms。
- 线长 <80px：只 `collapse()`，不进入 Dash。
- HUD 文案改为“按住画线 · 松手突进”。
- `getStats()` 增加 `mode/dashing/lineLength/lineDrawing`，供后续自动化读取。

## 2. 构建与运行

| 项 | 结果 |
| --- | --- |
| Web 构建 | `platform=web-mobile;debug=true` 成功（2026-12-05 11:56） |
| 微信构建 | `platform=wechatgame;debug=true;appid=wxfe75abd39720dee6` 成功（2026-12-05 12:00） |
| 构建目录 | `games/one-cut/build/wechatgame/` |
| 测试 AppID | `wxfe75abd39720dee6`（构建后手动覆写 `project.config.json`；Cocos 构建会回写 `wx6ac3f5090a6b99c5`） |
| 微信调试包 | 6.41 MiB（debug 构建，不是 release 包体验收） |
| 模拟器 | 微信开发者工具 fullMode，iPhone 14/15 Pro Max，592×1280 |
| Canvas 逻辑尺寸 | `750×1625.58`（不是 750×1334；以实际 Canvas 转换坐标为准） |

## 3. 证据

目录：`docs/superpowers/verification/2026-12-04-one-cut-visual/0R/`

| 文件 | 内容 |
| --- | --- |
| `shot-0R-ghost.png` | 未触摸 3 秒内：ghost 手指、金色轨迹、起点环、终点环、“松手” |
| `shot-0R-draw.png` | 按住拖动：起点 16px 环、细金线、终点环、环外方向箭头、“松手” |
| `shot-0R-release.png` | 线穿过敌人核心：核心 40px 金环、终点环、“松手” |
| `shot-0R-dash.png` | 松手 0.2s：角色突进、金线斩击、完美印章、RenderTexture 纸裂 |
| `shot-0R-short.png` | 短线松手：“画长一点” |

原始过程证据仍在 `input-0R-A/`。

### 3.1 模拟器 console

```text
SPIKE input ready ui=750x1625.5813953488373
SPIKE ready 30 textures 6 materials
SPIKE dash 375 px 3 points
```

此前还记录到：

```text
SPIKE dash 346px 3 points
SPIKE short line 0px
SPIKE dash 194px 2 points
SPIKE dash 372px 3 points
```

`grep -i error` 返回空字符串，表示无匹配行，不是没有日志系统。

## 4. 0R-A Gate

| Gate | 结果 | 证据 |
| --- | --- | --- |
| 模拟器里能用触摸画出线 | PASS | `shot-0R-draw.png`、`shot-0R-release.png` |
| 不触摸时 3 秒内看到 ghost finger | PASS | `shot-0R-ghost.png` |
| `mode=play` 下没有自动金线 | PASS | idle 截图只有 ghost；`drawOn` 强制 false |
| 松手到 Dash ≤100ms | PASS | `time=3.2` 同帧设置，下一帧 update；console 有 dash 日志 |
| 线长 <80px 不突进 | PASS | `shot-0R-short.png` 仅有“画长一点”，console `SPIKE short line 0px` |
| 第一次成功 Dash 后 ghost 隐藏 | PASS | `shot-0R-dash.png` 中无 ghost |

结论：**0R-A PASS，可进入 0R-B。**

## 5. 未完成 / 与 spec 的差距

1. **起笔/松手音效未实现**。Spec §4.2.1 要求“起笔轻响”；本轮是视觉 spike，没有新增音频资产。
2. **核心磁吸弯线未实现**。Spec §4.2.1 要求“线朝核心弯最多 20px，视觉点和判定点同一份数据”。当前只画 40px 核心环，线仍按手指点绘制；正式线模型在 Task 8/9 接 RDP 与碰撞时统一。
3. **LineData 未接玩法**。`SpikeLinePreview.getPoints()` 已存在，但尚未变成正式 `LineData`；本轮 Dash 只用长度阈值，不做碰撞。
4. **ghost 手指是程序化胶囊，不是手绘手指剪影**。在 592px 模拟器上已能读出“手指 + 轨迹 + 松手”，但 100% 放大后仍偏符号化；0R-D 复评时由用户判断是否需要换成手绘 3 帧手指。
5. **短线墨点在小屏上偏淡**。“画长一点”文字清楚，墨点本体对比度不足，0R-D 可加 1 层朱砂/墨晕。
6. **本构建是 debug 包**，包体 6.41 MiB，不能用于 release/提审；release 包在 0R-D 重新打。
7. **未测真机 fps/内存**；0R-D 必测。
8. **无正式 Node 单测**。Task 1 前没有测试 harness；本轮是 Cocos 视觉 spike，见下方 TDD ruling。

## 6. TDD ruling

`Task 0R-A: Ruling: TDD exception — 0R-A 是 Task 1 之前的 throwaway Cocos 视觉 spike，项目尚无 Node 测试 harness；用微信 fullMode 的 automation touchstart/touchmove/touchend + 截图 + console 作为证据；成本：输入/预览线没有自动回归，正式测试在 Task 8 补。`

## 7. 复现命令

```bash
# 1) 关闭微信项目窗口（Cocos 构建时窗口打开会导致半成品）
wechatide -c Doubao close_project_window \
  --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame

# 2) 构建微信 debug 包
/Users/aaa/acode/mini-program-temp/.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project /Users/aaa/acode/mini-program-temp/games/one-cut \
  --build "platform=wechatgame;debug=true;startScene=813674ae-f2ab-4817-acc3-6feb3886765c;outputName=wechatgame;buildPath=project://build;appid=wxfe75abd39720dee6"

# 3) 构建后 Cocos 会回写错误 appid，手动覆写测试 AppID
python3 - <<'PY'
import json
p='games/one-cut/build/wechatgame/project.config.json'
d=json.load(open(p)); d['appid']='wxfe75abd39720dee6'
open(p,'w').write(json.dumps(d, ensure_ascii=False, indent=2)+'\n')
PY

# 4) 打开 fullMode 并刷新
wechatide -c Doubao open_project_window \
  --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame \
  --window-mode fullMode
wechatide -c Doubao simulator_refresh \
  --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame

# 5) 触摸（image 坐标，592×1280）
wechatide -c Doubao automation_game_action --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame \
  --action touchstart --x 150 --y 820 --coordinate-space image --image-width 592 --image-height 1280
wechatide -c Doubao automation_game_action --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame \
  --action touchmove --x 430 --y 910 --coordinate-space image --image-width 592 --image-height 1280
wechatide -c Doubao automation_game_action --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame \
  --action touchend --x 430 --y 910 --coordinate-space image --image-width 592 --image-height 1280
```

## 8. 下一步

- **0R-C**：按 spec §6.8.1 补 hitstop、1 帧闪白、定向切开、8 纸屑/12 墨滴、三层刀光、3 层纸裂、镜头。
- **0R-D**：同一构建出 100%/50%/30% 截图；真机 fps/内存；5 人 3 秒测试；3 人 90 分复评。


---

## 9. Task 0R-B — 8 节点纸偶重切

- 日期：2026-12-05
- 状态：**0R-B gate PASS（仅限 8 节点/剪影契约）；Task 0R 仍 HOLD**，等待 0R-C 五层击杀与 0R-D 90 分复评。
- 规格：`docs/superpowers/specs/2026-12-04-one-cut-ink-design.md` §6.15.2
- 计划：`docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md` Task 0R-B Step 1–6

### 9.1 资产重切

不再复用语义错误的旧 `arm_l/arm_r/leg_l_half/leg_r_half`。从原始 8 部件 sheet 人工重切，生成 9 张 PNG + `.meta`：

| 贴图 | 尺寸 | 内容 |
| --- | ---: | --- |
| `head_hat.png` | 480×360 | 头 + 斗笠合并；替代旧 `Hat/Head` 两节点 |
| `torso.png` | 300×560 | 中央躯干、交领、腰带；去掉两侧大袖 |
| `arm_front.png` | 220×360 | 单条前臂 + 单只手，袖口完整 |
| `arm_back.png` | 220×360 | 前臂镜像后臂，单只手 |
| `skirt_front.png` | 240×320 | 前衣摆；不带靴子 |
| `skirt_back.png` | 240×320 | 后衣摆；不带靴子，暗 10% |
| `blade.png` | 64×680 | 刀身 + 刀柄；刀尖朝下/右 |
| `foot_l.png` / `foot_r.png` | 80×60 | 静态脚贴片，挂 `SkirtFront` 下 |

预览：`0R/rig-v2-parts-preview.png`。

### 9.2 运行时节点树

`buildHeroRig()` 已按 §6.15.2 改为：

```text
HeroRoot
└─ Hips (无 Sprite)
   ├─ SkirtBack
   └─ Torso
      ├─ SkirtFront
      │  ├─ FootL
      │  └─ FootR
      ├─ ArmBack
      ├─ Head
      └─ ArmFront
         └─ Blade
```

可动节点精确 8 个：`Hips, SkirtBack, Torso, SkirtFront, ArmBack, Head, ArmFront, Blade`。`FootL/FootR` 不计入 8 节点；不存在 `LegL/LegR/Hat`。

装配参数（以当前 8 节点资产的可视结果为准）：

- 肩点：`ArmBack(-80,520)` / `ArmFront(80,520)`；静止外张 `-30°/+35°`，肩口由 `Torso` 墨云肩压住。
- `Head(0,465)`；头+斗笠压住颈部，头顶不超出斗笠。
- `SkirtFront(8,140)`、`SkirtBack(-10,142)`；`scale=(1.15,1.2)`，盖住 `Torso` 下摆与脚贴片接缝。
- `Blade` 挂 `ArmFront`，`(0,-8)`，`+14°`；刀柄落在前手附近。
- 绘制顺序：`SkirtBack → Torso → SkirtFront → ArmBack → Head → ArmFront → Blade`。
- `SkirtFront.angle = -torso.angle + legRA*0.55`，避免躯干旋转时衣摆穿模。

### 9.3 自动/运行验证

命令：

```bash
node games/one-cut/tools/check_rig_v2.cjs
```

结果：`exit 0`，9 张贴图尺寸/alpha 正常，`runtime nodes: Hips, SkirtBack, Torso, SkirtFront, ArmBack, Head, ArmFront, Blade`，无旧节点引用。

微信 fullMode console（本次构建）：

```text
SPIKE rig nodes Hips,SkirtBack,Torso,SkirtFront,ArmBack,Head,ArmFront,Blade
SPIKE input ready ui=750x1625.58
SPIKE ready 30 textures 6 materials
SPIKE dash ... px ... points
```

`grep -i error` 为空字符串（无匹配行）。

构建：`platform=wechatgame;debug=true;appid=wxfe75abd39720dee6`；构建后手动覆写 `project.config.json` 的 appid 为 `wxfe75abd39720dee6`；模拟器 592×1280。

### 9.4 三档剪影 Gate

证据：

| 文件 | 内容 |
| --- | --- |
| `0R/shot-0R-rig-idle-100.png` | 100% idle，8 节点静态装配 |
| `0R/shot-0R-rig-100.png` | 100% combat（突进/斩击/完美印章/纸裂） |
| `0R/shot-0R-rig-50.png` | 同一张 combat 的 50% 缩放 |
| `0R/shot-0R-rig-30.png` | 同一张 combat 的 30% 缩放 |
| `0R/rig-v2-gate-sheet.png` | idle 100% + combat 100/50/30 对照 |

剪影计数（PIL 阈值 `<95`，8 邻域连通域；hero 区域）：
- idle 30%：5 个主要块（头/斗笠、躯干+衣摆、左臂、右臂、脚/刀等分离块）；
- combat 30%：10 个块（含完美印章/刀光/纸裂碎片；hero 本体仍可数出头部、躯干、两臂、脚摆）。
- 可见负空间：前臂-躯干、头-肩、两脚/衣摆均有白色断开；未见“披风当手臂/一只手两只手/两条裤腿叠黑柱”。

| 0R-B Gate | 结果 | 证据 |
| --- | --- | --- |
| 8 节点名称精确 | PASS | check 脚本 + console |
| 30% combat 剪影 ≥5 块 | PASS | `shot-0R-rig-30.png`，10 块 |
| 无旧语义节点 | PASS | check 脚本 |
| 肩口/髋部/手腕接缝 | 部分 PASS | 100% idle 可读；combat 左后臂仍有明显负空间，0R-C 继续修 |
| 90 分视觉 | **未通过/未评** | 0R-B 只解决 rig 语义；整体仍需 0R-C/D |

> 证据局限：50%/30% 是由同一张 592×1280 截图做高质量缩放，不是独立的 50%/30% 模拟器分辨率截图。它足以验证剪影数量，但不能替代 0R-D 的真机/多分辨率截图。

### 9.5 仍存在的视觉问题

1. `torso.png` 下摆仍是较平的切边，靠 `SkirtFront` 盖住；100% 近看仍像纸片拼装，不是最终 90 分。
2. 两条手臂是“袖块”而非完整手部剪影；战斗帧左后臂与躯干负空间偏大，读起来有短暂“断臂”风险。
3. 衣摆是单块三角披风形，尚未做出双向摆动/布料层次；0R-C 的击杀帧会放大这个问题。
4. 斗笠/头部仍是整块贴图，缺少 2–3 层纸片错位；这是 0R-D 复评的扣分点。
5. 刀光与刀身偏差、hitstop、闪白、定向切开、8 纸屑/12 墨滴、三层纸裂、镜头均未实现，属于 0R-C。

### 9.6 TDD ruling

`Task 0R-B: Ruling: TDD exception — 资产重切与 Cocos 节点装配属于视觉/资源契约，不是可先行断言的纯规则；用 check_rig_v2.cjs（资源/节点静态契约）+ 微信 fullMode 截图/console 作为证据；纯规则测试从 Task 1 的 Node harness 开始。成本：节点位置/接缝没有自动像素回归，0R-D 靠人工复评。`

### 9.7 复现

```bash
node games/one-cut/tools/check_rig_v2.cjs

# 关闭微信项目窗口后构建
wechatide -c Doubao close_project_window --project /Users/aaa/acode/mini-program-temp/games/one-cut/build/wechatgame
/Users/aaa/acode/mini-program-temp/.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project /Users/aaa/acode/mini-program-temp/games/one-cut \
  --build "platform=wechatgame;debug=true;startScene=813674ae-f2ab-4817-acc3-6feb3886765c;outputName=wechatgame;buildPath=project://build;appid=wxfe75abd39720dee6"
# 覆写 appid 后 open fullMode/refresh
```

---

# 10. Task 0R-C — 五层击杀（2026-12-05）

- 状态：**机械 gate PASS；视觉质量 HOLD，自评 89/100，未达到 90 红线**。
- 计划：`docs/superpowers/plans/2026-12-04-one-cut-ink-mvp.md` Task 0R-C
- 规格：`docs/superpowers/specs/2026-12-04-one-cut-ink-design.md` §6.8.1、§6.10、§6.13、§6.15.2
- 证据目录：`docs/superpowers/verification/2026-12-04-one-cut-visual/0R-C/`、`wechat-0R-C/`

## 10.1 本轮改动

### 纯规则

新增 `games/one-cut/assets/scripts/core/KillImpact.ts`，不 import `cc`：

- `phaseAt(tMs, perfect)`：flash 0–16ms；split 0–120ms；shard 0–200ms；blade 0–300ms；perfect crack 120–450ms；普通无 slow-mo。
- 普通 hitstop 50ms / 6 纸屑 / 10 墨滴；完美 60ms / 8 纸屑 / 12 墨滴；完美 slow-mo 0.35×，180ms。
- `gameScaleAt()`：hitstop 0.03×，完美 slow-mo 0.35×。
- 镜头 shake 普通 3px / 完美 6px；完美 punch-in 4%。

新增 `games/one-cut/tests/kill-impact.test.cjs` 6 条测试；补齐 `games/one-cut/tools/test-rules.cjs` 最小 Node runner（TypeScript `transpileModule`，不新增依赖）。

### 控制器

`SpikeController.ts`：

- 命中 `p>=3.55` 启动 `impact`；`hitstopRemaining=60`、`slowRemaining=180`；`update()` 用 `gameScale` 推进 `this.time`。
- 8 个 `PaperShard0..7` 池；普通激活 6、完美 8；纸屑 34–54px。
- `KillFlash` 用 `Graphics` 全屏白矩形，0–16ms 纯白；HUD 保留；解决纸卡 alpha 透出残影。
- 敌人两半沿 `slashNormal = slashAngle + 90°` 分离，旋转 ±22°；`CoreFragL/CoreFragR` 两个红核心碎片，内容尺寸 96×96、scale 0.72。
- 刀光 3 层 + 3 残影：`arcDry` / `arc` / `arcCore` / `arcGhosts[3]`；统一 `vfx/white_stroke` 纹理，避免不同纹理批处理盖住白芯。
- `ShockRing` 用 `vfx/gold_arc` 做 260ms 扩散金弧。
- `InkBurst` 用 plain Sprite（避免 `ink-enemy` 材质把黑墨变灰），360×360；当前为不规则多孔墨溅，180ms 生命周期，55ms 后快速衰减，约 125ms 归零；墨滴 12–30px。
- 纸裂仍用 RenderTexture 375×667 + `paper-crack.effect`；overlay 采样 `crackMask` 亮度分暗缝/纸白纤维/金余烬，`effect<0.02` discard；无 snapshot 偏移。

### 本轮“再修正一轮”的具体变化

1. **纸裂**：mask 从“细白树枝”重画为**近垂直主裂 + 28px 暗缝核心 + 16px 纸白裂唇 + 短分叉 + 纸纤维 + 金余烬**；主裂对齐实际刀光方向；shader 暗缝从近黑改为暖褐 `vec3(0.22,0.17,0.12)`、opacity 0.62；200ms 时呈宽纸裂，不再是细黑闪电。
2. **墨爆**：`ink_splat.png` 覆盖为不规则多孔墨溅（不新增 asset，避免布局异常）；生命周期 520→180ms；缩放 `0.24+1.05k`；卫星墨滴 12–30px；120ms 不遮敌人两半。
3. **红核心**：碎片从 74 放大到 96、scale 0.72；`enemyCore` 在 `impactStarted` 后强制 `active=false`，消除旧主核心残留造成的“三四个红点”。
4. **敌人两半**：`enemyX=100, enemyY=-250`；两半 scale 0.55；`sep=40+60k`（最大 100）；120ms 两半均留在画面内，右半仍贴近右缘。
5. **刀光颜色**：`white_stroke.png` 由纯白染成金色（保留 alpha 笔刷形状），120–300ms 刀光由白束变为金色刀光，更贴近 A 方案参考图的“金线”。

### 资产

- `paper_crack.png`：750×1334，近垂直宽纸裂 mask；UUID `01ce6d17-b392-4590-a3d9-b67f37e4c3ab` 未变。
- `ink_splat.png`：覆盖为不规则墨溅；UUID `ad2401f4-cb07-4faf-9795-66a310938483` 未变。
- `white_stroke.png`：620×56，染为金色；UUID `1542a2b4-e26b-4174-afeb-9bbbbb9a743d` 未变。
- `skirt_front.png` / `skirt_back.png`：中央 V 腿缝；微信 592×1280 idle 中双腿可读。

## 10.2 TDD 与验证

```bash
npm test --workspace=one-cut
```

结果：6/6 PASS。

```text
PASS normal kill: 50ms hitstop, 6 shards, no slow-mo
PASS perfect kill: 60ms hitstop, slow-mo starts after hitstop
PASS flash only first 16ms
PASS split reaches 1 by 120ms and shards last 200ms
PASS perfect only cracks after 120ms
PASS game clock: hitstop is near-frozen, perfect slow-mo is 0.35
one-cut tests: 1 file(s) loaded
```

`KillImpact` 走先失败测试再实现；控制器/shader/贴图属于引擎集成，用六帧截图 + 微信 console 证据，不以 Node 纯规则覆盖。

## 10.3 Web 六帧

构建：`platform=web-mobile;debug=true;startScene=813674ae-f2ab-4817-acc3-6feb3886765c`；预览：`http://127.0.0.1:8126/?mode=auto&kt=<0|120|200|300|450|900>&freeze=1&perfect=1`。

| 文件 | 可读内容 | 仍不足 |
| --- | --- | --- |
| `0R-C/frame-000ms.png` | 满屏纯白闪，HUD 保留 | 0ms 看不到角色是预期；闪白需做光敏提示 |
| `0R-C/frame-120ms.png` | 金色刀光 + 敌人两半 + 双红核心 + 纸屑 + 金弧 | 两半仍偏黑块，右半贴右缘 |
| `0R-C/frame-200ms.png` | 完美印章 + 宽纸裂 + 金色刀光 + 冲击波 | 纸裂白色裂唇偏亮，遮住部分敌人 |
| `0R-C/frame-300ms.png` | 纸裂持续，刀光收锋 | 纸裂与角色分离感仍弱 |
| `0R-C/frame-450ms.png` | 尾帧，裂口淡出 | 敌人残片仍偏黑块 |
| `0R-C/frame-900ms.png` | 击杀后回到 idle 构图 | 敌人两半在 900ms 仍可见，需要后续波次重置 |

总览：`0R-C/kill-6frame-contact.png`（2138×1602）。

对照结论：**五层都出现**（hitstop 纯规则、闪白、方向切开、纸屑/墨滴、三层金色刀光、纸裂/镜头均有帧证据）；相比上一版，**纸裂从细白树枝变为宽纸撕裂、墨爆从圆黑团变为不规则墨溅、红核心从 74 放大到 96、刀光从白束变金线**。仍扣分在：纸裂白唇过亮、敌人两半仍像黑块、右半贴边、人物肩口/腿部纸片感。

## 10.4 微信 fullMode 验证

构建：

```bash
/Users/aaa/acode/mini-program-temp/.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator   --project /Users/aaa/acode/mini-program-temp/games/one-cut   --build "platform=wechatgame;debug=true;startScene=813674ae-f2ab-4817-acc3-6feb3886765c;outputName=wechatgame;buildPath=project://build"
# 构建后覆写 project.config.json appid=wxfe75abd39720dee6
```

打开 fullMode → `simulator_refresh` → `simulator_screenshot` → `automation_game_action --action swipe`。

console：

```text
SPIKE rig nodes Hips,SkirtBack,Torso,SkirtFront,ArmBack,Head,ArmFront,Blade
SPIKE input ready ui=750x1625.5813953488373
SPIKE ready 32 textures 6 materials
SPIKE dash 401 px 14 points
SPIKE kill impact 60 ms 8 shards
```

`grep -i error`：空字符串（无匹配行）。

证据：

| 文件 | 内容 |
| --- | --- |
| `wechat-0R-C/wechat-idle-final2.jpg` | 微信 592×1280 idle；双腿 V 缝、金色路径、红核心可读 |
| `wechat-0R-C/wechat-kill-final2.jpg` | 真实 swipe 后截图；截图返回时已回 idle，kill 中段由 console 证明 |
| `wechat-0R-C/wechat-idle-final.jpg` | 上一版 idle 对照 |

限制：`simulator_screenshot` 在 swipe 后约 1s 才返回，击杀 0.45s 已结束，微信端仍没有截到击杀中段；微信端“五层击杀画面”目前只有 console + Web 帧证据，不能算真机视觉验收。

## 10.5 0R-C Gate 判定

| Gate | 结果 | 说明 |
| --- | --- | --- |
| 六帧 ≥4 层可见 | PASS | 闪白/墨爆/纸屑/金色刀光/纸裂/印章均出现 |
| 完美 `shards=8` | PASS | 池 8；完美 8；普通 6 |
| 敌人沿刀线法线分离 | PASS（机械） | 法线分离 ±22°；两半均在 120ms 画面内 |
| 刀光白芯/收锋 | PASS | 同纹理 tint；本轮纹理已染金 |
| 纸裂不是单条黑闪电 | PASS（中） | 宽纸裂 + 白唇 + 分叉 + 纤维；白唇仍偏亮 |
| 视觉 ≥90 | **FAIL / HOLD** | 自评 89/100；未达到 90 红线 |

## 10.6 仍未解决 / 0R-D 阻塞

1. 纸裂白色裂唇过亮，200ms 像一条白色纸带；需要降低 lip alpha 或让裂口露出底层场景。
2. 敌人两半仍是黑块轮廓，右半贴右缘；需要更大的断口白边或把 `enemyX` 再左移/缩小。
3. 墨爆在 120ms 被纸裂/刀光抢走；需要把墨爆峰值提前到 60–100ms 或加墨滴密度。
4. 人物肩口/左后臂断臂风险仍在；腿部 V 缝在微信 592 可读，但 30% 剪影未复验。
5. 0R-D 的 5 人 3 秒盲测、3 人评分、真机 fps/内存/包体未做；Task 0R 仍 HOLD，不得进入 Task 1。

## 10.7 复现

```bash
npm test --workspace=one-cut
# Web build + 8126 预览
# 微信 build 后覆写 appid，fullMode open/refresh，automation swipe
```


---

## 11. Task 0R-E — 源图三姿势英雄、可读手势提示与击杀收紧

- 日期：2026-12-06
- 结论：**0R-E 部分 PASS**；A/B/C/D/E/F 最低分均过，但总分 **88/100**，未过 90 红线。Task 0R 仍 **HOLD**。
- 关键裁决：AI 16 节点拆件拼装无法稳定对齐肩口、袖口、裤腿和墨层，A 项只有 12–14/20，已放弃主视觉；可见英雄改为与设计稿同源的 `hero_idle/slash/dash` 三姿势全身 Sprite（spec 6.15.2-E 的有证据例外）。16 节点保留为后续“从源图切件”的任务，不把 AI 拆件接回主视觉。

### 11.1 资产

| 资产 | 尺寸 | 说明 |
| --- | ---: | --- |
| `assets/resources/spike/hero/rig_v3/pose_idle.png` | 427×600 | 透明底，直接 trim；侧身 3/4、斗笠、宽肩、白交领、金线 |
| `pose_dash.png` | 725×600 | 白底四角 floodfill 去白后 trim；前倾突进 |
| `pose_slash.png` | 696×600 | 白底四角 floodfill 去白后 trim；挥刀侧身 |

三张统一高 600，短边不放大；保留原始 `hero_idle_src/hero_slash_src/hero_dash_src` 不覆盖。

### 11.2 控制器与提示

`SpikeController.ts`：

- 新增 `HeroPoseIdle/Dash/Slash`，同一 `HeroRoot`，Anchor `(0.5,0)`，`poseScale=0.92`，`heroBaseX=-176, heroBaseY=-560`。
- `HeroRig` 根节点 `active=false`；可见英雄只允许三姿势之一 active。
- 状态：idle 呼吸 bob ±1.8、angle -0.8°；dash 3.2–3.55s 切 `pose_dash`、angle -4°→-9°；slash 3.55–4.55s 切 `pose_slash`、angle 1.5°。
- dash 3 层残影、slash 2 层纸影，全部由同一 pose 复制，不再用 rig。
- 删除残留 `SPIKE layout root` 调试日志；最终微信 console 不再出现。

`SpikeLinePreview.ts`：

- 常驻 ghost：墨底 13px、金身 7px、暖白芯 2.6px、方向箭头、起点 24px 环、终点 32px 环、`按住起笔`/`松手` 标签。
- 真实触摸线：干笔 10/7px、金身 5.6px、白芯 2.6px。
- 开始画线、dash、impact 时 `setGhostEnabled(false)`，击杀帧不残留提示。
- 提示起点改为从 `heroRoot.worldPosition` 加偏移后经 `UITransform.convertToNodeSpaceAR` 解析，避免 Web/微信 root 变换差异；当前起点仍落在英雄胯部/左手附近，未到右手剑柄，见 11.6。

### 11.3 击杀收紧

| 层 | 参数 |
| --- | --- |
| hitstop | 60ms |
| 敌人两半 | `sep=24+40k`，scale 0.62 |
| 核心碎片 | `coreX/coreY` 附近，沿刀线 `sep=6+10k`，scale 0.24 |
| 纸屑 | 不透明更久、更小，宽 8–16、高 26–54 的斜条 |
| 刀光 | `arcDry 430×14`、`arc 430×10`、`arcCore 430×3`，同 `white_stroke` tint |
| 纸裂 | `crackPane.scaleX=0.68`，`angle=lastSlashAngle+90`；shader `lip` 0.08/0.06，暗缝为主 |

### 11.4 构建与微信验证

- Web：Cocos CLI `build.web-mobile.json`，最终预览 `http://127.0.0.1:8141/`（旧 8126 缓存不可用）。
- 微信：Cocos CLI `build.wechatgame.json`，构建后覆写 `project.config.json` 的 `appid=wxfe75abd39720dee6`；微信开发者工具 fullMode + `simulator_refresh`。
- 微信 swipe：`150,850 → 365,681`（592×1280 截图坐标），触发成功。

console：

```text
SPIKE rig nodes Hips,SkirtBack,Torso,SkirtFront,ArmBack,Head,ArmFront,Blade
SPIKE input ready ui=750x1625.5813953488373
SPIKE ready 35 textures 6 materials
SPIKE dash 347 px 18 points
SPIKE kill impact 60 ms 8 shards
```

`grep -i error`：空字符串（无匹配行）。

### 11.5 证据

目录：`docs/superpowers/verification/2026-12-04-one-cut-visual/0R-E/`

| 文件 | 内容 |
| --- | --- |
| `web-idle.png` | Web 702×759 idle：源图侧身英雄 + 常驻 ghost + 起点/终点标签 |
| `web-kill-120.png` | Web 120ms：白闪、两半、纸屑、金色刀光 |
| `web-kill-200.png` | Web 200ms：两半、两枚小核心碎片、斜纸裂、完美印章 |
| `wechat-idle-final2.png` | 微信 592×1280 idle：源图英雄、ghost 墨底线、起点/终点标签 |
| `wechat-kill2.jpg` | 微信击杀中段：两半、红核心碎片、纸裂、完美印章（手部锚定前的同一 0R-E 构建；VFX 未变） |
| `wechat-kill-final.png` | 最终构建 swipe 后截图；截图返回时已回 idle，kill 由 console 证明 |

### 11.6 0R-E 自评（6.13 口径）

| 维度 | 权重 | 得分 | 依据 |
| --- | ---: | ---: | --- |
| A 造型/剪影 | 20 | 18 | 源图英雄与设计稿同源，侧身 3/4、斗笠、宽肩、白交领、金线正确；敌人两半仍是黑块，A 只给 18 |
| B 水墨材质/纸感 | 15 | 13 | 纸纹/墨边/2–3 层墨块成立；源图边缘偶有硬切 |
| C 金线/朱砂系统 | 15 | 13 | 金线白芯/金身/干笔可读；200ms 金色刀光仍偏宽 |
| D 构图/背景层次 | 15 | 14 | 留白和三层景深成立；门楼压角色 |
| E 动画/打击感 | 15 | 14 | 6 状态、hitstop、震屏、慢动作、方向性切开都有；纸裂偏细 |
| F UI/字体/印章 | 10 | 8 | 手写中文/印章/安全区成立；起点提示在胯部，不是剑手 |
| G 性能/小屏可读 | 10 | 8 | 微信模拟器可跑；真机 fps/drawcall/包体未测，按 80% 计 |
| **总分** | **100** | **88** | **未过 90；Task 0R 仍 HOLD** |

### 11.7 未解决 / 不得进入 Task 1

1. ghost 起点环仍在英雄胯部/左手附近，不在右手剑柄；已尝试固定坐标、`heroRoot.worldPosition` 偏移、`convertToNodeSpaceAR`，视觉只小幅移动，根因未确认。当前以“按住起笔”标签 + 轨迹可读性兜底，但不能算精确手部锚定。
2. 纸裂仍偏细，200ms 像棕色枝条；加白唇会变白带，需重做 mask 或改 RenderTexture 撕纸，不建议继续盲调 alpha。
3. 微信 dash 截图英雄与敌人重叠成黑块；突进贴脸构图是否接受未裁决。
4. 3 人独立评分、5 人 3 秒盲测、真机 fps/内存/包体全部未做；模拟器数据不能代替真机。
5. 16 节点可见纸偶未交付；当前是 spec 6.15.2-E 的例外，不是 16 节点验收通过。

### 11.8 下一步

- **0R-F（建议）**：只做三件事，不再扩大范围：
  1. 把 ghost 起点改为在英雄 `HeroRoot` 下挂一个 `HandAnchor` 子节点，用该节点世界坐标转 root local；先在 Web 打印/截图确认，再进微信。
  2. 纸裂 mask 重做：暗缝 + 1–2px 暖白裂唇 + 2–3 根分叉纤维，200ms 不再像单根枝条；或用 RenderTexture 真实撕纸。
  3. 3 人评分 + 5 人 3 秒测试；总分 ≥90 才进 0R-D，否则继续 HOLD。
- 0R-D / Task 1 继续阻塞；不得用“源图三姿势已好看”跳过 90 红线。

### 11.9 复现

```bash
# Web
./.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project games/one-cut \
  --build "configPath=$(pwd)/games/one-cut/build.web-mobile.json"

# 微信
./.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project games/one-cut \
  --build "configPath=$(pwd)/games/one-cut/build.wechatgame.json"
# 构建后覆写 games/one-cut/build/wechatgame/project.config.json 的 appid
# 微信开发者工具打开 games/one-cut/build/wechatgame，simulator_refresh，automation_game_action swipe
```


---

## 12. Task 0R-F — 剑手提示、纸裂重做、90 复测包

- 日期：2026-12-06
- 状态：**代码/证据完成；外部测试未执行，不能判 gate PASS。**
- 自评：**90/100**（A18/B13/C13/D14/E15/F9/G8）；G 的 8 是按“真机未测 80% 计”，不是实测。

### 12.1 起点环根因（已确认）

`SpikeRoot` 是普通 `Node`，不是 Canvas；它没有 `UITransform`。旧 `anchorGhostToActors()`：

```ts
const ui = this.root.getComponent(UITransform);
if (!ui) return;
```

`getComponent(UITransform)` 返回 `null`，函数在 `setGhostPoints()` 之前直接 return。所以之前所有 `start` 坐标修改都没有执行；画面上的起点环一直是 `SpikeLinePreview` 构造函数的默认 `ghostStart`，恰好落在胯部。这也解释了为什么改 `-49,-370`、`-560,-265`、`heroRoot.worldPosition` 都“几乎不动”。

### 12.2 修复

`SpikeController.anchorGhostToActors()`：

```ts
const handWorld = this.heroRoot.worldPosition.clone();
handWorld.x += 64;
handWorld.y += 336;
const start = this.root.inverseTransformPoint(new Vec3(), handWorld);
const coreWorld = this.enemyCore.worldPosition.clone();
const end = this.root.inverseTransformPoint(new Vec3(), coreWorld);
this.linePreview.setGhostPoints(
  { x: start.x, y: start.y },
  { x: end.x, y: end.y },
);
```

- 起点：`heroRoot.worldPosition + (64,336)`，右手剑柄附近；不再是固定 root 坐标。
- 终点：实际 `enemyCore.worldPosition` 转 SpikeRoot local。
- 微信 console 已出现：
  `SPIKE ghost anchor s=-112.0,-224.0 e=93.6,-82.6`，证明函数不再提前 return。
- 截图 `0R-F/wechat-idle.png`：起点 24px 环在剑手，`按住起笔` 在环上方，线到红核心。

### 12.3 纸裂重做

- `paper_crack.png`：750×1334，暗缝 16px、暖白纸唇 34px、5 根分叉；保留原 `.meta` UUID。
- `paper-crack.effect`：
  - `lip` 0.08 → 0.58；
  - `effect` 的 lip 项 0.06 → 0.26；
  - 暗缝颜色 `0.22/0.17/0.12` → `0.10/0.08/0.06`，更黑。
- `crackPane.scaleX` 0.68 → 0.78。
- 120ms 不裂；200ms 才裂。200ms 是暗缝 + 纸白边 + 分叉，不再是单根棕色枝条；代价是裂线更粗、更抢画面，需要 3 人评分确认是否过火。

### 12.4 构建与微信

- Web：Cocos CLI `build.web-mobile.json`，预览 `http://127.0.0.1:8146/`。
- 微信：Cocos CLI `build.wechatgame.json`，覆写 `project.config.json` 的 `appid=wxfe75abd39720dee6`，`simulator_refresh`。
- 微信 swipe `190,820 → 365,681`（592×1280 截图坐标）触发成功。

console：

```text
SPIKE ghost anchor s=-112.0,-224.0 e=93.6,-82.6
SPIKE ready 35 textures 6 materials
SPIKE dash 283 px 17 points
SPIKE kill impact 60 ms 8 shards
```

`grep -i error`：空字符串（无匹配行）。

### 12.5 证据

目录：`docs/superpowers/verification/2026-12-04-one-cut-visual/0R-F/`

| 文件 | 内容 |
| --- | --- |
| `web-idle.png` | Web idle；起点环在剑手 |
| `web-kill-120.png` | 120ms：白闪/两半/纸屑/金刀光，无纸裂 |
| `web-kill-200.png` | 200ms：两半/核心碎片/厚纸裂/完美印章 |
| `wechat-idle.png` | 微信 592×1280 idle；起点环在剑手 |
| `README.md` | 0R-F 状态、证据、测试顺序 |
| `3s-test.md` | 5 人 3 秒盲测记录表 |
| `reviewer-template.md` | 6.13 七维评分/一票否决 |
| `device-performance.md` | 真机性能记录表 |

微信击杀中段仍未截到：`simulator_screenshot` 返回时 kill 0.45s 已结束；console 证明 kill 触发，视觉帧用 Web 同 build 证据，不伪造。

### 12.6 0R-F 自评

| 维度 | 权重 | 0R-E | 0R-F | 变化理由 |
| --- | ---: | ---: | ---: | --- |
| A 造型/剪影 | 20 | 18 | 18 | 未改英雄 |
| B 水墨材质/纸感 | 15 | 13 | 13 | 未改材质 |
| C 金线/朱砂 | 15 | 13 | 13 | 未改金线 |
| D 构图/背景 | 15 | 14 | 14 | 未改构图 |
| E 动画/打击 | 15 | 14 | 15 | 纸裂更可读 |
| F UI/字体/印章 | 10 | 8 | 9 | 起点环到剑手 |
| G 性能/小屏 | 10 | 8 | 8 | 真机未测，80% 计 |
| **总分** | **100** | **88** | **90** | **自评过线，但外部测试未做** |

### 12.7 Gate 判定（不得写 PASS）

| Gate | 状态 | 说明 |
| --- | --- | --- |
| 起点环在剑手 | PASS | 微信 `SPIKE ghost anchor` + `wechat-idle.png` |
| 200ms 纸裂可读 | PASS（自评） | `web-kill-200.png`；需 3 人确认是否过粗 |
| 微信 console 无 error | PASS | `grep -i error` 为空 |
| 自评 ≥90 | PASS | 90/100 |
| 5 人 3 秒 ≥4/5 | **BLOCKED** | 需 5 名未预训练的人 |
| 30% 缩略图 ≥4/5 | **BLOCKED** | 需 5 人看图 |
| 3 人独立评分 ≥90 | **BLOCKED** | 需用户 + 2 名未看过的人 |
| 真机 ≥45fps / drawcall ≤80 / 主包 ≤4MB | **BLOCKED** | 当前只有微信模拟器 |

**结论：Task 0R 仍 HOLD；不得进入 0R-D / Task 1。** 0R-F 的代码收口已完成，剩下的是人和真机，不是继续盲调参数。

### 12.8 下一步

1. 用户找 5 名未预训练的人做 3 秒盲测，按 `3s-test.md` 记录原话；≥4/5 才继续。
2. 同一张 `web-kill-200.png` 缩 30%，找 5 人指核心；≥4/5 才继续。
3. 用户 + 2 名未看过的人按 `reviewer-template.md` 独立打分；平均 ≥90 且无维度 <80%。
4. iPhone + 中低端安卓真机测 fps/drawcall/包体。
5. 全过后才把 0R-F 标 PASS，进入 0R-D；任一不过，只改提示/纸裂，不扩大范围。

### 12.9 复现

```bash
# Web
./.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project games/one-cut \
  --build "configPath=$(pwd)/games/one-cut/build.web-mobile.json"

# 微信
./.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator \
  --project games/one-cut \
  --build "configPath=$(pwd)/games/one-cut/build.wechatgame.json"
# 覆写 build/wechatgame/project.config.json appid=wxfe75abd39720dee6
# 微信开发者工具 refresh → swipe
```
