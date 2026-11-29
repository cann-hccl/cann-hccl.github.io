import {
  INPUT_VALUE,
  makeRanks,
  snapshot,
  fromValues,
  reduceValues,
  shiftAlltoAll,
} from '../algo-spec.js'

export const mesh = {
  id: 'mesh',
  name: 'Mesh',
  nameEn: 'Full Mesh',
  tagline: '全互联拓扑：任意两个 NPU 直接通信',
  complexity: 'O(1)',
  topology: 'FullMesh 全连接拓扑',
  description:
    'Mesh 是 FullMesh 互联拓扑内的基础算法，任意两个 NPU 之间都能直接收发数据，一步完成通信，时延最低。',
  features: [
    '任意两两直连，并发利用双工链路的双向带宽',
    '通信步数最少（O(1)），但需要 p×(p-1) 条链路，资源开销大',
    '适合节点数较少、硬件为 FullMesh 互联的场景',
  ],
  steps(op, reduceType, n) {
    switch (op) {
      case 'allreduce':
        return meshAllReduce(reduceType, n)
      case 'allgather':
        return meshAllGather(n)
      case 'alltoall':
        return shiftAlltoAll(n)
    }
  },
}

function meshAllReduce(reduceType, n) {
  const steps = []
  const init = makeRanks(n)
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（fp32）`,
    edges: [],
    ranks: snapshot(init),
  })

  // 第 1 步：全互联归约 —— 所有 rank 并发把数据发给 rank 0
  const edges = []
  for (let i = 1; i < n; i++) edges.push({ from: i, to: 0, kind: 'reduce' })
  const total = reduceValues(init.map(r => r.value), reduceType)
  const vals = init.map(r => r.value)
  vals[0] = total
  steps.push({
    title: '第 1 步 · 归约（Reduce）',
    phase: 'reduce',
    note: `全互联下所有 rank 一步把数据发给 rank 0，rank 0 执行 ${reduceType} 归约`,
    edges,
    ranks: fromValues(vals, new Set([0])),
  })

  // 第 2 步：广播 —— rank 0 把结果并发广播
  const edges2 = []
  for (let i = 1; i < n; i++) edges2.push({ from: 0, to: i, kind: 'send' })
  const final = Array.from({ length: n }, (_, id) => ({ id, value: total, changed: id !== 0 }))
  steps.push({
    title: '第 2 步 · 广播（Broadcast）',
    phase: 'broadcast',
    note: 'rank 0 将归约结果并发广播给所有 rank',
    edges: edges2,
    ranks: final,
  })

  return { steps, final: `每个 rank 得到 ${reduceType}(${Array(n).fill(INPUT_VALUE).join(', ')}) = ${total}` }
}

function meshAllGather(n) {
  const steps = []
  const init = makeRanks(n)
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（fp32）`,
    edges: [],
    ranks: snapshot(init),
  })

  // 全互联：每个 rank 与其它每个 rank 交换一份数据，一步收集完成
  const edges = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      edges.push({ from: i, to: j, kind: 'send', both: true })
    }
  }

  const after = Array.from({ length: n }, (_, id) => ({
    id,
    value: Array(n).fill(INPUT_VALUE),
    changed: true,
  }))
  steps.push({
    title: '第 1 步 · 全互联收集',
    phase: 'gather',
    note: '每个 rank 与其它每个 rank 并发交换数据，一步收集到全部数据',
    edges,
    ranks: after,
  })

  return { steps, final: `每个 rank 收集到全部 ${n} 份数据 [${Array(n).fill(INPUT_VALUE).join(', ')}]` }
}