# 微信小程序与小游戏开发

先读 [仓库入口](README.md)、[从零运行指南](docs/getting-started.md)、[目录与开发工具契约](docs/repository-layout.md) 和目标游戏的 `README.md`，确认项目类型、源码目录、构建产物及前置条件。当前仓库有两个独立 Cocos 工程：`games/breakfast-stall/` 与 `games/magnetic-island/`；小程序走 `app.json` 和原生 TypeScript，原生 2D 小游戏走 `game.js`、`game.json` 和 Canvas 2D。

## 当前工作区

- 早餐：可构建、可模拟器试玩的经营解谜原型，44 条纯规则测试。
- 磁力浮岛：五关磁力吞噬原型（`suck-1` 到 `suck-5`），97 条纯规则测试；磁核 C 方案视觉已内部验收，但真机手感/帧率仍需设备验收。
- 仓库根只做工作区编排，不是微信游戏入口；不要从根目录导入微信开发者工具，也不要把 `build/` 当源码。

## 必跑命令

```bash
# 仓库根；Node 24（>=24 <25）
npm test                 # 纯规则测试，不需要 Creator
npm run check            # 公共布局 + 各游戏检查
npm run typecheck        # 需 Creator 导入；磁力浮岛当前有 3 个既有错误

# 单游戏
npm test --workspace=magnetic-island
npm run typecheck --workspace=magnetic-island
npm run check --workspace=magnetic-island
npm run build:magnetic:playtest
npm run dev:cocos:magnetic
```

磁力浮岛 `typecheck` 的 3 个既有错误：`GameBootstrap.ts` 的 `DioramaAssetKit` 缺 `cloudA/cloudB/farIsland`；`SuckItemView.ts` 两处私有字段类型转换。不要把“97/97 规则测试通过”或“`npm run check` 通过”写成“类型检查通过”。

## 跨项目规则

- 微信编译、模拟器和真机预览使用 `wechatide-skill`。小游戏操作 Canvas，微信项目只传目标游戏实际构建产物目录，不能传仓库根。
- 修改 Cocos 游戏时编辑其 `games/<game-id>/assets/` 等源码。通过编辑器 MCP 读取场景和节点，先核对 `cocos://project/info` 对应目标工程。当前只有早餐工程自带可选的 `cocos-creator-mcp` 扩展；磁力浮岛没有随仓库提交该扩展，不要把早餐扩展、AppID、UUID 或场景复制过去。
- 验收至少包含一次本地编译和一次核心交互。3D 项目尽早真机验证启动、触控、帧率和切后台恢复；截图和日志需来自本次运行。
- 素材和 `.meta`、Creator UUID、启动页扩展必须整体保留；不得将历史设计/验收记录中的旧路径批量改写成新事实。
- 云操作先确认 EnvId 和用途。部署、上传、提审和发布按当前任务授权执行。账号凭证使用客户端本地存储或项目的 `.tooling/local/`。
- 版本化的构建、检查和素材维护脚本是稳定开发入口；`.tooling/local/`、随机 `/tmp` 快照及旧迁移驱动不得成为日常运行依赖。

## 磁力浮岛专项约束

- 磁核视觉目标是 **C · 流体核 + 极光外环**，任意角度美术语言按 90% 为硬标准；验收必须走实际关卡，不能用 `styleLab` 代替（`styleLab` 不建关卡、不建磁核）。
- 视觉改动不得改吸附判定、质量、半径、结算或关卡规则；若确实要动关卡数据，先确认是否属于用户要求。
- 高 DPR 触摸必须在 `SuckScene.onTouchStart` 记录起点前重新 `calibrate()`；触摸坐标是画布物理像素，不能沿用关卡创建时的 CSS 尺度。
- 微信试玩包当前 `4,019,162 bytes = 3.832972 MiB`，低于 4 MiB；调试包 6.488132 MiB 只用于模拟器。新素材上线前重新测包体和 draw calls。
- 日常只保留两个打包命令：`npm run build:magnetic`（模拟器调试）与 `npm run build:magnetic:playtest`（真机预览/提审），两者都写正式 AppID `wxfe75abd39720dee6`；`tools/build-wechatgame.cjs` 会拒绝 `touristappid` 产物。
- 磁核验收证据在 `docs/superpowers/specs/assets/magnetic-island/acceptance/magnet-core/`，报告含 8 yaw / 3 pitch、91.8 分自评和拖动修复数据。

## 多游戏目录约定

- 跨游戏只共享开发工具链，不共享云账号、排行榜、广告或通用玩法组件；不提前抽公共游戏框架。
- 公共脚本不得读取 `games/*/assets/`、游戏 AppID、Creator UUID 或启动页图片；这些身份由游戏自己检查。
- 目录划分优先，不要求所有 npm 依赖物理提升到根目录；共享 MCP 通过 Node 解析，不写死安装目录。
- 新增游戏、构建脚本或共享工具时按所有权更新文档：公共安装流程更新 README、从零教程、目录契约和本文件；AI/MCP 更新环境说明；进阶排障更新排障手册；单个游戏变化更新该游戏 README 与记录。
- 历史迁移资料集中在 [docs/archive/](docs/archive/README.md)，`docs/superpowers/` 按原任务约定保留；日常开发不要求先读这些资料。若文档、实际目录或计划不一致，先停止核对，不覆盖未提交改动，不自动扩大改动范围。
