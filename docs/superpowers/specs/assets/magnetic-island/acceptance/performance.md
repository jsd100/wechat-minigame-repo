# Task 8 性能测量 — 2026-12-03

## 结论

按计划的条件规则，**不实现小件簇**：styleLab 场景 56 个 MeshRenderer，低于 80 的阈值。

## 测量方法

- 构建：`build/web-stylelab`，Cocos Creator 3.8.8 web-mobile
- 运行时遍历 `cc.director.getScene()`，统计带 mesh 的 `MeshRenderer` 组件
- 未取得引擎 draw call 计数器：release 构建没有 `cc.profiler`，`director.root` 也没有暴露稳定的 draws 字段
- MeshRenderer 数是 draw call 的上限代理；实际会因材质/网格合批低于该值

## 数据

| 场景 | MeshRenderer / 组件数 | 说明 |
|---|---:|---|
| styleLab | 56 | 岛体 + 塔 + 齿轮 + 木箱 + 灌木 + 云 + 云海 + 背景 |
| 首页 | 67 | 含 UI、相机、岛屿装饰等全部节点组件 |

## 风险

- 首页 67 是组件总数，不是纯 MeshRenderer；实际渲染件更少。
- 真实吞噬关卡（220 件可吸物）未进入测量：CDP 点击开始按钮未切换场景，`magnetic.enter()` 也未观察到场景变化；下一轮用真机/模拟器补测。
- 若真机 draw calls >80，按计划回到 Task 8 实现 `SuckCluster`；当前不提前做。
