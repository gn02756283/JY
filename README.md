# 江湖大地圖試玩

擲骰走格的 3D 武俠大地圖試驗版。1 至 4 人在同一個畫面輪流走。

頁頂的「試招式」分頁是招式光影粒子試驗：五個招式、慢鏡、光影濃淡和自動運鏡，沒有戰鬥規則。程式在 `src/skill/`，招式編排在 `src/skill/moves.ts`。

## 本機執行

需要 Node.js 22 或以上。

    npm ci
    npm run dev

`npm run build` 會輸出單一檔案 `dist/index.html`。

角色塑像由 `scripts/bake-heroes.mjs` 產生；改完後執行 `node scripts/bake-heroes.mjs` 更新 `src/heroes.bin`。
