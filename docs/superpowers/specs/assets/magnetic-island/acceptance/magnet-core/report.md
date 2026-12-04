# 磁核 C 方案 · Task 6 视觉验收

- 日期：2026-12-04
- 参考：`docs/superpowers/specs/assets/magnetic-island/magnet-core-c-mockup.png`（C · 流体核 + 极光外环）
- 实现：Native / Cocos 3.8.8 / 程序化网格 + `diorama-lit` 着色器
- 验收场景：实际第 1 关，不是 `styleLab`
- 截图：1080×1920，Chrome CDP + `Emulation.setDeviceMetricsOverride`
- 默认出生点：`[-0.15, 0.95]`，默认 yaw 0 / pitch 26
- 结论：**通过，计划口径 91.8 / 100；美术语言补充口径 90.3 / 100**

## 1. 验收图

| 文件 | 内容 |
| --- | --- |
| `yaw-000.png` … `yaw-315.png` | 8 个 yaw，pitch 26，实际关卡 |
| `pitch-22.png` / `pitch-26.png` / `pitch-30.png` | 3 个 pitch，yaw 0 |
| `contact-sheet-yaw.jpg` | 8 yaw 全景联系表 |
| `contact-sheet-close.jpg` | 8 yaw 近景联系表 |
| `contact-sheet-pitch.jpg` | 3 pitch 联系表 |
| `hero.jpg` | 默认视角 900×900 特写 |
| `actual-level.jpg` | 默认视角 1080×1920 实际关卡 |
| `side-by-side.jpg` | C 参考卡 vs 实机特写并排 |

所有图来自同一构建、同一局、同一默认出生点；没有用 `styleLab` 替代磁核验收。

## 2. 计划口径评分

计划要求按 25/25/20/15/15 打分，目标 ≥90；“地面范围可读性”和“玩法回归”一票否决。

| 维度 | 满分 | 得分 | 说明 |
| --- | ---: | ---: | --- |
| 造型与重量 | 25 | 23.0 | 深青面片球、白星、赤道缝、冷色边缘光；小屏仍能读出实体重量 |
| 绷紧 / 拽脱手感 | 25 | 22.5 | 0.25s 绷紧 / 0.12s 拽脱 / 0.9s 回弹；轻小件 0.06–0.08s 直接粘 |
| 地面范围可读性 | 20 | 18.5 | 70% 断弧 + 8 菱形节点；亮弧外径 = `fieldTarget`；8 yaw 下均可见 |
| 色板与材质 | 15 | 13.8 | 青釉核、白/青极光、青色魔法阵，与低模粉彩岛体同语言 |
| 性能与鲁棒性 | 15 | 14.0 | 97/97 规则测试、`check` 通过、微信包 3.832966 MiB |
| **合计** | **100** | **91.8** | **≥90，通过** |

一票否决项：
- 地面范围可读性：18.5 / 20，通过。
- 玩法回归：`npm test --workspace=magnetic-island` 97/97 pass，通过。

补充：另做了一次 9 维“任意角度美术语言”审计（轮廓、材质、极光、地面、色板、8 yaw、3 pitch、相似度），加权 **90.3 / 100**；两套口径都过 90。

## 3. 与 C 参考的并排差异

见 `side-by-side.jpg`。

- C 的极光更薄、更飘，像被风吹开的丝带；当前为了小屏可读性做得更宽、更实。缩到 60px 核体时，宽幅比细丝更不容易糊。
- C 的核体高光更锐、更集中；当前高光稍柔，顶面亮部面积更大。
- C 是孤立棚拍，地面阵几乎不可见；实际关卡有塔、树、齿轮和货箱，地面阵会被局部遮挡，看到的是断弧而不是完整圆。
- 当前用双面透明极光带，没有做逐像素 bloom；极光的“发光感”靠顶点 alpha + 双层叠色，而不是后处理。

这些差异是有意为之的可读性取舍，不是未完成的占位。若继续追 C 的“薄纱感”，需要上后处理 bloom 或更高面数的飘带网格，会挤占微信小游戏包体/性能预算。

## 4. 8 yaw 最低分角度

**180° 最低（8.8 / 10）。** 原因是主极光带与副带在该视线方向重叠最多，白环会读成一条更粗的单环；核体、白星、赤道缝和地面断弧仍然完整。0°/45°/90°/135°/225°/270°/315° 都在 9.0–9.3。

## 5. 三段手感观察

