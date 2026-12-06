<script setup>
import { computed } from 'vue'
import { LEVEL_BY_ID, PHASES, ALGOS, BRAND } from '../../common/meta.js'

const props = defineProps({
  rule: { type: Object, required: true },
})

const stages = computed(() => props.rule.stages || [])

function levelOf(level) {
  return LEVEL_BY_ID[level] || { id: level, label: `Level ${level}`, color: BRAND.gray, soft: BRAND.bg }
}
function phaseOf(phase) {
  return PHASES[phase] || phase || '—'
}
function algoOf(algo) {
  return algo ? ALGOS[algo] || algo : '—'
}
</script>

<template>
  <div class="pipeline">
    <div class="pipeline-row">
      <template v-for="(st, i) in stages" :key="i">
        <article class="stage-card" :style="{ '--lv-color': levelOf(st.level).color, '--lv-soft': levelOf(st.level).soft }">
          <div class="stage-level">{{ levelOf(st.level).label }}</div>
          <div class="stage-phase">{{ phaseOf(st.phase) }}</div>
          <div class="stage-algo">{{ algoOf(st.algo) }}</div>
          <div class="stage-template" :class="{ empty: !st.template }">{{ st.template || '—' }}</div>
        </article>
        <div v-if="i < stages.length - 1" class="stage-arrow" aria-hidden="true">→</div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.pipeline {
  margin-top: 18px;
}
.pipeline-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 6px;
}
.stage-card {
  flex: 0 0 auto;
  min-width: 190px;
  background: var(--white);
  border: 1px solid var(--line);
  border-top: 3px solid var(--lv-color);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stage-level {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 700;
  color: var(--lv-color);
  background: var(--lv-soft);
  border-radius: 999px;
  padding: 2px 10px;
}
.stage-phase {
  font-size: 16px;
  font-weight: 800;
  color: var(--black);
}
.stage-algo {
  font-size: 13px;
  font-weight: 700;
  color: var(--blue);
}
.stage-template {
  font-size: 11px;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--gray);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 4px 8px;
  word-break: break-all;
}
.stage-template.empty {
  color: #aaa;
  font-style: italic;
}
.stage-arrow {
  align-self: center;
  font-size: 20px;
  color: var(--gray);
  flex: 0 0 auto;
}
</style>