# 0R-F 视觉收口与 90 红线复测包

- 日期：2026-12-06
- 状态：**BLOCKED** — 代码与证据已完成；3 秒盲测、3 人评分、真机性能尚未执行。
- 构建：Web `games/one-cut/build/web-mobile`；微信 `games/one-cut/build/wechatgame`（测试 AppID `wxfe75abd39720dee6`）。
- 目的：只验证三件事：起点提示是否真的在剑手、纸裂是否像撕纸、总分能否到 90。

## 本轮已修

1. **起点环根因**：`SpikeRoot` 没有 `UITransform`，旧代码 `this.root.getComponent(UITransform)` 返回 null，`anchorGhostToActors()` 在赋值前直接 return；所以之前所有起点坐标修改都没有生效。现在改用 `SpikeRoot.inverseTransformPoint()`，起点来自 `heroRoot.worldPosition + (64,336)`，微信 console 已出现 `SPIKE ghost anchor s=-112.0,-224.0 e=93.6,-82.6`。
2. **纸裂**：`paper_crack.png` 重画为更宽的暗缝 + 暖白纸唇 + 5 根分叉；shader lip 从 0.08 提到 0.58，`crackPane.scaleX=0.78`。120ms 不裂，200ms 才裂。
3. **提示可读性**：起点环、`按住起笔`、终点环、`松手` 都保留；起点现在落在右手剑柄附近。

## 证据

- `web-idle.png`：Web idle，起点环在剑手。
- `web-kill-120.png`：120ms，白闪/两半/纸屑/金刀光。
- `web-kill-200.png`：200ms，两半/核心碎片/厚纸裂/完美印章。
- `wechat-idle.png`：微信 592×1280 idle，起点环在剑手。
- `web-kill-200-30.jpg` / `web-idle-30.jpg`：30% 缩略图，用于“能否找到核心/动作”测试。

## 测试顺序

1. **5 人 3 秒盲测**：按 `3s-test.md`。不教、不解释，只看前 3 秒；≥4/5 说出“画线/滑动/砍/切”才过。
2. **3 人独立评分**：按 `reviewer-template.md`；用户 + 2 名未看过的人，同一构建、同一截图；平均 ≥90 且无维度 <80% 才过。
3. **30% 缩略图**：同一张 200ms 图缩到 30%，≥4/5 能找到敌人核心。
4. **真机性能**：按 `device-performance.md`；中低端安卓 ≥45fps、drawcall ≤80、主包 ≤4MB。

任何一项未做，都只能写“自评 90，待复测”，不能写 gate PASS。

## 当前自评

| 维度 | 权重 | 自评 |
| --- | ---: | ---: |
| A 造型/剪影 | 20 | 18 |
| B 水墨材质/纸感 | 15 | 13 |
| C 金线/朱砂 | 15 | 13 |
| D 构图/背景 | 15 | 14 |
| E 动画/打击 | 15 | 15 |
| F UI/字体/印章 | 10 | 9 |
| G 性能/小屏 | 10 | 8 |
| **总分** | **100** | **90** |

注意：G 的 8 是“真机未测按 80% 计”，不是实测通过；3 秒/3 人/30% 三项一票否决都还没有数据。
