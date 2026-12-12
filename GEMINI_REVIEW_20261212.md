# Gemini Neon 審查兩個小工具（2026-12-12）

問 Gemini（gemini-4-neon-high，透過 Antigravity CLI）看「每日一單字」DailyWord.js v1.5.2 和「每日一句」DailySentence.js v1.3.1。
Gemini 原文：D:\Claude_Temp\gemini_sandbox\talk\iphone_apps_a.md（給它看的副本已拿掉 GitHub 帳號）。
以下是 Opus 逐條對照程式的查證結果。

## 建議馬上修（查證後成立）

| # | 問題 | 位置 | 查證 |
|---|---|---|---|
| 1 | 句子卡的注音圖片固定白字，手機淺色模式時會看不見 | DailySentence `furiganaRows` | ✅ 成立：DrawContext 寫死 `Color.white()`，其他列跟著系統顏色 |
| 2 | 單字的「鎖定畫面字體」選單，目前選項只剩「✓」沒有字 | DailyWord `chooseLockSize` L1155 | ✅ 成立：漏了 `${s}` |
| 3 | 鎖定畫面小工具沒設 `refreshAfterDate`（跨日可能很久才換） | 兩支 `buildWidget` 的 `if (isAccessory) return` | ✅ 成立 |
| 4 | 建了「-初級/-中級/-進階」腳本後，自動更新只會更新先跑到的那一支 | 兩支 `checkUpdate` | ✅ 成立：共用 update.json 的 lastCheck，只覆寫自己 |
| 5 | 注音對齊會標錯讀音 | DailySentence `furiganaSegments` | ✅ 成立：「この薬は一日に何回飲みますか」→ 一日：いち、何回飲：ちになんかいの；「もう朝ご飯食べた？」→ 飯食：はんた。另測「映画が面白い」「母は優しい」也錯 |
| 6 | fixKana 會誤傷平假名 | 兩支 `fixKana` | ✅ 成立：「バスを飛ばす」讀音變「バスをとバス」 |
| 7 | 單字小工具模式沒有 try/catch，出錯會整塊空白 | DailyWord 主程式 L1218 | ✅ 成立（每日一句有包） |

## 可以考慮（查證後成立，影響較小）

- 單字重抽沒有換主題（`askGemini(..., salt)` 少了 `+ t`）— ✅ 成立
- 用備用句時 60 分鐘才刷新，和 RETRY_GEMINI_MIN 30 分鐘不一致 — 待查
- `isTodayBackup` 沒用到 — ✅ 成立（死碼）
- `sentenceHasWord` 遇到不規則動詞（eat→ate、buy→bought）會誤判沒用到單字而重抽 — 邏輯上成立
- 兩格鎖定畫面同時刷新可能各自產生不同句子 — 可能，未證實（Scriptable 小工具是否同時執行不確定）
- 全家在 00:00:30 同時刷新可能撞 429 — `refreshAfterDate` 只是建議時間，iOS 不會準時執行，影響有限
- 小工具模式逾時總和偏長、Location 沒有逾時保護 — 合理
- 學語言功能：🔊 念出來、⭐ 收藏、隨機抽考、初級日文用です／ます、點一下複製

## 不建議做（同意 Gemini）

- 把共用程式拆成第三個檔（家人安裝和自動更新會變複雜）
- 小工具塞更多按鈕
- 雙向連動
- Anki 那種複雜複習排程、自建雲端
- 自己寫日文分詞器

## 注音對齊的修法構想（Opus）

1. 治本：請 Gemini 產生句子時直接回傳分段注音 `[{t, r}]`，程式驗證「t 拼起來 = 日文」且讀音沒有漢字才採用。
2. 舊句子和備用句：對齊時列出所有可能的切法，挑「每個漢字約 2 個假名」最接近的那一組（上面三個錯例用這個規則都會選對）。
