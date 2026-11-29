# 集合通信算法介绍（/algo）

基于 **Vue 3 + Vite** 的交互式页面，图文并茂地介绍 HCCL 集合通信所使用的基础算法：
**Mesh**、**Ring**、**NHR**，支持 **AllReduce / AllGather / AlltoAll** 算子的通信步骤演示。

在线地址：<https://cann-hccl.github.io/algo>

## 功能

- 算法维度介绍 Mesh / Ring / NHR（原理、复杂度、适用场景）
- PPT 式流程图：可上一页 / 下一页 / 自动播放，每一页对应一次通信步骤
- 发送 / 接收用箭头连线表示：红色箭头 = 归约（Reduce），蓝色箭头 = 数据传输（发送 / 收集 / 广播）
- 算子类型下拉：AllReduce / AllGather / AlltoAll
- 算法类型下拉：Mesh / Ring / NHR
- ReduceType 下拉：sum / min / max / prod（仅 AllReduce 生效，默认 sum）
- Rank Size 输入：`[1, 16]`，默认 8，表示单机内通信的 rank 数量
- 输入数据统一为数字 `2`，数据类型固定为 `fp32`

## 本地开发

```bash
cd algo
npm install
npm run dev       # 开发服务器（访问 http://localhost:5173/）
npm run build     # 生产构建，输出到 algo/dist
npm run preview   # 本地预览构建产物
```

> 构建时 `base` 会使用 `/algo/`（与 GitHub Pages 子路径一致）；开发时从根路径 `/` 访问。

## 目录结构

```
algo/
├── index.html
├── vite.config.js
├── package.json
└── src/
    ├── main.js
    ├── App.vue                 # 页面布局与参数控制
    ├── style.css               # 全局样式（Ascend 社区配色）
    ├── algo-spec.js            # 算子/归约类型定义 + 通用工具
    ├── components/
    │   └── FlowViewer.vue      # SVG 流程图播放器（rank 节点 + 箭头）
    └── algorithms/
        ├── index.js            # 算法注册表
        ├── mesh.js             # Mesh 算法（全互联）
        ├── ring.js             # Ring 算法（环形）
        └── nhr.js              # NHR 算法（非均衡层次环）
```

## 扩展新算法 / 新算子

- **新增算法**：在 `src/algorithms/` 下新建文件，导出
  `{ id, name, nameEn, tagline, complexity, topology, description, features, steps(op, reduceType, n) }`，
  并在 `src/algorithms/index.js` 中注册。
- **新增算子**：在各算法文件的 `steps()` 中新增 `case` 分支即可；若算子对算法通用，
  可像 `shiftAlltoAll` 一样在 `algo-spec.js` 提供共享实现。

`steps()` 返回 `{ steps, final }`，其中每个 step 结构为：

```js
{
  title: '第 1 步 · …',       // 步骤标题
  phase: 'reduce',            // init | reduce | broadcast | gather | exchange
  note: '一句话说明',
  edges: [{ from, to, kind, both }],  // kind: 'reduce' | 'send'；both: 双向箭头
  ranks: [{ id, value, changed }],    // value 为数字或数组（AllGather）
}
```

## 部署

GitHub Actions 工作流位于 `.github/workflows/deploy.yml`：

1. 推送到 `main` 分支（或手动触发）后自动构建 `algo/` 并部署到 GitHub Pages。
2. 首次运行前，需在仓库 **Settings → Pages → Build and deployment → Source** 选择
   **GitHub Actions**（工作流中的 `configure-pages` 通常会代为开启）。
3. 所有 Action 均使用当前最新稳定版本（checkout@v7、setup-node@v7、
   configure-pages@v6、upload-pages-artifact@v5、deploy-pages@v5）。

## 配色

参考昇腾（Ascend）社区视觉风格：以白色为主，品牌红 `#C7000B`（Pantone 185C）、
黑 `#000000`、深灰 `#595757`、深蓝 `#002FA7`（克莱因蓝）为辅，简约克制。
