// 规则匹配与选项推导：把用户输入的 (soc, op, dtype, ranks, bytes, reduce_op)
// 在 yml 规则表里做「第一个命中者胜」，并派生下拉框可选项。
import { RULES, OPS } from './yml.js'
import {
  OP_ORDER,
  DTYPE_ORDER,
  REDUCE_OP_ORDER,
  SOC_LABELS,
} from '../common/meta.js'

// ---- 区间解析 ----
// 支持 "(a, b]" / "[a, b)" / "(0, 600K]" / "NA"；bytes 的 K/M/G/T 按 1024 进制。
const UNIT = { '': 1, B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 }

export function parseInterval(str) {
  if (str == null || str === 'NA') return null
  const m = /^([\[(])\s*([0-9.]+)\s*([KMGTB]?)\s*,\s*([0-9.]+)\s*([KMGTB]?)\s*([\])])$/.exec(str)
  if (!m) return null
  const [, open, lo, loU, hi, hiU, close] = m
  return {
    open,
    close,
    lo: parseFloat(lo) * (UNIT[loU] ?? 1),
    hi: parseFloat(hi) * (UNIT[hiU] ?? 1),
    raw: str,
  }
}

export function inInterval(value, str) {
  const it = parseInterval(str)
  if (!it) return true // NA / 无区间 = 通配
  if (typeof value !== 'number' || Number.isNaN(value)) return false
  const loOk = it.open === '(' ? value > it.lo : value >= it.lo
  const hiOk = it.close === ')' ? value < it.hi : value <= it.hi
  return loOk && hiOk
}

function listOf(v) {
  if (v == null) return null
  return Array.isArray(v) ? v : [v]
}

// list 值为 'NA' 或缺失 => 通配
function inList(input, v) {
  if (v == null) return true
  const arr = listOf(v)
  if (arr.includes('NA') || arr.includes(null)) return true
  if (input == null) return false
  return arr.includes(input)
}

function fmtList(v) {
  if (v == null) return '—'
  const arr = listOf(v)
  return arr.includes('NA') ? 'NA' : arr.join('/')
}

// ---- 算子列表（按规范顺序，未知算子追加到末尾）----
export const OPS_ORDERED = [
  ...OP_ORDER.filter((o) => OPS.includes(o)),
  ...OPS.filter((o) => !OP_ORDER.includes(o)),
]

function uniq(arr) {
  return [...new Set(arr)]
}
function flatMap(arr, fn) {
  return arr.flatMap(fn)
}

// 派生某个算子的可选输入项（全部来自 yml，规则增删后自动更新）
export function deriveOptions(op) {
  const rules = RULES[op] || []
  const socs = uniq(flatMap(rules, (r) => listOf(r.rule?.soc) || []))
  const dataTypes = uniq(
    flatMap(rules, (r) => listOf(r.rule?.data_type) || []).filter((t) => t !== 'NA' && t != null),
  )
  const reduceOps = uniq(flatMap(rules, (r) => listOf(r.rule?.reduce_op) || []).filter((t) => t != null))
  const rankIntervals = uniq(rules.map((r) => r.rule?.ranks).filter((s) => s && s !== 'NA'))
  const byteIntervals = uniq(rules.map((r) => r.rule?.bytes).filter((s) => s && s !== 'NA'))

  return {
    socs: uniq(Object.keys(SOC_LABELS).filter((s) => socs.includes(s))).concat(
      socs.filter((s) => !(s in SOC_LABELS)),
    ),
    dataTypes: DTYPE_ORDER.filter((t) => dataTypes.includes(t)).concat(
      dataTypes.filter((t) => !DTYPE_ORDER.includes(t)),
    ),
    reduceOps: REDUCE_OP_ORDER.filter((t) => reduceOps.includes(t)).concat(
      reduceOps.filter((t) => !REDUCE_OP_ORDER.includes(t)),
    ),
    rankIntervals,
    byteIntervals,
    hasData: dataTypes.length > 0,
    hasBytes: byteIntervals.length > 0,
    hasReduceOp: reduceOps.length > 0,
  }
}

// 匹配：返回 { rule } 或 { rule: null, fails }
export function matchRule(op, { soc, dataType, ranks, bytes, reduceOp }) {
  const rules = RULES[op]
  if (!rules || !rules.length) {
    return { rule: null, fails: [{ algo: `(no rule)`, issues: ['该算子无任何规则'] }] }
  }

  const fails = []
  for (const r of rules) {
    const c = r.rule || {}
    const issues = []
    if (!inList(soc, c.soc)) issues.push(`soc ∉ { ${fmtList(c.soc)} }`)
    if (c.data_type != null && !inList(dataType, c.data_type)) issues.push(`dtype ∉ { ${fmtList(c.data_type)} }`)
    if (c.ranks != null && !inInterval(ranks, c.ranks)) issues.push(`ranks ∉ ${c.ranks}`)
    if (c.bytes != null && !inInterval(bytes, c.bytes)) issues.push(`bytes ∉ ${c.bytes}`)
    if (c.reduce_op != null && !inList(reduceOp, c.reduce_op)) issues.push(`reduce_op ∉ { ${fmtList(c.reduce_op)} }`)
    if (!issues.length) return { rule: r }
    fails.push({ algo: r.algo, issues })
  }
  return { rule: null, fails }
}