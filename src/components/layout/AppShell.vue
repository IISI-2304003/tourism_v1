<script setup>
import BrandSidebar from './BrandSidebar.vue'
import PrimaryNav from './PrimaryNav.vue'
defineProps({ dashboardStatus: { type: Object, default: null } })
</script>

<template>
  <div class="app-shell">
    <BrandSidebar :dashboard-status="dashboardStatus" />
    <div class="app-shell__content">
      <PrimaryNav />
      <slot />
    </div>
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  min-height: 100vh;
  background-color: #fff;
  background-image: url('/images/lighthouse-bg.png');
  background-position: left 20%;
  background-size: 100%;
  background-repeat: no-repeat;
  background-attachment: fixed;
}

.app-shell__content {
  min-width: 0;
  margin-left: 16.25rem;
}

@media (max-width: 74.99rem) {
  .app-shell__content {
    margin-left: 0;
  }
}

@media (max-width: 47.99rem),
(prefers-reduced-motion: reduce) {
  .app-shell {
    background-attachment: scroll;
  }
}
</style>
