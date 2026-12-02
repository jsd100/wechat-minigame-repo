# 《磁力浮岛》开发说明

游戏 ID：`magnetic-island`。本目录拥有完整 Cocos Creator 3.8.8 LTS 工程、源码、素材、存档、AppID、构建配置和产物；不是共享玩法包。

当前状态：**三关原型阶段**（拆解—磁吸—重建玩法验证，题材为逐渐失控的奇幻机器岛）。设计依据见 [设计稿](../../docs/superpowers/specs/2026-12-01-magnetic-island-design.md)，原型范围见 [实施计划](../../docs/superpowers/plans/2026-12-02-magnetic-island-prototype.md)。原型期构建使用微信测试号（`touristappid`）；正式 AppID `wxfe75abd39720dee6` 在量产切换时写入构建配置。

## 工程与所有权

- `assets/`：场景、玩法、素材及对应 `.meta`；`assets/magnetic/core` 为不依赖引擎的纯逻辑，`assets/magnetic/levels` 为关卡数据，`assets/magnetic/runtime` 为引擎组件。
- `settings/`：Creator 工程设置。
- `tools/`：本游戏的构建、类型检查、身份检查和素材维护脚本。
- `tests/`：纯逻辑测试及最小测试声明。
- `build.wechatgame.json`：微信调试构建配置（测试号，debug 开）；`build.wechatgame.playtest.json`：试玩包配置（非 debug、引擎模块裁剪）；`build/` 为产物（不入库）。
- `settings/v2/packages/engine.json`：引擎模块白名单，只保留渲染/UI/Tween 相关模块；新增依赖物理、动画、粒子等功能时必须同步开启，否则构建产物缺模块。
- 原型不引入 Cocos 物理模块；所有运动由 Tween 或自写轻量位移实现；结构判定为离散规则。

## 稳定入口

从仓库根运行：

```bash
npm run test --workspace=magnetic-island
npm run typecheck --workspace=magnetic-island
npm run check --workspace=magnetic-island
npm run build:magnetic
npm run dev:cocos:magnetic
```

### 纯规则测试

`npm run test --workspace=magnetic-island` 只依赖提交源码、npm 依赖和 `tests/types/cc.d.ts`，不需要 Creator。`tests/types/cc.d.ts` 只声明被测纯逻辑模块实际引用的类型，不是引擎替身。

### 完整 Cocos 类型检查

先运行 `npm run dev:cocos:magnetic`，等待 Creator 完成工程导入并生成 `temp/declarations/cc.d.ts`，再运行 `npm run typecheck --workspace=magnetic-island`。

### 工程检查

`npm run check --workspace=magnetic-island` 检查工程 UUID、Creator 版本、测试号 AppID 与配置中不出现其他游戏的身份。

## 试玩包

`npm run build:magnetic:playtest` 生成 `build/wechatgame-playtest/`，操作说明、关卡思路与观察重点见 [试玩指南](playtest-guide.md)。

## 验收记录

### 2026-12-02 原型 Task 7–9（运行时、交互闭环、试玩包）

环境：Cocos Creator 3.8.8（便携版）、微信开发者工具模拟器（iPhone 竖屏 592×1280 截图）、Node 24.21。

| 项目 | 结果 |
|---|---|
| 纯规则测试 | `npm test --workspace=magnetic-island` 44/44 通过（含 controller-map 手势翻译 9 例） |
| 类型检查 | `npm run typecheck --workspace=magnetic-island` 0 错误 |
| 工程检查 | `npm run check` 全部通过 |
| 场景冒烟 | 第 1 关程序化场景加载，Console 0 error；整岛进画，HUD 位于顶部标题/状态与底部四按钮 |
| 交互闭环（模拟器真实触摸注入） | 点标记拆解 2 处 → 拖动两根梁装入 deck1/deck2 → 启动 → 环境压暗、装入件点亮 → 结算“区域恢复运转 / 拆解 2 处（最少 2 处）” → 下一关进入第 2 关 |
| 失败分支 | 第 2 关未装入直接启动 → 提示“未通过：未形成导通路径”，回到编辑态，结构保留 |
| 磁极 | 切换排斥模式后点选零件进入 repelled；空处滑动相机吸附到 45° |
| 试玩包 | `build:magnetic:playtest` 主包 2.56 MB（≤ 4 MB），模拟器 Console 0 error，通关流程与调试包一致 |

修复记录：builtin-standard effect 未被工程引用导致构建裁掉（场景 `standardEffect` 引用修复）；`pauseSystemEvents` 误用导致按钮永久失灵；连接标记被抬起零件遮挡（命中优先级改为标记优先）；通关后“下一关”被 busy 暂停。

未覆盖：真机帧率与触控、音效、存档；引擎分离（微信引擎插件）需账号侧授权后验证。

### 2026-12-02 视觉重做与手感修正（对齐设计稿 enamel-v1）

运行时新增 `assets/magnetic/runtime/visual/`：`material-lib`（贴图 + PBR 材质）、`geo-builder`（基本体合并成单 Mesh）、`model-kit`（格构梁 / 齿轮 / 铆钉搪瓷板 / 管道 / 钟面 / 格构风机塔 / 叶轮）、`island-kit`（草顶 / 岩石锥底 / 草丛 / 机器山 / 磁力光带）。贴图位于 `assets/resources/textures/`（512 JPEG + 256 透明 PNG）。

