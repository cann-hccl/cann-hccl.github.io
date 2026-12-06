// 共享元数据：Ascend 品牌配色 + 算法选路页的标签/枚举映射。
// BRAND 与 style.css 里的 CSS 变量保持一致；demo 页（algo/algo-spec.js）独立持有同套色值。

export const BRAND = {
  red: '#C7000B',
  black: '#000000',
  gray: '#595757',
  blue: '#002FA7',
  line: '#E5E5E5',
  bg: '#F7F7F9',
  redSoft: '#FDEAEC',
  blueSoft: '#EEF1FB',
}

// ---- netlayer 层级（对应 yml 中 stage.level：0/1/2）----
export const LEVELS = [
  { id: 0, key: 'intra-server', label: 'Server 内', en: 'Intra-server', color: '#002FA7', soft: '#EEF1FB' },
  { id: 1, key: 'inter-server', label: 'Server 间', en: 'Inter-server', color: '#2F9E44', soft: '#EAF6ED' },
  { id: 2, key: 'inter-superpod', label: 'SuperPod 间', en: 'Inter-superpod', color: '#7C3AED', soft: '#F3EDFD' },
]
export const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]))

// ---- 阶段（对应 yml 中 stage.phase）----
export const PHASES = {
  allreduce: 'AllReduce',
  reduce_scatter: 'ReduceScatter',
  all_gather: 'AllGather',
  broadcast: 'Broadcast',
  reduce: 'Reduce',
  scatter: 'Scatter',
  all_to_all: 'AllToAll',
  barrier: 'Barrier',
  send: 'Send',
  recv: 'Recv',
  batch_send_recv: 'BatchSendRecv',
}

// ---- 底层算法（对应 stage.algo）----
export const ALGOS = {
  mesh: 'Mesh',
  nhr: 'NHR',
  ring: 'Ring',
  hd: 'HD',
  nb: 'NB',
  rhd: 'RHD',
  pairwise: 'Pairwise',
}

// ---- 算子显示顺序与标签（顺序未列出的自动追加到末尾）----
export const OP_ORDER = [
  'allreduce',
  'reduce_scatter',
  'reduce_scatter_v',
  'allgather',
  'allgather_v',
  'broadcast',
  'reduce',
  'scatter',
  'alltoall',
  'barrier',
  'send',
  'recv',
  'batch_send_recv',
]
export const OP_LABELS = {
  allreduce: 'AllReduce',
  reduce_scatter: 'ReduceScatter',
  reduce_scatter_v: 'ReduceScatterV',
  allgather: 'AllGather',
  allgather_v: 'AllGatherV',
  broadcast: 'Broadcast',
  reduce: 'Reduce',
  scatter: 'Scatter',
  alltoall: 'AlltoAll',
  barrier: 'Barrier',
  send: 'Send',
  recv: 'Recv',
  batch_send_recv: 'BatchSendRecv',
}

// ---- 数据类型规范顺序与标签（对应 yml 中 data_type）----
export const DTYPE_ORDER = ['fp16', 'bf16', 'fp32', 'fp64', 'int8', 'int16', 'int32', 'int64', 'uint64']
export const DTYPE_LABELS = {
  fp16: 'fp16',
  bf16: 'bf16',
  fp32: 'fp32',
  fp64: 'fp64',
  int8: 'int8',
  int16: 'int16',
  int32: 'int32',
  int64: 'int64',
  uint64: 'uint64',
}

// ---- 规约类型（对应 yml 中 reduce_op）----
export const REDUCE_OP_ORDER = ['sum', 'min', 'max', 'prod']
export const REDUCE_OP_LABELS = {
  sum: 'sum（求和）',
  min: 'min（最小值）',
  max: 'max（最大值）',
  prod: 'prod（乘积）',
}

// ---- 产品类型（对应 yml 中 soc）----
export const SOC_LABELS = {
  Ascend950PR: 'Ascend 950PR',
  Ascend950DT: 'Ascend 950DT',
}

// ---- 数据量单位（1024 进制，用于把用户输入折算成字节去匹配 bytes 区间）----
export const BYTE_UNITS = [
  { id: 'B', factor: 1 },
  { id: 'KB', factor: 1024 },
  { id: 'MB', factor: 1024 ** 2 },
  { id: 'GB', factor: 1024 ** 3 },
]
