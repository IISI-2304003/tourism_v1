<script setup>
defineProps({
  name: { type: String, required: true },
})
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <template v-if="name === 'home'">
      <path d="M3 10.8 12 3l9 7.8v9.7a.5.5 0 0 1-.5.5H15v-6H9v6H3.5a.5.5 0 0 1-.5-.5z" />
    </template>
    <template v-else-if="name === 'patrol'">
      <path d="M4 5h8v2H4zm0 6h6v2H4zm0 6h5v2H4z" />
      <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" d="m14.5 15.5 5 5M17 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Z" />
    </template>
    <template v-else-if="name === 'analysis'">
      <path fill="none" stroke="currentColor" stroke-width="2" d="M4 3h16a1 1 0 0 1 1 1v16H3V4a1 1 0 0 1 1-1Z" />
      <path d="M6 13h3v5H6zm5-4h3v9h-3zm5 2h3v7h-3z" />
    </template>
    <template v-else-if="name === 'search'">
      <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" d="m16.5 16.5 4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />
    </template>
    <template v-else-if="name === 'alert'">
      <path d="M3 10v4h3l5 4V6l-5 4zm10-2.8v9.6a5 5 0 0 0 0-9.6M18.5 5 20 3.5m-1.5 15L20 20m-2-8h3" />
    </template>
    <template v-else-if="name === 'shield'">
      <path d="M12 2 4 5v6c0 5.1 3.4 9.5 8 11 4.6-1.5 8-5.9 8-11V5zm3.6 7.7-4.4 4.5-2.8-2.8 1.4-1.4 1.4 1.4 3-3.1z" />
    </template>
    <template v-else>
      <path d="M4 20V9h4v11zm6 0V4h4v16zm6 0V7h4v13z" />
      <path fill="none" stroke="currentColor" stroke-width="2" d="M2 21h20" />
    </template>
  </svg>
</template>

<style scoped>
svg { display: block; width: 1em; height: 1em; fill: currentColor; }
</style>
