# 集合通信算法介绍（/algo）

基于 Vue 3 + Vite 的交互式站点，含两个页签：

1. **算法选择策略**（默认）：依据 `ops/*.yml` 规则，还原不同产品 / 算子 / 数据类型 / 集群规模 / 数据量 / 规约类型场景下的算法、引擎、executor，并绘制 netlayer 阶段管线。
2. **集合通信算法**：图文介绍 HCCL 基础算法（Mesh / Ring / NHR / RHD / NB / HD / Pairwise），并演示各算子的通信步骤。

在线地址：<https://cann-hccl.github.io/algo>

## 算法选择策略

- 输入：产品类型 / 展开模式 / 集群规模（rank 滑杆）/ 算子类型 / 规约类型 / 数据类型 / 数据量（滑杆）
- 规则匹配：`ops/*.yml`（区间 `(a, b]`、data_type / reduce_op / op_expansion 等），首个命中者胜
- 结果：算法名、引擎、executor、模板、备注，及 netlayer 阶段管线图（`parallel` 时同 phase 的阶段并行堆叠，其余串行）
- 未命中显示「未知算法」
- 新增算子 / 规则只需增改 `ops/*.yml`，无需改代码

## 集合通信算法

- 算法维度介绍 Mesh / Ring / NHR / RHD / NB / HD / Pairwise（原理 / 复杂度 / 适用场景）
- PPT 式流程图：上一页 / 下一页 / 自动播放，红箭头 = 归约，蓝箭头 = 数据发送
- 算子 / 算法 / ReduceType / Rank Size 可调

## 本地开发

```bash
cd algo
npm install
npm run dev       # http://localhost:5173/
npm run build     # 生产构建到 algo/dist
npm run preview   # 预览构建产物
```

构建 `base` 为 `/algo/`（对应 GitHub Pages 子路径）。

## 目录结构

```
algo/
├── ops/                # 选路规则表（yml，选路页数据源）
└── src/
    ├── App.vue         # 双页签壳
    ├── style.css       # 全局样式
    ├── common/meta.js  # 配色与枚举/标签映射
    ├── algo/           # 页签二：算法演示（algorithms/ 各基础算法 + components/）
    └── selector/       # 页签一：选路（Selector.vue / yml.js / rules.js / components/StagePipeline.vue）
```

## 扩展

- 新增算法：在 `src/algo/algorithms/` 下新建文件并在 `index.js` 注册（层次类算法可复用 `buildHierarchical`）
- 新增算子 / 选路规则：增改 `ops/*.yml`

## 部署

GitHub Actions（`.github/workflows/deploy.yml`）在推送到 `main` 后自动构建 `algo/` 并部署到 GitHub Pages；首次需在 Settings → Pages 将 Source 设为 GitHub Actions。