| 项 | 结果 |
|------|------|
| 画面 | 浅蓝渐变天空球、暖阳 + 阴影 + 环境光、草岩浮岛 + 草丛贴片 + 小花、黄铜格构风机塔 + 奶油帆叶、三色铆钉搪瓷板悬浮在塔身前方、塔基机器山（齿轮 / 滚轮 / 管道 / 搪瓷箱合并为少量 Mesh）、青色磁力光带 |
| 相机跟手 | 拖动中按像素实时旋转（整屏 150°），松手吸附 45° 档；模拟器注入触摸：100px → 25°、200px → 50.6°，松手吸附 45° |
| 拖动手感 | 低俯仰角下深度方向位移被压缩（`InputRouter.depthScale`），横竖灵敏度一致；120px 竖滑 ≈ 2.7 单位 |
| 吸附 | 改为水平（XZ）距离判定，悬浮零件可装入地面接口 |
| 回归 | 43/43 测试、typecheck 0 错误、`npm run check` 通过；第 1 关拆解 → 拖装 → 启动 → 结算 → 进入第 2 关；第 2 关 45° 视角渲染正常 |

踩坑记录：图片资源的 Texture2D 子资源路径是 `textures/<name>/texture`（直接用图片路径带 `Texture2D` 类型会静默返回 null）；贴图属性必须同时声明 `USE_ALBEDO_MAP` / `USE_EMISSIVE_MAP` 宏，`setProperty` 不会自动开启；无环境反射贴图时金属度 1.0 的黄铜会渲染成黑色；`primitives.torus` 默认平躺在 XZ 平面。

### 2026-12-02 界面与可读性重做（参考纪念碑谷：界面让位给场景）

针对“不知道哪些能点、界面杂乱、不知道玩法”三点：

- **可操作标识只有两种颜色**。可拆的连接点改为界面层的珊瑚红圆点（`HudController.syncBeacons`），永远画在场景之上，不会被塔架或零件挡住；拆下的零件发青光并上下浮动；接口圆环平时很暗，拖动时才亮起放大。磁力光带与岛底光晕不再是常驻装饰：只在有零件被拆下时出现。
- **布景压暗减量**。机器山改用背景黄铜（`brassDim`），件数 120 → 34，大箱体 16 → 9；可操作的梁加粗。
- **目标做成场景里的东西**（`visual/goal-prop.ts`）。桥类关卡：草地前沿有断桥，运输车停在缺口前，对岸有闸门；通关后闸门抬起、运输车驶过。导通类关卡：起点与终点之间有一段断开的导线，通关后亮起。进关时风叶乱转约 2.4 秒，表示设施失控。
- **界面精简**。顶部只留一句目标（`LevelData.brief`）和一行进度（“桥面 0/3”）；底部一个大“启动”、一个小“撤销”，左上角“重开”；常驻标题与“已拆 N 处”计数移除，改为开场约 2 秒的章节卡。“磁极”按钮只在存在散落零件的关卡出现（目前是第 2 关）。教学关（`coach: true`，第 1、2 关）在底部显示一行分步提示。
- **规则补充**：新增 `release` 动作。零件拖动后松手但没落进接口时回到“已拆下”状态，不再卡在手里（此前必须靠撤销或重开才能脱身）。松手位置也参与落点判定。

| 项 | 结果 |
|------|------|
| 自动检查 | 规则测试 44/44、typecheck 0 错误、`npm run check` 通过 |
| 场景冒烟 | 三关均加载，Console 0 error；拆解标记在任意视角可见 |
| 第 1 关闭环（模拟器触摸注入） | 点红色圆点拆下两根梁 → 拖到接口圆环（进度“桥面 1/3 → 2/3”）→ 启动 → 桥面点亮、运输车驶到对岸 → 结算“区域恢复运转” |
| 松手脱困 | 梁拖到接口外松手后回到“已拆下”，可再次拖动 |

未覆盖：真机帧率与触控；相机距离现在随视角平滑变化（正对时更近、斜角时略远），旋转时的推拉手感需真机确认；第 2 关的“磁吸会同时吸住碍事零件”目前只体现在散落零件挡住中继座，尚未实现多件同时被吸起。设计稿 90% 还原仍未达成。

### 2026-12-02 画面物料精简

去掉与玩法无关、且会盖住可操作零件的装饰：机器山的 34 件齿轮/滚轮/管道小件、钟面、岛外 5 块漂浮小石、环绕全岛的青色光带与岛底光晕。减量：草丛 220 → 90、小白花 70 → 20、风机塔斜撑改为隔层布置、叶轮去掉多余辐条与帆叶栅条。塔基只留 5 块大搪瓷箱（背景黄铜）。保留草顶、岩石底、岛缘、穹顶小屋、风机塔，以及全部玩法物件。

验证：typecheck 0 错误、Console 0 error；第 1 关与第 3 关截图确认塔架、可拆零件、接口、断桥完整可见。修复过程中曾误删风机塔塔架，已恢复。
