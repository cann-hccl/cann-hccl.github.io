<script setup>
import { computed } from 'vue'
import { BRAND, fmtValue } from '../algo-spec.js'

const props = defineProps({
  step: { type: Object, required: true },
  rankSize: { type: Number, required: true },
})

const W = 760
const H = 520
const CX = W / 2
const CY = H / 2
const R = 185
const NODE_R = 24

const positions = computed(() => {
  const n = props.rankSize
  if (n === 1) return [{ x: CX, y: CY }]
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n
    return { x: CX + R * Math.cos(angle), y: CY + R * Math.sin(angle) }
  })
})

function seg(e) {
  const a = positions.value[e.from]
  const b = positions.value[e.to]
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const inset = NODE_R + 7
  const ux = dx / len
  const uy = dy / len
  return {
    x1: a.x + ux * inset,
    y1: a.y + uy * inset,
    x2: b.x - ux * inset,
    y2: b.y - uy * inset,
  }
}

function markerId(e) {
  return e.kind === 'reduce' ? 'url(#arrow-red)' : 'url(#arrow-blue)'
}

function strokeColor(e) {
  return e.kind === 'reduce' ? BRAND.red : BRAND.blue
}

function strokeWidth(e) {
  return e.kind === 'reduce' ? 2.2 : 1.8
}
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="flow-svg" role="img" aria-label="算法通信步骤图">
    <defs>
      <marker
        id="arrow-red"
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="8"
        markerHeight="8"
        orient="auto-start-reverse"
      >
        <path d="M0,0 L10,5 L0,10 Z" :fill="BRAND.red" />
      </marker>
      <marker
        id="arrow-blue"
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="8"
        markerHeight="8"
        orient="auto-start-reverse"
      >
        <path d="M0,0 L10,5 L0,10 Z" :fill="BRAND.blue" />
      </marker>
    </defs>

    <!-- 通信连线（箭头） -->
    <g>
      <line
        v-for="(e, i) in step.edges"
        :key="'e' + i"
        :x1="seg(e).x1"
        :y1="seg(e).y1"
        :x2="seg(e).x2"
        :y2="seg(e).y2"
        :stroke="strokeColor(e)"
        :stroke-width="strokeWidth(e)"
        :marker-end="markerId(e)"
        :marker-start="e.both ? markerId(e) : null"
      />
    </g>

    <!-- rank 节点 -->
    <g v-for="(r, i) in step.ranks" :key="'r' + i">
      <circle
        :cx="positions[i].x"
        :cy="positions[i].y"
        :r="NODE_R"
        :fill="r.changed ? BRAND.redSoft : '#FFFFFF'"
        :stroke="r.changed ? BRAND.red : BRAND.black"
        stroke-width="1.6"
      />
      <text
        :x="positions[i].x"
        :y="positions[i].y + 1"
        class="rank-id"
        text-anchor="middle"
        dominant-baseline="middle"
      >
        {{ i }}
      </text>
      <text
        :x="positions[i].x"
        :y="positions[i].y + NODE_R + 16"
        class="rank-val"
        text-anchor="middle"
      >
        {{ fmtValue(r.value) }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.flow-svg {
  width: 100%;
  height: auto;
  display: block;
}
.rank-id {
  font-size: 16px;
  font-weight: 700;
  fill: #000;
  font-family: 'Inter', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
}
.rank-val {
  font-size: 13px;
  font-weight: 600;
  fill: #595757;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
}
</style>