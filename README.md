# 非法旅宿智慧巡查中心

Vue 3 與 Vite 前端專案。目前已完成專案骨架、路由、共用樣式與無障礙基礎設定，首頁儀表板將於後續階段開發。

## 環境需求

- Node.js 20.19 以上（專案提供 `.nvmrc`，目前使用 24.22.1）
- npm

## 開發指令

```powershell
nvm use 24.22.1
npm install
npm run dev
```

如果 PowerShell 執行原則封鎖 `npm.ps1`，請改用：

```powershell
npm.cmd run dev
```

## 目錄用途

- `design/`：UI 參考圖，請保留原始素材。
- `src/assets/styles/`：全域設計變數、混入與基礎樣式。
- `src/components/layout/`：跨頁共用版面元件。
- `src/components/common/`：通用 UI 元件。
- `src/features/dashboard/`：智慧巡查總覽功能元件與邏輯。
- `src/mocks/`：開發階段模擬資料。
- `src/views/`：路由頁面容器。
