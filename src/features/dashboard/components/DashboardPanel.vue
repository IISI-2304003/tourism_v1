<script setup>
import AppIcon from '@/components/common/AppIcon.vue'

defineProps({ title: { type: String, required: true }, icon: { type: String, default: 'home' } })
</script>

<template>
  <section class="panel" :class="{ 'panel--with-footer': $slots.footer }">
    <header class="panel__header">
      <span class="panel__icon" aria-hidden="true"><AppIcon :name="icon" /></span>
      <h2>{{ title }}</h2>
      <slot name="actions" />
    </header>
    <div class="panel__body"><slot /></div>
    <footer v-if="$slots.footer" class="panel__footer"><slot name="footer" /></footer>
  </section>
</template>

<style scoped lang="scss">
.panel { height: 100%; overflow: hidden; border-radius: 1rem; background: rgb(255 255 255 / 95%); box-shadow: var(--shadow-card); }
.panel__header { display: flex; min-height: 3.65rem; margin: 0 1.35rem; padding: 1rem 0 0.72rem; align-items: center; gap: 0.55rem; border-bottom: 1px solid #d9dfde; }
.panel__header h2 { margin: 0; color: #242d2c; font-size: 1.05rem; line-height: 1.35; }
.panel__icon { display: grid; width: 1.6rem; height: 1.6rem; place-items: center; border-radius: 50%; color: #ff761c; background: #fff3e8; }
.panel__icon :deep(svg) { width: 0.95rem; height: 0.95rem; }
.panel__body { min-height: 0; }
.panel--with-footer { display: flex; flex-direction: column; height: auto; }
.panel__footer { margin-top: auto; padding: 0.7rem 1.35rem 1rem; }
.panel__footer :deep(.panel-link) {
  display: flex;
  width: 100%;
  min-height: 2.35rem;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.38rem;
  border: 1px solid var(--color-primary-500);
  border-radius: 0.4rem;
  background: transparent;
  color: var(--color-primary-600);
  font-size: max(0.78rem, 12px);
  font-weight: 700;
  text-align: center;
  text-decoration: none;
}
.panel__footer :deep(a.panel-link:hover) { background: var(--color-primary-100); }
.panel__footer :deep(.panel-link:disabled) { opacity: 0.65; }
</style>
