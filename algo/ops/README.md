# Ascend 950 算法选择表

查"某个场景最终走哪个算法、什么编排"。按算子拆成一个个 yml，共 115 条规则。

## 约定

- `(a, b]` 表示 `a < x ≤ b`。`ranks` 是卡数。`2G` = 2147483648。
- **`bytes` = 传给 hccl_test 的 `-b`/`-e` 参数**（字节数，`count = -b / dtypeSize`）。到算子接口的换算：
  - **allreduce / reduce / broadcast**：不改写 `count`，算子单卡输入 = `bytes`（不除以 ranksize）。
  - **其余算子**（allgather / reduce_scatter / scatter / alltoall 及 V 变体）：`count = count / rank_size`，算子单卡输入 = `bytes / ranksize`（除以 ranksize）。
  - 即 `bytes = -b`；是否除 ranksize 是算子内部行为，查表无需关心。
- `op_expansion`：展开模式。`AI_CPU` = 默认（不设 `HCCL_OP_EXPANSION_MODE`）；`CCU_MS`/`CCU_SCHED` = 显式 `HCCL_OP_EXPANSION_MODE=CCU_*`。
- `engine`：实际落点引擎（CCU 遇 int8/64bit/prod 或大数据量回退时 ≠ op_expansion）。
- `executor`：编排类型，决定 `stages` 的时序：
  - `sole` = 单模板（无并行/串行之分）。
  - `parallel` = 同一 `phase` 下多个 net_layer 并行，不同 `phase` 之间串行。
  - `sequence` = 所有 stage 串行。
- `stages`：统一扁平，每条 = `{phase, net_layer, algo, template}`，列表顺序 = 拓扑序。
  - `net_layer`：`0` = 只 Server 内、`1` = 只 Server 间、`2` = 超节点间、`0/1` = 跨 Server 内 + Server 间（如 `SoleNHR` 单环）。
- 引擎前缀：`Aicpu`→AICPU_TS、`Aiv`→AIV、`CcuMS`→CCU_MS、`CcuSched`→CCU_SCHED。

## 选路原理

不设展开模式时，A5 默认加速器 = AICPU_TS → 候选 {AICPU_TS, HOSTCPU}，硬过滤后 cost 最低者胜。
显式 `-a ccu_ms`/`-a ccu_sched` 才走 CCU：候选 {CCU_MS, CCU_SCHED, AICPU_TS, HOSTCPU}；CCU 不支持 int8/64bit/prod 或大数据量时自动回退 AICPU（回退后算法同默认 `AI_CPU`）。16p+ 无 2 层 CCU_MS 算法，`ccu_ms` 自动落 `ccu_sched`。

## 实测结果（bytes = `-b`）

实测规模：8p(`118`)、16p(`11b2`)、32p(`11b4`)、64p(`11_64`)，soc=Ascend950DT；default(AI_CPU) 与 CCU 两个展开均全量覆盖。

### 默认展开（AI_CPU）

| 算子 | 8p | 16p | 32p | 64p |
|---|---|---|---|---|
| allreduce | OneShot≤960K → TwoShot≤24M → Concur | SoleNHR≤8M → ParallelMeshNHR | 同16p | 同16p |
| reduce | SoleMesh≤960K → TwoShot | SoleMesh≤256K → SoleNHR≤1M → ParallelMeshNHR | SoleMesh≤128K → SoleNHR≤2M → ParallelMeshNHR | SoleNHR≤8M → ParallelMeshNHR |
| broadcast | SoleMeshTwoShot | ParallelMeshNHR | 同16p | 同16p |
| allgather | SoleMesh≤16M → Concur | SoleNHR≤8M → ParallelMeshNHR | SoleNHR≤8M → ParallelMeshNHR | SoleNHR≤16M → ParallelMeshNHR |
| reduce_scatter | SoleMesh≤32M → Chunk | SoleNHR≤16M → ParallelMeshNHR | SoleNHR≤16M → ParallelMeshNHR | SoleNHR≤32M → ParallelMeshNHR |
| scatter | SoleMesh | SoleNHR≤256K → ParallelMeshNHR | ParallelMeshNHR | ParallelMeshNHR |
| alltoall | 单通道≤8M → 多通道 | 单通道≤32M → 多通道 | 单通道≤32M → 多通道 | 单通道≤64M → 多通道 |
| V 变体(allgather_v/reduce_scatter_v/alltoall_v/alltoall_vc) | SoleMesh | SoleMesh | SoleMesh | SoleMesh |

