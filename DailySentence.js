// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: comment-dots;

const SCRIPT_VERSION = "1.7.1";

/*
 * 每日一句（中文 / English / 日文 / ひらがな）
 * --------------------------------------------
 * 顯示：中文 / English / 日文 / ひらがな 四行（沒有天氣、不需要定位）
 * 背景：依「種類」（日常生活、餐廳點餐、購物…）換顏色漸層，加一個淡淡的大圖示
 * 句子：Google AI Studio（Gemini API 免費額度），每天每個等級每個種類只呼叫一次
 * 種類：App 選單「設定種類」可複選，每天從選到的種類中輪流
 * 等級：長按小工具 → 編輯小工具 → Parameter 輸入「初級 / 中級 / 進階」（空白 = 初級）
 * API Key：和「每日一單字」共用同一把（存在 iPhone 鑰匙圈 Keychain，鍵名相同）
 * 更新：每天自動檢查 GitHub，有新版會自己換掉這支腳本（下次執行生效）
 * 句子庫：出過的句子都存在 sentences_db.json（iCloud 可用時存 iCloud），可在 App 內複習
 * 上一句 / 下一句：中、大型小工具右下角的「‹ ›」會打開 Scriptable 的句子卡
 * 連動：同一支手機也裝了「每日一單字」時，句子會用今天的單字來造句（只讀對方的單字庫，不改動對方任何檔案）
 * 備用句子來自 Tatoeba（https://tatoeba.org），授權 CC BY 2.0 FR
 */

// ================== 設定 ==================
const UPDATE_URL = "https://raw.githubusercontent.com/spikeapple/iPhone-DailySentence/main/DailySentence.js";
const UPDATE_CHECK_HOURS = 24;
const KEYCHAIN_KEY = "dailyword_gemini_api_key";   // 和每日一單字共用
// 備用模型清單：程式每天會先問 Google 可用的 Flash 模型，查不到才用這份
const GEMINI_MODELS = ["gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-flash-latest"];
const GEMINI_MAX_TRIES = 3;      // 一次最多試幾個模型（小工具執行時間有限）
const RETRY_GEMINI_MIN = 30;      // 用備用句子時，多久後再試一次 Gemini
const AVOID_MAX = 30;             // 送進 prompt 的「避免清單」：該種類最近幾句英文
const GEMINI_DUP_RETRY = 3;       // Gemini 回傳重複句子時，最多重抽幾次
const EXTRA_MAX_PER_DAY = 20;     // 每個等級每個種類每天最多「額外加出」幾句（按下一句）
const DEFAULT_LEVEL = "初級";
const DEFAULT_CATS = ["daily"];

const LEVELS = {
  "初級": "初級：台灣國中英文程度、日檢 N5～N4。最基本、天天會用到的簡短句子。",
  "中級": "中級：多益 600 分、日檢 N3。生活中常遇到、句型稍微有變化的句子。",
  "進階": "進階：多益 800 分以上、日檢 N2～N1。更自然、更完整，語氣較細膩的句子。",
};
const MAX_WORDS = { "初級": 6, "中級": 10, "進階": 14 };   // 英文句子字數上限

// ================== 備用句子（斷網或 API 出錯時使用）==================
// 格式：種類 key → [{ zh, en, ja, kana }]；「// Tatoeba」以下的日英句子來自 Tatoeba（https://tatoeba.org，CC BY 2.0 FR），中文與讀音為自行加註
// ==== BACKUP START ====
const BACKUP = {
  daily: [
    { zh: "今天天氣真好。", en: "It's a nice day.", ja: "いい天気ですね。", kana: "いいてんきですね。" },
    { zh: "我回來了。", en: "I'm home.", ja: "ただいま。", kana: "ただいま。" },
    { zh: "我要去睡了。", en: "I'm going to bed.", ja: "もう寝ます。", kana: "もうねます。" },
    // Tatoeba
    { zh: "你吃過早餐了嗎？", en: "Have you had breakfast yet?", ja: "もう朝ご飯を食べましたか？", kana: "もうあさごはんをたべましたか？" },
    { zh: "早餐想吃什麼？", en: "What do you want for breakfast?", ja: "朝ご飯は何がいいですか？", kana: "あさごはんはなにがいいですか？" },
    { zh: "我送你回家吧。", en: "Let me take you home.", ja: "ご自宅まで送りますよ。", kana: "ごじたくまでおくりますよ。" },
    { zh: "我的包包在哪裡？", en: "Where is my bag?", ja: "鞄はどこですか。", kana: "かばんはどこですか。" },
    { zh: "我沒吃早餐。", en: "I skipped breakfast.", ja: "朝ご飯は抜きでした。", kana: "あさごはんはぬきでした。" },
  ],
  food: [
    { zh: "請給我菜單。", en: "The menu, please.", ja: "メニューをください。", kana: "メニューをください。" },
    { zh: "請給我一杯水。", en: "Some water, please.", ja: "お水をください。", kana: "おみずをください。" },
    { zh: "請幫我結帳。", en: "Check, please.", ja: "お会計をお願いします。", kana: "おかいけいをおねがいします。" },
    // Tatoeba
    { zh: "可以給我菜單嗎？", en: "May I have the menu, please?", ja: "メニューをいただけますか。", kana: "メニューをいただけますか。" },
    { zh: "我們要分開結帳。", en: "We'd like separate checks.", ja: "会計は別々でお願いします。", kana: "かいけいはべつべつでおねがいします。" },
    { zh: "請問要點什麼？", en: "May I have your order, please?", ja: "ご注文をどうぞ。", kana: "ごちゅうもんをどうぞ。" },
    { zh: "請給我鹽。", en: "The salt, please.", ja: "塩をください。", kana: "しおをください。" },
  ],
  shop: [
    { zh: "這個多少錢？", en: "How much is this?", ja: "これはいくらですか。", kana: "これはいくらですか。" },
    { zh: "可以試穿嗎？", en: "Can I try this on?", ja: "試着してもいいですか。", kana: "しちゃくしてもいいですか。" },
    { zh: "有小一點的尺寸嗎？", en: "Do you have a smaller size?", ja: "もっと小さいサイズはありますか。", kana: "もっとちいさいサイズはありますか。" },
    // Tatoeba
    { zh: "我要這個。", en: "I'll take it.", ja: "これをください。", kana: "これをください。" },
    { zh: "有其他尺寸嗎？", en: "Is there any other size?", ja: "他のサイズはありますか？", kana: "ほかのサイズはありますか？" },
    { zh: "請問收銀台在哪裡？", en: "Where is the cash register?", ja: "レジはどこですか？", kana: "レジはどこですか？" },
    { zh: "雞蛋多少錢？", en: "How much are eggs?", ja: "卵はいくらですか？", kana: "たまごはいくらですか？" },
    { zh: "尺寸只有這些嗎？", en: "Are these all the sizes you have?", ja: "サイズはこれで全部ですか？", kana: "サイズはこれでぜんぶですか？" },
  ],
  travel: [
    { zh: "這班車到東京嗎？", en: "Does this train go to Tokyo?", ja: "この電車は東京へ行きますか。", kana: "このでんしゃはとうきょうへいきますか。" },
    { zh: "請給我一張到京都的票。", en: "One ticket to Kyoto, please.", ja: "京都までの切符を一枚ください。", kana: "きょうとまでのきっぷをいちまいください。" },
    { zh: "下一站是哪裡？", en: "What's the next stop?", ja: "次の駅はどこですか。", kana: "つぎのえきはどこですか。" },
    // Tatoeba
    { zh: "車資多少錢？", en: "What's the fare?", ja: "運賃はいくらですか？", kana: "うんちんはいくらですか？" },
    { zh: "我搭電車去。", en: "I'll go by train.", ja: "電車で行きます。", kana: "でんしゃでいきます。" },
    { zh: "機場在哪裡？", en: "Where's the airport?", ja: "空港はどこですか？", kana: "くうこうはどこですか？" },
    { zh: "機場很遠嗎？", en: "Is the airport far?", ja: "空港は遠いですか？", kana: "くうこうはとおいですか？" },
    { zh: "我明天再買票。", en: "I'll buy the tickets tomorrow.", ja: "切符は明日買います。", kana: "きっぷはあしたかいます。" },
  ],
  direction: [
    { zh: "請問車站在哪裡？", en: "Where is the station?", ja: "駅はどこですか。", kana: "えきはどこですか。" },
    { zh: "請一直往前走。", en: "Go straight.", ja: "まっすぐ行ってください。", kana: "まっすぐいってください。" },
    { zh: "在下個轉角右轉。", en: "Turn right at the corner.", ja: "次の角を右に曲がってください。", kana: "つぎのかどをみぎにまがってください。" },
    // Tatoeba
    { zh: "出口在哪裡？", en: "Where is the exit?", ja: "出口はどこですか？", kana: "でぐちはどこですか？" },
    { zh: "寺廟在哪裡？", en: "Where's the temple?", ja: "お寺はどこですか？", kana: "おてらはどこですか？" },
    { zh: "請在下一個路口右轉。", en: "Please turn right at the next intersection.", ja: "次の交差点を右に曲がってください。", kana: "つぎのこうさてんをみぎにまがってください。" },
    { zh: "到車站還很遠喔。", en: "It's a long way to the station.", ja: "駅まではだいぶありますよ。", kana: "えきまではだいぶありますよ。" },
    { zh: "你知道怎麼去嗎？", en: "Do you know how to get there?", ja: "行き方はわかりますか？", kana: "いきかたはわかりますか？" },
  ],
  hotel: [
    { zh: "我想辦理入住。", en: "I'd like to check in.", ja: "チェックインをお願いします。", kana: "チェックインをおねがいします。" },
    { zh: "可以晚一點退房嗎？", en: "Can I check out late?", ja: "チェックアウトを遅らせてもいいですか。", kana: "チェックアウトをおくらせてもいいですか。" },
    { zh: "請問 Wi-Fi 密碼是什麼？", en: "What's the Wi-Fi password?", ja: "Wi-Fiのパスワードは何ですか。", kana: "Wi-Fiのパスワードはなんですか。" },
    // Tatoeba
    { zh: "現在可以入住嗎？", en: "Can I check in now?", ja: "チェックインできますか。", kana: "チェックインできますか。" },
    { zh: "幾點開始可以入住？", en: "What time do you start check-in?", ja: "何時からチェックインできますか。", kana: "なんじからチェックインできますか。" },
    { zh: "可以給我枕頭嗎？", en: "Can I get a pillow?", ja: "枕を下さい。", kana: "まくらをください。" },
    { zh: "飯店在哪裡？", en: "Where is the hotel?", ja: "ホテルはどこですか。", kana: "ホテルはどこですか。" },
    { zh: "入住櫃台在哪裡？", en: "Where is the check-in counter?", ja: "チェックインカウンターはどこですか？", kana: "チェックインカウンターはどこですか？" },
  ],
  social: [
    { zh: "很高興認識你。", en: "Nice to meet you.", ja: "はじめまして。", kana: "はじめまして。" },
    { zh: "好久不見！", en: "Long time no see!", ja: "お久しぶりです。", kana: "おひさしぶりです。" },
    { zh: "謝謝你的幫忙。", en: "Thanks for your help.", ja: "手伝ってくださってありがとうございます。", kana: "てつだってくださってありがとうございます。" },
    // Tatoeba
    { zh: "非常謝謝你。", en: "Thank you very much.", ja: "どうもありがとうございます。", kana: "どうもありがとうございます。" },
    { zh: "一直以來謝謝你。", en: "Thank you again for everything.", ja: "いつもありがとうございます。", kana: "いつもありがとうございます。" },
    { zh: "謝謝你來。", en: "Thank you for coming.", ja: "来てくれて有難うございます。", kana: "きてくれてありがとうございます。" },
    { zh: "我很好。", en: "I'm doing well.", ja: "元気です。", kana: "げんきです。" },
    { zh: "失陪一下。", en: "Excuse me for a minute.", ja: "ちょっと失礼します。", kana: "ちょっとしつれいします。" },
    { zh: "謝謝你的說明。", en: "Thanks for the explanation.", ja: "説明をありがとうございます。", kana: "せつめいをありがとうございます。" },
  ],
  health: [
    { zh: "我頭痛。", en: "I have a headache.", ja: "頭が痛いです。", kana: "あたまがいたいです。" },
    { zh: "我想看醫生。", en: "I'd like to see a doctor.", ja: "医者に診てもらいたいです。", kana: "いしゃにみてもらいたいです。" },
    { zh: "這個藥一天吃幾次？", en: "How often do I take this medicine?", ja: "この薬は一日に何回飲みますか。", kana: "このくすりはいちにちになんかいのみますか。" },
    // Tatoeba
    { zh: "醫院在哪裡？", en: "Where is the hospital?", ja: "病院は何処ですか？", kana: "びょういんはどこですか？" },
    { zh: "你身體不舒服嗎？", en: "Are you sick?", ja: "体調が悪いですか？", kana: "たいちょうがわるいですか？" },
    { zh: "我今天身體狀況很好。", en: "I feel good today.", ja: "今日は体調が良いです。", kana: "きょうはたいちょうがよいです。" },
    { zh: "你吃藥了嗎？", en: "Have you taken your medicine?", ja: "薬は飲みましたか？", kana: "くすりはのみましたか？" },
    { zh: "我頭痛得很厲害。", en: "I have a bad headache.", ja: "頭痛が酷いです。", kana: "ずつうがひどいです。" },
  ],
  school: [
    { zh: "請翻到第十頁。", en: "Please open to page ten.", ja: "10ページを開いてください。", kana: "じゅうページをひらいてください。" },
    { zh: "我有一個問題。", en: "I have a question.", ja: "質問があります。", kana: "しつもんがあります。" },
    { zh: "明天有考試。", en: "We have a test tomorrow.", ja: "明日はテストがあります。", kana: "あしたはテストがあります。" },
    // Tatoeba
    { zh: "學校怎麼樣？", en: "How is school?", ja: "学校はどうですか？", kana: "がっこうはどうですか？" },
    { zh: "你喜歡學校嗎？", en: "Do you like school?", ja: "学校は好きですか？", kana: "がっこうはすきですか？" },
    { zh: "今天要上學嗎？", en: "Do we have school today?", ja: "今日、学校はありますか？", kana: "きょう、がっこうはありますか？" },
    { zh: "明天學校見。", en: "See you at school tomorrow.", ja: "明日学校で会いましょう。", kana: "あしたがっこうであいましょう。" },
    { zh: "學校在哪裡？", en: "Where is the school?", ja: "学校はどこですか？", kana: "がっこうはどこですか？" },
  ],
  work: [
    { zh: "會議幾點開始？", en: "What time does the meeting start?", ja: "会議は何時からですか。", kana: "かいぎはなんじからですか。" },
    { zh: "我會盡快回覆您。", en: "I'll reply as soon as possible.", ja: "なるべく早く返信します。", kana: "なるべくはやくへんしんします。" },
    { zh: "辛苦了。", en: "Good work today.", ja: "お疲れさまです。", kana: "おつかれさまです。" },
    // Tatoeba
    { zh: "你今天要上班嗎？", en: "Are you working today?", ja: "今日は仕事ですか？", kana: "きょうはしごとですか？" },
    { zh: "工作怎麼樣？", en: "How is work?", ja: "仕事はどうですか？", kana: "しごとはどうですか？" },
    { zh: "你還在工作嗎？", en: "Are you still at work?", ja: "まだ仕事中ですか？", kana: "まだしごとちゅうですか？" },
    { zh: "會議室在哪裡？", en: "Where is the meeting room?", ja: "会議室はどこですか？", kana: "かいぎしつはどこですか？" },
    { zh: "會議怎麼樣？", en: "How was your meeting?", ja: "会議はどうでしたか？", kana: "かいぎはどうでしたか？" },
    { zh: "你工作真認真！", en: "You work hard!", ja: "仕事熱心ですね！", kana: "しごとねっしんですね！" },
  ],
};
// ==== BACKUP END ====

