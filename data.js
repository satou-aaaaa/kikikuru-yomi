// キキクルよみの問題を作る（ブラウザと node の両方で使う）。
// 中身は、気象庁の「キキクル（危険度分布）」と「防災気象情報と警戒レベルとの対応について」のページ（下の SRC）に書いてあることだけ（2026-11-22 に読んだ）。
// 扱うのは「キキクルの色と、警戒レベル相当・とる行動」「キキクルの種類と指数」だけ。地震・津波・大雨の行動とハザードマップ（防災の判断 bousai-handan）・
// 台風（台風よみ taifu-yomi）・雷（kaminari-mamoru）とは重ねない。
// 1問は、架空の場面（場所・キキクルの種類・色）を見て、とる行動を選ぶ（正解したら2段目「警戒レベルいくつ相当？」）か、キキクルのしくみの問いに答える。
// 乱数 R は呼ぶ回数が毎回同じになるように使う（sort の比較の中では引かない）。同じ tag なら、どの端末でも同じ問題になる。
// KINDS・言い回し・まちがいの選び肢は、足すだけでも過去の日の問題が変わる（選ぶ範囲が変わるため）。公開したあとは変えず、変えるときは qa/run.mjs の PINS を作り直して PR に理由を書く。
(function (root) {
  "use strict";
  const LV = ["やさしい", "ふつう", "むずかしい"];
  const J = "https://www.jma.go.jp/jma/kishou/know/bosai/";

  // 出典（画面の「なぜ」に出す）
  const SRC = {
    kikikuru: ["気象庁「キキクル（危険度分布）」", J + "riskmap.html"],
    level: ["気象庁「防災気象情報と警戒レベルとの対応について」", J + "alertlevel.html"],
  };

  // とる行動（色ごと。黄→赤→紫→黒の順）。気象庁「防災気象情報と警戒レベルとの対応について」の表の言葉を短くしたもの
  const LEVELS = ["ハザードマップで避難先と避難経路を確かめる", "高齢者等は避難し、ほかの人は避難の準備をする", "避難指示がなくても、自ら避難の判断をする", "直ちに身の安全を確保する"];
  const COLORS = { ki: ["黄", "注意"], aka: ["赤", "警戒"], murasaki: ["紫", "危険"], kuro: ["黒", "災害切迫"] };
  const CI = { ki: 0, aka: 1, murasaki: 2, kuro: 3 };
  const stageOf = (c) => CI[c];
  const RANGE = ["黄「注意」", "赤「警戒」", "紫「危険」", "黒「災害切迫」"];

  // 2段目「警戒レベルいくつ相当？」の4つ（色で決まる）
  const GROUPS = {
    l2: { name: "警戒レベル2相当", sub: "避難行動の確認" },
    l3: { name: "警戒レベル3相当", sub: "高齢者等避難の目安" },
    l4: { name: "警戒レベル4相当", sub: "避難指示の目安" },
    l5: { name: "警戒レベル5相当", sub: "緊急安全確保の判断材料" },
  };
  const GOF = ["l2", "l3", "l4", "l5"];
  const GRP_WHY = {
    l2: "黄「注意」は警戒レベル2相当です。ハザードマップ等で、災害が想定される区域や避難先・避難経路を確かめます。",
    l3: "赤「警戒」は警戒レベル3相当で、自治体が「高齢者等避難」を出す目安です。高齢者等は危険な場所から避難します。",
    l4: "紫「危険」は警戒レベル4相当で、自治体が「避難指示」を出す目安です。危険な場所から避難が必要です。",
    l5: "黒「災害切迫」は警戒レベル5相当で、自治体が「緊急安全確保」を出す判断材料です。命の危険が迫っています。",
  };

  // part:ri:begin（shared-workflows の template/parts/data/ri.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1));
  // part:ri:end
  // part:shuffle:begin（shared-workflows の template/parts/data/shuffle.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function shuffle(R, a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = ri(R, 0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  // part:shuffle:end
  // part:pickN:begin（shared-workflows の template/parts/data/pickN.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function pickN(R, a, n) { return shuffle(R, a).slice(0, n); }
  // part:pickN:end
  const MEDIA = { basho: "キキクルの画面", shurui: "キキクルの種類", level: "警戒レベル", shikumi: "キキクルのしくみ" };

  // 行動の選び肢：やさしいは3つ、ふつう・むずかしいは4つ。やさしいは答えのとなりを1つまでにする。むずかしいは答えのとなりを必ず入れる
  function distract(R, a, lv) {
    const all = LEVELS.map((_, i) => i).filter((i) => i !== a), nb = all.filter((i) => Math.abs(i - a) === 1), far = all.filter((i) => Math.abs(i - a) >= 2);
    if (lv === 0) return far.length >= 2 ? pickN(R, far, 2) : [...far, ...pickN(R, nb, 2 - far.length)];
    if (lv === 2) { const n1 = pickN(R, nb, 1); return [...n1, ...pickN(R, all.filter((i) => !n1.includes(i)), 2)]; }
    return pickN(R, all, 3);
  }
  // 場面の場所（キキクルの種類ごと。どれも架空）
  const PLACE = {
    dosha: ["がけの近くの家", "山すその住宅地", "急な斜面の下の家", "沢ぞいの集落"],
    shinsui: ["周りより低い土地の家", "アパートの1階", "地下の駐車場がある建物", "低い土地の住宅地"],
    kozui: ["川ぞいの家", "中小河川の近くの家", "堤防の近くの住宅地", "二つの川が合わさる近くの家"],
  };
  const KNAME = { dosha: "土砂キキクル", shinsui: "浸水キキクル", kozui: "洪水キキクル" };
  const WHO = ["高齢の家族と", "子どもと", "ひとりで"];
  // 色の言い方：やさしいは色と名前、ふつうは色だけ、むずかしいは名前だけ
  const colorText = (c, lv) => (lv === 0 ? `${COLORS[c][0]}「${COLORS[c][1]}」` : lv === 1 ? `${COLORS[c][0]}色` : `「${COLORS[c][1]}」`);
  const SIT = [
    (w, p, k, c) => `${w}${p}にいる。${k}が${c}になった。`,
    (w, p, k, c) => `${k}で、${p}の所が${c}。${w}家にいる。`,
    (w, p, k, c) => `大雨の日、${w}${p}にいる。${k}は${c}。`,
    (w, p, k, c) => `${p}。${k}の表示が${c}に変わった。${w}いる。`,
  ];
  function scene(c, kind, lv) {
    const a = stageOf(c), pl = PLACE[kind];
    return (R) => {
      const si = ri(R, 0, SIT.length - 1), pi = ri(R, 0, pl.length - 1), wi = ri(R, 0, WHO.length - 1), ds = distract(R, a, lv);
      const q = SIT[si](WHO[wi], pl[pi], KNAME[kind], colorText(c, lv)) + "　とる行動は？";
      return { type: "act", media: MEDIA.basho, q, opts: shuffle(R, [a, ...ds]).map((i) => LEVELS[i]), ans: LEVELS[a], rev: false, v: `${si}.${pi}.${wi}:${ds.join(".")}` };
    };
  }
  const T = (lv, c, kind, look) => {
    const a = stageOf(c);
    return { id: `${c}-${kind}${lv}`, lv, a, ans: LEVELS[a], grp: GOF[a], col: "basho", name: `${KNAME[kind]}の${RANGE[a]}`, look, key: `${RANGE[a]}のときは「${LEVELS[a]}」です。`,
      why: `${RANGE[a]}は警戒レベル${a + 2}相当です。とる行動は「${LEVELS[a]}」です。`, src: ["level"], make: scene(c, kind, lv) };
  };
  // しくみの問題。ans：答え、ws：まちがいの選び肢の候補（やさしいは2つ、ほかは3つ使う）、sit：問いの言い方
  function fact(col, sit, ans, ws) {
    return (R, lv) => {
      const si = ri(R, 0, sit.length - 1), ds = pickN(R, ws, lv === 0 ? 2 : 3);
      return { type: "fact", media: MEDIA[col], q: sit[si], opts: shuffle(R, [ans, ...ds]), ans, rev: false, v: `${si}:${ds.map((d) => ws.indexOf(d)).join(".")}` };
    };
  }
  const F = (id, lv, col, src, name, look, key, why, sit, ans, ws) => ({ id, lv, a: -1, ans, grp: null, col, name, look, key, why, src: [src], make: fact(col, sit, ans, ws) });
  const IDX = ["表面雨量指数", "流域雨量指数", "降水確率", "湿度", "潮位"];
  const RAIN = "雨は地中に浸み込んで土砂災害を、地表面に溜まって浸水害を、川に集まって洪水を起こします。";
  const KIND3 = "キキクルが使う指数は、土壌雨量指数（土砂災害）・表面雨量指数（浸水害）・流域雨量指数（洪水）です。";

  const KINDS = [
    // ---- やさしい（色と名前が出る）----
    T(0, "kuro", "dosha", "いちばん上の色です。"),
    T(0, "ki", "shinsui", "警戒レベル相当の4色のいちばん下です。"),
    T(0, "aka", "kozui", "下から2つ目の色です。"),
    T(0, "murasaki", "dosha", "黒の1つ下の色です。"),
    F("doshamap", 0, "shurui", "kikikuru", "地中に浸み込んだ雨は土砂災害", "土の中の水です。", "雨は地中に浸み込んで土砂災害を起こします。それを見るのが土砂キキクルです。", RAIN,
      ["土砂キキクルが見ているのは、どんな災害？", "がけ崩れなどの危険を見るキキクルは、どの災害のもの？", "土砂キキクルの「土砂」は、どの災害？"], "土砂災害", ["洪水災害", "浸水害", "高潮", "暴風", "地震"]),
    F("kuroname", 0, "shikumi", "kikikuru", "黒は「災害切迫」", "警戒レベル相当の色で、いちばん上の名前です。", "キキクルの黒は「災害切迫」です。令和4年6月30日から加わりました。",
      "警戒レベル2〜5相当のキキクルの色は、黄「注意」・赤「警戒」・紫「危険」・黒「災害切迫」です。",
      ["キキクルの黒は、何という名前？", "キキクルでいちばん危ない黒の名前は？", "キキクルの色「黒」が表すのは？"], "災害切迫", ["注意", "警戒", "危険", "非常に危険", "極めて危険"]),
    // ---- ふつう（色だけ）----
    T(1, "aka", "dosha", "黄の1つ上の色です。"),
    T(1, "murasaki", "shinsui", "赤の1つ上の色です。"),
    T(1, "ki", "kozui", "警戒レベル相当の4色のいちばん下です。"),
    T(1, "kuro", "shinsui", "いちばん上の色です。"),
    T(1, "murasaki", "kozui", "黒の1つ下の色です。"),
    T(1, "ki", "dosha", "警戒レベル相当の4色のいちばん下です。"),
    F("shinsuimap", 1, "shurui", "kikikuru", "地表面に溜まった雨は浸水害", "地面の上にたまる水です。", "雨が地表面に溜まって起きるのは浸水害です。それを見るのが浸水キキクルです。", RAIN,
      ["浸水キキクルが見ているのは、雨がどうなって起きる災害？", "浸水キキクルの「浸水害」は、雨がどうなって起きる？", "浸水キキクルの災害は、雨がどうなって起きる？"], "地表面に溜まって起きる浸水害", ["地中に浸み込んで起きる土砂災害", "川に集まって起きる洪水", "海から押し寄せる高潮", "強い風で起きる暴風の害", "雪が積もって起きる雪害"]),
    F("kozuimap", 1, "shurui", "kikikuru", "川に集まった雨は洪水", "上流の雨も流れてきます。", "雨が川に集まって増水し、洪水災害を起こします。それを見るのが洪水キキクルです。", RAIN,
      ["洪水キキクルが見ているのは、雨がどうなって起きる災害？", "洪水キキクルの「洪水」は、雨がどうなって起きる？", "洪水キキクルの災害は、雨がどうなって起きる？"], "川に集まって増水して起きる洪水", ["地中に浸み込んで起きる土砂災害", "地表面に溜まって起きる浸水害", "海から押し寄せる高潮", "強い風で起きる暴風の害", "雪が積もって起きる雪害"]),
    F("toitsu", 1, "shikumi", "kikikuru", "うす紫と濃い紫は「危険」（紫）にまとまった", "いまの紫の名前です。", "令和4年6月30日から、うす紫「非常に危険」と濃い紫「極めて危険」は「危険」（紫）にまとまりました。",
      "令和4年6月30日から黒「災害切迫」が加わり、うす紫と濃い紫は「危険」（紫）にまとまりました。",
      ["うす紫「非常に危険」と濃い紫「極めて危険」は、いま何にまとまった？", "キキクルの2つの紫は、いまどうなった？", "いまのキキクルで、紫の名前は？"], "「危険」（紫）", ["「災害切迫」（黒）", "「警戒」（赤）", "「注意」（黄）", "「非常に危険」（うす紫）", "「極めて危険」（濃い紫）"]),
    F("lv4name", 1, "level", "level", "紫と同じ警戒レベル4相当は「レベル4危険警報」", "「警報」の上で、「特別警報」の下です。", "警戒レベル4相当の気象情報は「レベル4危険警報」と、キキクルの紫「危険」です。",
      "警戒レベル相当の気象情報は、レベル5特別警報・レベル4危険警報・レベル3警報・レベル2注意報です。",
      ["キキクルの紫と同じ、警戒レベル4相当の気象情報は？", "警戒レベル4相当の気象情報の名前は？", "紫「危険」と同じレベルの気象情報は？"], "レベル4危険警報", ["レベル5特別警報", "レベル3警報", "レベル2注意報", "早期注意情報", "レベル4特別注意報"]),
    F("akaother", 1, "level", "level", "赤のとき、高齢者等以外の人は避難の準備", "まだ避難の前の段階です。", "赤「警戒」のとき、高齢者等以外の人も普段の行動を見合わせ始めたり、避難の準備をしたりします。",
      "赤「警戒」は警戒レベル3相当です。高齢者等は危険な場所から避難し、ほかの人も避難の準備をします。",
      ["キキクルが赤「警戒」。高齢者等以外の人がすることは？", "赤「警戒」のとき、高齢者等ではない人は？", "警戒レベル3相当のとき、高齢者等以外の人は？"], "普段の行動を見合わせ、避難の準備をする", ["なにもせず、いつもどおり過ごす", "直ちに身の安全を確保する", "ハザードマップを見るだけでよい", "雨が止むまで外を見回る", "川や用水路の様子を見に行く"]),
    // ---- むずかしい（名前だけ）----
    T(2, "kuro", "kozui", "いちばん上の名前です。"),
    T(2, "murasaki", "dosha", "「災害切迫」の1つ下です。"),
    T(2, "aka", "shinsui", "「注意」の1つ上です。"),
    T(2, "ki", "kozui", "警戒レベル相当の4つの名前のいちばん下です。"),
    T(2, "aka", "kozui", "「危険」の1つ下です。"),
    T(2, "murasaki", "shinsui", "「警戒」の1つ上です。"),
    F("r4", 2, "shikumi", "kikikuru", "黒「災害切迫」は令和4年6月30日から", "令和の初めのころです。", "キキクルの黒「災害切迫」は、令和4年6月30日から加わりました。",
      "令和4年6月30日から黒「災害切迫」が加わり、うす紫と濃い紫は「危険」（紫）にまとまりました。",
      ["キキクルに黒「災害切迫」が加わったのはいつから？", "黒「災害切迫」がキキクルに入った日は？", "キキクルの色が今の4つになったのはいつから？"], "令和4年6月30日", ["平成29年7月1日", "令和元年5月1日", "令和2年6月30日", "令和6年4月1日", "令和8年5月1日"]),
    F("hyomen", 2, "shikumi", "kikikuru", "表面雨量指数は雨の地表面での溜まりやすさ", "浸水害の判断に使います。", "表面雨量指数は、雨の地表面での溜まりやすさを考えた指数です。",
      "平成29年度出水期から、浸水害の判断に雨量そのものでなく、地表面での溜まりやすさを考えた表面雨量指数を使います。",
      ["表面雨量指数が考えているのは？", "浸水害の判断に使う表面雨量指数は、何を考えた指数？", "表面雨量指数の説明で正しいのは？"], "雨の地表面での溜まりやすさ", ["雨が土の中にたまった量", "川の上流から流れてくる雨の量", "1時間に降った雨の量そのもの", "風の強さと雨の量", "海の水位の高さ"]),
    F("dojo", 2, "shurui", "kikikuru", "土砂キキクルは土壌雨量指数", "土の中の水の量です。", "土砂災害の危険は、土の中にたまった雨を表す土壌雨量指数で見ます。", KIND3,
      ["土砂キキクルが使う指数は？", "地中に浸み込んだ雨で起きる土砂災害は、どの指数で見る？", "土砂災害の危険度に使う指数は？"], "土壌雨量指数", IDX),
    F("ryuiki", 2, "shurui", "kikikuru", "洪水キキクルは流域雨量指数", "川の流域に降った雨です。", "洪水の危険は、川に集まる雨を表す流域雨量指数で見ます。", KIND3,
      ["洪水キキクルが使う指数は？", "川に集まる雨で起きる洪水は、どの指数で見る？", "中小河川の洪水の判断に使う指数は？"], "流域雨量指数", ["土壌雨量指数", "表面雨量指数", "降水確率", "湿度", "潮位"]),
    F("km15", 2, "shikumi", "kikikuru", "長さ15km未満の中小河川も流域雨量指数で見る", "小さな川も対象になりました。", "長さ15km未満の中小河川の洪水も、流域雨量指数で洪水警報を判断するよう変わりました。",
      "流域雨量指数の対象の川を広げ、長さ15km未満の中小河川の洪水も、流域雨量指数で判断するようになりました。",
      ["流域雨量指数で見るようになった中小河川は、長さ何km未満？", "洪水の判断を流域雨量指数で行う中小河川の長さは？", "流域雨量指数の対象を広げた中小河川は、長さ何km未満？"], "15km未満", ["1km未満", "5km未満", "50km未満", "100km未満", "300km未満"]),
    F("kuro5", 2, "level", "level", "黒は「緊急安全確保」の判断材料", "警戒レベル5です。", "黒「災害切迫」は、自治体が「警戒レベル5緊急安全確保」を出す判断材料です。",
      "黒「災害切迫」は警戒レベル5相当で、自治体が「警戒レベル5緊急安全確保」を出す判断材料です。",
      ["キキクルの黒「災害切迫」は、自治体が何を出す判断材料？", "警戒レベル5相当の黒。自治体が出す避難情報は？", "黒「災害切迫」に対応する自治体の避難情報は？"], "警戒レベル5緊急安全確保", ["警戒レベル4避難指示", "警戒レベル3高齢者等避難", "レベル2注意報", "早期注意情報", "避難勧告"]),
    F("soki", 2, "level", "level", "早期注意情報は警戒レベル1", "キキクルの色はまだ出ません。", "大雨・土砂災害・高潮で［高］か［中］の早期注意情報は警戒レベル1です。",
      "大雨・土砂災害・高潮で［高］か［中］が予想される早期注意情報（警報級の可能性）は警戒レベル1で、災害への心構えを高めます。",
      ["大雨・土砂災害・高潮で［高］か［中］の早期注意情報は、警戒レベルいくつ？", "大雨で警報級の可能性が［高］か［中］の早期注意情報。警戒レベルは？", "高潮で警報級の可能性［高］か［中］の早期注意情報は、どの警戒レベル？"], "警戒レベル1", ["警戒レベル2", "警戒レベル3", "警戒レベル4", "警戒レベル5", "警戒レベルは無い"]),
    F("shurui4", 2, "shurui", "kikikuru", "キキクルは土砂・大雨・浸水・洪水の4つ", "雨の災害ごとにあります。", "気象庁のキキクルは、土砂キキクル・大雨キキクル・浸水キキクル・洪水キキクルの4つです。",
      "気象庁のキキクルのページには、土砂キキクル・大雨キキクル・浸水キキクル・洪水キキクルの4つがあります。",
      ["気象庁のキキクルにないのは？", "キキクルの種類でないものは？", "次のうち、気象庁のキキクルではないものは？"], "高潮キキクル", ["土砂キキクル", "大雨キキクル", "浸水キキクル", "洪水キキクル"]),
  ];
  const BY = Object.fromEntries(KINDS.map((k) => [k.id, k]));
  const kindsOf = (lv) => KINDS.filter((k) => k.lv === lv).map((k) => k.id);

  // part:seedOf:begin（shared-workflows の template/parts/data/seedOf.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function seedOf(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  // part:seedOf:end
  // part:rng:begin（shared-workflows の template/parts/data/rng.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // part:rng:end

  // 1問を作る。tag は「種類|種」（例 "w30g|2026-11-18:d0"）。同じ tag ならいつも同じ問題
  function make(tag) {
    const [kind] = String(tag).split("|"), k = BY[kind];
    if (!k) return null;
    const p = k.make(rng(seedOf(tag)), k.lv);
    return { tag, kind, lv: k.lv, name: k.name, look: k.look, key: k.key, why: k.why, grp: k.grp, gwhy: k.grp ? GRP_WHY[k.grp] : "", src: k.src.map((s) => SRC[s]), ...p };
  }
  const keyOf = (P) => `${P.kind}:${P.q}:${P.opts.slice().sort().join("/")}`;

  // part:hardPick:begin（shared-workflows の template/parts/data/hardPick.js の写し。ここでは直さない。node scripts/sync-template.mjs で写す）
  function hardPick(date, pool, extra, n) { const ord = (a) => a.slice().sort((x, y) => seedOf("hard-order:" + x) - seedOf("hard-order:" + y)), p = ord(pool), e = ord(extra || []); while (p.length < 2 * n && e.length) p.push(e.shift()); const s = (Math.floor(Date.parse(date) / 864e5) * n) % p.length; return Array.from({ length: Math.min(n, p.length) }, (_, i) => p[(s + i) % p.length]); }
  // part:hardPick:end
  // 2026-12-24 から上級の種類は前の日と重ならないよう回して選ぶ（上級が前の日と同じ種類 63%。5種類から3つをでたらめに選ぶと6割重なる）。
  // 足りない種類は「ふつう」から足す。今日のむずかしい1問は上級の3種類のほかから選ぶ。過去の日の問題は変えない
  const HARD_ROT_FROM = "2026-12-24";
  const hardWin = (date) => hardPick(date, kindsOf(2), kindsOf(1), 3);
  function dailyTags(date) {
    const R = rng(seedOf("day:" + date)), e = pickN(R, kindsOf(0), 2), n = pickN(R, kindsOf(1), 2), h = pickN(R, date >= HARD_ROT_FROM ? kindsOf(2).filter((x) => !hardWin(date).includes(x)) : kindsOf(2), 1);
    return [...e, ...n, ...h].map((id, i) => `${id}|${date}:d${i}`);
  }
  function hardTags(date) {
    if (date >= HARD_ROT_FROM) return hardWin(date).map((id, i) => `${id}|${date}:h${i}`);
    const dh = dailyTags(date)[4].split("|")[0], R = rng(seedOf("hard:" + date)), h = pickN(R, kindsOf(2).filter((x) => x !== dh), 3);
    return h.map((id, i) => `${id}|${date}:h${i}`);
  }

  const KKR = { KINDS, BY, GROUPS, GRP_WHY, LV, SRC, LEVELS, RANGE, ORGS: LEVELS, COLORS, CI, GOF, PLACE, MEDIA, stageOf, kindsOf, seedOf, rng, make, keyOf, dailyTags, hardTags, pickN };
  if (typeof module !== "undefined" && module.exports) module.exports = KKR; else root.KKR = KKR;
})(typeof self !== "undefined" ? self : this);
