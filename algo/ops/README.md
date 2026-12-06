# Ascend 950 算法选择表

查"某个场景最终走哪个算法、什么编排"。按算子拆成一个个 yml。

## 约定

- `(a, b]` 表示 `a < x ≤ b`。`ranks` 是卡数，`bytes` 是单卡输入字节（`count × dtypeSize`）。
- `level`：0 = Server 内、1 = Server 间、2 = 超节点间。
- 引擎前缀：`Aicpu`→AICPU_TS、`Aiv`→AIV、`CcuMS`→CCU_MS、`CcuSched`→CCU_SCHED、`Dpu`→HOSTCPU（host DPU 卸载）。

## 选路一句话

默认 CCU_MS 展开 → 候选引擎 {CCU_MS, CCU_SCHED, AICPU_TS, HOSTCPU} → 硬过滤后 cost 最低者胜。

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
| `alltoall.yml` | AllToAll / AllToAllV / AllToAllVC |
| `barrier.yml` | Barrier |
| `batch_send_recv.yml` | BatchSendRecv |
| `send.yml` | Send |
| `recv.yml` | Recv |