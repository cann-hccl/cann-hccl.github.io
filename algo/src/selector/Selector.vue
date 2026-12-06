<script setup>
import { ref, computed, watch } from 'vue'
import { OPS_ORDERED, deriveOptions, matchRule } from './rules.js'
import { SOC_LABELS, DTYPE_LABELS, REDUCE_OP_LABELS, OP_EXPANSION_LABELS, BYTE_UNITS, OP_LABELS } from '../common/meta.js'
import StagePipeline from './components/StagePipeline.vue'

// 输入状态
const soc = ref('Ascend950DT')
const opExpansion = ref('AI_CPU')
const op = ref('allreduce')
const dataType = ref('fp32')
const ranks = ref(16)
const bytesVal = ref(16)
const bytesUnit = ref('MB')
const reduceOp = ref('sum')

const options = computed(() => deriveOptions(op.value))
const bytes = computed(() => {
  const unit = BYTE_UNITS.find((u) => u.id === bytesUnit.value) || BYTE_UNITS[0]
  const n = Number(bytesVal.value)
  return Number.isFinite(n) && n >= 0 ? n * unit.factor : NaN
})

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

// 切换算子后，把各维度重置为该算子可用的默认值
watch(op, () => {
  const o = deriveOptions(op.value)
  if (!o.socs.includes(soc.value)) soc.value = o.socs[0]
  if (!o.opExpansions.includes(opExpansion.value)) opExpansion.value = o.opExpansions[0]
  dataType.value = o.dataTypes.includes('fp32') ? 'fp32' : o.dataTypes[0] || 'fp32'
  if (o.hasReduceOp) reduceOp.value = o.reduceOps.includes('sum') ? 'sum' : o.reduceOps[0]
}, { immediate: true })

// 保证 ranks 输入始终是合法正整数
function fmtRanks(v) {
  const n = parseInt(v, 10)
  if (Number.isNaN(n)) return 16
  return Math.max(1, n)
}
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
            <span class="control-label">集群规模（rank 数量）</span>
            <input
              v-model.number="ranks"
              type="number"
              min="1"
              step="1"
              @input="ranks = fmtRanks($event.target.value)"
            />
          </label>

          <label class="control">
            <span class="control-label">展开模式</span>
            <select v-model="opExpansion">
              <option v-for="e in options.opExpansions" :key="e" :value="e">{{ OP_EXPANSION_LABELS[e] || e }}</option>
            </select>
          </label>
        </div>

        <div class="sel-row">
          <label class="control">
            <span class="control-label">算子类型</span>
            <select v-model="op">
              <option v-for="o in OPS_ORDERED" :key="o" :value="o">{{ OP_LABELS[o] || o }}</option>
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
            <span class="bytes-field">
              <input v-model.number="bytesVal" type="number" min="0" step="1" class="bytes-num" />
              <select v-model="bytesUnit">
                <option v-for="u in BYTE_UNITS" :key="u.id" :value="u.id">{{ u.id }}</option>
              </select>
            </span>
          </label>

          <label v-if="options.hasReduceOp" class="control">
            <span class="control-label">规约类型</span>
            <select v-model="reduceOp">
              <option v-for="r in options.reduceOps" :key="r" :value="r">{{ REDUCE_OP_LABELS[r] || r }}</option>
            </select>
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
.result-meta code {
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: 4px;
  padding: 1px 6px;
}
.bytes-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.bytes-num {
  min-width: 90px;
}
.bytes-field select {
  min-width: 76px;
}
.bytes-field input,
.bytes-field select {
  font-family: inherit;
  font-size: 14px;
  color: var(--black);
  background: var(--white);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 8px 10px;
}
.bytes-field input:focus,
.bytes-field select:focus {
  outline: none;
  border-color: var(--red);
  box-shadow: 0 0 0 3px var(--red-soft);
}

.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.algo-name {
  font-size: 20px;
  font-weight: 800;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--black);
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