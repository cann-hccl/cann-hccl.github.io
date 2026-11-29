import {
  INPUT_VALUE,
  makeRanks,
  snapshot,
  fromValues,
  fromLists,
  reduceValues,
  allIds,
  shiftAlltoAll,
} from '../algo-spec.js'

export const ring = {
  id: 'ring',
  name: 'Ring',
  nameEn: 'Ring',
  tagline: '环形拓扑：每个 NPU 只与左右邻居通信',
  complexity: 'O(p)',
  topology: '星型 / 胖树拓扑下的环形互联',
  description:
    'Ring 算法把所有 NPU 首尾相连成环，每张卡有左邻居与右邻居，沿环逐跳完成数据交换与归约。',
  features: [
    '只与左右邻居通信，通信关系简单，抗网络拥塞',
    '通信步数与规模线性相关（O(p)），规模大时延迟较高',
    '适合节点数较少、数据量较大、网络存在拥塞的场景',
  ],
  steps(op, reduceType, n) {
    switch (op) {
      case 'allreduce':
        return ringAllReduce(reduceType, n)
      case 'allgather':
        return ringAllGather(n)
      case 'alltoall':
        return shiftAlltoAll(n)
    }
  },
}

function ringAllReduce(reduceType, n) {
  const steps = []
  const init = makeRanks(n)
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（fp32）`,
    edges: [],
    ranks: snapshot(init),
  })

  const vals = init.map(r => r.value)

  // 阶段一：沿环归约到 rank 0（标量场景，ReduceScatter 退化为向左邻居逐跳归约）
  for (let k = 1; k < n; k++) {
    const from = n - k
    const to = n - k - 1
    vals[to] = reduceValues([vals[to], vals[from]], reduceType)
    steps.push({
      title: `第 ${k} 步 · 归约（向左邻居）`,
      phase: 'reduce',
      note: `rank ${from} 把累计值发给左邻居 rank ${to}，rank ${to} 执行 ${reduceType} 归约`,
      edges: [{ from, to, kind: 'reduce' }],
      ranks: fromValues(vals, new Set([to])),
    })
  }

  // 阶段二：沿环广播（向右邻居）
  const total = vals[0]
  for (let k = 1; k < n; k++) {
    const from = k - 1
    const to = k
    vals[to] = total
    steps.push({
      title: `第 ${k + n - 1} 步 · 广播（向右邻居）`,
      phase: 'broadcast',
      note: `rank ${from} 把最终结果发给右邻居 rank ${to}`,
      edges: [{ from, to, kind: 'send' }],
      ranks: fromValues(vals, new Set([to])),
    })
  }

  return { steps, final: `每个 rank 得到 ${reduceType}(${Array(n).fill(INPUT_VALUE).join(', ')}) = ${total}` }
}

function ringAllGather(n) {
  const steps = []
  let lists = Array.from({ length: n }, () => [INPUT_VALUE])
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（fp32）`,
    edges: [],
    ranks: fromLists(lists),
  })

  // 每个 rank 把当前“最前沿”的一份数据发给右邻居，同时收到左邻居的数据并追加
  let frontier = Array(n).fill(INPUT_VALUE)
  for (let k = 1; k < n; k++) {
    const edges = []
    const nextLists = lists.map(l => l.slice())
    const nextFrontier = frontier.slice()
    for (let i = 0; i < n; i++) {
      const from = (i - 1 + n) % n
      const to = (i + 1) % n
      if (to === i) continue
      edges.push({ from: i, to, kind: 'send' })
      nextFrontier[i] = frontier[from]
      nextLists[i] = lists[i].concat([frontier[from]])
    }
    lists = nextLists
    frontier = nextFrontier
    steps.push({
      title: `第 ${k} 步 · 收集（向右邻居）`,
      phase: 'gather',
      note: '每个 rank 把当前数据发给右邻居，同时收到左邻居传来的数据并追加',
      edges,
      ranks: fromLists(lists, allIds(n)),
    })
  }

  return { steps, final: `每个 rank 收集到全部 ${n} 份数据 [${Array(n).fill(INPUT_VALUE).join(', ')}]` }
}