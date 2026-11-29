<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { algorithms, algorithmsById } from './algorithms/index.js'
import { OPERATORS, REDUCE_TYPES, REDUCE_LABELS, DATA_TYPE, INPUT_VALUE } from './algo-spec.js'
import FlowViewer from './components/FlowViewer.vue'

// ---------- 状态 ----------
const op = ref('allreduce') // 算子类型
const algoId = ref('nhr') // 算法类型
const reduce = ref('sum') // 归约类型
const rankSize = ref(8) // rank 数量 [1, 16]
const stepIndex = ref(0)
const playing = ref(false)
let timer = null

const algo = computed(() => algorithmsById[algoId.value])
const result = computed(() => algo.value.steps(op.value, reduce.value, rankSize.value))
const steps = computed(() => result.value.steps)
const current = computed(() => steps.value[stepIndex.value])
const isReduceOp = computed(() => op.value === 'allreduce')
const stepCount = computed(() => Math.max(0, steps.value.length - 1)) // 不含“初始状态”

function resetPlayback() {
  stop()
  stepIndex.value = 0
}
watch([op, algoId, rankSize], resetPlayback)

function go(i) {
  stepIndex.value = Math.max(0, Math.min(steps.value.length - 1, i))
}
function first() { go(0) }
function prev() { go(stepIndex.value - 1) }
function next() { go(stepIndex.value + 1) }
function last() { go(steps.value.length - 1) }

function togglePlay() {
  if (playing.value) { stop(); return }
  playing.value = true
  timer = setInterval(() => {
    if (stepIndex.value >= steps.value.length - 1) { stop(); return }
    stepIndex.value++
  }, 1200)
}
function stop() {
  playing.value = false
  if (timer) { clearInterval(timer); timer = null }
}
onBeforeUnmount(stop)

const phaseLabel = computed(() => {
  const map = {
    init: '初始',
    reduce: '归约 Reduce',
    broadcast: '广播 Broadcast',
    gather: '收集 Gather',
    exchange: '交换 Exchange',
  }
  return map[current.value?.phase] || ''
})

function fmtRankSize(v) {
  let n = parseInt(v, 10)
  if (Number.isNaN(n)) return 8
  return Math.max(1, Math.min(16, n))
}
</script>

<template>
  <div class="page">
    <!-- 页头 -->
    <header class="hero">
      <div class="hero-badge">CANN HCCL · 官方博客</div>
      <h1 class="hero-title">集合通信算法介绍</h1>
      <p class="hero-sub">
        通过可交互的通信流程图，直观了解 <strong>Mesh</strong>、<strong>Ring</strong>、<strong>NHR</strong>
        算法在 AllReduce / AllGather / AlltoAll 算子中的通信步骤与数据流动。
      </p>
      <div class="hero-line" aria-hidden="true"></div>
    </header>

    <!-- 算法简介卡片 -->
    <section class="cards" aria-label="算法选择">
      <button
        v-for="a in algorithms"
        :key="a.id"
        class="card"
        :class="{ active: a.id === algoId }"
        type="button"
        @click="algoId = a.id"
      >
        <div class="card-head">
          <span class="card-name">{{ a.name }}</span>
          <span class="card-complexity">{{ a.complexity }}</span>
        </div>
        <div class="card-tagline">{{ a.tagline }}</div>
      </button>
    </section>

    <!-- 当前算法详解 -->
    <section class="algo-detail">
      <div class="algo-detail-head">
        <h2>{{ algo.name }} <span class="algo-en">{{ algo.nameEn }}</span></h2>
        <span class="chip">{{ algo.topology }}</span>
      </div>
      <p class="algo-desc">{{ algo.description }}</p>
      <ul class="algo-features">
        <li v-for="(f, i) in algo.features" :key="i">{{ f }}</li>
      </ul>
    </section>

    <!-- 控制面板 -->
    <section class="panel" aria-label="参数配置">
      <div class="controls">
        <label class="control">
          <span class="control-label">算子类型</span>
          <select v-model="op">
            <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.label }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label">算法类型</span>
          <select v-model="algoId">
            <option v-for="a in algorithms" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label">ReduceType</span>
          <select v-model="reduce" :disabled="!isReduceOp" :title="isReduceOp ? '' : '仅 AllReduce 使用归约类型'">
            <option v-for="r in REDUCE_TYPES" :key="r.id" :value="r.id">{{ r.label }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label">Rank Size</span>
          <input
            v-model.number="rankSize"
            type="number"
            min="1"
            max="16"
            step="1"
            @input="rankSize = fmtRankSize($event.target.value)"
          />
        </label>

        <div class="control static">
          <span class="control-label">数据类型</span>
          <span class="static-value">{{ DATA_TYPE }}</span>
        </div>

        <div class="control static">
          <span class="control-label">输入数据</span>
          <span class="static-value">{{ INPUT_VALUE }}</span>
        </div>
      </div>
      <p class="op-hint">当前算子：<strong>{{ OPERATORS.find(o => o.id === op).label }}</strong> — {{ OPERATORS.find(o => o.id === op).desc }}</p>
    </section>

    <!-- 流程图播放器 -->
    <section class="panel viewer" aria-label="算法流程图">
      <div class="viewer-head">
        <div class="step-title">
          <span class="phase">{{ phaseLabel }}</span>
          <span>{{ current.title }}</span>
        </div>
        <span class="step-count">{{ stepIndex }}/{{ stepCount }}</span>
      </div>

      <div class="viewer-note">{{ current.note }}</div>

      <div class="viewer-canvas">
        <FlowViewer :step="current" :rank-size="rankSize" />
        <div class="legend">
          <span class="legend-item"><i class="dot dot-red"></i>红色箭头：归约（Reduce）</span>
          <span class="legend-item"><i class="dot dot-blue"></i>蓝色箭头：数据传输（发送 / 收集 / 广播）</span>
          <span class="legend-item"><i class="dot dot-rank"></i>圆圈内数字为 rank 编号，下方为当前数据</span>
        </div>
      </div>

      <div class="player">
        <button class="btn" type="button" @click="first" :disabled="stepIndex === 0" title="第一步">⏮</button>
        <button class="btn" type="button" @click="prev" :disabled="stepIndex === 0" title="上一步">‹</button>
        <button class="btn btn-play" type="button" @click="togglePlay" :title="playing ? '暂停' : '播放'">
          {{ playing ? '⏸' : '▶' }}
        </button>
        <button class="btn" type="button" @click="next" :disabled="stepIndex >= stepCount" title="下一步">›</button>
        <button class="btn" type="button" @click="last" :disabled="stepIndex >= stepCount" title="最后一步">⏭</button>
      </div>
    </section>

    <!-- 结果 -->
    <section class="result" aria-label="最终结果">
      <div class="result-label">最终结果</div>
      <div class="result-value">{{ result.final }}</div>
    </section>

    <footer class="footer">
      <p>算法参考：HCCL 集合通信算法文档 · 仅作算法原理演示，不绑定具体硬件实现</p>
    </footer>
  </div>
</template>