### CCU 展开（`ccu_ms`/`ccu_sched`）

| 算子 | 16p | 32p | 64p |
|---|---|---|---|
| allreduce | SoleMesh≤256K → Seq≤16M → AicpuParallel | 同16p | SoleMesh≤16K → Seq≤16M → AicpuParallel |
| reduce | SoleNHR≤4M → AicpuParallel | 同16p | SoleNHR≤8M → AicpuParallel |
| broadcast | SoleMesh≤4M → SoleNHR≤16M → AicpuParallel | 同16p | SoleMesh≤2M → SoleNHR(→64M) |
| allgather | SoleMesh≤16M → Seq≤64M → Parallel | SoleMesh≤16M → Seq≤64M → Parallel | Seq(≤128M) |
| reduce_scatter | SoleMesh≤128K → Seq → AicpuParallel | SoleMesh≤256K → Seq≤16M → AicpuParallel | SoleMesh≤128K → Seq≤32M → AicpuParallel |
| scatter | CcuSchedParallel≤4M → AicpuParallel | 同16p | CcuSchedParallel≤16M → AicpuParallel |
| alltoall | MultiLink | MultiLink | MultiLink |

> V 变体 CCU 与默认一致：始终 `SoleMesh`（alltoall_v/vc 16p+ 为 `MultiLink`）。

## 说明

- **64bit / prod**（fp64/int64/uint64 或 `reduce_op=prod`）：多 board 下不走 SoleNHR/ParallelMeshNHR，固定走 `Sequence*NHRAicpuReduce*`（串行多段）；8p 下走 `SoleMesh`。
- **2G 内无 Sequence 切换**：allgather/reduce_scatter 的 `SequenceMeshConcurNHR`/`SequenceMeshChunkConcurNHR` 由 `-b > 4G` 触发，超出"2G 以内"范围故不列；allreduce 同理 `-b > 4G`。
- **数据量区间依据**：算法切换为 cost 最低者胜；`util` 在 256M 封顶（`meshUbUtilTable_`），之后 cost 纯线性、winner 不再变化，故大 `-b` 区间可外推。
- **小数据切点随卡数轻微漂移**（cost model `ratio=DEFAULT_RANK_SIZE/ranksize²`），如 reduce 16p 是 SoleMesh→SoleNHR→ParallelMeshNHR=256K/1M，64p 无 SoleMesh、SoleNHR→ParallelMeshNHR≈8M。
- **数据类型**：fp32 扫描代表非 64bit（cost 只按字节量纲）；int8 触发 CCU 回退，64bit/prod 走上述专有路径。
- **未覆盖**：128p（2 POD），hccl-vm 模拟 128 设备超出运行环境内存上限，未实测。

## 文件

| 文件 | 算子 |
|---|---|
| `allreduce.yml` | AllReduce |
| `allgather.yml` | AllGather |
| `allgather_v.yml` | AllGatherV |
| `reduce_scatter.yml` | ReduceScatter |
| `reduce_scatter_v.yml` | ReduceScatterV |
| `broadcast.yml` | Broadcast |
| `scatter.yml` | Scatter |
| `reduce.yml` | Reduce |
| `alltoall.yml` | AllToAll |
| `alltoall_v.yml` | AllToAllV |
| `alltoall_vc.yml` | AllToAllVC |
| `barrier.yml` | Barrier |
| `batch_send_recv.yml` | BatchSendRecv |
| `send.yml` | Send |
| `recv.yml` | Recv |
