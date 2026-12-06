# Ascend 950 算法选择表

查"某个场景最终走哪个算法、什么编排"。按算子拆成一个个 yml。

## 约定

- `(a, b]` 表示 `a < x ≤ b`。`ranks` 是卡数，`bytes` 是单卡输入字节（`count × dtypeSize`）。
- **实测数据量上限**（`bytes` 上界即实测值，非推断）：allreduce/reduce/broadcast 到 **64M**（8p/16p 单卡）；reduce_scatter(_v) 8p 到 **128M**（总量 1G）、16p 到 **4M**；allgather/scatter/alltoall 及其 V 变体 8p 到 **8M**、16p 到 **4M**。send/recv/batch_send_recv 无 test 二进制、未实测（P2P 不走选路）。
- `op_expansion`：展开模式（输入维度）。`AI_CPU` = 默认（不设 `HCCL_OP_EXPANSION_MODE`）；`CCU_MS`/`CCU_SCHED` = 显式 `HCCL_OP_EXPANSION_MODE=CCU_*`。
- `engine`：实际落点引擎（`op_expansion` 映射结果；CCU 遇 int8/64bit/prod 或大数据量回退时 ≠ op_expansion）。
- `executor`：编排类型，决定 `stages` 的执行时序：
  - `sole` = 单模板（无并行/串行之分）。
  - `parallel` = **同一 `phase` 下的多个 net_layer 并行**（server内/server间 流水），**不同 `phase` 之间串行**（如 RS 完成后才 AG）。
  - `sequence` = 所有 stage **串行**（按列表顺序）。
- `stages`：统一扁平，每条 = `{phase, net_layer, algo, template}`，**列表顺序 = 拓扑序**。
  - `phase` = 子算子阶段（allreduce/reduce/broadcast 拆成 reduce_scatter/scatter + all_gather）；同一 `phase` 出现多个 `net_layer` 时，由 `executor` 决定并行还是串行。
  - `net_layer` = 拓扑层：`0` = 只 Server 内、`1` = 只 Server 间、`2` = 超节点间、`0/1` = 跨 Server 内 + Server 间（如 `SoleNHR` 单环）。
  - `algo` = 该层算法（mesh/nhr/mesh_concur/mesh_chunk…）；`template` = 该阶段模板。
- `note`：选路原理 + 执行过程一句话（如 `小数据量：OneShot 单阶段全归约`、`大数据量：两级并行 RS→AG`）。
- 引擎前缀：`Aicpu`→AICPU_TS、`Aiv`→AIV、`CcuMS`→CCU_MS、`CcuSched`→CCU_SCHED、`Dpu`→HOSTCPU（host DPU 卸载）。

## 选路一句话

不设展开模式时，A5 默认加速器 = AICPU_TS → 候选引擎 {AICPU_TS, HOSTCPU} → 硬过滤后 cost 最低者胜。
显式 `-a ccu_ms`/`-a ccu_sched`（或 `HCCL_OP_EXPANSION_MODE=CCU_*`）才走 CCU：候选 {CCU_MS, CCU_SCHED, AICPU_TS, HOSTCPU}，CCU 不支持 int8/64bit/prod 时自动回退 AICPU。

## 结论速览

- 8p（单 board，1 层）：默认 AICPU 小数据量 `SoleMesh`/`OneShot`（串行）→ 大数据量切 `Chunk`/`Concur`/`TwoShot`；allreduce >24M 切并行 `Concur`。
- 16p–64p（多 board，2 层）算法换 NHR：小数据量 `SoleNHR`（单环）→ 大数据量 `ParallelMeshNHR`（**两级并行** seg=4~8）。
- 64bit / prod 在多 board 下走专用 `Sequence*NHRAicpuReduce*`（串行多段），不走 SoleNHR/ParallelMeshNHR（后者排除 64bit/prod）。
- V 变体（allgather_v / reduce_scatter_v / alltoall_v / alltoall_vc）scale 无关，始终 `SoleMesh`，不换 NHR。
- `CCU_MS`/`CCU_SCHED`（显式展开）：小/中数据量走 `CcuMS*`/`CcuSched*`，大数据量 cost 劣于 AICPU 时回退 AICPU；CCU 不支持 int8/64bit/prod，一律回退 AICPU。16p+ CCU 无 2 层 MS 算法，`CCU_MS` 自动落 `CCU_SCHED`（SequenceMeshMesh/SoleNHR）。
- 128p+（跨 POD）因模拟器内存打满未实测。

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