// ================== 檔案與共用函式 ==================
const fm = FileManager.local();
const DIR = fm.joinPath(fm.documentsDirectory(), "DailySentence");
if (!fm.fileExists(DIR)) fm.createDirectory(DIR, true);
const CACHE_FILE = fm.joinPath(DIR, "sentence_cache.json");   // 每個「等級|種類」今天試過 Gemini 的時間與錯誤原因
const NAV_FILE = fm.joinPath(DIR, "nav_state.json");          // 每個等級「目前在看哪一句」
const SETTINGS_FILE = fm.joinPath(DIR, "settings.json");      // { level, lockSize, categories }

function readJSON(path, fallback) {
  try { return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : fallback; } catch (e) { return fallback; }
}
function writeJSON(path, obj) { fm.writeString(path, JSON.stringify(obj)); }

// ---- 句子庫的存放位置：腳本放在 iCloud 就存 iCloud（多支裝置共用），否則存本機 ----
let store = fm;
let onICloud = false;
let SDIR = DIR;
try {
  if (String(module.filename).includes("Mobile Documents")) {
    const ic = FileManager.iCloud();
    const d = ic.joinPath(ic.documentsDirectory(), "DailySentence");
    if (!ic.fileExists(d)) ic.createDirectory(d, true);
    store = ic; onICloud = true; SDIR = d;
  }
} catch (e) { store = fm; onICloud = false; SDIR = DIR; }
const DB_FILE = store.joinPath(SDIR, "sentences_db.json");

// 讀句子庫用：iCloud 的檔案可能還沒下載，先下載再讀。檔案不存在回傳 fallback；壞掉的 JSON 會丟錯。
async function readStore(path, fallback) {
  if (onICloud) { try { await store.downloadFileFromiCloud(path); } catch (e) { /* 檔案可能還不存在 */ } }
  if (!store.fileExists(path)) return fallback;
  return JSON.parse(store.readString(path));
}
function writeStore(path, obj) {
  try { store.writeString(path, JSON.stringify(obj)); }
  catch (e) { console.warn("寫入句子庫失敗：" + e.message); }
}

function todayKey(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// 從 1970-01-01 起算的「本地日」編號，用來每天輪流換種類
function dayIndex() { return Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000); }

function normalizeLevel(p) {
  const s = (p || "").trim().toLowerCase();
  if (!s) return DEFAULT_LEVEL;
  if (s.startsWith("中") || s === "2" || s.startsWith("mid") || s.startsWith("inter")) return "中級";
  if (s.startsWith("進") || s.startsWith("高") || s === "3" || s.startsWith("adv")) return "進階";
  return "初級";
}

// 解析小工具 Parameter：可以同時寫「等級」和「半邊」，用逗號／頓號／空白分開。
// 例："初級,中英"、"中級 日文"、"日文，進階"。
// 注意：「中英」一定要先從 Parameter 拿掉，否則 normalizeLevel 會因為開頭是「中」把它當成中級。
// 回傳 { level: 等級那一段原文（可能是空字串）, half: "zhen"（左：中英）| "ja"（右：日文）| ""（三行版）}
function parseWidgetParam(p) {
  const out = { level: "", half: "" };
  const rest = [];
  for (const tok of String(p || "").split(/[,，、\s]+/)) {
    const k = tok.trim().toLowerCase();
    if (!k) continue;
    if (["中英", "中英文", "zh", "en"].includes(k)) out.half = "zhen";
    else if (["日文", "日", "ja", "jp"].includes(k)) out.half = "ja";
    else rest.push(tok.trim());
  }
  out.level = rest.join(" ");
  return out;
}

// 讀音對齊（v1.4.0 / v1.5.3，兩支程式同一份）：
// 把日文切成「要讀音的段（漢字、々〆ヶ、數字）」和「固定段（假名、標點、英文）」，在讀音裡找所有可能的切法，
// 挑「每個漢字約 2 個假名」最接近的那一組（舊做法用非貪婪正規式，遇到助詞會切錯，例如「一日に」→ 一日：いち）。
// 回傳 [{ t: 日文原文, r: 讀音（固定段為 ""）, read: 是否為要讀音的段 }]；對不起來回傳 null。
function alignKana(ja, kana) {
  try {
    ja = String(ja || ""); kana = String(kana || "").replace(/\s+/g, "");
    if (!ja || !kana) return null;
    const RUN = /[一-鿿㐀-䶿々〆ヶ0-9０-９]+|[^一-鿿㐀-䶿々〆ヶ0-9０-９]+/g;
    const IS_READ = /^[一-鿿㐀-䶿々〆ヶ0-9０-９]/;
    const toHira = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
    const segs = (ja.match(RUN) || []).map(p => IS_READ.test(p)
      ? { t: p, read: true }
      : { t: p, read: false, n: toHira(p).replace(/\s+/g, "") });
    const K = toHira(kana);                       // 和 kana 等長，位置可以直接對回去
    let best = null, bestScore = Infinity, steps = 0;
    const caps = [];
    const go = (i, pos, score) => {
      if (++steps > 20000 || score >= bestScore) return;
      if (i === segs.length) { if (pos === K.length) { bestScore = score; best = caps.slice(); } return; }
      const s = segs[i];
      if (!s.read) { if (K.startsWith(s.n, pos)) go(i + 1, pos + s.n.length, score); return; }
      const want = s.t.length * 2, maxLen = Math.min(K.length - pos, s.t.length * 4 + 2);
      const lens = [];
      for (let l = 1; l <= maxLen; l++) lens.push(l);
      lens.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));   // 先試最像的長度，早點找到解、後面剪枝
      for (const l of lens) { caps.push([pos, l]); go(i + 1, pos + l, score + Math.abs(l - want)); caps.pop(); }
    };
    go(0, 0, 0);
    if (!best) return null;
    let ci = 0;
    return segs.map(s => {
      if (!s.read) return { t: s.t, r: "", read: false };
      const [p, l] = best[ci++];
      return { t: s.t, r: kana.substr(p, l), read: true };
    });
  } catch (e) { return null; }
}

// 讀音校正：Gemini 常把片假名（例如「スマホ」）也寫成平假名「すまほ」。
// v1.4.0 / v1.5.3：先對齊，再把「固定段」換回日文原文（片假名就回來了），漢字的讀音不動。
// 舊做法是整句字串替換，會誤傷別處的平假名（「バスを飛ばす」→「バスをとバス」）。對不起來就原樣回傳。
function fixKana(ja, kana) {
  ja = String(ja || ""); kana = String(kana || "");
  if (!ja || !kana) return kana;
  const a = alignKana(ja, kana);
  if (!a) return kana;
  return a.map(x => x.read ? x.r : x.t).join("");
}

// 注音（furigana）切段：把日文句子依「漢字（含數字）」切開，每段配上平假名讀音。
// 回傳 [{ t: 原文, r: 讀音或"" }, ...]，依序剛好涵蓋整句日文；對不起來就回傳 null（呼叫端改用舊版兩行）。
// 做法（v1.4.0）：交給 alignKana 找出最合理的切法（每個漢字約 2 個假名），
// 讀音只留「要讀音的段」，而且讀音本身不能還有漢字；其餘（假名、標點、英文）r 一律為空字串。
// 這是 Gemini 沒有回傳 furi 時的備案；有 furi 就用 segsOf 直接拿 Gemini 切好的。
function furiganaSegments(ja, kana) {
  try {
    ja = String(ja || ""); kana = String(kana || "");
    if (!ja || !kana) return null;
    // 整句沒有要讀音的字（漢字、々〆ヶ、數字）：整句一段，不需要讀音
    if (!/[一-鿿㐀-䶿々〆ヶ0-9０-９]/.test(ja)) return [{ t: ja, r: "" }];
    const toHira = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
    const a = alignKana(ja, kana);
    if (!a) return null;
    const segs = a.map(x => ({
      t: x.t,
      r: (x.read && x.r && toHira(x.r) !== toHira(x.t) && !/[一-鿿㐀-䶿々〆]/.test(x.r)) ? x.r : "",
    }));
    return mergeEmptySegs(segs);
  } catch (e) {
    return null;
  }
}
// 合併相鄰、沒有讀音的段落
function mergeEmptySegs(segs) {
  const out = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    if (last && !last.r && !s.r) last.t += s.t;
    else out.push({ t: s.t, r: s.r });
  }
  return out;
}

// 讀音段陣列檢查（Gemini 回傳的 furi）：每段都有字串 t、r，t 接起來要和 ja 一字不差，r 不能有漢字
// kana（可省略）：有給、而且本身沒有漢字時，再檢查「每段的讀音（沒讀音就用原文）接起來」要和整句讀音一致，
// 避免 Gemini 切段時讀音寫錯或漏掉。漢字段的 r 不能是空的。
function validFuri(arr, ja, kana) {
  if (!Array.isArray(arr) || !arr.length) return false;
  const KJ = /[一-鿿㐀-䶿々〆]/;
  const toHira = s => String(s).replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/\s+/g, "");
  let joined = "", reading = "";
  for (const x of arr) {
    if (!x || typeof x.t !== "string" || typeof x.r !== "string") return false;
    if (KJ.test(x.r)) return false;
    if (KJ.test(x.t) && !x.r.trim()) return false;
    joined += x.t;
    reading += x.r.trim() || x.t;
  }
  if (joined !== String(ja || "")) return false;
  if (kana && !KJ.test(kana) && toHira(reading) !== toHira(kana)) return false;
  return true;
}
// 要顯示注音時用這個：有 Gemini 切好的 furi 就用它，否則用 kana 自己對齊；都沒有就回傳 null（改顯示兩行）
function segsOf(rec) {
  try {
    if (!rec) return null;
    if (validFuri(rec.furi, rec.ja, rec.kana)) {
      const toHira = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
      return mergeEmptySegs(rec.furi.map(x => ({ t: x.t, r: (x.r && toHira(x.r) !== toHira(x.t)) ? x.r : "" })));
    }
    return hasKana(rec) ? furiganaSegments(rec.ja, rec.kana) : null;
  } catch (e) { return null; }
}

// 估算字寬（Scriptable 的 stack 不會自動換行，只能先估再縮小字級）：全形／假名／漢字 ≈ 1.0 倍字級，ASCII ≈ 0.55 倍
function furiWidth(str, size) {
  let n = 0;
  for (const ch of String(str || "")) n += /[\x00-\x7F]/.test(ch) ? 0.55 : 1.0;
  return n * size;
}
function furiSegWidth(seg, fj, fk) {
  return Math.max(furiWidth(seg.t, fj), furiWidth(seg.r, fk));
}
// 把注音段落切成兩行：找最接近總寬一半的段落邊界
function furiSplit2(segs, fj, fk) {
  const ws = segs.map(s => furiSegWidth(s, fj, fk));
  const total = ws.reduce((a, b) => a + b, 0);
  let acc = 0, best = 1, bestD = Infinity;
  for (let i = 0; i < segs.length - 1; i++) {
    acc += ws[i];
    const d = Math.abs(acc - total / 2);
    if (d < bestD) { bestD = d; best = i + 1; }
  }
  return [segs.slice(0, best), segs.slice(best)];
}

function cleanSentence(w) {
  const t = v => String(v || "").trim();
  let en = t(w.en);
  if (en) en = en.charAt(0).toUpperCase() + en.slice(1);
  const ja = t(w.ja);
  const out = { zh: t(w.zh), en, ja, kana: fixKana(ja, t(w.kana)) };
  // Gemini 直接切好的注音段落：驗證過（t 接起來 = ja、r 沒有漢字）才留，t 原樣保留、r 去頭尾空白
  if (validFuri(w.furi, ja, out.kana)) out.furi = w.furi.map(x => ({ t: x.t, r: x.r.trim() }));
  return out;
}
// 假名那一行要不要顯示：空白，或和日文一樣（日文沒有漢字）就不顯示
function hasKana(r) {
  const k = String(r.kana || "").trim(), j = String(r.ja || "").trim();
  return !!k && k !== j;
}

// ==== SCENE START ====
// 背景繪製（這一段也會被 build_preview.ps1 抽到電腦預覽頁使用，請保留上下標記）
// 種類：key、中文名稱、圖示、漸層上色、漸層下色
const CATEGORIES = [
  { key: "daily",     label: "日常生活",   emoji: "🏠", top: "#5B8DEF", bottom: "#8FC3FF" },
  { key: "food",      label: "餐廳點餐",   emoji: "🍜", top: "#E8784A", bottom: "#F7B267" },
  { key: "shop",      label: "購物",       emoji: "🛍️", top: "#C0558F", bottom: "#F19BC0" },
  { key: "travel",    label: "旅遊交通",   emoji: "🚃", top: "#2F9E8F", bottom: "#7FD6C2" },
  { key: "direction", label: "問路",       emoji: "🗺️", top: "#5D6D7E", bottom: "#9AA9B8" },
  { key: "hotel",     label: "飯店住宿",   emoji: "🏨", top: "#7B68B5", bottom: "#B3A4E6" },
  { key: "social",    label: "打招呼社交", emoji: "👋", top: "#D99A00", bottom: "#F4C95D" },
  { key: "health",    label: "看病藥局",   emoji: "🏥", top: "#D9534F", bottom: "#F29A97" },
  { key: "school",    label: "學校",       emoji: "🏫", top: "#3A87AD", bottom: "#7FC1E0" },
  { key: "work",      label: "職場",       emoji: "💼", top: "#4A4A4A", bottom: "#8A8A8A" },
];
function catInfo(key) { return CATEGORIES.find(c => c.key === key) || CATEGORIES[0]; }

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex(r, g, b) { return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join(""); }

