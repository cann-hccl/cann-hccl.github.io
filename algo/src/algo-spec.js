// 集合通信算法演示 —— 共享常量与工具

// Ascend 社区配色（参考昇腾品牌视觉规范）
// 品牌红 Pantone 185C / 华为红：#C7000B；辅助深灰 #595757；链接深蓝（克莱因蓝）#002FA7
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

export const DATA_TYPE = 'fp32'
export const INPUT_VALUE = 2

// 支持的算子
export const OPERATORS = [
  { id: 'allreduce', label: 'AllReduce', desc: '所有 rank 得到全局归约结果' },
  { id: 'allgather', label: 'AllGather', desc: '所有 rank 收集到全部数据' },
  { id: 'alltoall', label: 'AlltoAll', desc: '数据在 rank 之间置换交换' },
]

// 归约类型（仅 AllReduce 使用）
export const REDUCE_TYPES = [
  { id: 'sum', label: 'sum（求和）' },
  { id: 'min', label: 'min（求最小值）' },
  { id: 'max', label: 'max（求最大值）' },
  { id: 'prod', label: 'prod（求乘积）' },
]

export const REDUCE_LABELS = Object.fromEntries(REDUCE_TYPES.map(r => [r.id, r.label]))

export function reduceValues(values, type) {
  if (!values.length) return INPUT_VALUE
  switch (type) {
    case 'min':
      return Math.min(...values)
    case 'max':
      return Math.max(...values)
    case 'prod':
      return values.reduce((a, b) => a * b, 1)
    case 'sum':
    default:
      return values.reduce((a, b) => a + b, 0)
  }
}

// 初始 rank 状态：每个 rank 一份数据（数字 2）
export function makeRanks(n) {
  return Array.from({ length: n }, (_, id) => ({ id, value: INPUT_VALUE }))
}

function cloneValue(v) {
  return Array.isArray(v) ? v.slice() : v
}

export function snapshot(ranks, changed) {
  return ranks.map(r => ({
    id: r.id,
    value: cloneValue(r.value),
    changed: changed ? changed.has(r.id) : false,
  }))
}

// 由“数值数组”生成 rank 快照
export function fromValues(values, changed) {
  return snapshot(values.map((v, id) => ({ id, value: v })), changed)
}

// 由“列表数组”生成 rank 快照（AllGather 场景）
export function fromLists(lists, changed) {
  return snapshot(lists.map((l, id) => ({ id, value: l })), changed)
}

export function allIds(n) {
  return new Set(Array.from({ length: n }, (_, i) => i))
}

// 数值 / 列表展示
export function fmtValue(value) {
  if (Array.isArray(value)) {
    if (value.length === 1) return String(value[0])
    if (value.length <= 4) return `[${value.join(', ')}]`
    return `[${value[0]} × ${value.length}]`
  }
  return String(value)
}

// 各算法通用的 AlltoAll：标量场景等价于一次置换（rank i -> rank (i+1) mod p）
export function shiftAlltoAll(n) {
  const steps = []
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（${DATA_TYPE}）`,
    edges: [],
    ranks: snapshot(makeRanks(n)),
  })

  const edges = []
  for (let i = 0; i < n; i++) {
    const to = (i + 1) % n
    if (to !== i) edges.push({ from: i, to, kind: 'send' })
  }

  const after = Array.from({ length: n }, (_, id) => ({ id, value: INPUT_VALUE, changed: true }))
  steps.push({
    title: '第 1 步 · 置换交换',
    phase: 'exchange',
    note: '标量场景：每个 rank 把自己的一份数据发给下一个 rank',
    edges,
    ranks: after,
  })

  return { steps, final: '每个 rank 得到来自上一个 rank 的一份数据' }
}