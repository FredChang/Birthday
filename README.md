# 生日與重要時程提示 (Birthday)

> **手機／瀏覽器請直接開啟：** https://fredchang.github.io/Birthday/web/  
> （推送後首頁 https://fredchang.github.io/Birthday/ 也會自動導向應用頁面）

參考 `Englishtest` 手機 PWA 結構打造，專為管理**國曆／農曆生日**、**重要時程提醒**與**送禮紀錄／許願清單**設計的行動優先網頁應用，支援安裝到 iPhone / Android 主畫面離線使用。

## 主要功能

- **國曆與農曆雙向選擇**：新增生日或重要時程時，可切換國曆或農曆出生年月日（支援閏月、大小月查詢），自動換算對照日期，並計算年齡、生肖與星座。
- **彈性提醒日期與時間**：預設 **一週前 (7天前)** 與 **當天** 提醒（預設 09:00），可自由調整提前天數與提醒時間，並可設定全域預設提醒。
- **一鍵匯出 `.ics` 加入手機行事曆**：將單筆或全部近期事項匯出為標準 `.ics` 行事曆檔（含 `VALARM` 一週前與當天鬧鐘提醒），匯入 iPhone 日曆或 Google 日曆，鎖屏／背景也能準時響鈴。
- **生日禮物整理與許願清單**：
  - 依年份紀錄送過（或收到）的禮物、金額、店家與備註，方便明年送禮不重複。
  - 內建「禮物許願清單」，平時先記下對方想要的物品，送出後一鍵轉為已送紀錄，並自動統計年度送禮花費。
- **近期倒數看板 & 月曆檢視**：首頁即時顯示今日、7 天內與 30 天內即將到來的國／農曆生日與重要時程；月曆頁以點點標記整月行程。
- **祝福賀詞範本**：內建長輩、朋友、情侶、同事、紀念日等祝福語範本，自動帶入姓名並支援一鍵複製傳 LINE。
- **JSON 備份與還原**：所有資料儲存在本機瀏覽器 `localStorage`，支援一鍵下載 JSON 備份與合併／覆蓋還原。

## 本機預覽

```powershell
cd C:\Users\aggyy\source\repos\Birthday\web
python -m http.server 8080
```

手機與電腦連同一 Wi-Fi 時，開啟 `http://<你的電腦IP>:8080`。

## 上傳 GitHub 與啟用 GitHub Pages

1. 推送 `main` 分支後，進入 GitHub 倉庫 → **Settings** → **Pages** → **Source** 選擇 **GitHub Actions**。
2. `.github/workflows/deploy-pages.yml` 會自動部署 `web/` 資料夾。
3. 手機開啟 `https://FredChang.github.io/Birthday/web/`，並於瀏覽器選單點選「加入主畫面 / 安裝應用程式」。

## 專案結構

```
Birthday/
├── .github/workflows/
│   └── deploy-pages.yml   # GitHub Pages 自動部署
├── web/                   # 手機／瀏覽器 PWA 應用
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── icon.svg
│   ├── css/app.css
│   └── js/
│       ├── app.js
│       ├── lunar.js
│       ├── storage.js
│       ├── ics.js
│       ├── notifications.js
│       ├── templates.js
│       └── version.js
├── tests/                 # Node.js 單元測試
├── index.html             # 自動導向 web/index.html
└── README.md
```
