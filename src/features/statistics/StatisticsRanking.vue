<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
  rows: { type: Array, required: true },
  noun: { type: String, required: true },
  unit: { type: String, required: true },
  denominator: { type: Number, default: null },
  initiallyExpanded: Boolean,
  scrollExpanded: Boolean,
  unknownRow: { type: Object, default: null },
})
const expanded = ref(props.initiallyExpanded)
const ranked = computed(() => [...props.rows].sort((a, b) => b.count - a.count))
const visible = computed(() => expanded.value ? ranked.value : ranked.value.slice(0, 5))
const maximum = computed(() => Math.max(1, ...props.rows.map(row => row.count)))
const hasPositiveRows = computed(() => props.rows.some(row => row.count > 0))
watch([() => props.rows, () => props.initiallyExpanded], () => { expanded.value = props.initiallyExpanded })
</script>

<template>
  <section :id="id" class="statistics-card ranking-card" :aria-labelledby="`${id}-heading`" tabindex="-1">
    <header>
      <h2 :id="`${id}-heading`">{{ title }}</h2>
      <span v-if="denominator !== null">刊登母數 {{ denominator.toLocaleString() }} 筆</span>
      <span v-else>整併房源（個）</span>
    </header>
    <ul v-show="visible.length && (expanded || hasPositiveRows)" :id="`${id}-rows`"
      :class="{ 'ranking-scroll': expanded && scrollExpanded }" :tabindex="expanded && scrollExpanded ? 0 : undefined"
      :aria-label="title">
      <li v-for="row in visible" :key="row.name">
        <span class="ranking-name"><b v-if="row.mark" :style="{ '--platform-color': row.color }" aria-hidden="true">{{ row.mark }}</b>{{ row.name }}</span>
        <span class="ranking-track" aria-hidden="true"><i :style="{ width: `${row.count / maximum * 100}%`, backgroundColor: row.color }" /></span>
        <span class="ranking-count">{{ row.count.toLocaleString() }} {{ unit }}<span v-if="Number.isFinite(row.percentage)">（{{ row.percentage.toFixed(2) }}%）</span></span>
      </li>
    </ul>
    <p v-if="!hasPositiveRows && !unknownRow?.count" class="statistics-empty" role="status">無符合條件的資料</p>
    <p v-if="unknownRow?.count" class="unknown-county">{{ unknownRow.city }} {{ unknownRow.count.toLocaleString() }} {{ unit }}</p>
    <button v-if="rows.length > 5" type="button" class="ranking-toggle" :aria-controls="`${id}-rows`" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? `收合${noun}` : `查看全部${noun}` }} <span aria-hidden="true">{{ expanded ? '↑' : '→' }}</span>
    </button>
  </section>
</template>

<style scoped lang="scss">
.ranking-card { display: flex; flex-direction: column; }
.ranking-scroll { max-height: 18rem; overflow-y: auto; padding-inline-end: 0.4rem; }
.unknown-county { color: var(--color-text-muted); font-size: 0.9rem; }
ul { display: grid; gap: 0.65rem; padding: 0; margin: 1rem 0; list-style: none; }
li { display: grid; grid-template-columns: minmax(0, 8rem) minmax(0, 1fr) auto; align-items: center; gap: 0.65rem; min-height: 1.65rem; font-size: 0.9rem; }
.ranking-name { display: flex; align-items: center; gap: 0.45rem; overflow-wrap: anywhere; }
b { display: grid; place-items: center; flex: 0 0 1.55rem; height: 1.55rem; border-radius: 0.25rem; background: var(--platform-color); color: #172a41; font-size: var(--font-size-min); }
.ranking-track { height: 0.32rem; border-radius: 1rem; background: #edf0f2; }
.ranking-track i { display: block; height: 100%; border-radius: inherit; }
.ranking-count { white-space: nowrap; }
.ranking-count span { color: var(--color-text-muted); }
.ranking-toggle { margin-top: auto; min-height: 2.2rem; border: 1px solid var(--color-primary-500); border-radius: 0.4rem; color: var(--color-primary-700); background: white; font-size: 0.85rem; cursor: pointer; }
.ranking-toggle:hover { background: var(--color-primary-100); }
@media (max-width: 25rem) {
  li { grid-template-columns: minmax(0, 1fr) auto; }
  .ranking-track { grid-row: 2; grid-column: 1 / -1; }
}
</style>
