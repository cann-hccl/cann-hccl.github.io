import {
  reduceBlock,
  mergeBlock,
  cloneBlocks,
  snapshotBlocks,
  buildHierarchical,
  halvingReduceToRoot,
  halvingScatterFromRoot,
} from '../algo-spec.js'

export const nhr = {
  id: 'nhr',
  name: 'NHR',
  nameEn: 'Nonuniform Hierarchical Ring',
  tagline: '非均衡层次环：与 2 的幂次距离节点通信',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（有向层次环）',
  formula: '发送到 rank+2^k、接收自 rank−2^k（k=0,1,2,…）',
  description:
    'NHR 是非均衡的层次环：每步发送到 rank+2^k、接收自 rank−2^k，数据沿有向环流动并归约，通信步数为对数级。',
  compare: '有向层次环：发送到 rank+2^k；与 NB 同向、与 RHD 的蝶形对称交换不同。',
  features: [
    '有向环：第 k 步发送到 rank+2^k、接收自 rank−2^k',
    '通信步数为 ⌈log₂ p⌉，时延低',
    '非 2 的幂时通过“折叠 / 展开”保持最优性能',
  ],
  reducescatter(reduceType, n) {
    return buildHierarchical(n, reduceType, { rs: true }, nhrRSCore, nhrAGCore)
  },
  allgather(rt, n) {
    return buildHierarchical(n, null, { ag: true, gatherInit: true }, nhrRSCore, nhrAGCore)
  },
  reduce(reduceType, n) {
    return halvingReduceToRoot(reduceType, n)
  },
  scatter(rt, n) {
    return halvingScatterFromRoot(n)
  },
  allreduce(reduceType, n) {
    return buildHierarchical(n, reduceType, { rs: true, ag: true }, nhrRSCore, nhrAGCore)
  },
}

// 有向层次环归约（距离 1→2→4→…，发送到 rank+2^k）
function nhrRSCore(n, m, cur, reduceType, steps) {
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges = []
    const next = cloneBlocks(cur)
    const changed = new Set()
    for (let i = 0; i < m; i++) {
      const sendTo = (i + d) % m
      edges.push({ from: i, to: sendTo, kind: 'reduce' })
      for (let b = 0; b < n; b++) {
        if (((b >> k) & 1) === ((sendTo >> k) & 1)) {
          next[sendTo][b] = reduceBlock(next[sendTo][b], cur[i][b], reduceType)
        }
      }
      changed.add(i)
      changed.add(sendTo)
    }
    cur = next
    steps.push({
      title: `归约（距离 2^${k}）`,
      phase: 'reduce',
      note: `rank i 发送到 rank (i+${d})，接收自 rank (i−${d}) 并归约`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}

// 有向层次环收集（距离 …→2→1）
function nhrAGCore(n, m, cur, steps) {
  const K = Math.floor(Math.log2(m))
  for (let k = K - 1; k >= 0; k--) {
    const d = 1 << k
    const edges = []
    const next = cloneBlocks(cur)
    const changed = new Set()
    for (let i = 0; i < m; i++) {
      const sendTo = (i + d) % m
      edges.push({ from: i, to: sendTo, kind: 'send' })
      for (let b = 0; b < n; b++) {
        next[sendTo][b] = mergeBlock(next[sendTo][b], cur[i][b])
      }
      changed.add(i)
      changed.add(sendTo)
    }
    cur = next
    steps.push({
      title: `收集（距离 2^${k}）`,
      phase: 'gather',
      note: `rank i 发送到 rank (i+${d})，交换已归约的数据块`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}