// 垂直漸層（一條條橫帶疊起來）；帶子之間不重疊，alpha < 1 時才不會出現接縫
function fillGradient(ctx, W, H, top, bottom, alpha = 1) {
  const a = hexToRgb(top), b = hexToRgb(bottom), N = 64;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const y0 = Math.round((H / N) * i), y1 = Math.round((H / N) * (i + 1));
    ctx.setFillColor(new Color(rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t), alpha));
    ctx.fillRect(new Rect(0, y0, W, y1 - y0));
  }
}

// 背景：種類漸層 + 右側淡淡的大圖示。
// 圖示無法直接設透明度，所以先畫圖示，再蓋一層同樣漸層（84% 不透明），圖示就剩約 16%。
function drawBackground(ctx, W, H, catKey) {
  const cat = catInfo(catKey);
  const U = Math.min(W, H);
  fillGradient(ctx, W, H, cat.top, cat.bottom, 1);
  const size = U * 0.85;
  const cx = W - size * 0.42, cy = H * 0.5;
  ctx.setFont(Font.systemFont(size));
  ctx.setTextColor(new Color("#FFFFFF", 1));
  ctx.setTextAlignedCenter();
  ctx.drawTextInRect(cat.emoji, new Rect(cx - size * 0.75, cy - size * 0.62, size * 1.5, size * 1.3));
  fillGradient(ctx, W, H, cat.top, cat.bottom, 0.84);
  // 整體稍微壓暗一點，讓白字清楚
  ctx.setFillColor(new Color("#000000", 0.10));
  ctx.fillRect(new Rect(0, 0, W, H));
}

const FAMILY_SIZE = { small: [170, 170], medium: [364, 170], large: [364, 382], extraLarge: [780, 382] };
const FONT_SIZE = {               // 中文 / 英文 / 日文 / 假名
  small: [19, 12, 14, 10],
  medium: [27, 16, 19, 13],
  large: [36, 22, 28, 17],
  extraLarge: [42, 26, 32, 19],
};
// 右下角「‹ ›」按鈕：每顆的寬、高、字級（中型塞在最後一行右側，大型放在最底部一列）
const NAV_BTN = { w: 40, h: 30, font: 22 };
// ==== SCENE END ====

// ================== 和「每日一單字」連動（只讀，絕不寫入對方的任何檔案）==================
const WORD_SCRIPT_NAMES = ["每日一單字.js", "每日一單字-初級.js", "每日一單字-中級.js", "每日一單字-進階.js"];
const WORD_DIR_NAME = "DailyWord";
const _linkCache = {};     // level → { installed, word }；每次執行只讀一次

// 從單字庫挑「單字小工具現在顯示的字」（純函式，可單獨測試）（v1.1.2 改）：
// 等級順序：單字小工具設定的等級 → 句子的等級 → 其他等級（只看今天有出字的等級）
// 該等級今天有按過上一個/下一個（nav_state.json 的 date 是今天）→ 用「正在看」的那個字；
// 否則用今天的主要單字（gemini 優先於 backup，再比 createdAt 最早，和單字小工具一樣）
function pickLinkedWord(records, level, today, settingsLevel, nav) {
  const all = (Array.isArray(records) ? records : []).filter(r => r && r.id && r.en);
  const td = all.filter(r => r.date === today);
  if (!td.length) return null;
  const order = [];
  for (const lv of [settingsLevel, level, ...td.map(r => r.level)]) if (lv && !order.includes(lv)) order.push(lv);
  const t = v => String(v || "").trim();
  const out = r => ({ id: r.id, zh: t(r.zh), en: t(r.en), ja: t(r.ja), kana: t(r.kana) });
  for (const lv of order) {
    const c = td.filter(r => r.level === lv);
    if (!c.length) continue;
    const n = nav && nav[lv];
    if (n && n.date === today && n.id) { const v = all.find(r => r.id === n.id && r.level === lv); if (v) return out(v); }
    const rank = r => r.source === "gemini" ? 0 : 1;
    return out(c.slice().sort((a, b) => rank(a) - rank(b) || (a.createdAt || 0) - (b.createdAt || 0))[0]);
  }
  return out(td[0]);
}

// 英文句子有沒有用到這個單字（寬鬆檢查）：取單字裡最長的那一段字母，超過 4 個字母只比前 4 個，不分大小寫
function sentenceHasWord(en, wordEn) {
  const toks = (String(wordEn || "").toLowerCase().match(/[a-z]+/g) || []);
  if (!toks.length) return true;                       // 沒有英文字母可比，不檢查
  let best = toks[0];
  for (const t of toks) if (t.length > best.length) best = t;
  const key = best.length > 4 ? best.slice(0, 4) : best;
  return String(en || "").toLowerCase().includes(key);
}

// 「每日一單字」腳本有沒有裝（和這支腳本放同一個資料夾）
function wordScriptInstalled() {
  const path = String(module.filename || "");
  const sfm = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local();
  const dir = path.substring(0, path.lastIndexOf("/"));
  return WORD_SCRIPT_NAMES.some(n => sfm.fileExists(sfm.joinPath(dir, n)) || sfm.fileExists(sfm.joinPath(dir, "." + n + ".icloud")));
}

// 讀單字庫：iCloud 和本機都找，兩邊都有就用修改時間較新的；讀不到回傳 null
async function readWordDB() {
  const cands = [];
  try {
    const ic = FileManager.iCloud();
    cands.push({ m: ic, cloud: true, p: ic.joinPath(ic.joinPath(ic.documentsDirectory(), WORD_DIR_NAME), "words_db.json") });
  } catch (e) { /* 沒有 iCloud */ }
  cands.push({ m: fm, cloud: false, p: fm.joinPath(fm.joinPath(fm.documentsDirectory(), WORD_DIR_NAME), "words_db.json") });
  for (const c of cands) {
    let ok = false, t = 0;
    try { ok = c.m.fileExists(c.p) || (c.cloud && c.m.fileExists(c.m.joinPath(c.m.joinPath(c.m.documentsDirectory(), WORD_DIR_NAME), ".words_db.json.icloud"))); } catch (e) { }
    c.ok = ok;
    if (ok) { try { t = c.m.modificationDate(c.p).getTime(); } catch (e) { t = 0; } }
    c.t = t;
  }
  const list = cands.filter(c => c.ok).sort((a, b) => b.t - a.t);
  for (const c of list) {
    try {
      if (c.cloud) { try { await c.m.downloadFileFromiCloud(c.p); } catch (e) { /* 可能已經下載 */ } }
      const data = JSON.parse(c.m.readString(c.p));
      if (!Array.isArray(data)) continue;
      const wdir = fm.joinPath(fm.documentsDirectory(), WORD_DIR_NAME);
      const s = readJSON(fm.joinPath(wdir, "settings.json"), {});
      const nav = readJSON(fm.joinPath(wdir, "nav_state.json"), {});   // 單字小工具「正在看」哪個字
      return { records: data, settingsLevel: LEVELS[s.level] ? s.level : "", nav };
    } catch (e) { console.warn("讀單字庫失敗：" + e.message); }
  }
  return null;
}

// 回傳 { installed, word }；任何錯誤都當作沒連動，絕不讓小工具壞掉
async function linkState(level) {
  if (_linkCache[level]) return _linkCache[level];
  let st = { installed: false, word: null };
  try {
    // 單字腳本可能被改過名字，所以不只看檔名：單字庫裡有「今天的單字」也算有裝（v1.1.1）
    const d = await readWordDB();
    if (d) {
      const word = pickLinkedWord(d.records, level, todayKey(), d.settingsLevel, d.nav);
      if (word || wordScriptInstalled()) st = { installed: true, word };
    }
  } catch (e) { console.warn("連動檢查失敗：" + e.message); st = { installed: false, word: null }; }
  _linkCache[level] = st;
  return st;
}
async function linkedWord(level) { return (await linkState(level)).word; }
function curWordId(level) { const s = _linkCache[level]; return s && s.word ? s.word.id : ""; }

// ================== Gemini ==================
// avoidList：不要再出的英文句子（陣列）；salt：同一天要多句時讓內容不一樣
// word：連動時今天的單字 { zh, en, ja, kana }，沒有就是一般模式
async function askGemini(level, cat, avoidList, salt = 0, word = null) {
  const key = Keychain.contains(KEYCHAIN_KEY) ? Keychain.get(KEYCHAIN_KEY) : "";
  if (!key) throw new Error("尚未設定 API Key");
  const c = catInfo(cat);
  const avoid = avoidList.map(s => `- ${s}`).join("\n");
  const rule1 = word
    ? `1. 只要一句，而且要「用上」今天的單字：中文「${word.zh}」、English「${word.en}」、日文「${word.ja}」${word.kana && word.kana !== word.ja ? `（${word.kana}）` : ""}。英文句子一定要包含這個英文單字（或它自然的變化形），日文句子用上這個日文單字，中文句子用上這個中文詞。如果合適，就放在「${c.label}」種類的情境裡；如果不自然，就用任何日常生活的情境，不要硬湊。要是自然的口語，不要太冷門或太文謅謅。`
    : `1. 只要一句，是這個種類的情境裡真的會用到的自然口語，不要太冷門或太文謅謅。`;
  const maxWords = MAX_WORDS[level] + (word ? 2 : 0);
  const prompt =
`你是英文與日文的生活會話老師。請為台灣的學習者寫「今天的一句」生活常用句。
種類：${c.label}
等級：${LEVELS[level]}
規則：
${rule1}
2. en：英文句子，${maxWords} 個單字以內，句首大寫，句尾加標點。
3. zh：台灣繁體中文，用台灣慣用的語詞，口氣自然，不要翻譯腔，不要簡體字。
4. ja：日本人自然的口語，一律用有禮貌的「です／ます」形（丁寧語），例如「食べます」「食べましたか」「面白いです」「雨です」，不要用字典形或常體（「食べる」「食べた？」「面白い」「雨だ」）；固定的招呼語（例如「ただいま」「いただきます」）照原樣。用平常的漢字假名混合寫法，句尾加標點。
5. kana：把 ja 整句改寫成平假名（「每一個」漢字都換成讀音，kana 裡絕對不能出現任何漢字），片假名原樣保留，標點保留；如果 ja 本來就沒有漢字，kana 就和 ja 完全一樣。
6. furi：把 ja 切成小段的陣列，每段 { t, r }：漢字（或數字）那一段 r 填它的平假名讀音，其他段（假名、標點、英文）r 填空字串；所有 t 依序接起來要和 ja 一字不差。
7. zh、en、ja 三種語言的意思要一致。
8. 不要和以下已經出過的英文句子重複，意思也不要太接近：
${avoid || "（無）"}
${salt ? `（這是今天要的第 ${salt + 1} 句，請換一個不同的情境或句型。）` : ""}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 1.0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          zh: { type: "STRING" }, en: { type: "STRING" }, ja: { type: "STRING" }, kana: { type: "STRING" },
          furi: { type: "ARRAY", items: { type: "OBJECT", properties: { t: { type: "STRING" }, r: { type: "STRING" } }, required: ["t", "r"] } },
        },
        required: ["zh", "en", "ja", "kana"],
      },
    },
  };

  const models = (await geminiModels(key)).slice(0, GEMINI_MAX_TRIES);
  const fails = [];
  for (const model of models) {
    const r = await callModel(key, model, body);
    if (r.sentence) { rememberGoodModel(model); return r.sentence; }
    fails.push(`${model}：${r.reason}`);
  }
  const err = new Error(summarizeFails(fails));
  err.details = fails;
  throw err;
}

// ---- 讀音裡夾漢字（v1.3.1）----
// Gemini 偶爾沒把整句換成平假名（例如「このりょうりの主なアレルゲンは何ですか？」），
// 這樣「主」「何」就標不出讀音。發現時請 Gemini 只重寫讀音，日文本身不動。
const KANJI_RE = /[一-鿿㐀-䶿々〆]/;
function kanaHasKanji(r) { return !!(r && r.kana && KANJI_RE.test(r.kana)); }
// 回傳修好的讀音；失敗或還是有漢字就回傳 ""
async function repairKana(ja) {
  const key = Keychain.contains(KEYCHAIN_KEY) ? Keychain.get(KEYCHAIN_KEY) : "";
  if (!key || !ja) return "";
  const prompt =
`把下面這句日文的讀音寫出來：
日文：${ja}
規則：kana 是整句的平假名讀音，「每一個」漢字都要換成平假名，絕對不能留下任何漢字；片假名原樣保留，標點保留。
回傳 JSON：zh、en 填空字串，ja 原樣照抄上面的日文，kana 填讀音。`;
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: { zh: { type: "STRING" }, en: { type: "STRING" }, ja: { type: "STRING" }, kana: { type: "STRING" } },
        required: ["ja", "kana"],
      },
    },
  };
  const models = (await geminiModels(key)).slice(0, GEMINI_MAX_TRIES);
  for (const model of models) {
    const req = new Request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`);
    req.method = "POST";
    req.timeoutInterval = 12;
    req.headers = { "Content-Type": "application/json", "x-goog-api-key": key };
    req.body = JSON.stringify(body);
    try {
      const res = await req.loadJSON();
      if (res.error) continue;
      const o = JSON.parse(res.candidates[0].content.parts.map(p => p.text || "").join(""));
      const k = fixKana(ja, String(o.kana || "").trim());
      if (k && !KANJI_RE.test(k)) return k;
    } catch (e) { /* 換下一個模型 */ }
  }
  return "";
}
// 句子庫裡的舊句子：讀音有漢字就修一次（每句每天最多試一次，修好就存回句子庫）
async function ensureKana(rec) {
  try {
    if (!rec || !kanaHasKanji(rec) || rec.kanaFixTry === todayKey()) return;
    rec.kanaFixTry = todayKey();
    const k = await repairKana(rec.ja);
    if (k) { rec.kana = k; delete rec.kanaFixTry; }
    if (_db && _db.includes(rec)) await saveDB();
  } catch (e) { console.warn("修讀音失敗：" + e.message); }
}

