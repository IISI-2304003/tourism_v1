# 房源巡查

路由：`/inspections`。使用既有 AppShell、PrimaryNav、全域 SCSS 色彩與焦點樣式，未修改 DashboardView 或首頁功能元件，也未增加套件。

## 檔案與責任

- `src/views/InspectionsView.vue`：查詢表單、行政區連動、日期檢核、結果狀態、排序、分頁及檢視切換。
- `src/features/inspections/components/ListingCard.vue`：共用於卡片及列表模式的房源資訊。
- `src/features/inspections/components/ListingDetailPanel.vue`：獨立右側模態面板；支援 Esc、焦點限制與還原、背景捲動鎖定及寬度補償。`additional-content` 插槽保留未來內容擴充；目前沒有新增業務操作或未定義頁籤。
- `src/features/inspections/presentation.js`：顯示用的風險文字與日期格式，不包含風險評分規則。
- `src/mocks/inspections.js`：24 筆展示房源、4 個平台、5 個縣市及其示範行政區，並非全臺正式清單。照片為 Unsplash 外部示意圖，需要網路，非實際房源照片。
- `src/services/inspectionsService.js`：資料來源選擇與 Mock 查詢、排序、分頁、詳情和清單服務。
- `src/api/inspectionsApi.js`：正式 API 的介接邊界，尚未設定實際端點。
- `src/router/index.js`：新增房源巡查路由。
- `src/components/layout/PrimaryNav.vue`：啟用房源巡查入口，依目前路由顯示選取樣式。

## 正式 API 介接

在 `inspectionsApi.js` 實作 `query`、`detail`、`platforms`、`locations`，依後端契約加入請求、錯誤處理、欄位正規化；接著將頁面的 `createInspectionsService()` 改成 `createInspectionsService({ source: 'api' })`。未設定端點時 API 模式會明確回報錯誤，不會偷偷退回 Mock。

- query 接收 keyword、platform、city、district、risk、startDate、endDate、sort、page、pageSize；回傳 `{ items, total }`，由後端執行篩選、排序及分頁。
- detail 接收房源 id；回傳單筆 Listing。
- platforms 回傳平台名稱陣列。
- locations 回傳 `{ name, districts: string[] }[]`；正式全臺行政區清單由 API 提供。
- Listing 欄位：id、name、platform、city、district、address、phone、risk、inspectedAt、image。
- risk 使用 high / medium / low，僅顯示後端提供結果。日期目前依臺灣當地日期查詢，正式介接時須與後端確認時區及迄日包含規則。

## 驗證

使用 Node.js 24.22.1 執行 Vite 正式建置成功；Node 16 不符合專案環境需求。以 Node assert 驗證四種關鍵字搜尋、複合條件、日期邊界、排序、三頁分頁、空結果、詳情、平台與行政區介面。現有專案未設定 lint 或 test 指令。

已實作原生標籤、替代文字、焦點樣式、文字風險標記、載入/錯誤公告與模態鍵盤行為；尚未執行瀏覽器視覺、螢幕閱讀器及完整 WCAG AA 檢測。設計參考為使用者提供的房源巡查截圖，Header、側欄及背景依既有共用版型保留。

## 房源詳情 Drawer（基本資訊設計稿）

本次沿用 `ListingDetailPanel.vue`，沒有另建重複 Drawer 或修改主頁面。面板桌面寬度 48.5%、平板 72%、手機 100%，遮罩黑色 40%，原生模態 dialog 保留鍵盤焦點限制及關閉後焦點還原。開關提供滑入／滑出動畫，支援關閉按鈕、遮罩與 Esc，背景捲動鎖定、捲軸寬度補償及捲動位置還原。標題與底部操作固定，中間獨立捲動。

新增元件：

- `PropertyBasicInfo.vue`：房源名稱、平台、地址、電話、房型、價格的左右欄位與細分隔線；缺值顯示「—」。
- `PropertyRiskComparison.vue`：獨立比對與風險容器，現階段只顯示暫無資料。
- `PropertyInspectionHistory.vue`：獨立巡查記錄容器，現階段只顯示暫無資料。
- `PropertyImageGallery.vue`：手動前後切換、指示點選圖、圖片失敗與無圖佔位，不自動播放。

詳情仍透過既有 `service.detail(id)` 取得，後續於 `src/api/inspectionsApi.js` 實作，不串正式 API。新增可選欄位：`images: string[]`、`roomTypes: string[]`、`price: string | null`、`sourceUrl: string | null`。images 有提供時優先採用，否則使用既有 image 單圖。Mock 補上多張示意圖片、房型及價格，並保留部分缺值及無圖樣本。

現有 Mock 沒有任何真實房源來源網址，`sourceUrl` 全部為 null，因此按鈕停用。提供有效的絕對 HTTP／HTTPS 網址後自動啟用，以新分頁開啟並加上 noopener noreferrer；不以平台首頁或虛構房源網址冒充原始網址。

驗證：Node 24.22.1 執行 `npm run build` 成功，仍有既有圖表 chunk 大小提示。使用現有 Vue compiler／SSR 與 Node assert 驗證 24 筆房源資訊、六個欄位缺值、價格、無圖佔位、四個輪播選圖按鈕、三個 Tab 及有效／無效網址的按鈕狀態。未執行瀏覽器互動端到端測試、視覺比對或 AA 級檢測。