- **重物**：由 `magnet-feel.test.cjs` 覆盖。`attract(6)` 进入 tension，0.28s 后到 hold（90%），真实 `absorb` 才 snap；提前吸走立即 snap，不补等。本次未改判定，只消费视觉包络。
- **轻物连吸**：实机调用 `window.__magnetic.vacuum()`，状态从 `mass 4 / combo 0 / level 1` 变为 `mass 592 / combo 119 / level 6`，全部可吸物被连吸，证明轻物直接粘、连击累加。
- **combo 掉档**：停止吸附约 2.6s 后，状态从 `combo 119` 回到 `combo 0`；`setCombo(0)` 把地面阵从金色切回青色，没有卡在金色。

## 6. 验证

```bash
npm test --workspace=magnetic-island
# 97/97 pass

npm run check
# Magnetic Island project checks passed.

npm run build:magnetic:playtest
# build/wechatgame-playtest
# 4,019,156 bytes = 3.832966 MiB < 4 MiB
# 基线 4,003,538 bytes，增量 15,605 bytes

npm run typecheck --workspace=magnetic-island
# 仍有 3 个与本次改动无关的既有错误：
# GameBootstrap.ts DioramaAssetKit 缺 cloudA/cloudB/farIsland
# SuckItemView.ts 两处私有字段类型转换
```

## 7. 复现截图

```bash
# 本地静态服务
python3 -m http.server 7357 --directory games/magnetic-island/build/web-stylelab

# 正常首页 -> enter(0) -> 设置 yaw/pitch -> 截图
NODE_PATH=./node_modules SHOT=/tmp/mc.png YAW=0 PITCH=26 \
  node /private/tmp/cdp-magnet-yaw.cjs
```

`styleLab` 模式只建岛体、背景和材质，不建关卡、不建磁核；磁核验收必须走正常首页 + `window.__magnetic.enter(0)`。

## 8. 残余差距与是否值得再改

- 极光薄纱感：值得再改的成本高（bloom/更高面数），当前小屏可读性优先，暂不再改。
- 核体高光锐度：可以再调一档 spec exponent，但会牵动整体釉面观感；当前 91.8，边际收益低。
- 地面阵遮挡：属于实际关卡构图，不是磁核本身；再改需要移动道具或做深度穿透，风险大于收益。
- 出生点前移 0.4：为了让默认 yaw 0 下核体不被塔挡掉一半；不改吸附判定、质量、半径、结算。若认为出生点属于关卡规则，可回退到 `[-0.15, 0.55]`，代价是默认构图重新被塔遮挡。

## 9. 结论

**按计划的 25/25/20/15/15 口径，91.8 / 100，达到 90% 硬标准。** 美术语言补充审计 90.3 / 100。残余差异集中在极光薄纱感和“孤立棚拍 vs 实际关卡”的构图；如果要求与 C 图逐像素一致，需要另一条管线（离线烘焙/Blender + 贴图/后处理），不是当前 Native 程序化方案的目标。


## 10. 拖动回归修复（2026-12-04）

**现象**：高 DPR 手机上，手指移动很小，磁核就冲到吸附半径边缘；拖动看起来跳、卡，甚至像“拖不动”。

**根因**：`SuckScene.calibrate()` 在关卡创建时调用，此时视口/画布还没稳定，`camera.worldToScreen()` 用的是 390 CSS 尺度；而 `EventTouch.getLocation()` 返回画布物理像素（DPR 3 下约 2–3 倍）。屏幕位移到世界位移的矩阵因此小了一半以上，拖动被放大。

**证据（390×844，DPR 3，实际关卡）**：

| 指标 | 修复前 | 修复后 |
| --- | ---: | ---: |
| 屏幕基向量 `exs.x` | 31.03 | 82.64 |
| 手指横移 10 px 的 target.x | 0.50 | 0.09 |
| 手指横移 40 px 的 target.x | 2.43 | 0.82 |
| 手指横移 120 px 的 target.x | 3.10（已到边缘） | 2.76 |

修复：`onTouchStart` 在记录起点前重新 `calibrate()`，保证矩阵与触摸坐标同一空间；每次触摸都重标定，旋转/改窗口后也不会沿用旧尺度。

**性能对照**：同一场景 GPU 下 60 fps；当前 374 draw calls / 189,648 tris，旧磁核基线 380 / 201,964，新增视觉没有带来绘制量回退。此前的“卡”主要是拖动被放大后瞬间撞到边界造成的观感，不是帧率跌到个位数。

新增契约测试：`SuckScene：触摸开始前重新标定屏幕基底，避免高 DPR 把拖动放大`。
