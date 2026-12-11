# 集合通信算法介绍（/algo）

基于 **Vue 3 + Vite** 的交互式站点，包含两个页签：

1. **算法选择策略**（默认）：依据 `ops/*.yml` 规则，还原不同产品 / 算子 / 数据类型 / 集群规模 / 数据量 / 规约类型场景下，算子最终执行的算法、引擎与 executor，并绘制 netlayer 阶段管线图。
2. **集合通信算法**：图文并茂地介绍 HCCL 集合通信所使用的基础算法 **Mesh**、**Ring**、**NHR**、**RHD**、**NB**、**HD**、**Pairwise**，支持 AllReduce / ReduceScatter / AllGather / Reduce / Scatter / AlltoAll / BatchSendRecv 算子的通信步骤演示。

在线地址：<https://cann-hccl.github.io/algo>

## 功能

### 算法选择策略（selector）

- 选择框：产品类型 / 展开模式 / 集群规模（rank 滑杆）/ 算子类型 / 规约类型 / 数据类型 / 数据量（滑杆）
- 依据 `ops/*.yml` 做规则匹配（区间 `(a, b]`、数据类型 / reduce_op / op_expansion 等），命中后展示算法名、引擎、executor、模板与备注
- netlayer 阶段管线图：按 `stage.net_layer`（`0`=Server 内 / `1`=Server 间 / `2`=SuperPod 间 / `0/1`=跨 Server 内+Server 间）与 `stage.algo` 绘制执行编排——`parallel` 时同 phase 的多个 stage 并行（纵向堆叠）、其余用 `→` 表示串行
- 未命中时显示「未知算法」
- 新增算子 / 规则只需在 `ops/` 下增改 yml，无需改代码

### 集合通信算法（algo）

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
├── ops/                         # 算法选路规则表（yml，选路页的数据源）
│   ├── README.md
│   ├── allreduce.yml
│   ├── allgather.yml
│   └── ...                      # 其余算子各一个 yml
└── src/
    ├── main.js
    ├── App.vue                  # 双页签壳（默认「算法选择策略」）
    ├── style.css                # 全局样式（Ascend 社区配色）
    ├── common/
    │   └── meta.js              # 共享元数据：配色 + 各类枚举/标签映射
    ├── algo/                    # 页签二：集合通信算法演示
    │   ├── CollectiveDemo.vue   # 页面布局与参数控制（原 App.vue）
    │   ├── algo-spec.js         # 数据模型 / 通用算子 / 共享工具
    │   ├── components/
    │   │   ├── FlowViewer.vue   # SVG 流程图播放器（rank 节点 + 箭头）
    │   │   └── Icon.vue         # 内置 SVG 图标
    │   └── algorithms/
    │       ├── index.js         # 算法注册表 + 算子分发（getSteps）
    │       ├── mesh.js          # Mesh 算法（全互联）
    │       ├── ring.js          # Ring 算法（环形）
    │       ├── nhr.js           # NHR 算法（有向层次环）
    │       ├── rhd.js           # RHD 算法（递归折半 / 倍增，含非 2 的幂折叠）
    │       ├── nb.js            # NB 算法（非均匀 Bruck）
    │       ├── hd.js            # HD 算法（折半 / 倍增，仅 2 的幂）
    │       └── pairwise.js      # Pairwise 算法（逐对，仅 AlltoAll）
    └── selector/                # 页签一：算法选择策略（默认）
        ├── Selector.vue         # 输入框 + 命中结果 + 未命中提示
        ├── yml.js               # 构建期导入 ops/*.yml 并 yaml 解析
        ├── rules.js             # 区间解析 + 规则匹配 + 下拉选项派生
        └── components/
            └── StagePipeline.vue # netlayer 阶段管线图
```

## 扩展新算法 / 新算子

- **新增算法**：在 `src/algo/algorithms/` 下新建文件，导出
  `{ id, name, nameEn, tagline, complexity, topology, formula, description, features, allreduce, reducescatter, allgather }`，
  并在 `src/algo/algorithms/index.js` 中注册。层次类算法（NHR / RHD）可复用 `buildHierarchical`。
- **新增算子**：算法相关的算子实现为 `allreduce / reducescatter / allgather` 三个方法；算法无关的算子
  （AlltoAll / Reduce / Scatter / BatchSendRecv）在 `src/algo/algorithms/index.js` 的 `SHARED_OPS` 统一分发。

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