// 把 Gemini 的錯誤翻成看得懂的短句
function explainError(status, msg) {
  const m = (msg || "").toLowerCase();
  if (status === 429 || m.includes("quota") || m.includes("resource_exhausted") || m.includes("rate")) return "額度用完或太頻繁（429）";
  if (status === 503 || m.includes("overloaded") || m.includes("unavailable")) return "伺服器忙碌（503）";
  if (status === 404 || m.includes("not found") || m.includes("no longer available") || m.includes("not supported")) return "模型不能用（404）";
  if (status === 400 && m.includes("api key")) return "API Key 無效";
  if (status === 403) return "沒有權限（403），請檢查 API Key";
  return (status ? `HTTP ${status}：` : "") + (msg || "未知錯誤").slice(0, 80);
}

function summarizeFails(fails) {
  if (!fails.length) return "找不到可用的 Gemini 模型";
  const reasons = [...new Set(fails.map(f => f.split("：").slice(1).join("：")))];
  return reasons.join("；");
}

// 呼叫一個模型；回傳 { sentence } 或 { reason, raw }
async function callModel(key, model, body) {
  const req = new Request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`);
  req.method = "POST";
  req.timeoutInterval = 12;
  req.headers = { "Content-Type": "application/json", "x-goog-api-key": key };
  req.body = JSON.stringify(body);
  try {
    const res = await req.loadJSON();
    const status = req.response ? req.response.statusCode : 0;
    if (res.error) return { reason: explainError(res.error.code || status, res.error.message), raw: res.error.message };
    const text = res.candidates[0].content.parts.map(p => p.text || "").join("");
    const s = cleanSentence(JSON.parse(text));
    if (!s.zh || !s.en || !s.ja) return { reason: "回傳欄位不完整" };
    return { sentence: s };
  } catch (e) {
    return { reason: "連線失敗：" + e.message.slice(0, 60), raw: e.message };
  }
}

// 問 Google 這把 Key 現在能用哪些 Flash 模型（每天查一次），查不到就用 GEMINI_MODELS
const MODELS_FILE = fm.joinPath(DIR, "models.json");
async function geminiModels(key, force = false) {
  const saved = readJSON(MODELS_FILE, {});
  if (!force && saved.v === 2 && saved.time && Date.now() - saved.time < 24 * 3600000 && saved.list && saved.list.length) return saved.list;
  let found = [];
  try {
    const req = new Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000");
    req.timeoutInterval = 15;
    req.headers = { "x-goog-api-key": key };
    const res = await req.loadJSON();
    const verOf = n => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    found = (res.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace(/^models\//, ""))
      .filter(n => /^gemini-/.test(n) && /flash/.test(n) && !/image|tts|audio|live|embed|vision|thinking|exp/.test(n))
      .filter(n => !/omni/.test(n))
      // 出句子不需要大模型：輕量版（lite）反應快、不會逾時，排最前面；同類中 -latest 和新版號優先，preview 排後面
      .sort((a, b) => {
        const score = n => (/lite/.test(n) ? 10000 : 0) + (/-latest$/.test(n) ? 1000 : 0) + verOf(n) * 10 - (/preview/.test(n) ? 500 : 0) - (/-\d{3,}$/.test(n) ? 1 : 0);
        return score(b) - score(a);
      });
  } catch (e) { console.warn("查詢模型清單失敗：" + e.message); }
  const good = saved.good ? [saved.good] : [];
  const list = [...new Set([...good, ...found.slice(0, 4), ...GEMINI_MODELS])].slice(0, 5);
  if (found.length) writeJSON(MODELS_FILE, { v: 2, time: Date.now(), list, found, good: saved.good });
  return list;
}

// 記住上次成功的模型，下次第一個就試它
function rememberGoodModel(model) {
  const saved = readJSON(MODELS_FILE, {});
  if (saved.good === model) return;
  saved.good = model;
  if (saved.list) saved.list = [model, ...saved.list.filter(m => m !== model)];
  writeJSON(MODELS_FILE, saved);
}

// 診斷：逐一測試每個模型，回傳文字報告
async function testGemini() {
  const key = Keychain.contains(KEYCHAIN_KEY) ? Keychain.get(KEYCHAIN_KEY) : "";
  if (!key) return "尚未設定 API Key";
  const models = await geminiModels(key, true);
  const saved = readJSON(MODELS_FILE, {});
  const body = { contents: [{ role: "user", parts: [{ text: '回傳 JSON：{"zh":"你好","en":"Hello.","ja":"こんにちは。","kana":"こんにちは。"}' }] }],
    generationConfig: { responseMimeType: "application/json" } };
  const lines = [`這把 Key 可用的 Flash 模型：${(saved.found || []).join(", ") || "（查不到，改用內建清單）"}`, ""];
  for (const m of models) {
    const r = await callModel(key, m, body);
    if (r.sentence) rememberGoodModel(m);
    lines.push(r.sentence ? `✅ ${m}` : `❌ ${m}：${r.reason}`);
  }
  return lines.join("\n");
}

// ================== 設定（種類、等級、字體）==================
function selectedCats() {
  const s = readJSON(SETTINGS_FILE, {});
  const list = Array.isArray(s.categories) ? s.categories.filter(k => CATEGORIES.some(c => c.key === k)) : [];
  return list.length ? list : DEFAULT_CATS.slice();
}
// 依 CATEGORIES 的順序輪流：今天的種類 = 選到的種類[今天的日編號 % 數量]
function todayCat() {
  const sel = CATEGORIES.map(c => c.key).filter(k => selectedCats().includes(k));
  return sel[dayIndex() % sel.length];
}
function catSummary() {
  const sel = selectedCats();
  return sel.length === CATEGORIES.length ? "全部" : sel.map(k => catInfo(k).label).join("、");
}

// 最後手段：備用表裡依今天挑一句（不管有沒有重複）
function backupSentence(cat) {
  const list = BACKUP[cat] || BACKUP.daily;
  return cleanSentence(list[hashStr(todayKey() + cat) % list.length]);
}

// 備用表裡挑一句句子庫還沒有的；全都出過就回傳 null
function pickBackup(cat, others) {
  const list = BACKUP[cat] || [];
  if (!list.length) return null;
  const start = hashStr(todayKey() + cat) % list.length;
  for (let i = 0; i < list.length; i++) {
    const s = cleanSentence(list[(start + i) % list.length]);
    if (!isDup(s, others)) return s;
  }
  return null;
}

// ================== 句子庫（sentences_db.json）==================
// 每筆：{ id, level, cat, date, en, zh, ja, kana, source: "gemini"|"backup", createdAt }
// 連動「每日一單字」時產生的 Gemini 句子另外有：wordId（單字庫的 id）、word { zh, en, ja, kana }
let _db = null;

function normEn(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function isDup(s, list) {          // 英文（去掉標點空白、不分大小寫）或日文相同就算重複，跨等級、跨種類也算
  const e = normEn(s.en), j = String(s.ja || "").trim();
  return list.some(r => normEn(r.en) === e || (j && String(r.ja || "").trim() === j));
}
function byCreated(a, b) { return a.createdAt - b.createdAt; }
function makeId() { return Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
// word：連動時今天的單字；只有 Gemini 句子會記（備用句子沒有 wordId / word）
function makeRecord(level, cat, s, source, date, createdAt, word = null) {
  const r = { id: makeId(), level, cat, date, en: s.en, zh: s.zh, ja: s.ja, kana: s.kana || "", source, createdAt };
  if (s.furi) r.furi = s.furi;
  if (word && source === "gemini") { r.wordId = word.id; r.word = { zh: word.zh, en: word.en, ja: word.ja, kana: word.kana }; }
  return r;
}

async function loadDB() {
  if (_db) return _db;
  let data = null;
  try {
    data = await readStore(DB_FILE, null);
  } catch (e) {                       // 檔案壞掉：留一份備份再重建，不要直接蓋掉
    console.warn("句子庫讀取失敗：" + e.message);
    try { store.copy(DB_FILE, store.joinPath(SDIR, "sentences_db.bad-" + Date.now() + ".json")); } catch (e2) { }
    data = [];
  }
  _db = Array.isArray(data) ? data : [];
  for (const r of _db) if (r && r.kana) r.kana = fixKana(r.ja, r.kana);   // 舊資料顯示時也校正
  return _db;
}
async function saveDB() { writeStore(DB_FILE, _db || []); }

function levelList(db, level) { return db.filter(r => r.level === level).sort(byCreated); }
function latestRec(db, level) { const l = levelList(db, level); return l.length ? l[l.length - 1] : (db.slice().sort(byCreated).pop() || null); }
const EXHAUSTED_MSG = "備用句用完了，請稍後再試（不會重複出現舊句子）";

// 向 Gemini 要一句新句子；重複就加進避免清單重抽（最多 GEMINI_DUP_RETRY 次）。
// 回傳 { sentence, source } ；Gemini 出錯回傳 { sentence: null, error }
// word：連動時今天的單字；句子沒用到單字當作重抽（寬鬆檢查），重抽用完仍沒用到就接受
async function produceSentence(level, cat, others, salt = 0, word = null) {
  const rejected = [];
  let missed = null;                  // 不重複、但沒用到單字的最後一句
  const recent = others.filter(r => r.cat === cat).sort(byCreated).map(r => r.en).slice(-AVOID_MAX);
  for (let t = 0; t <= GEMINI_DUP_RETRY; t++) {
    let s;
    try { s = await askGemini(level, cat, recent.concat(rejected), salt + t, word); }
    catch (e) { console.warn("Gemini 失敗：" + e.message); return { sentence: null, source: "backup", error: e }; }
    if (isDup(s, others)) {
      console.warn("Gemini 回傳重複的句子：" + s.en);
      rejected.push(s.en);
      continue;
    }
    if (word && !sentenceHasWord(s.en, word.en)) {
      console.warn("句子沒有用到單字「" + word.en + "」：" + s.en);
      missed = s; rejected.push(s.en);
      continue;
    }
    if (kanaHasKanji(s)) {                // 讀音裡還有漢字：只請 Gemini 重寫讀音，句子保留
      const k = await repairKana(s.ja);
      if (k) s.kana = k;
    }
    return { sentence: s, source: "gemini" };
  }
  if (missed) {                         // 沒用到單字但不重複的那一句：一樣要補修讀音
    if (kanaHasKanji(missed)) {
      const k = await repairKana(missed.ja);
      if (k) missed.kana = k;
    }
    return { sentence: missed, source: "gemini" };
  }
  const b = pickBackup(cat, others);
  if (b) return { sentence: b, source: "backup" };
  return { sentence: null, source: "backup", error: new Error("Gemini 一直給重複的句子") };   // 不接受重複
}

// 今天這個等級、今天的種類的「主要句子」（桌面小工具預設顯示的句子）
async function getSentence(level, force = false) {
  const db = await loadDB();
  const today = todayKey(), now = Date.now(), cat = todayCat();
  const lw = await linkedWord(level);                               // 連動時今天的單字；沒連動 / 還沒產生單字 = null
  syncNav(level, lw);
  const wid = lw ? lw.id : "";
  const cache = readJSON(CACHE_FILE, {});
  const ck = level + "|" + cat;
  const mine = db.filter(r => r.level === level && r.cat === cat && r.date === today).sort(byCreated);
  // 連動時，主要句子 = 用今天這個單字造的最早一句；一般模式 = 最早的 Gemini 句子
  const firstG = lw ? mine.find(r => r.source === "gemini" && r.wordId === lw.id) : mine.find(r => r.source === "gemini");
  const legacyG = lw && !firstG ? mine.find(r => r.source === "gemini") : null;   // 單字出現前就產生的句子（留著當歷史）
  const bk = mine.find(r => r.source === "backup");
  const c = cache[ck];
  const fresh = !!c && c.date === today && (c.wordId || "") === wid;   // 單字換了就不套用 30 分鐘等待，馬上重試
  if (!force) {
    if (firstG) return firstG;
    const shown = legacyG || bk;
    if (shown && fresh && c.lastTry && now - c.lastTry < RETRY_GEMINI_MIN * 60000) return shown;
    if (c && c.exhausted && fresh && now - c.lastTry < RETRY_GEMINI_MIN * 60000) {
      const last = latestRec(db, level);
      if (last) return last;
    }
  }
  const target = force ? (firstG || bk) : bk;                       // 成功時要被換掉的那一筆
  const others = db.filter(r => r !== target);
  const res = await produceSentence(level, cat, others, 0, lw);

  let rec, error = "", linkFail = "";
  if (res.sentence && res.source === "gemini") {
    rec = makeRecord(level, cat, res.sentence, "gemini", today, target ? target.createdAt : now, lw);
    if (target) db.splice(db.indexOf(target), 1);                   // 備用句子不留
    db.push(rec);
  } else if (target) {
    rec = target;                                                    // 失敗就維持原本那一句
    if (res.error) error = res.error.message;
  } else if (legacyG) {
    rec = legacyG;                                                   // 連動句子失敗：先顯示單字出現前的那一句，卡片上提示原因
    linkFail = res.error ? res.error.message : "暫時產生不出新句子";
  } else {
    const s = res.sentence || pickBackup(cat, others);
    const last = s ? null : latestRec(db, level);
    if (!s && last) {                                                // 備用句也用完了：不重複出舊句，小工具先顯示上一次的句子
      cache[ck] = { date: today, source: "exhausted", exhausted: true, lastTry: now, wordId: wid, error: (res.error ? res.error.message + "。" : "") + EXHAUSTED_MSG };
      writeJSON(CACHE_FILE, cache);
      return last;
    }
    rec = makeRecord(level, cat, s || backupSentence(cat), "backup", today, now);   // 句子庫是空的才會用到 backupSentence
    db.push(rec);
    if (res.error) error = res.error.message;
  }
  await saveDB();
  cache[ck] = { date: today, source: rec.source, lastTry: now, wordId: wid, error: rec.source === "backup" ? error : "" };
  if (linkFail) cache[ck].linkFail = linkFail;
  writeJSON(CACHE_FILE, cache);
  return rec;
}

// ================== 上一句 / 下一句（nav_state.json）==================
// nav[level] = { date, id, extraDate, extraCounts: {cat: n} }：date 不是今天就視為無效
function readNav() { return readJSON(NAV_FILE, {}); }
// wordId：記下「正在看」是在哪個單字之下選的；今天的單字出現或換了（和記的不同），就放掉「正在看」，回到新的主要句子
function setNav(nav, level, rec) {
  nav[level] = Object.assign({}, nav[level], { date: todayKey(), id: rec.id, wordId: curWordId(level) });
  writeJSON(NAV_FILE, nav);
}
function syncNav(level, lw) {
  try {
    const nav = readNav(), n = nav[level], wid = lw ? lw.id : "";
    if (n && n.date === todayKey() && (n.wordId || "") !== wid) {
      nav[level] = Object.assign({}, n, { id: null, wordId: wid });
      writeJSON(NAV_FILE, nav);
    }
  } catch (e) { console.warn("同步上一句/下一句狀態失敗：" + e.message); }
}
// lw：連動時今天的單字；有的話，主要句子是用這個單字造的最早一句
function todayRec(list, lw = null) {
  const cat = todayCat();
  const td = list.filter(r => r.date === todayKey() && r.cat === cat);
  if (lw) { const m = td.find(r => r.source === "gemini" && r.wordId === lw.id); if (m) return m; }
  return td.find(r => r.source === "gemini") || td[0] || null;
}
function currentRec(db, level, nav, lw = null) {
  const list = levelList(db, level);
  const s = nav[level];
  if (s && s.date === todayKey()) { const r = list.find(x => x.id === s.id); if (r) return r; }
  return todayRec(list, lw) || list[list.length - 1] || null;   // 今天還沒有句子（備用句用完）就顯示最近一句
}

// 小工具要顯示的句子：有「正在看」的句子就顯示它，否則是今天的句子
async function widgetSentence(level) {
  syncNav(level, await linkedWord(level));
  const nav = readNav(), s = nav[level];
  if (s && s.date === todayKey()) {
    const db = await loadDB();
    const r = db.find(x => x.id === s.id && x.level === level);
    if (r) return r;
  }
  return await getSentence(level);
}

// 回傳 { notice }（有訊息要顯示在卡片上）
async function navigate(level, dir) {
  const lw = await linkedWord(level);
  syncNav(level, lw);
  const db = await loadDB(), nav = readNav();
  const list = levelList(db, level);
  const cur = currentRec(db, level, nav, lw);
  const idx = cur ? list.indexOf(cur) : -1;
  if (dir === "prev") {
    if (idx <= 0) return { notice: "已經是第一句" };
    setNav(nav, level, list[idx - 1]);
    return {};
  }
  if (idx >= 0 && idx < list.length - 1) { setNav(nav, level, list[idx + 1]); return {}; }

  // 已經在最後一句：在今天的種類裡請 Gemini 再出一句新的
  const today = todayKey(), cat = todayCat(), n = nav[level] || {};
  const counts = n.extraDate === today ? Object.assign({}, n.extraCounts) : {};
  const cnt = counts[cat] || 0;
  if (cnt >= EXTRA_MAX_PER_DAY) return { notice: `今天「${catInfo(cat).label}」加出的句子已達上限（${EXTRA_MAX_PER_DAY} 句）` };
  const salt = db.filter(r => r.level === level && r.cat === cat && r.date === today).length;
  const res = await produceSentence(level, cat, db, salt, lw);   // 連動時：再用同一個單字出一句
  let s = res.sentence, source = res.source, notice = "";
  if (!s) {
    const why = res.error ? res.error.message : "未知原因";
    s = pickBackup(cat, db);
    if (!s) return { notice: "產生新句子失敗：" + why + "。" + EXHAUSTED_MSG };
    source = "backup";
    notice = "Gemini 失敗：" + why + "，這句改用備用句子";
  }
  const rec = makeRecord(level, cat, s, source, today, Date.now(), lw);
  db.push(rec);
  await saveDB();
  counts[cat] = cnt + 1;
  nav[level] = Object.assign({}, n, { date: today, id: rec.id, wordId: lw ? lw.id : "", extraDate: today, extraCounts: counts });
  writeJSON(NAV_FILE, nav);
  return notice ? { notice } : {};
}

// ================== 自動更新 ==================
const UPDATE_FILE = fm.joinPath(DIR, "update.json");

function versionNewer(a, b) {           // a 是否比 b 新
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}

// 回傳 { status: "updated" | "latest" | "skipped" | "error", version, message }
async function checkUpdate(force = false) {
  const info = readJSON(UPDATE_FILE, {});
  if (!force && info.lastCheck && Date.now() - info.lastCheck < UPDATE_CHECK_HOURS * 3600000) return { status: "skipped" };
  try {
    const req = new Request(UPDATE_URL + "?t=" + Date.now());
    req.timeoutInterval = 15;
    const code = await req.loadString();
    const m = code.match(/const SCRIPT_VERSION = "([\d.]+)"/);
    if (!m || code.length < 5000 || !code.includes("// ==== SCENE END ====")) throw new Error("下載內容不完整");
    writeJSON(UPDATE_FILE, { lastCheck: Date.now(), remote: m[1] });
    if (!versionNewer(m[1], SCRIPT_VERSION)) return { status: "latest", version: SCRIPT_VERSION };
    const path = module.filename;
    const sfm = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local();
    sfm.writeString(path, code);
    // 同一個資料夾裡「每日一句.js」「每日一句-初級.js」…（createLevelScripts 建的副本）如果已經存在，也一起換成新版
    const dir = path.substring(0, path.lastIndexOf("/"));
    const names = [LEVEL_SCRIPT_BASE, ...Object.keys(LEVELS).map(lv => `${LEVEL_SCRIPT_BASE}-${lv}`)].map(n => n + ".js");
    for (const n of names) {
      try {
        const p = sfm.joinPath(dir, n);
        if (p === path || !sfm.fileExists(p)) continue;   // 只換已經存在的；iCloud 的 .icloud 佔位檔不處理
        sfm.writeString(p, code);
      } catch (e) { console.warn("更新副本腳本失敗（" + n + "）：" + e.message); }
    }
    return { status: "updated", version: m[1] };
  } catch (e) {
    console.warn("檢查更新失敗：" + e.message);
    writeJSON(UPDATE_FILE, { lastCheck: Date.now(), error: e.message });
    return { status: "error", message: e.message };
  }
}

function sceneImage(family, cat) {
  const [W, H] = FAMILY_SIZE[family] || FAMILY_SIZE.medium;
  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  drawBackground(ctx, W, H, cat);
  return ctx.getImage();
}

// ================== 組小工具 ==================
function actionUrl(action, level) {
  return `scriptable:///run/${encodeURIComponent(Script.name())}?action=${action}&level=${encodeURIComponent(level)}`;
}

