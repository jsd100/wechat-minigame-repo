# 《磁力浮岛》开发说明

游戏 ID：`magnetic-island`。本目录拥有完整 Cocos Creator 3.8.8 LTS 工程、源码、素材、存档、AppID、构建配置和产物；不是共享玩法包。

当前状态：**三关原型阶段**（拆解—磁吸—重建玩法验证，题材为逐渐失控的奇幻机器岛）。设计依据见 [设计稿](../../docs/superpowers/specs/2026-12-01-magnetic-island-design.md)，原型范围见 [实施计划](../../docs/superpowers/plans/2026-12-02-magnetic-island-prototype.md)。原型期构建使用微信测试号（`touristappid`）；正式 AppID `wxfe75abd39720dee6` 在量产切换时写入构建配置。

## 工程与所有权

- `assets/`：场景、玩法、素材及对应 `.meta`；`assets/magnetic/core` 为不依赖引擎的纯逻辑，`assets/magnetic/levels` 为关卡数据，`assets/magnetic/runtime` 为引擎组件。
- `settings/`：Creator 工程设置。
- `tools/`：本游戏的构建、类型检查、身份检查和素材维护脚本。
- `tests/`：纯逻辑测试及最小测试声明。
- `build.wechatgame.json`：微信调试构建配置（测试号）；`build/wechatgame/` 为产物。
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
