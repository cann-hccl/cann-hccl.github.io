# 集合通信算法介绍（/algo）

基于 **Vue 3 + Vite** 的交互式页面，图文并茂地介绍 HCCL 集合通信所使用的基础算法：
**Mesh**、**Ring**、**NHR**、**RHD**、**NB**、**HD**、**Pairwise**，支持 AllReduce / ReduceScatter / AllGather / Reduce / Scatter / AlltoAll / BatchSendRecv 算子的通信步骤演示。

在线地址：<https://cann-hccl.github.io/algo>

## 功能

- 算法维度介绍 Mesh / Ring / NHR / RHD / NB / HD / Pairwise（原理、复杂度、适用场景）
- PPT 式流程图：可上一页 / 下一页 / 自动播放，每一页对应一次通信步骤
- 发送 / 接收用箭头连线表示：红色箭头 = 归约（Reduce），蓝色箭头 = 数据传输（发送 / 收集 / 广播）
- 算子类型下拉：AllReduce / ReduceScatter / AllGather / Reduce / Scatter / AlltoAll / BatchSendRecv
- 算法类型下拉：Mesh / Ring / NHR / RHD / NB / HD / Pairwise（均始终可点，点击后自动跳到该算法支持的首个算子）
- ReduceType 下拉：sum / min / max / prod（仅 AllReduce / ReduceScatter / Reduce 生效，默认 sum）
- Rank Size 输入：`[1, 8]`，默认 8，表示单机内通信的 rank 数量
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
    ├── algo-spec.js            # 数据模型 / 通用算子 / 共享工具
    ├── components/
    │   ├── FlowViewer.vue      # SVG 流程图播放器（rank 节点 + 箭头）
    │   └── Icon.vue            # 内置 SVG 图标
    └── algorithms/
        ├── index.js            # 算法注册表 + 算子分发（getSteps）
        ├── mesh.js             # Mesh 算法（全互联）
        ├── ring.js             # Ring 算法（环形）
        ├── nhr.js              # NHR 算法（有向层次环）
        ├── rhd.js              # RHD 算法（递归折半 / 倍增，含非 2 的幂折叠）
        ├── nb.js               # NB 算法（非均匀 Bruck）
        ├── hd.js               # HD 算法（折半 / 倍增，仅 2 的幂）
        └── pairwise.js         # Pairwise 算法（逐对，仅 AlltoAll）
```

## 扩展新算法 / 新算子

- **新增算法**：在 `src/algorithms/` 下新建文件，导出
  `{ id, name, nameEn, tagline, complexity, topology, formula, description, features, allreduce, reducescatter, allgather }`，
  并在 `src/algorithms/index.js` 中注册。层次类算法（NHR / RHD）可复用 `buildHierarchical`。
- **新增算子**：算法相关的算子实现为 `allreduce / reducescatter / allgather` 三个方法；算法无关的算子
  （AlltoAll / Reduce / Scatter / BatchSendRecv）在 `src/algorithms/index.js` 的 `SHARED_OPS` 统一分发。

每个算子返回 `{ steps, final }`，其中每个 step 结构为：

```js
{
  title: '归约（…）',               // 步骤标题（自动加“第 i 步”前缀）
  phase: 'reduce',                  // init | reduce | broadcast | gather | exchange | scatter
  note: '一句话说明',
  edges: [{ from, to, kind }],      // kind: 'reduce' | 'send'
  ranks: [{ id, blocks, changed }], // blocks 为长度 n 的数组（数据块 {v,o} 或 null）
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