// 在 stack 裡放「‹」「›」兩顆按鈕（各自帶 url，點了會打開 Scriptable 的句子卡）
function addNavButtons(stack, level) {
  for (const [label, action] of [["‹", "prev"], ["›", "next"]]) {
    const b = stack.addStack();
    b.size = new Size(NAV_BTN.w, NAV_BTN.h);
    b.centerAlignContent();
    b.url = actionUrl(action, level);
    const t = b.addText(label);
    t.font = Font.systemFont(NAV_BTN.font);
    t.textColor = new Color("#FFFFFF", 0.85);
    t.shadowColor = new Color("#000000", 0.45);
    t.shadowRadius = 3;
    t.shadowOffset = new Point(0, 1);
  }
}

function addLine(w, text, font, alpha, lines = 1) {
  const t = w.addText(text);
  t.font = font;
  t.textColor = new Color("#FFFFFF", alpha);
  t.centerAlignText();
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.5;
  t.shadowColor = new Color("#000000", 0.45);
  t.shadowRadius = 3;
  t.shadowOffset = new Point(0, 1);
  return t;
}

// 注音一行：橫向 stack，每個段落是直向 stack（上：原文，下：讀音）。
// 沒有讀音的段落也放一個空白讀音，高度才會一致、基線對齊。
// avail：可用寬度（點），超過就等比例縮小字級；回傳實際使用的縮放比。
function addFuriganaLine(parent, segs, fj, fk, avail) {
  // v1.2.2：直向 stack 不會把內容左右置中。不能用固定寬度 + 彈性空白（v1.2.1：彈性空白本身會佔位，短字被截成「…」），
  // 改成：較窄的那一行（原文或讀音）左右各補「固定寬度」的空白，補的量 = 兩行估算寬度差的一半；不設固定寬度，字不會被截掉
  const total = segs.reduce((a, s) => a + furiSegWidth(s, fj, fk), 0);
  const scale = avail && total > avail ? avail / total : 1;
  const fjUse = fj * scale, fkUse = fk * scale;
  const h = parent.addStack();
  h.layoutHorizontally();
  h.topAlignContent();
  const shadow = t => {
    t.shadowColor = new Color("#000000", 0.45);
    t.shadowRadius = 3;
    t.shadowOffset = new Point(0, 1);
  };
  const padded = (v, str, font, pad) => {
    const row = v.addStack();
    row.layoutHorizontally();
    if (pad >= 0.5) row.addSpacer(pad);
    const t = row.addText(str);
    t.font = font;
    t.textColor = new Color("#FFFFFF", 1);
    t.lineLimit = 1;
    shadow(t);
    if (pad >= 0.5) row.addSpacer(pad);
  };
  for (const s of segs) {
    const v = h.addStack();
    v.layoutVertically();
    const wb = furiWidth(s.t, fjUse), wr = s.r ? furiWidth(s.r, fkUse) : 0;
    padded(v, s.t, Font.boldSystemFont(fjUse), wr > wb ? (wr - wb) / 2 : 0);
    padded(v, s.r || " ", Font.semiboldSystemFont(fkUse), s.r && wb > wr ? (wb - wr) / 2 : 0);
  }
  return scale;
}

// ---- 鎖定畫面（單色）----
function lockText(stack, str, font, opacity = 1) {
  const t = stack.addText(str);
  t.font = font; t.lineLimit = 1; t.minimumScaleFactor = 0.5;
  t.textColor = new Color("#ffffff", opacity);
  return t;
}
// 鎖定畫面字體大小：[中文, 英文, 日文]
const LOCK_SIZES = {
  "小": [17, 14, 12],
  "中": [21, 16, 14],
  "大": [24, 18, 15],
};
const DEFAULT_LOCK_SIZE = "中";
function lockSize() { const s = readJSON(SETTINGS_FILE, {}); return LOCK_SIZES[s.lockSize] ? s.lockSize : DEFAULT_LOCK_SIZE; }

// 鎖定畫面注音：最多 2 列、靠左、白色單色、無陰影。
// 做法同 addFuriganaLine（v1.2.2）：直向 stack 不會置中，所以較窄的一行左右補「固定寬度」空白，
// 不用固定 stack 寬度、也不在段落裡放彈性空白（會被截成「…」）。
// avail：可用寬度（點）。先在原字級下貪心換行；超過 2 列就整體等比縮小，直到 2 列放得下（最多縮 8 次），
// 還是放不下的剩餘段落全塞進第 2 列，交給 minimumScaleFactor 0.9 微調。
function addLockFurigana(parent, segs, fj, fk, avail) {
  const wrap = (sc) => {
    const rows = [[]];
    let cur = 0;
    for (const s of segs) {
      const sw = furiSegWidth(s, fj * sc, fk * sc);
      if (cur + sw > avail && rows[rows.length - 1].length > 0) { rows.push([]); cur = 0; }
      rows[rows.length - 1].push(s);
      cur += sw;
    }
    return rows;
  };
  const total = segs.reduce((a, s) => a + furiSegWidth(s, fj, fk), 0);
  let sc = total > avail ? Math.min(1, (2 * avail * 0.92) / total) : 1;   // 預留一點貪心換行浪費的空間
  let rows = wrap(sc);
  for (let n = 0; rows.length > 2 && n < 8; n++) { sc *= 0.95; rows = wrap(sc); }
  if (rows.length > 2) rows = [rows[0], [].concat(...rows.slice(1))];   // 上限 2 列
  const fjUse = fj * sc, fkUse = Math.max(6, fk * sc);
  const white = new Color("#ffffff", 1);
  const padded = (v, str, font, pad) => {
    const row = v.addStack();
    row.layoutHorizontally();
    if (pad >= 0.5) row.addSpacer(pad);
    const t = row.addText(str);
    t.font = font;
    t.textColor = white;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.9;
    if (pad >= 0.5) row.addSpacer(pad);
  };
  const col = parent.addStack();
  col.layoutVertically();
  rows.forEach((rs, i) => {
    if (i > 0) col.addSpacer(1);
    const h = col.addStack();
    h.layoutHorizontally();
    h.topAlignContent();
    for (const s of rs) {
      const v = h.addStack();
      v.layoutVertically();
      const wb = furiWidth(s.t, fjUse), wr = s.r ? furiWidth(s.r, fkUse) : 0;
      padded(v, s.t, Font.boldSystemFont(fjUse), wr > wb ? (wr - wb) / 2 : 0);
      padded(v, s.r || " ", Font.semiboldSystemFont(fkUse), s.r && wb > wr ? (wb - wr) / 2 : 0);
    }
  });
}

// half："zhen" 左半（中文 + 英文）、"ja" 右半（日文注音）、"" 原本的三行版
function buildLockWidget(w, rec, family, half = "") {
  const [fz, fe, fj] = LOCK_SIZES[lockSize()];
  if (family === "accessoryInline") {       // 時間上方那一行：只能一行字，只放中文
    lockText(w, rec.zh, Font.systemFont(14));
    return w;
  }
  if (family === "accessoryCircular") {     // 圓形：只放種類圖示
    w.addAccessoryWidgetBackground = true;
    const c = w.addStack(); c.layoutVertically(); c.centerAlignContent();
    lockText(c, catInfo(rec.cat).emoji, Font.systemFont(28));
    return w;
  }
  if (half === "zhen") {                    // 左半：中文（粗體一行）＋ 英文（最多兩行）
    w.setPadding(0, 2, 0, 0);
    const col = w.addStack(); col.layoutVertically();
    lockText(col, rec.zh, Font.heavySystemFont(fz));
    const en = lockText(col, rec.en, Font.systemFont(fe));
    en.lineLimit = 2; en.minimumScaleFactor = 0.6;
    return w;
  }
  if (half === "ja") {                      // 右半：日文＋平假名注音，最多兩列
    w.setPadding(0, 2, 0, 0);
    const col = w.addStack(); col.layoutVertically();
    const fjj = fj + 1, fkk = Math.max(8, Math.round(fjj * 0.6));
    const segs = segsOf(rec);
    if (segs) {
      addLockFurigana(col, segs, fjj, fkk, 150);   // 鎖定畫面長方形小工具約 155 點寬
    } else {                                // 沒有讀音或對不起來：日文＋假名兩段文字
      const t = lockText(col, rec.ja, Font.boldSystemFont(fjj));
      t.lineLimit = 2; t.minimumScaleFactor = 0.6;
      if (hasKana(rec)) {
        const k = lockText(col, rec.kana, Font.systemFont(fkk), 0.85);
        k.lineLimit = 2;
      }
    }
    return w;
  }
  // accessoryRectangular：中文 / 英文 / 日文 三行
  w.setPadding(0, 2, 0, 0);
  const col = w.addStack(); col.layoutVertically();
  lockText(col, rec.zh, Font.heavySystemFont(fz));
  lockText(col, rec.en, Font.systemFont(fe));
  lockText(col, rec.ja, Font.systemFont(fj), 0.85);
  return w;
}

