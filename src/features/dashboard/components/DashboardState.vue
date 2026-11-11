<script setup>
defineProps({ type: { type: String, required: true }, message: { type: String, default: '' } })
defineEmits(['retry'])
</script>

<template>
  <div v-if="type === 'loading'" class="state state--loading" role="status" aria-live="polite">
    <span class="spinner" aria-hidden="true"></span><span>資料載入中</span>
  </div>
  <div v-else-if="type === 'error'" class="state" role="alert">
    <strong>資料暫時無法載入</strong><span>{{ message }}</span>
    <button type="button" @click="$emit('retry')">重新載入</button>
  </div>
  <div v-else class="state" role="status"><strong>目前沒有資料</strong><span>請稍後再回來查看。</span></div>
</template>

<style scoped lang="scss">
.state { display: grid; min-height: 20rem; padding: 2rem; place-content: center; justify-items: center; gap: 0.6rem; border-radius: 1rem; color: var(--color-text-muted); background: rgb(255 255 255 / 88%); text-align: center; }
.state strong { color: var(--color-text); font-size: 1.1rem; }
.state button { min-height: 2.75rem; margin-top: 0.5rem; padding: 0.5rem 1rem; border: 2px solid var(--color-primary-700); border-radius: 0.4rem; color: var(--color-primary-700); background: #fff; font-weight: 700; cursor: pointer; }
.state--loading { display: flex; min-height: 10rem; align-items: center; }
.spinner { width: 1.3rem; height: 1.3rem; border: 3px solid #b7d8d6; border-top-color: var(--color-primary-700); border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; border-color: var(--color-primary-700); } }
</style>
