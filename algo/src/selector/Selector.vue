<script setup>
import { ref, computed, watch } from 'vue'
import { OPS_ORDERED, deriveOptions, matchRule } from './rules.js'
import { SOC_LABELS, DTYPE_LABELS, REDUCE_OP_LABELS, OP_EXPANSION_LABELS, OP_LABELS } from '../common/meta.js'
import StagePipeline from './components/StagePipeline.vue'

// 输入状态
const soc = ref('Ascend950DT')
const opExpansion = ref('AI_CPU')
const op = ref('allreduce')
const dataType = ref('fp32')
const ranks = ref(16)
const bytes = ref(16 * 1024 * 1024) // 16 MB
const reduceOp = ref('sum')

const options = computed(() => deriveOptions(op.value))

// 分段滑杆：离散档位，段间距非均匀（小值密集、大值拉开）
function nearestIndex(stops, value) {
  let best = 0
  let bd = Infinity
  stops.forEach((s, i) => {
    const d = Math.abs(s.value - value)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

// 集群规模分段（值 + 位置%）：小规模密集、大规模拉开
const rankStops = computed(() =>
  [
    { value: 2, pct: 0 },
    { value: 4, pct: 9 },
    { value: 8, pct: 20 },
    { value: 16, pct: 34 },
    { value: 32, pct: 62 },
    { value: 64, pct: 100 },
  ].filter((s) => s.value <= options.value.maxRanks),
)
const rankIndex = computed({
  get: () => nearestIndex(rankStops.value, ranks.value),
  set: (i) => {
    const stops = rankStops.value
    const s = stops[Math.max(0, Math.min(stops.length - 1, Math.round(i)))]
    if (s) ranks.value = s.value
  },
})

// 数据量分段（值 + 位置%）：B/KB 压缩、MB/GB 拉开
const bytesStops = computed(() => {
  const max = options.value.maxBytes
  const kb = 1024
  const mb = kb ** 2
  const gb = kb ** 3
  const list = [
    { value: 1, pct: 0 },
    { value: kb, pct: 6 },
    { value: mb, pct: 13 },
    { value: 4 * mb, pct: 22 },
    { value: 16 * mb, pct: 34 },
    { value: 64 * mb, pct: 50 },
    { value: 256 * mb, pct: 68 },
    { value: gb, pct: 84 },
  ].filter((s) => s.value < max)
  list.push({ value: max, pct: 100 })
  return list
})
const bytesIndex = computed({
  get: () => nearestIndex(bytesStops.value, bytes.value),
  set: (i) => {
    const stops = bytesStops.value
    const s = stops[Math.max(0, Math.min(stops.length - 1, Math.round(i)))]
    if (s) bytes.value = s.value
  },
})

// 当前段位置（自定义轨道/拇指用）
const rankPct = computed(() => rankStops.value[rankIndex.value]?.pct ?? 0)
const bytesPct = computed(() => bytesStops.value[bytesIndex.value]?.pct ?? 0)

const result = computed(() =>
  matchRule(op.value, {
    soc: soc.value,
    opExpansion: opExpansion.value,
    dataType: options.value.hasData ? dataType.value : null,
    ranks: ranks.value,
    bytes: options.value.hasBytes ? bytes.value : null,
    reduceOp: options.value.hasReduceOp ? reduceOp.value : null,
  }),
)

// 回退：选了 CCU_* 展开但实际落点引擎非其原生引擎
const FALLBACK_ENGINE = { CCU_MS: 'CCU_MS', CCU_SCHED: 'CCU_SCHED' }
const fallback = computed(() => {
  const r = result.value.rule
  if (!r) return false
  const want = FALLBACK_ENGINE[opExpansion.value]
  return want ? r.engine !== want : false
})

function fmtBytes(n) {
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  const s = v % 1 === 0 ? v.toFixed(0) : v.toFixed(2)
  return `${s}${units[i]}`
}

// 切换算子：重置各维度并夹紧到该算子的可用范围
watch(op, () => {
  const o = deriveOptions(op.value)
  if (!o.socs.includes(soc.value)) soc.value = o.socs[0]
  if (!o.opExpansions.includes(opExpansion.value)) opExpansion.value = o.opExpansions[0]
  dataType.value = o.dataTypes.includes('fp32') ? 'fp32' : o.dataTypes[0] || 'fp32'
  if (o.hasReduceOp) reduceOp.value = o.reduceOps.includes('sum') ? 'sum' : o.reduceOps[0]
  ranks.value = Math.min(Math.max(ranks.value, 2), o.maxRanks)
  if (o.hasBytes) bytes.value = Math.min(Math.max(bytes.value, 1), o.maxBytes)
}, { immediate: true })
</script>

<template>
  <div class="page">
    <header class="hero">
      <div class="hero-badge">CANN · HCCL</div>
      <h1 class="hero-title">算法选择策略</h1>
      <div class="hero-line" aria-hidden="true"></div>
    </header>

    <!-- 控制面板 -->
    <section class="panel" aria-label="参数配置">
      <div class="controls sel-controls">
        <div class="sel-row">
          <label class="control">
            <span class="control-label">产品类型</span>
            <select v-model="soc">
              <option v-for="s in options.socs" :key="s" :value="s">{{ SOC_LABELS[s] || s }}</option>
            </select>
          </label>

          <label class="control">
            <span class="control-label">展开模式</span>
            <select v-model="opExpansion">
              <option v-for="e in options.opExpansions" :key="e" :value="e">{{ OP_EXPANSION_LABELS[e] || e }}</option>
            </select>
          </label>

          <span v-if="options.hasReduceOp" class="control-spacer" aria-hidden="true"></span>

          <label class="control">
            <span class="control-label">集群规模（rank 数量）</span>
            <span class="slider-track">
              <span class="slider">
                <span class="slider-rail">
                  <span class="slider-fill" :style="{ width: rankPct + '%' }"></span>
                  <span class="slider-thumb" :style="{ left: rankPct + '%' }"></span>
                  <input v-model.number="rankIndex" type="range" min="0" :max="rankStops.length - 1" step="1" />
                </span>
                <span class="slider-val">{{ ranks }}p</span>
              </span>
              <span class="slider-scale">
                <span class="tick" style="left: 0%">2p</span>
                <span class="tick" style="left: 100%">{{ options.maxRanks }}p</span>
              </span>
            </span>
          </label>
        </div>

        <div class="sel-row">
          <label class="control">
            <span class="control-label">算子类型</span>
            <select v-model="op">
              <option v-for="o in OPS_ORDERED" :key="o" :value="o">{{ OP_LABELS[o] || o }}</option>
            </select>
          </label>

          <label v-if="options.hasReduceOp" class="control">
            <span class="control-label">规约类型</span>
            <select v-model="reduceOp">
              <option v-for="r in options.reduceOps" :key="r" :value="r">{{ REDUCE_OP_LABELS[r] || r }}</option>
            </select>
          </label>

          <label v-if="options.hasData" class="control">
            <span class="control-label">数据类型</span>
            <select v-model="dataType">
              <option v-for="t in options.dataTypes" :key="t" :value="t">{{ DTYPE_LABELS[t] || t }}</option>
            </select>
          </label>

          <label v-if="options.hasBytes" class="control">
            <span class="control-label">数据量</span>
            <span class="slider-track">
              <span class="slider">
                <span class="slider-rail">
                  <span class="slider-fill" :style="{ width: bytesPct + '%' }"></span>
                  <span class="slider-thumb" :style="{ left: bytesPct + '%' }"></span>
                  <input v-model.number="bytesIndex" type="range" min="0" :max="bytesStops.length - 1" step="1" />
                </span>
                <span class="slider-val">{{ fmtBytes(bytes) }}</span>
              </span>
              <span class="slider-scale">
                <span class="tick" style="left: 0%">1B</span>
                <span class="tick" style="left: 100%">{{ fmtBytes(options.maxBytes) }}</span>
              </span>
            </span>
          </label>
        </div>
      </div>
    </section>

    <!-- 命中结果 -->
    <template v-if="result.rule">
      <section class="panel result-panel" aria-label="命中结果">
        <div class="result-head">
          <div class="algo-name">{{ result.rule.algo }}</div>
          <div class="result-chips">
            <span v-if="fallback" class="chip chip-fallback">回退 {{ opExpansion }} → {{ result.rule.engine }}</span>
            <span class="chip chip-engine">{{ result.rule.engine }}</span>
            <span class="chip chip-exec">{{ result.rule.executor }}</span>
            <span v-if="options.hasReduceOp" class="chip">{{ reduceOp }}</span>
            <span v-if="options.hasData" class="chip">{{ dataType }}</span>
          </div>
        </div>
        <p class="result-note">{{ result.rule.note }}</p>
        <div class="result-meta">
          engine <code>{{ result.rule.engine }}</code> · executor <code>{{ result.rule.executor }}</code> ·
          数据量 <code>{{ fmtBytes(bytes) }}</code> · ranks <code>{{ ranks }}p</code>
        </div>
        <StagePipeline :rule="result.rule" />
      </section>
    </template>

    <!-- 未命中 -->
    <section v-else class="panel miss-panel" aria-label="未命中">
      <div class="miss-title">未知算法</div>
    </section>
  </div>
</template>

<style scoped>
.sel-controls {
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
}
.sel-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 22px;
  align-items: flex-end;
}
.control-spacer {
  flex: 0 0 auto;
  min-width: 150px;
}
.result-meta code {
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: 4px;
  padding: 1px 6px;
}
.slider-track {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.slider {
  display: flex;
  align-items: center;
  gap: 12px;
}
.slider-rail {
  position: relative;
  width: 200px;
  height: 20px;
}
.slider-rail::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 6px;
  border-radius: 999px;
  background: var(--line);
}
.slider-fill {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 6px;
  border-radius: 999px;
  background: var(--red);
}
.slider-thumb {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid var(--red);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}
.slider-rail input[type='range'] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: none;
  min-width: 0;
  background: transparent;
  opacity: 0;
  outline: none;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
.slider-scale {
  position: relative;
  width: 200px;
  height: 16px;
}
.slider-scale .tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 10px;
  color: var(--gray);
  line-height: 1;
  white-space: nowrap;
}
.slider-scale .tick:first-child {
  transform: none;
}
.slider-scale .tick:last-child {
  transform: translateX(-100%);
}
.slider-val {
  flex: 0 0 auto;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  font-size: 13px;
  font-weight: 800;
  color: var(--blue);
  line-height: 1;
}

.chip-fallback {
  color: #92400e;
  border-color: #f59e0b;
  background: #fef3c7;
  font-weight: 700;
}

.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.algo-name {
  font-size: 22px;
  font-weight: bold;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--red);
  word-break: break-all;
}
.result-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  font-size: 12px;
  color: var(--gray);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 3px 10px;
}
.chip-engine {
  color: var(--blue);
  border-color: var(--blue);
  background: var(--blue-soft);
  font-weight: 700;
}
.chip-exec {
  color: var(--red);
  border-color: var(--red);
  background: var(--red-soft);
  font-weight: 700;
}
.result-note {
  margin: 12px 0 8px;
  font-size: 14px;
  color: var(--gray);
}
.result-meta {
  font-size: 13px;
  color: var(--gray);
}

.miss-panel {
  border-left: 4px solid var(--red);
}
.miss-title {
  font-size: 18px;
  font-weight: 800;
  color: var(--red);
}
</style>