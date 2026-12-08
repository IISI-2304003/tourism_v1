<script setup>
import { ref, computed, watch } from 'vue'
const props = defineProps({ images: { type: Array, default: () => [] }, name: { type: String, default: '房源' } })
const current = ref(0)
const failed = ref(new Set())
const usable = computed(() => props.images.filter(url => typeof url === 'string' && url.trim() && !failed.value.has(url)))
watch(() => props.images, () => { current.value = 0; failed.value = new Set() })
function move(step) { current.value = (current.value + step + usable.value.length) % usable.value.length }
function imageFailed() {
  failed.value = new Set([...failed.value, usable.value[current.value]])
  current.value = 0
}
</script>

<template>
  <section class="property-gallery" aria-label="房源示意照片">
    <template v-if="usable.length">
      <img :src="usable[current]" :alt="`${name}示意照片 ${current + 1}`" decoding="async" @error="imageFailed">
      <template v-if="usable.length > 1">
        <button type="button" class="gallery-arrow gallery-arrow--previous" aria-label="上一張照片" @click="move(-1)">‹</button>
        <button type="button" class="gallery-arrow gallery-arrow--next" aria-label="下一張照片" @click="move(1)">›</button>
        <div class="gallery-dots" role="group" aria-label="選擇照片"><button v-for="(url, index) in usable" :key="`${url}-${index}`" type="button" :aria-label="`顯示第 ${index + 1} 張照片`" :aria-pressed="current === index" @click="current = index"><span /></button></div>
      </template>
      <span class="sr-only" aria-live="polite">第 {{ current + 1 }} 張，共 {{ usable.length }} 張</span>
    </template>
    <div v-else class="gallery-placeholder"><span aria-hidden="true">▧</span>暫無房源圖片</div>
  </section>
</template>

<style scoped lang="scss">
.property-gallery { position: relative; min-width: 0; width: 100%; aspect-ratio: 1.5; overflow: hidden; border-radius: 0.5rem; background: #e4ecec; }
img { display: block; width: 100%; height: 100%; object-fit: cover; }.gallery-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; color: #536663; font-size: 0.85rem; }.gallery-placeholder span { font-size: 2rem; }
.gallery-arrow { position: absolute; top: 50%; transform: translateY(-50%); border: 0; width: 1.8rem; height: 2.4rem; padding: 0; border-radius: 0.3rem; background: rgb(0 0 0 / 40%); color: white; font-size: 1.75rem; cursor: pointer; opacity: 0; }.gallery-arrow--previous { left: 0.3rem; }.gallery-arrow--next { right: 0.3rem; }.property-gallery:hover .gallery-arrow, .property-gallery:focus-within .gallery-arrow { opacity: 1; }
.gallery-dots { position: absolute; bottom: 0.3rem; left: 50%; transform: translateX(-50%); display: flex; padding: 0 0.25rem; border-radius: 1rem; background: rgb(0 0 0 / 35%); }.gallery-dots button { display: grid; place-items: center; width: 1.1rem; height: 1.4rem; padding: 0; border: 0; background: transparent; cursor: pointer; }.gallery-dots span { width: 0.5rem; height: 0.5rem; border: 1px solid white; border-radius: 50%; }.gallery-dots button[aria-pressed='true'] span { background: white; }
@media (hover: none) { .gallery-arrow { opacity: 1; } }
</style>
