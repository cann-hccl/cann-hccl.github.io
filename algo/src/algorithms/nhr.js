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

function largestPowerOf2(n) {
  let p = 1
  while (p * 2 <= n) p *= 2
  return p
}

export const nhr = {
  id: 'nhr',
  name: 'NHR',
  nameEn: 'Nonuniform Hierarchical Ring',
  tagline: '非均衡层次环：与 2 的幂次距离节点通信',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（递归折半 / 倍增）',
  description:
    'NHR 对 N 个节点构建生成树，每个 rank 与距离为 2 的幂次（1、2、4、…）的节点通信，把通信步数降到对数级。',
  features: [
    '与距离 2^k 的节点通信，通信步数为 ⌈log₂ p⌉，时延低',
    '最大流量集中在物理相邻节点之间，减少流量冲突',
    '非 2 的幂时通过“折叠 / 展开”保持最优性能',
  ],
  steps(op, reduceType, n) {
    switch (op) {
      case 'allreduce':
        return nhrAllReduce(reduceType, n)
      case 'allgather':
        return nhrAllGather(n)
      case 'alltoall':
        return shiftAlltoAll(n)
    }
  },
}

function nhrAllReduce(reduceType, n) {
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
  const m = largestPowerOf2(n)
  const extras = n - m
  let stepNo = 1

  // 折叠：把多余的 rank 并入 2 的幂次块
  if (extras > 0) {
    const edges = []
    const changed = new Set()
    for (let e = 0; e < extras; e++) {
      const from = m + e
      const to = e
      edges.push({ from, to, kind: 'reduce' })
      vals[to] = reduceValues([vals[to], vals[from]], reduceType)
      changed.add(to)
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 折叠（并入 2 的幂次块）`,
      phase: 'reduce',
      note: `非 2 的幂：把 rank ${m}~${n - 1} 的数据并入 rank 0~${extras - 1}`,
      edges,
      ranks: fromValues(vals, changed),
    })
  }

  // 递归倍增：与距离 2^k 的节点归约
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges = []
    const changed = new Set()
    const seen = new Set()
    for (let i = 0; i < m; i++) {
      const j = i ^ d
      if (j < m && !seen.has(i) && !seen.has(j)) {
        seen.add(i)
        seen.add(j)
        edges.push({ from: i, to: j, kind: 'reduce', both: true })
        const r = reduceValues([vals[i], vals[j]], reduceType)
        vals[i] = r
        vals[j] = r
        changed.add(i)
        changed.add(j)
      }
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 归约（距离 2^${k} = ${d}）`,
      phase: 'reduce',
      note: `rank i 与 rank (i ⊕ ${d}) 交换并执行 ${reduceType} 归约`,
      edges,
      ranks: fromValues(vals, changed),
    })
  }

  // 展开：把结果回传给多余的 rank
  if (extras > 0) {
    const edges = []
    const changed = new Set()
    const total = vals[0]
    for (let e = 0; e < extras; e++) {
      const from = e
      const to = m + e
      edges.push({ from, to, kind: 'send' })
      vals[to] = total
      changed.add(to)
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 展开（回传结果）`,
      phase: 'broadcast',
      note: `把归约结果回传给 rank ${m}~${n - 1}`,
      edges,
      ranks: fromValues(vals, changed),
    })
  }

  const total = vals[0]
  return { steps, final: `每个 rank 得到 ${reduceType}(${Array(n).fill(INPUT_VALUE).join(', ')}) = ${total}` }
}

function nhrAllGather(n) {
  const steps = []
  let lists = Array.from({ length: n }, () => [INPUT_VALUE])
  steps.push({
    title: '初始状态',
    phase: 'init',
    note: `每个 rank 的输入数据为 ${INPUT_VALUE}（fp32）`,
    edges: [],
    ranks: fromLists(lists),
  })

  const m = largestPowerOf2(n)
  const extras = n - m
  let stepNo = 1

  // 折叠：多余的 rank 把数据并入 2 的幂次块
  if (extras > 0) {
    const edges = []
    for (let e = 0; e < extras; e++) {
      const from = m + e
      const to = e
      edges.push({ from, to, kind: 'send' })
      lists[to] = lists[to].concat([INPUT_VALUE])
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 折叠（收集多余 rank）`,
      phase: 'gather',
      note: `rank ${m}~${n - 1} 把数据并入 rank 0~${extras - 1}`,
      edges,
      ranks: fromLists(lists, allIds(n)),
    })
  }

  // 递归倍增的逆过程：与距离 2^k 的节点交换各自已收集的数据（距离从大到小）
  const K = Math.floor(Math.log2(m))
  for (let k = K - 1; k >= 0; k--) {
    const d = 1 << k
    const edges = []
    const seen = new Set()
    for (let i = 0; i < m; i++) {
      const j = i ^ d
      if (j < m && !seen.has(i) && !seen.has(j)) {
        seen.add(i)
        seen.add(j)
        edges.push({ from: i, to: j, kind: 'send', both: true })
        const li = lists[i].slice()
        const lj = lists[j].slice()
        lists[i] = li.concat(lj)
        lists[j] = lj.concat(li)
      }
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 收集（距离 2^${k} = ${d}）`,
      phase: 'gather',
      note: `rank i 与 rank (i ⊕ ${d}) 交换各自已收集的数据`,
      edges,
      ranks: fromLists(lists, allIds(n)),
    })
  }

  // 展开：把全量数据回传给多余的 rank
  if (extras > 0) {
    const edges = []
    for (let e = 0; e < extras; e++) {
      const from = e
      const to = m + e
      edges.push({ from, to, kind: 'send' })
      lists[to] = lists[e].slice()
    }
    steps.push({
      title: `第 ${stepNo++} 步 · 展开（回传全量数据）`,
      phase: 'gather',
      note: `rank 0~${extras - 1} 把全量数据回传给 rank ${m}~${n - 1}`,
      edges,
      ranks: fromLists(lists, allIds(n)),
    })
  }

  return { steps, final: `每个 rank 收集到全部 ${n} 份数据 [${Array(n).fill(INPUT_VALUE).join(', ')}]` }
}