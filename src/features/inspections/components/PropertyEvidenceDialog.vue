<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { createEvidenceService } from '@/services/evidenceService'
import { evidenceFileUrl, fileAvailability, formatEvidenceDateTime } from '../evidence'
const props = defineProps({ open: Boolean, recordId: { type: String, default: '' } })
const emit = defineEmits(['close', 'closed'])
const service = createEvidenceService()
const dialog = ref(null), data = ref(null), loading = ref(false), error = ref(''), downloadError = ref(''), downloading = ref(''), imageFailed = ref(false)
const screenshot = computed(() => data.value?.files?.screenshot)
const html = computed(() => data.value?.files?.html)
const previewUrl = computed(() => screenshot.value?.available && screenshot.value?.canPreview !== false ? evidenceFileUrl(screenshot.value.url, window.location.origin) : '')
let version = 0, downloadController = null
async function load() {
  downloadController?.abort(); downloading.value = ''
  const current = ++version
  const recordId = props.recordId
  data.value = null; loading.value = true; error.value = ''; downloadError.value = ''; imageFailed.value = false
  try {
    const result = await service.getForRecord(recordId)
    if (result.inspectionRecordId !== recordId) throw new Error('存證與巡查紀錄不一致，已停止顯示。')
    if (current === version && props.open) data.value = result
  } catch (reason) { if (current === version) error.value = reason instanceof Error ? reason.message : '存證資料載入失敗。' }
  finally { if (current === version) loading.value = false }
}
async function download(kind) {
  if (downloading.value) return
  downloadError.value = ''; downloading.value = kind
  const recordId = props.recordId
  const controller = new AbortController()
  downloadController = controller
  try {
    const result = await service.download(recordId, kind, { signal: controller.signal })
    if (!props.open || props.recordId !== recordId || controller.signal.aborted) return
    const url = URL.createObjectURL(result.blob)
    const link = document.createElement('a')
    link.href = url; link.download = result.fileName; document.body.append(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (reason) { if (!controller.signal.aborted) downloadError.value = reason instanceof Error ? reason.message : '下載失敗，請稍後重試。' }
  finally { if (downloadController === controller) { downloading.value = ''; downloadController = null } }
}
async function syncOpen() {
  if (!dialog.value) return
  if (props.open) {
    if (!dialog.value.open) dialog.value.showModal()
    await load()
  } else {
    version++; downloadController?.abort(); downloading.value = ''
    if (dialog.value.open) dialog.value.close()
  }
}
function closed() {
  // 原生 close 事件可能延後到新紀錄已開啟；此時不可關閉新彈窗。
  if (dialog.value?.open) return
  if (props.open) emit('close')
  nextTick(() => emit('closed'))
}
watch([() => props.open, () => props.recordId], syncOpen, { flush: 'post' })
onMounted(() => { if (props.open) syncOpen() })
onBeforeUnmount(() => { version++; downloadController?.abort(); dialog.value?.close() })
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="evidence-overlay" aria-labelledby="evidence-title" @keydown.esc.stop.prevent @keyup.esc.stop.prevent="emit('close')" @cancel.stop.prevent="emit('close')" @click="($event.target === dialog) && emit('close')" @close="closed">
      <div class="evidence-panel">
        <header><h2 id="evidence-title"><span aria-hidden="true">▤</span>查看存證</h2><button type="button" class="evidence-close" autofocus aria-label="關閉存證" @click="emit('close')">×</button></header>
        <div class="evidence-body" :aria-busy="loading">
          <p v-if="loading" role="status">正在載入當次巡查存證…</p>
          <div v-else-if="error" class="evidence-error" role="alert">{{ error }} <button type="button" @click="load">重新載入</button></div>
          <template v-else-if="data">
            <dl class="evidence-metadata">
              <div><dt>房源名稱</dt><dd>{{ data.snapshot?.name || '未提供' }}</dd></div>
              <div><dt>來源平台</dt><dd class="evidence-platform">{{ data.snapshot?.platform || '未提供' }}</dd></div>
              <div><dt>資料擷取時間</dt><dd><time :datetime="data.capturedAt">{{ formatEvidenceDateTime(data.capturedAt) }}</time></dd></div>
              <div><dt>擷取結果</dt><dd><span class="capture-result" :class="{ 'capture-result--failed': data.captureStatus === 'FAILED', 'capture-result--unknown': !['SUCCESS', 'FAILED'].includes(data.captureStatus) }">{{ data.captureStatus === 'SUCCESS' ? '擷取成功' : data.captureStatus === 'FAILED' ? '擷取失敗' : '未提供' }}</span></dd></div>
              <div><dt>存證來源網址</dt><dd class="historical-url">{{ data.snapshot?.sourceUrl || '未提供' }}</dd></div>
            </dl>
            <p v-if="data.isMock" class="mock-note">MOCK 測試存證，非真實平台擷取，僅供操作驗證。</p>
            <h3>歷史網頁截圖</h3>
            <img v-if="previewUrl && !imageFailed" class="historical-screenshot" :src="previewUrl" alt="當次巡查保存的靜態網頁截圖，圖片內按鈕不可操作" @error="imageFailed = true">
            <p v-else class="missing-file" role="status">{{ imageFailed ? '歷史截圖載入失敗，請確認檔案是否仍可取得。' : screenshot?.canPreview === false ? '無此歷史截圖檢視權限。' : screenshot?.missingReason || '此筆紀錄未提供歷史截圖。' }}</p>
            <div class="evidence-downloads">
              <div><button type="button" class="download-button" data-kind="screenshot" :disabled="!fileAvailability(screenshot).downloadable || !!downloading" @click="download('screenshot')"><span aria-hidden="true">▧</span>{{ downloading === 'screenshot' ? '下載中…' : '下載網頁截圖' }}</button><p v-if="!fileAvailability(screenshot).downloadable">{{ fileAvailability(screenshot).reason }}</p></div>
              <div><button type="button" class="download-button" data-kind="html" :disabled="!fileAvailability(html).downloadable || !!downloading" @click="download('html')"><span aria-hidden="true">〈/〉</span>{{ downloading === 'html' ? '下載中…' : '下載原始 HTML' }}</button><p v-if="!fileAvailability(html).downloadable">{{ fileAvailability(html).reason }}</p></div>
            </div>
            <p v-if="downloadError" class="evidence-error" role="alert">{{ downloadError }}</p>
            <aside class="evidence-notice"><span aria-hidden="true">ⓘ</span>本存證為系統於巡查當下保存之資料，非即時網頁內容，僅供查證與稽查參考。</aside>
          </template>
        </div>
        <footer><button type="button" @click="emit('close')">關閉</button></footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped lang="scss">
.evidence-overlay { position: fixed; inset: 0; width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; padding: 1rem; margin: 0; border: 0; background: transparent; overflow: hidden; color: #263547; }.evidence-overlay[open] { display: flex; align-items: center; justify-content: center; }.evidence-overlay::backdrop { background: rgb(0 0 0 / 40%); }.evidence-panel { display: flex; flex-direction: column; width: min(42.5rem, 100%); max-height: 100%; min-height: 0; border: 1px solid #e2e8ee; border-radius: 1rem; background: #fff; overflow: hidden; box-shadow: 0 8px 40px rgb(12 32 48 / 18%); }header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.5rem; border-bottom: 1px solid #edf0f4; flex-shrink: 0; }h2 { display: flex; gap: 0.75rem; align-items: center; margin: 0; font-size: 1.2rem; }h2 > span { color: #00aaa6; }.evidence-close { min-width: 2.25rem; min-height: 2.25rem; border: 0; background: transparent; color: #75899f; font-size: 1.5rem; cursor: pointer; }.evidence-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 1.25rem 1.5rem; font-size: 0.9rem; }.evidence-metadata { margin: 0; border: 1px solid #dce4ed; border-radius: 0.75rem; overflow: hidden; }.evidence-metadata > div { display: grid; grid-template-columns: 9.3rem minmax(0, 1fr); }.evidence-metadata > div + div { border-top: 1px solid #dce4ed; }dt, dd { padding: 0.65rem 1rem; font-size: 0.85rem; }dt { background: #f8fafc; border-right: 1px solid #dce4ed; }dd { margin: 0; overflow-wrap: anywhere; }.evidence-platform { color: #003b82; font-weight: 700; }.capture-result { display: inline-block; border-radius: 1rem; padding: 0 0.6rem; font-size: var(--font-size-min); background: #d9fae8; color: #00835e; }.capture-result--unknown { background: #edf1f5; color: #697381; }.capture-result--failed { background: #fff0f1; color: #c9343b; }.mock-note { margin: 0.8rem 0; font-size: var(--font-size-min); color: #89600b; }h3 { padding-left: 0.65rem; border-left: 3px solid #00aaa6; margin: 1.1rem 0 0.8rem; font-size: 1rem; }.historical-screenshot { display: block; width: 100%; height: auto; border: 1px solid #e2e8ee; border-radius: 0.75rem; }.missing-file { padding: 2rem 1rem; background: #f6f9fc; border: 1px dashed #cbd5e1; border-radius: 0.5rem; color: #61758c; text-align: center; }.evidence-downloads { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.8rem; margin: 1.2rem 0; }.download-button { display: inline-flex; justify-content: center; align-items: center; gap: 0.6rem; width: 100%; min-height: 2.7rem; padding: 0.5rem; border: 1px solid #c9d5e2; border-radius: 0.5rem; background: #fff; color: #42546a; font-size: 0.85rem; cursor: pointer; }.download-button > span { color: #1674e8; }.download-button:disabled { opacity: 0.5; cursor: not-allowed; }.evidence-downloads p { margin: 0.35rem 0 0; font-size: var(--font-size-min); color: #69778b; }.evidence-error { color: #c9343b; padding: 0.7rem; background: #fff0f1; border-radius: 0.4rem; font-size: 0.85rem; }.evidence-notice { display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.75rem 1rem; border: 1px solid #d5e7ff; border-radius: 0.5rem; background: #f0f7ff; color: #42546a; font-size: var(--font-size-min); }.evidence-notice > span { color: #1674e8; }footer { display: flex; justify-content: flex-end; padding: 0.25rem 1.5rem 1.25rem; flex-shrink: 0; }footer button, .evidence-error button { min-height: 2.4rem; padding: 0.3rem 1.4rem; border: 1px solid #00aaa6; border-radius: 0.4rem; color: var(--color-primary-600); background: #fff; font-size: 0.85rem; cursor: pointer; }
@media (min-width: 48rem) {
  header, .evidence-body { padding-block: 0.85rem; }
  dt, dd { padding-block: 0.5rem; }
  .historical-screenshot { max-height: 27dvh; object-fit: contain; background: #f0f6fa; }
  .evidence-downloads { margin-block: 0.8rem; }
}
@media (max-width: 47.99rem) { .evidence-overlay { padding: 0.5rem; }header { padding: 0.75rem 1rem; }.evidence-body { padding: 1rem; }.evidence-metadata > div { grid-template-columns: 6.5rem minmax(0, 1fr); }dt, dd { padding: 0.5rem; font-size: 0.8rem; }.evidence-downloads { grid-template-columns: 1fr; }footer { padding: 0.25rem 1rem 1rem; } }
</style>