// rec：{ zh, en, ja, kana, cat }
function buildWidget(rec, family, level = DEFAULT_LEVEL, half = "") {
  const w = new ListWidget();
  const isAccessory = family && family.startsWith("accessory");
  w.url = actionUrl("card", level);   // 點整塊：打開句子卡（small 只能整塊一個 url）

  // 半夜過後換句子；用備用句子時，過一陣子（RETRY_GEMINI_MIN 分鐘）再試 Gemini，否則每小時換一次
  // 鎖定畫面（accessory）小工具也要設，不然系統不知道什麼時候該重畫
  const nextMin = rec.source === "backup" ? RETRY_GEMINI_MIN : 60;
  const next = new Date(Date.now() + nextMin * 60000);
  const midnight = new Date(); midnight.setHours(24, 0, 30, 0);
  w.refreshAfterDate = next < midnight ? next : midnight;

  if (isAccessory) return buildLockWidget(w, rec, family, half);   // 鎖定畫面：單色文字

  const fam = FONT_SIZE[family] ? family : "medium";
  const [fz, fe, fj, fk] = FONT_SIZE[fam];
  w.backgroundImage = sceneImage(fam, rec.cat);
  w.setPadding(fam === "medium" ? 6 : 10, 12, fam === "medium" ? 6 : 10, 12);

  // small：沒有按鈕。medium：按鈕塞在最後一行的右側（中型高度很緊，不另外佔一列）。
  // large / extraLarge：按鈕放在最底部右下角。
  const cornerRow = fam === "large" || fam === "extraLarge";
  const zhFont = Font.heavyRoundedSystemFont ? Font.heavyRoundedSystemFont(fz) : Font.heavySystemFont(fz);
  w.addSpacer();
  addLine(w, rec.zh, zhFont, 1, cornerRow ? 2 : 1);
  w.addSpacer(fam === "small" ? 2 : 4);
  addLine(w, rec.en, Font.mediumRoundedSystemFont ? Font.mediumRoundedSystemFont(fe) : Font.mediumSystemFont(fe), 0.95);
  w.addSpacer(fam === "small" ? 4 : 8);
  // 最後一行（有假名是假名，否則是日文）：medium 時放進一個橫列，左邊留和按鈕一樣寬的空白，文字才會真的置中
  // build(parent)：把內容畫進 parent（文字或注音皆可）
  const addLast = (build) => {
    if (fam !== "medium") { build(w); return; }
    const row = w.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.addSpacer(NAV_BTN.w * 2);
    row.addSpacer();
    build(row);
    row.addSpacer();
    addNavButtons(row, level);
  };
  const addLastText = (text, font, alpha) => addLast(p => addLine(p, text, font, alpha));
  // 注音句：讀音直接放在漢字下方，取代原本獨立的假名行
  const segs = segsOf(rec);
  if (segs) {
    const fkF = Math.round(fj * 0.65);
    const famW = { small: 155, medium: 338, large: 338, extraLarge: 715 }[fam];
    // 注音行一律用整個寬度（medium 不再和按鈕擠同一列，否則只剩 150 點寬、字會太小）
    const avail = famW - 24;
    const totalW = segs.reduce((a, s) => a + furiSegWidth(s, fj, fkF), 0);
    // 大尺寸若要縮到 6 成以下，改成切兩行，字才不會太小
    const twoRows = cornerRow && avail / totalW < 0.6 && segs.length > 1;
    const rows = twoRows ? furiSplit2(segs, fj, fkF) : [segs];
    rows.forEach((rs, i) => {
      if (i > 0) w.addSpacer(2);
      const r = w.addStack();          // 兩側留彈性空白才會置中
      r.layoutHorizontally();
      r.addSpacer();
      addFuriganaLine(r, rs, fj, fkF, avail);
      r.addSpacer();
    });
    if (fam === "medium") {            // medium：按鈕改放在注音行下方右側（小小一列）
      const row = w.addStack();
      row.layoutHorizontally();
      row.addSpacer();
      addNavButtons(row, level);
    }
  } else if (hasKana(rec)) {
    addLine(w, rec.ja, Font.boldSystemFont(fj), 1);
    w.addSpacer(1);
    addLastText(rec.kana, Font.systemFont(fk), 0.85);
  } else {
    addLastText(rec.ja, Font.boldSystemFont(fj), 1);
  }
  w.addSpacer();
  if (cornerRow) {
    const row = w.addStack();
    row.layoutHorizontally();
    row.addSpacer();
    addNavButtons(row, level);
  }

  return w;
}

// ================== App 內選單 ==================
async function askApiKey() {
  const a = new Alert();
  a.title = "設定 Gemini API Key";
  a.message = "到 aistudio.google.com 取得免費 API Key 後貼上。Key 只會存在這支 iPhone 的鑰匙圈裡（和「每日一單字」共用，已經設定過就不用再設）。";
  a.addSecureTextField("貼上 API Key", "");
  a.addAction("儲存");
  a.addCancelAction("取消");
  if ((await a.presentAlert()) === -1) return false;
  const v = a.textFieldValue(0).trim();
  if (!v) return false;
  Keychain.set(KEYCHAIN_KEY, v);
  return true;
}

async function pick(title, options) {
  const a = new Alert();
  a.title = title;
  options.forEach(o => a.addAction(o));
  a.addCancelAction("取消");
  return await a.presentSheet();
}

async function present(w, family) {
  if (family === "small") await w.presentSmall();
  else if (family === "large") await w.presentLarge();
  else if (family === "accessoryRectangular") {
    if (typeof w.presentAccessoryRectangular === "function") await w.presentAccessoryRectangular();
    else await showMessage("無法預覽", "這個版本的 Scriptable 不支援鎖定畫面預覽，請直接加到鎖定畫面看。");
  }
  else await w.presentMedium();
}

async function showMessage(title, message) {
  const a = new Alert(); a.title = title; a.message = message || ""; a.addAction("好"); await a.present();
}

function updateMessage(r) {
  if (r.status === "updated") return ["已更新到 v" + r.version, "請關掉這個畫面，再點一次「每日一句」就是新版。桌面小工具也會在下次重新整理時換成新版。"];
  if (r.status === "latest") return ["已經是最新版", "目前版本 v" + SCRIPT_VERSION];
  return ["檢查更新失敗", (r.message || "") + "\n請確認網路後再試一次。"];
}

// ================== 發音（iPhone 內建語音）==================
// 用隱藏的 WebView 呼叫 speechSynthesis，可以指定語言與速度；不行就退回 Scriptable 的 Speech.speak
let _ttsView = null;
async function speak(text, lang, rate) {
  text = String(text || "").trim();
  if (!text) return;
  try {
    if (!_ttsView) { _ttsView = new WebView(); await _ttsView.loadHTML("<html><body></body></html>"); }
    const js = `(function(){
      try {
        var s = window.speechSynthesis;
        if (!s) { completion("no"); return; }
        s.cancel();
        var u = new SpeechSynthesisUtterance(${JSON.stringify(text)});
        u.lang = ${JSON.stringify(lang)}; u.rate = ${Number(rate) || 1};
        var pref = ${JSON.stringify(lang.slice(0, 2))};
        var full = ${JSON.stringify(lang)}.toLowerCase();
        // 排除 iOS 內建的特效聲音（Albert、Bad News…）與 Eloquence 聲音（Eddy、Flo…）：
        // 英文語音原本分數全是 0，排序後第一個常是沙啞的 Albert，所以要先剔除
        var BAD = ["albert","bad news","bahh","bells","boing","bubbles","cellos","good news","jester","organ","superstar","trinoids","whisper","wobble","zarvox","fred","junior","ralph","kathy","eddy","flo","grandma","grandpa","reed","rocko","sandy","shelley"];
        function isBad(v) {
          var id = ((v.voiceURI || "") + " " + (v.name || "")).toLowerCase();
          if (id.indexOf("speech.synthesis") >= 0 || id.indexOf("eloquence") >= 0) return true;
          return BAD.indexOf((v.name || "").toLowerCase().trim()) >= 0;
        }
        function score(v) {
          var id = ((v.voiceURI || "") + " " + (v.name || "")).toLowerCase();
          var sc = 0;
          // 地區完全相符（例如 en-US）加分，其次系統預設語音加分
          if (String(v.lang || "").toLowerCase().replace("_","-") === full) sc += 8;
          if (v.default) sc += 3;
          if (id.indexOf("premium") >= 0 || id.indexOf("高品質") >= 0) sc += 30;
          if (id.indexOf("enhanced") >= 0 || id.indexOf("加強") >= 0) sc += 20;
          if (id.indexOf("siri") >= 0) sc += 5;
          if (/kyoko|o-ren|samantha|ava|zoe|evan|nathan|nicky|allison|susan|tom|karen|daniel|serena|moira|tessa|hattori|otoya/.test(id)) sc += 2;
          if (id.indexOf("compact") >= 0) sc -= 10;
          return sc;
        }
        function pick() {
          var vs = s.getVoices().filter(function(v){ return v.lang && v.lang.replace("_","-").indexOf(pref) === 0; });
          // 剔除特效聲音；若全被剔除就回傳 null，只靠 u.lang 讓系統用該語言的預設語音
          vs = vs.filter(function(v){ return !isBad(v); });
          vs.sort(function(a, b){ return score(b) - score(a); });
          return vs[0] || null;
        }
        function go() { var v = pick(); if (v) { u.voice = v; u.lang = v.lang; } s.speak(u); }
        var done = false; var fin = function(r){ if (!done) { done = true; completion(r); } };
        u.onend = function(){ fin("ok"); }; u.onerror = function(e){ fin("err:" + (e && e.error)); };
        if (s.getVoices().length) go();
        else { var started = false; var once = function(){ if (!started) { started = true; go(); } };
          s.onvoiceschanged = once; setTimeout(once, 800); }
        setTimeout(function(){ fin("timeout"); }, 30000);
      } catch (e) { completion("err:" + e.message); }
    })();`;
    const r = await _ttsView.evaluateJavaScript(js, true);
    // 連按時前一句會被 cancel（interrupted／canceled），不要再退回 Speech.speak 重唸一次
    if (r === "ok" || r === "timeout" || /interrupted|canceled/.test(String(r))) return;
    console.warn("WebView 發音失敗：" + r);
  } catch (e) { console.warn("WebView 發音錯誤：" + e.message); }
  try { await Speech.speak(text); } catch (e) { console.warn("Speech 發音錯誤：" + e.message); }
}
// 日文唸原句（含漢字）：語音靠漢字查出每個詞的高低音，全平假名會唸得像機器人；原句空白才用讀音
function jaSpeechText(rec) {
  const j = String(rec.ja || "").trim();
  return j || String(rec.kana || "").trim();
}

