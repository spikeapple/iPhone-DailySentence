// 每日一句 安裝程式：在 Scriptable 新增腳本，貼上這段後按右下角 ▶ 執行一次
const URL = "https://raw.githubusercontent.com/spikeapple/iPhone-DailySentence/main/DailySentence.js";
const code = await new Request(URL + "?t=" + Date.now()).loadString();
if (!code.includes("const SCRIPT_VERSION")) throw new Error("下載失敗，請確認網路後再執行一次");
const fm = module.filename.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local();
fm.writeString(fm.joinPath(fm.documentsDirectory(), "每日一句.js"), code);
const a = new Alert();
a.title = "安裝完成 🎉";
a.message = "回到 Scriptable 首頁，點「每日一句」開始設定。\n這支安裝程式之後可以刪除。";
a.addAction("好");
await a.present();
