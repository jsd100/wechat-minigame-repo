# 微信小游戏工作区

基于 npm workspaces 的微信小游戏 Monorepo。两个游戏各自拥有独立的 Cocos Creator 工程、AppID、素材、存档、构建配置和产物；仓库只共享开发、调试和 AI 工具链。

## 从这里开始

**新电脑或第一次接触本项目：阅读 [从零安装并运行指南](docs/getting-started.md)。**

该教程目前以《早点凑一单》为完整样例，覆盖 Cocos Creator 导入、构建微信包和模拟器交互。磁力浮岛可直接参考 [磁力浮岛开发说明](games/magnetic-island/README.md) 与 [试玩指南](games/magnetic-island/playtest-guide.md)。普通运行不要求 Node、MCP、Skills 或 Token；Node 24 只用于可选验证与进阶开发。

## 当前游戏

| 游戏 ID | 名称 | 当前阶段 | 工程与开发说明 |
| --- | --- | --- | --- |
| `breakfast-stall` | 《早点凑一单》 | 可构建、可模拟器试玩的经营解谜原型；44 条纯规则测试 | [早餐开发说明](games/breakfast-stall/README.md) |
| `magnetic-island` | 《磁力浮岛》 | **五关磁力吞噬原型**；磁核 C 方案视觉、97 条纯规则测试 | [磁力浮岛开发说明](games/magnetic-island/README.md) |

《磁力浮岛》当前可玩 `suck-1` 到 `suck-5`：散落的岛、拆哪条腿、石头挡路、选柱子、落岛。核心循环是拖动磁核吸金属、按累计质量升级磁力、触发结构塌落，最后把岛吸沉。磁核视觉采用“深青面片核 + 白色星点 + 双极光带 + 地面断弧魔法阵”，内部验收按计划口径 91.8/100、美术语言 90.3/100；这是自评结论，仍需真机最终验收。

每款游戏独立拥有 Creator 工程、AppID、素材、存档、构建配置和产物；游戏之间不共享云账号、排行榜、广告或通用玩法组件。**仓库根不是微信游戏入口。**

## 当前可验证状态（2026-12-04）

| 项目 | 结果 |
| --- | --- |
| 纯规则测试 | `npm test` 共 141 条：早餐 44 + 磁力浮岛 97，全部通过 |
| 公共布局检查 | `npm run check:layout` 通过 |
| 磁力浮岛工程检查 | `npm run check --workspace=magnetic-island` 通过 |
| 磁力浮岛微信试玩包 | `4,019,156 bytes = 3.832966 MiB`，低于 4 MiB |
| 磁力浮岛 release 包 | `3,493,084 bytes = 3.331 MiB` |
| 磁力浮岛引擎插件包 | `2,178,080 bytes = 2.077 MiB` |
| 磁力浮岛调试包 | `6,803,033 bytes = 6.488 MiB`，仅模拟器/开发用，不能直接真机预览 |
| 磁力浮岛 `typecheck` | 仍有 3 个既有错误：`GameBootstrap.ts` 缺 `cloudA/cloudB/farIsland`，`SuckItemView.ts` 两处私有字段类型转换；与本次文档和磁核改动无关 |

包体数字是本次本机构建结果，重新构建会变化；验收时重新测量，不要只抄表。`build/` 默认被忽略，不作为源码提交。

## 公共命令（可选验证）

仓库声明 Node 24（`>=24 <25`）。若终端里的 `node -v` 不是 24，先切换版本再执行完整验证；Node 22 即使能跑部分测试，也不作为验收环境。在仓库根执行：

```bash
npm ci
npm test
npm run check
```

`npm test` 运行纯规则测试，不需要 Creator；`npm run check` 包含公共布局与各游戏自己的检查。完整 `npm run typecheck` 需先由目标 Creator 完成导入并生成声明，且磁力浮岛当前有上述 3 个既有类型错误。

常用构建别名：

```bash
npm run build:breakfast
npm run build:magnetic
npm run build:magnetic:playtest
npm run dev:cocos:breakfast
npm run dev:cocos:magnetic
```

微信小游戏主包/小游戏代码包上限为 4 MiB。调试包只用于模拟器；需要真机预览或上传时使用 `build:magnetic:playtest`。磁力浮岛两个构建命令都写正式 AppID `wxfe75abd39720dee6`，构建脚本会拒绝 `touristappid` 产物。

## 目录边界

- `games/<game-id>/assets/`：游戏源码、场景、素材及 `.meta`；不是共享玩法包。
- `games/<game-id>/tools/`：该游戏的构建、类型检查、身份检查和素材脚本。
- `games/<game-id>/tests/`：纯规则测试及最小测试声明。
- `.tooling/`：共享 MCP、Skills、类型和自动化依赖；`.tooling/local/` 不提交。
- `docs/`：公共指南与历史资料；`docs/superpowers/` 保存设计与验收证据，不是日常命令入口。

## 文档导航

| 需要 | 文档 |
| --- | --- |
| 从零安装、构建与运行（早餐样例） | [从零运行指南](docs/getting-started.md) |
| 目录边界与新增游戏 | [目录与开发工具契约](docs/repository-layout.md) |
| 早餐专属构建、测试与验收 | [早餐开发说明](games/breakfast-stall/README.md) |
| 磁力浮岛五关、磁核视觉与试玩 | [磁力浮岛开发说明](games/magnetic-island/README.md) · [试玩指南](games/magnetic-island/playtest-guide.md) |
| 进阶排障与自动化测试 | [开发排障与测试手册](docs/开发排障与测试手册.md) |
| 可选 AI/MCP/Skills 与本机凭证 | [环境使用说明](环境使用说明.md) |
| 泛微信生态与 Cocos 资料 | [AI 开发资源手册](微信小程序与2D-3D小游戏AI开发资源手册.md) |
| 历史迁移资料 | [docs/archive/](docs/archive/README.md) |
| Agent 操作约束 | [AGENTS.md](AGENTS.md) |

## 共享工具与凭证

`.tooling/` 保存共享 MCP、Skills、微信类型和自动化依赖。根 `package-lock.json` 是工作区统一入口，采用 npm 默认物理提升，不强制嵌套；仓库不把 `pnpm-lock.yaml` 作为安装依据。

凭证、Token、模拟器数据、截图和 Creator 缓存保存在忽略的 `.tooling/local/`，不要提交，不得把历史随机目录作为运行依赖。部署、上传、提审、发布需另行授权。