// ================== 句型解說（v1.7.0）==================
// 轉義 HTML（& < > " '）：所有句子與 Gemini 的內容放進網頁前都要先經過這裡
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// 請 Gemini 解說一句；所有模型都失敗就丟出 Error
async function askExplain(rec) {
  const key = Keychain.contains(KEYCHAIN_KEY) ? Keychain.get(KEYCHAIN_KEY) : "";
  if (!key) throw new Error("尚未設定 Gemini API Key");
  const lv = LEVELS[rec.level] || "";
  const prompt =
`你是日文與英文老師，請為台灣的學習者解說下面這一句。
日文：${rec.ja}
讀音：${rec.kana}
中文：${rec.zh}
英文：${rec.en}
程度：${lv}
規定：
1. 一律使用台灣繁體中文，白話好懂，不要簡體字，不要太學術。
2. 如果這句日文是「です／ます」禮貌形，請解釋禮貌形的用法與和原形的差別；如果是常體（較早的句子可能是），請說明常體適合用在什麼場合，並寫出禮貌形的說法。
3. 內容精簡，每一段 1～3 句。
4. words：把日文句子依序拆成詞，t 是日文詞，r 是平假名讀音（沒有漢字就給空字串），m 是中文意思與作用（例如「早餐（名詞）」「把…（受詞助詞）」）。
5. pattern：重點句型名稱 title、說明 desc，forms 列出動詞或形容詞的變化（例如「食べる（原形）→ 食べます（禮貌）→ 食べました（禮貌過去）」），沒有就給空陣列。
6. why：2～3 點，說明為什麼這樣寫。
7. en：英文句型 pattern（例如「Have you + 過去分詞 + yet?」）與說明 desc。
8. alt：換個說法，給同句型的另一個例句，ja 用です／ます形，kana 全部用平假名，另附 zh、en。`;
  const S = { type: "STRING" };
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          words: { type: "ARRAY", items: { type: "OBJECT", properties: { t: S, r: S, m: S }, required: ["t", "r", "m"] } },
          pattern: { type: "OBJECT", properties: { title: S, desc: S, forms: { type: "ARRAY", items: S } }, required: ["title", "desc", "forms"] },
          why: { type: "ARRAY", items: S },
          en: { type: "OBJECT", properties: { pattern: S, desc: S }, required: ["pattern", "desc"] },
          alt: { type: "OBJECT", properties: { ja: S, kana: S, zh: S, en: S }, required: ["ja", "kana", "zh", "en"] },
        },
        required: ["words", "pattern", "why", "en", "alt"],
      },
    },
  };
  const models = (await geminiModels(key)).slice(0, GEMINI_MAX_TRIES);
  const fails = [];
  for (const model of models) {
    const req = new Request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`);
    req.method = "POST";
    req.timeoutInterval = 30;
    req.headers = { "Content-Type": "application/json", "x-goog-api-key": key };
    req.body = JSON.stringify(body);
    try {
      const res = await req.loadJSON();
      const status = req.response ? req.response.statusCode : 0;
      if (res.error) { fails.push(model + "：" + explainError(res.error.code || status, res.error.message)); continue; }
      const o = JSON.parse(res.candidates[0].content.parts.map(p => p.text || "").join(""));
      if (!validExplain(o)) { fails.push(model + "：回傳內容不完整"); continue; }
      return o;
    } catch (e) {
      fails.push(model + "：連線或解析失敗：" + String(e.message).slice(0, 60));
    }
  }
  throw new Error(summarizeFails(fails));
}

// 檢查解說物件的形狀
function validExplain(o) {
  const str = x => typeof x === "string";
  const strs = a => Array.isArray(a) && a.every(str);
  try {
    if (!o || typeof o !== "object") return false;
    if (!Array.isArray(o.words) || !o.words.length) return false;
    if (!o.words.every(w => w && str(w.t) && str(w.r) && str(w.m))) return false;
    if (!o.pattern || !str(o.pattern.title) || !str(o.pattern.desc) || !strs(o.pattern.forms)) return false;
    if (!strs(o.why)) return false;
    if (!o.en || !str(o.en.pattern) || !str(o.en.desc)) return false;
    if (!o.alt || !str(o.alt.ja) || !str(o.alt.kana) || !str(o.alt.zh) || !str(o.alt.en)) return false;
    return o.alt.ja.trim() !== "";
  } catch (e) { return false; }
}

// 取得解說：有存過就直接用；force 為 true 時重新請 Gemini
async function getExplain(rec, force) {
  if (!force && rec.explain && rec.explain.v === 1) return rec.explain;
  const o = await askExplain(rec);
  if (!validExplain(o)) throw new Error("解說內容不完整");
  rec.explain = { v: 1, at: Date.now(), ...o };
  if (_db && _db.includes(rec)) await saveDB();
  return rec.explain;
}

// 產生解說頁的完整 HTML；所有內容先轉義才放進去
function explainHTML(rec, ex, err) {
  const sec = (title, inner) => `<section><h2>${esc(title)}</h2>${inner}</section>`;
  const head =
`<section class="top"><div class="ja">${esc(rec.ja)}</div><div class="kana">${esc(rec.kana)}</div><div class="zh">${esc(rec.zh)}</div><div class="en">${esc(rec.en)}</div></section>`;
  let body = head;
  let btns = "";
  if (err || !ex) {
    body += `<section class="err"><b>解說產生失敗：${esc(err || "未知錯誤")}</b></section>`;
    body += `<button class="b" onclick="regen()">🔄 再試一次</button>`;
  } else {
    const words = ex.words.map(w =>
      `<tr><td class="t">${esc(w.t)}${w.r && w.r !== w.t ? `<br><span class="r">（${esc(w.r)}）</span>` : ""}</td><td>${esc(w.m)}</td></tr>`).join("");
    body += sec("■ 逐字拆解", `<table>${words}</table>`);
    const forms = (ex.pattern.forms || []).map(f => `<div class="f">${esc(f)}</div>`).join("");
    body += sec("■ 重點句型", `<p><b>${esc(ex.pattern.title)}</b></p><p>${esc(ex.pattern.desc)}</p>${forms}`);
    body += sec("■ 為什麼這樣寫", `<ul>${ex.why.map(w => `<li>${esc(w)}</li>`).join("")}</ul>`);
    body += sec("■ 英文句型", `<p><b>${esc(ex.en.pattern)}</b></p><p>${esc(ex.en.desc)}</p>`);
    body += sec("■ 換個說法",
      `<p class="aj">${esc(ex.alt.ja)}</p><p class="kana">${esc(ex.alt.kana)}</p><p>${esc(ex.alt.zh)}</p><p>${esc(ex.alt.en)}</p>`);
    btns = `<div class="row"><button class="b" onclick="say(D.ja,'ja-JP',1)">🔊 日文</button><button class="b" onclick="say(D.ja,'ja-JP',0.6)">🐢 慢速</button><button class="b" onclick="say(D.en,'en-US',1)">🔊 英文</button></div>`;
    body = head + btns + body.slice(head.length);
    body += `<p class="note">解說由 Gemini 產生，僅供參考</p><button class="b" onclick="regen()">🔄 重新產生解說</button>`;
  }
  const data = JSON.stringify({ ja: jaSpeechText(rec), en: String(rec.en || "") }).replace(/</g, "\\u003c");
  const css =
`*{box-sizing:border-box}:root{color-scheme:light dark}html{-webkit-text-size-adjust:100%}body{overflow-wrap:anywhere}
body{font-family:-apple-system,"PingFang TC","Helvetica Neue",sans-serif;font-size:17px;line-height:1.6;margin:0;padding:16px;background:#fff;color:#000}
@media (prefers-color-scheme: dark){body{background:#000;color:#fff}section{background:#1c1c1e!important}.kana,.r,.note{color:#98989f!important}.b{background:#2c2c2e!important}td{border-color:#38383a!important}}
section{background:#f2f2f7;border-radius:14px;padding:14px 16px;margin:0 0 14px}
h2{font-size:18px;font-weight:700;margin:0 0 8px}
.ja{font-size:26px;font-weight:700}.kana{color:#6e6e73;font-size:14px}.zh,.en{margin-top:4px}
.aj{font-size:20px;font-weight:700}
table{width:100%;border-collapse:collapse}td{padding:6px 4px;border-bottom:1px solid #d1d1d6;vertical-align:top}td.t{white-space:nowrap;font-weight:600;padding-right:12px}.r{font-size:13px;color:#6e6e73;font-weight:400}
p{margin:6px 0}ul{margin:0;padding-left:20px}li{margin:4px 0}.f{margin:4px 0;font-size:16px}
.err{color:#d70015}
.row{display:flex;gap:8px;margin:0 0 14px}.row .b{flex:1;margin:0}
.b{display:block;width:100%;font-size:17px;padding:12px;border:0;border-radius:12px;background:#e5e5ea;color:#007aff;margin:8px 0}
.note{text-align:center;color:#6e6e73;font-size:13px;margin-top:18px}`;
  const js =
`var D = ${data};
function regen(){ location.href = "scriptable-explain://regen"; }
var BAD = ["albert","bad news","bahh","bells","boing","bubbles","cellos","good news","jester","organ","superstar","trinoids","whisper","wobble","zarvox","fred","junior","ralph","kathy","eddy","flo","grandma","grandpa","reed","rocko","sandy","shelley"];
function isBad(v){ var id=((v.voiceURI||"")+" "+(v.name||"")).toLowerCase(); if(id.indexOf("speech.synthesis")>=0||id.indexOf("eloquence")>=0) return true; return BAD.indexOf((v.name||"").toLowerCase().trim())>=0; }
function score(v,lang){ var id=((v.voiceURI||"")+" "+(v.name||"")).toLowerCase(); var sc=0;
  if(String(v.lang||"").toLowerCase().replace("_","-")===lang.toLowerCase()) sc+=8;
  if(v.default) sc+=3;
  if(id.indexOf("premium")>=0||id.indexOf("高品質")>=0) sc+=30;
  if(id.indexOf("enhanced")>=0||id.indexOf("加強")>=0) sc+=20;
  if(id.indexOf("siri")>=0) sc+=5;
  if(/kyoko|o-ren|samantha|ava|zoe|evan|nathan|nicky|allison|susan|tom|karen|daniel|serena|moira|tessa|hattori|otoya/.test(id)) sc+=2;
  if(id.indexOf("compact")>=0) sc-=10;
  return sc; }
function pick(s,lang){ var vs=s.getVoices().filter(function(v){return v.lang&&v.lang.replace("_","-").indexOf(lang.slice(0,2))===0;}).filter(function(v){return !isBad(v);}); vs.sort(function(a,b){return score(b,lang)-score(a,lang);}); return vs[0]||null; }
function say(text, lang, rate){
  try{ var s=window.speechSynthesis; if(!s||!text) return; s.cancel();
    var u=new SpeechSynthesisUtterance(text); u.lang=lang; u.rate=rate;
    var v=pick(s,lang); if(v){u.voice=v;u.lang=v.lang;}
    s.speak(u);
  }catch(e){}
}`;
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>句型解說</title><style>${css}</style></head><body>${body}<script>${js}</script></body></html>`;
}

// 顯示解說頁（WebView）；整個流程不會把錯誤丟到外面
async function showExplain(rec) {
  try {
    let ex = null, err = "";
    try { ex = await getExplain(rec, false); } catch (e) { err = e.message; }
    const wv = new WebView();
    let busy = false;
    wv.shouldAllowRequest = r => {
      try {
        if (String(r.url).startsWith("scriptable-explain://")) {
          if (!busy) {
            busy = true;
            (async () => {
              let ex2 = null, err2 = "";
              try {
                await wv.evaluateJavaScript('document.body.innerHTML="<p style=\\"padding:24px\\">重新產生中…</p>"', false);
              } catch (e) {}
              try { ex2 = await getExplain(rec, true); } catch (e) { err2 = e.message; }
              try { await wv.loadHTML(explainHTML(rec, ex2, err2)); } catch (e) {}
              busy = false;
            })();
          }
          return false;
        }
      } catch (e) {}
      return true;
    };
    await wv.loadHTML(explainHTML(rec, ex, err));
    await wv.present(true);
  } catch (e) {
    try { const a = new Alert(); a.title = "句型解說"; a.message = "無法顯示解說：" + e.message; a.addAction("好"); await a.present(); } catch (e2) {}
  }
}

// ================== 句子卡（UITable 全螢幕）==================
// action：prev / next / card（從小工具的按鈕或點擊進來）；也可以從句子庫列表進來（action = "card"）
// 「📖 今日單字：雨傘　Umbrella　傘（かさ）」；假名空白或和日文一樣就不顯示
function wordLine(w) {
  const k = String(w.kana || "").trim(), j = String(w.ja || "").trim();
  return `📖 今日單字：${w.zh}　${w.en}　${j}` + (k && k !== j ? `（${k}）` : "");
}
async function showCard(level, action) {
  const table = new UITable();
  table.showSeparators = false;
  let rec = null, idx = 0, total = 0, notice = "", busyMsg = "載入中…", busy = true;

  async function refreshState() {
    const db = await loadDB();
    const list = levelList(db, level);
    rec = currentRec(db, level, readNav(), await linkedWord(level));
    await ensureKana(rec);                 // 讀音裡夾漢字的舊句子，順手修好
    idx = rec ? list.indexOf(rec) : 0;
    total = list.length;
  }

  function textRow(text, size, bold, color, height) {
    const row = new UITableRow();
    row.height = height;
    row.dismissOnSelect = false;
    const c = row.addText(text);
    c.centerAligned();
    c.titleFont = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
    if (color) c.titleColor = color;
    table.addRow(row);
  }

  // 注音句：每個段落一格（標題＝原文，副標＝讀音），依估算寬度給 widthWeight；
  // 超過一行（約 370pt）就貪婪地換行，兩側補空白格讓整行置中。
  function furiganaRows(segs) {
    const FJ = 26, FK = 17, LINE_W = 320;   // 320 × 1.08 ≈ 346，小於手機表格可用寬度
    const lines = [[]];
    let cur = 0;
    for (const s of segs) {
      const sw = furiSegWidth(s, FJ, FK);
      if (cur + sw > LINE_W && lines[lines.length - 1].length) { lines.push([]); cur = 0; }
      lines[lines.length - 1].push({ s, sw });
      cur += sw;
    }
    // 每一行畫成一張圖（DrawContext）：表格儲存格太窄時會把字變成「…」，畫圖就不會
    const HJ = Math.ceil(FJ * 1.35), HK = Math.ceil(FK * 1.35);
    // 文字顏色跟著深淺色模式（淺色模式用黑字，不然白底看不到）
    const fg = Device.isUsingDarkAppearance() ? Color.white() : Color.black();
    for (const line of lines) {
      const ws = line.map(x => x.sw * 1.08 + 2);          // 多留一點寬，避免字被擠到下一行
      const W = Math.ceil(ws.reduce((a, b) => a + b, 0)) + 4;
      const ctx = new DrawContext();
      ctx.size = new Size(W, HJ + HK);
      ctx.opaque = false;
      ctx.respectScreenScale = true;
      ctx.setTextAlignedCenter();
      let x = 2;
      line.forEach(({ s }, i) => {
        ctx.setFont(Font.boldSystemFont(FJ));
        ctx.setTextColor(fg);
        ctx.drawTextInRect(s.t, new Rect(x, 0, ws[i], HJ));
        if (s.r) {
          ctx.setFont(Font.semiboldSystemFont(FK));
          ctx.setTextColor(fg);
          ctx.drawTextInRect(s.r, new Rect(x, HJ, ws[i], HK));
        }
        x += ws[i];
      });
      const row = new UITableRow();
      row.height = HJ + HK + 10;
      row.dismissOnSelect = false;
      const c = row.addImage(ctx.getImage());
      c.centerAligned();
      table.addRow(row);
    }
  }

  function render() {
    table.removeAllRows();
    if (rec) {
      const ci = catInfo(rec.cat);
      textRow(`${ci.emoji} ${ci.label}`, 20, true, null, 52);
      textRow(`${level} ・ ${rec.date} ・ 第 ${idx + 1} / 共 ${total} 句`, 14, false, Color.gray(), 36);
      if (rec.word) textRow(wordLine(rec.word), 15, false, Color.gray(), 36);
    } else {
      textRow(level, 14, false, Color.gray(), 44);
    }
    if (busy) {
      textRow(busyMsg, 24, true, Color.gray(), 120);
    } else if (rec) {
      textRow(rec.zh, 30, true, null, 84);
      textRow(rec.en, 22, false, null, 72);
      const segs = segsOf(rec);
      if (segs) {
        furiganaRows(segs);
      } else {
        textRow(rec.ja, 26, true, null, 72);
        if (hasKana(rec)) textRow(rec.kana, 18, false, Color.gray(), 56);
      }
      if (rec.source === "backup") {
        const err = (readJSON(CACHE_FILE, {})[level + "|" + rec.cat] || {}).error;
        textRow("（備用句子）" + (err && rec.date === todayKey() ? "\nGemini 失敗：" + err : ""), 13, false, Color.gray(), err ? 56 : 28);
      }
    }
    const ex = (readJSON(CACHE_FILE, {})[level + "|" + todayCat()] || {});
    if (!notice && ex.exhausted && ex.date === todayKey()) notice = "今天的新句子還沒產生：" + ex.error;
    if (!notice && ex.linkFail && ex.date === todayKey()) notice = "用今天單字造的句子還沒產生：" + ex.linkFail;
    if (notice) textRow(notice, 15, true, Color.orange(), 80);   // 高一點，長訊息可以換行

    // 發音按鈕列：日文、慢速、英文
    if (!busy && rec) {
      const pr = new UITableRow();
      pr.height = 56;
      pr.dismissOnSelect = false;
      const mkp = (title, fn) => {
        const c = UITableCell.button(title);
        c.centerAligned();
        c.widthWeight = 1;
        c.titleColor = Color.blue();
        c.titleFont = Font.systemFont(17);
        c.onTap = () => { try { fn().catch(() => {}); } catch (e) {} };
        pr.addCell(c);
      };
      mkp("🔊 日文", () => speak(jaSpeechText(rec), "ja-JP", 1.0));
      mkp("🐢 慢速", () => speak(jaSpeechText(rec), "ja-JP", 0.6));
      mkp("🔊 英文", () => speak(rec.en, "en-US", 1.0));
      table.addRow(pr);
    }

    // 句型解說按鈕列
    if (!busy && rec) {
      const cur = rec;
      const er = new UITableRow();
      er.height = 52;
      er.dismissOnSelect = false;
      const ec = UITableCell.button("📖 句型解說  ›");
      ec.centerAligned();
      ec.titleColor = Color.blue();
      ec.titleFont = Font.systemFont(17);
      ec.onTap = async () => {
        try {
          if (!cur.explain) { notice = "解說產生中…（約 2～5 秒）"; render(); }
          await showExplain(cur);
        } catch (e) { console.warn("句型解說失敗：" + e.message); }
        notice = "";
        try { render(); } catch (e) {}
      };
      er.addCell(ec);
      table.addRow(er);
    }

    const br = new UITableRow();
    br.height = 64;
    br.dismissOnSelect = false;
    const mk = (title, fn) => {
      const c = UITableCell.button(title);
      c.centerAligned();
      c.widthWeight = 1;
      c.titleColor = Color.blue();
      c.onTap = fn;
      br.addCell(c);
    };
    mk("‹ 上一句", () => step("prev"));
    mk("下一句 ›", () => step("next"));
    table.addRow(br);

    // 關閉：UITable 只能靠「點選 dismissOnSelect 的列」從程式關掉
    const cr = new UITableRow();
    cr.height = 56;
    cr.dismissOnSelect = true;
    const cc = cr.addText("關閉");
    cc.centerAligned();
    cc.titleColor = Color.gray();
    cr.onSelect = () => {};
    table.addRow(cr);
    table.reload();
  }

  async function step(dir) {
    if (busy) return;
    busy = true; notice = "";
    busyMsg = "產生中…";
    try {
      // 只有「下一句」且已經在最後一句時才會等比較久，其他情況瞬間完成
      const db = await loadDB();
      const list = levelList(db, level);
      const cur = currentRec(db, level, readNav(), await linkedWord(level));
      if (dir === "next" && cur && list.indexOf(cur) === list.length - 1) render();   // 先顯示「產生中…」
      const r = await navigate(level, dir);
      notice = r.notice || "";
    } catch (e) { notice = "發生錯誤：" + e.message; }
    await refreshState();
    busy = false;
    render();
  }

  render();                                   // 先畫「載入中…」
  const shown = table.present(true);          // 不等它，下面繼續做事
  try {
    await getSentence(level);                 // 確保今天的句子存在（通常小工具已經先做好了）
    await refreshState();
    busy = false;
    render();
    if (action === "prev" || action === "next") await step(action);
  } catch (e) {
    busy = false; notice = "發生錯誤：" + e.message; render();
  }
  await shown;
}

// ================== 句子庫（複習）==================
async function showLibrary() {
  let filter = "";                                       // 空字串 = 全部種類
  while (true) {
    const db = await loadDB();
    const table = new UITable();
    table.showSeparators = true;
    let picked = null, wantFilter = false;

    const fr = new UITableRow();
    fr.height = 48;
    fr.backgroundColor = Color.dynamic(new Color("#E5E5EA"), new Color("#2C2C2E"));
    const fc = fr.addText(`種類：${filter ? catInfo(filter).emoji + " " + catInfo(filter).label : "全部"}　（點這裡切換）`);
    fc.titleColor = Color.blue();
    fr.onSelect = () => { wantFilter = true; };
    table.addRow(fr);

    if (!db.length) {
      const row = new UITableRow(); row.addText("句子庫還是空的"); table.addRow(row);
    }
    for (const lv of Object.keys(LEVELS)) {
      const list = levelList(db, lv).filter(r => !filter || r.cat === filter).reverse();   // 最新在上
      if (!list.length) continue;
      const head = new UITableRow();
      head.isHeader = true;
      head.backgroundColor = Color.dynamic(new Color("#E5E5EA"), new Color("#2C2C2E"));
      head.addText(`${lv}（${list.length} 句）`);
      table.addRow(head);
      for (const r of list) {
        const row = new UITableRow();
        row.height = 60;
        const c = row.addText(`${catInfo(r.cat).emoji} ${r.zh}`, `${r.date}　${r.en}` + (r.source === "backup" ? "　備用句子" : "") + (r.word ? `　📖 ${r.word.zh}` : ""));
        c.titleFont = Font.systemFont(17);
        c.subtitleFont = Font.systemFont(12);
        c.subtitleColor = Color.gray();
        row.onSelect = () => { picked = r; };
        table.addRow(row);
      }
    }
    await table.present(true);
    if (wantFilter) {
      const opts = ["全部種類"].concat(CATEGORIES.map(c => `${c.emoji} ${c.label}`));
      const j = await pick("篩選種類", opts);
      if (j !== -1) filter = j === 0 ? "" : CATEGORIES[j - 1].key;
      continue;
    }
    if (!picked) return;
    await linkedWord(picked.level);                        // 先讀一次連動狀態，setNav 才記得到單字 id
    setNav(readNav(), picked.level, picked);               // 之後按上一句 / 下一句，從這裡繼續
    await showCard(picked.level, "card");                  // 看完卡片關掉，會回到列表
  }
}

// ================== 等級 ==================
// 決定順序：小工具 Parameter → 腳本名稱（例如「每日一句-中級」）→ App 選單設定的等級 → 初級
const LEVEL_SCRIPT_BASE = "每日一句";

function levelFromName() {
  const n = Script.name();
  return Object.keys(LEVELS).find(lv => n.includes(lv)) || "";
}
function settingLevel() {
  const s = readJSON(SETTINGS_FILE, {});
  return LEVELS[s.level] ? s.level : DEFAULT_LEVEL;
}
function resolveLevel(param) {
  const lvPart = parseWidgetParam(param).level;   // 先去掉「中英／日文」半邊標記，只剩等級
  if (lvPart.trim()) return normalizeLevel(lvPart);
  return levelFromName() || settingLevel();
}

async function chooseLevelSetting() {
  const lv = Object.keys(LEVELS);
  const cur = settingLevel();
  const j = await pick(`設定等級（目前：${cur}）`, lv.map(l => l === cur ? `${l}　✓` : l));
  if (j === -1) return;
  writeJSON(SETTINGS_FILE, { ...readJSON(SETTINGS_FILE, {}), level: lv[j] });
  let msg = `這支手機的小工具會顯示「${lv[j]}」句子。\n（Parameter 有填等級、或選了「每日一句-○級」腳本的小工具，以那邊為準。）\n桌面小工具會在下次重新整理時換過來。`;
  if (levelFromName()) msg += `\n\n注意：你現在開的是「${Script.name()}」，這支腳本固定是 ${levelFromName()}。`;
  await showMessage("已設定等級", msg);
}

async function chooseLockSize() {
  const sz = Object.keys(LOCK_SIZES);
  const cur = lockSize();
  const j = await pick(`鎖定畫面字體（目前：${cur}）`, sz.map(s => s === cur ? `${s}　✓` : s));
  if (j === -1) return;
  writeJSON(SETTINGS_FILE, { ...readJSON(SETTINGS_FILE, {}), lockSize: sz[j] });
  await showMessage("已設定鎖定畫面字體", `鎖定畫面字體改為「${sz[j]}」。\n可以點「預覽（鎖定畫面）」看看，鎖定畫面會在下次重新整理時換過來。`);
}

// 種類：可複選；每天從選到的種類中輪流（至少要留一個）
async function chooseCategories() {
  let sel = selectedCats();
  const table = new UITable();
  table.showSeparators = true;

  function render() {
    table.removeAllRows();
    const hr = new UITableRow();
    hr.height = 64;
    hr.dismissOnSelect = false;
    const hc = hr.addText("點選要出句子的種類", "可以複選，每天會從選到的種類中輪流（至少選一個）");
    hc.titleFont = Font.boldSystemFont(17);
    hc.subtitleFont = Font.systemFont(12);
    hc.subtitleColor = Color.gray();
    table.addRow(hr);
    for (const c of CATEGORIES) {
      const on = sel.includes(c.key);
      const row = new UITableRow();
      row.height = 52;
      row.dismissOnSelect = false;
      const a = row.addText(`${c.emoji}  ${c.label}`);
      a.widthWeight = 80;
      a.titleFont = Font.systemFont(18);
      const b = row.addText(on ? "✓" : "");
      b.widthWeight = 20;
      b.rightAligned();
      b.titleColor = Color.blue();
      b.titleFont = Font.boldSystemFont(20);
      row.onSelect = () => {
        if (on) { if (sel.length > 1) sel = sel.filter(k => k !== c.key); }
        else sel = sel.concat(c.key);
        render();
      };
      table.addRow(row);
    }
    const dr = new UITableRow();
    dr.height = 56;
    dr.dismissOnSelect = true;
    const dc = dr.addText("完成");
    dc.centerAligned();
    dc.titleColor = Color.blue();
    dc.titleFont = Font.boldSystemFont(18);
    dr.onSelect = () => {};
    table.addRow(dr);
    table.reload();
  }

  render();
  await table.present(false);
  writeJSON(SETTINGS_FILE, { ...readJSON(SETTINGS_FILE, {}), categories: sel });
  await showMessage("已設定種類", `句子種類：${catSummary()}\n今天的種類：${catInfo(todayCat()).emoji} ${catInfo(todayCat()).label}\n\n桌面小工具會在下次重新整理時換過來。`);
}

// 把自己複製成「每日一句-初級 / 中級 / 進階」三個腳本，編輯小工具時可以從 Script 下拉選單選等級
async function createLevelScripts() {
  const path = module.filename;
  const isCloud = path.includes("Mobile Documents");
  const sfm = isCloud ? FileManager.iCloud() : FileManager.local();
  if (isCloud && !sfm.isFileDownloaded(path)) await sfm.downloadFileFromiCloud(path);
  const code = sfm.readString(path);
  const dir = path.substring(0, path.lastIndexOf("/"));
  const made = [];
  for (const lv of Object.keys(LEVELS)) {
    const name = `${LEVEL_SCRIPT_BASE}-${lv}`;
    sfm.writeString(sfm.joinPath(dir, name + ".js"), code);
    made.push(name);
  }
  await showMessage("已建立三個等級的腳本",
    made.join("\n") + "\n\n用法：長按桌面小工具 →「編輯小工具」→ Script 選上面其中一個，Parameter 留空白。\n這三個腳本都會自動更新，不用另外處理。");
}

// ================== App 內選單 ==================
async function runInApp() {
  if (!Keychain.contains(KEYCHAIN_KEY)) await askApiKey();
  const auto = await checkUpdate();
  if (auto.status === "updated") { const [t, m] = updateMessage(auto); await showMessage(t, m); return; }

  const level = resolveLevel("");
  const items = [
    ["預覽（中型）", async () => present(buildWidget(await getSentence(level), "medium", level), "medium")],
    ["預覽（小型）", async () => present(buildWidget(await getSentence(level), "small", level), "small")],
    ["預覽（大型）", async () => present(buildWidget(await getSentence(level), "large", level), "large")],
    ["預覽（鎖定畫面）", async () => present(buildWidget(await getSentence(level), "accessoryRectangular", level), "accessoryRectangular")],
    ["預覽（鎖定畫面・左：中英）", async () => present(buildWidget(await getSentence(level), "accessoryRectangular", level, "zhen"), "accessoryRectangular")],
    ["預覽（鎖定畫面・右：日文）", async () => present(buildWidget(await getSentence(level), "accessoryRectangular", level, "ja"), "accessoryRectangular")],
    [`設定種類（目前：${catSummary()}）`, chooseCategories],
    [`設定等級（目前：${level}）`, chooseLevelSetting],
    [`鎖定畫面字體（目前：${lockSize()}）`, chooseLockSize],
    ["建立三個等級的腳本", createLevelScripts],
    ["句子庫（複習）", showLibrary],
    ["重新產生今日句子", async () => present(buildWidget(await getSentence(level, true), "medium", level), "medium")],
    ["設定 / 更換 API Key", askApiKey],
    [`檢查更新（目前 v${SCRIPT_VERSION}）`, async () => { const [t, m] = updateMessage(await checkUpdate(true)); await showMessage(t, m); }],
    ["測試 Gemini 連線", async () => showMessage("Gemini 連線測試", await testGemini())],
  ];
  let linkLine = "";
  try {
    const ls = await linkState(level);
    linkLine = ls.installed
      ? "\n連動：每日一單字（" + (ls.word ? `今天的單字：${ls.word.zh}` : "今天的單字還沒產生") + "）"
      : "\n連動：沒有（找不到每日一單字今天的單字）";
  } catch (e) { /* 連動資訊只是顯示用 */ }
  const i = await pick(`每日一句（${level}・${catSummary()}）` + linkLine, items.map(x => x[0]));
  if (i === -1) return;
  await items[i][1]();
}

// ================== 主程式 ==================
const query = args.queryParameters || {};
if (config.runsInWidget) {
  const level = resolveLevel(args.widgetParameter);
  const half = parseWidgetParam(args.widgetParameter).half;   // 鎖定畫面左右半邊："zhen" / "ja" / ""
  const family = config.widgetFamily || "medium";
  let rec;
  try { rec = await widgetSentence(level); await ensureKana(rec); }
  catch (e) {                                     // 句子庫或網路出問題：至少顯示一句備用句子
    console.warn("取得句子失敗：" + e.message);
    const cat = todayCat();
    rec = Object.assign({ cat }, backupSentence(cat));
  }
  Script.setWidget(buildWidget(rec, family, level, half));
  await checkUpdate();             // 每天一次，新版在下次重新整理時生效
} else if (["prev", "next", "card"].includes(query.action)) {
  await showCard(query.level ? normalizeLevel(query.level) : resolveLevel(""), query.action);   // 從小工具的按鈕進來
} else {
  await runInApp();
}
Script.complete();
