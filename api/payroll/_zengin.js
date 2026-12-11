// 全銀フォーマット（総合振込・120バイト固定長）
import iconv from "iconv-lite";

const HW = { "ア":"ｱ","イ":"ｲ","ウ":"ｳ","エ":"ｴ","オ":"ｵ","カ":"ｶ","キ":"ｷ","ク":"ｸ","ケ":"ｹ","コ":"ｺ","サ":"ｻ","シ":"ｼ","ス":"ｽ","セ":"ｾ","ソ":"ｿ","タ":"ﾀ","チ":"ﾁ","ツ":"ﾂ","テ":"ﾃ","ト":"ﾄ","ナ":"ﾅ","ニ":"ﾆ","ヌ":"ﾇ","ネ":"ﾈ","ノ":"ﾉ","ハ":"ﾊ","ヒ":"ﾋ","フ":"ﾌ","ヘ":"ﾍ","ホ":"ﾎ","マ":"ﾏ","ミ":"ﾐ","ム":"ﾑ","メ":"ﾒ","モ":"ﾓ","ヤ":"ﾔ","ユ":"ﾕ","ヨ":"ﾖ","ラ":"ﾗ","リ":"ﾘ","ル":"ﾙ","レ":"ﾚ","ロ":"ﾛ","ワ":"ﾜ","ヲ":"ｦ","ン":"ﾝ","ガ":"ｶﾞ","ギ":"ｷﾞ","グ":"ｸﾞ","ゲ":"ｹﾞ","ゴ":"ｺﾞ","ザ":"ｻﾞ","ジ":"ｼﾞ","ズ":"ｽﾞ","ゼ":"ｾﾞ","ゾ":"ｿﾞ","ダ":"ﾀﾞ","ヂ":"ﾁﾞ","ヅ":"ﾂﾞ","デ":"ﾃﾞ","ド":"ﾄﾞ","バ":"ﾊﾞ","ビ":"ﾋﾞ","ブ":"ﾌﾞ","ベ":"ﾍﾞ","ボ":"ﾎﾞ","パ":"ﾊﾟ","ピ":"ﾋﾟ","プ":"ﾌﾟ","ペ":"ﾍﾟ","ポ":"ﾎﾟ","ヴ":"ｳﾞ","ァ":"ｱ","ィ":"ｲ","ゥ":"ｳ","ェ":"ｴ","ォ":"ｵ","ッ":"ﾂ","ャ":"ﾔ","ュ":"ﾕ","ョ":"ﾖ","ー":"-","　":" ","（":"(","）":")","・":"." };
// 全角カナ・ひらがな・英数を、全銀で使える半角カナ・半角英大文字・数字に
export function toZenginKana(s) {
  let out = "";
  for (let ch of String(s || "").normalize("NFKC") === String(s || "") ? String(s || "") : String(s || "").replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))) {
    if (/[ぁ-ゖ]/.test(ch)) ch = String.fromCharCode(ch.charCodeAt(0) + 0x60);
    out += HW[ch] ?? (/[A-Za-z0-9 .()\-]/.test(ch) ? ch.toUpperCase() : /[ｦ-ﾟ]/.test(ch) ? ch : "");
  }
  return out;
}
// 半角カナはShift_JISで1バイトなので、バイト長で右詰め/左詰め
function padB(s, n, right = false, fill = " ") {
  const b = iconv.encode(String(s), "Shift_JIS");
  const cut = b.length > n ? b.subarray(0, n) : b;
  const pad = Buffer.alloc(n - cut.length, fill);
  return right ? Buffer.concat([pad, cut]) : Buffer.concat([cut, pad]);
}
const num = (v, n) => padB(String(Math.max(0, Math.round(Number(v) || 0))), n, true, "0");
const acctType = (t) => String(t || "1").slice(0, 1);

// co: 振込元, rows: [{bankCode,bankName,branchCode,branchName,accountType,accountNumber,nameKana,amount}], date: "MMDD"
export function buildZengin(co, rows, mmdd) {
  const recs = [];
  recs.push(Buffer.concat([Buffer.from("1"), Buffer.from("21"), Buffer.from("0"), num(co.clientCode, 10), padB(toZenginKana(co.clientName), 40), padB(mmdd, 4), num(co.bankCode, 4), padB(toZenginKana(co.bankName), 15), num(co.branchCode, 3), padB(toZenginKana(co.branchName), 15), Buffer.from(acctType(co.accountType)), num(co.accountNumber, 7), padB("", 17)]));
  let total = 0;
  for (const r of rows) {
    total += r.amount;
    recs.push(Buffer.concat([Buffer.from("2"), num(r.bankCode, 4), padB(toZenginKana(r.bankName), 15), num(r.branchCode, 3), padB(toZenginKana(r.branchName), 15), padB("", 4), Buffer.from(acctType(r.accountType)), num(r.accountNumber, 7), padB(toZenginKana(r.nameKana), 30), num(r.amount, 10), Buffer.from("0"), padB("", 10), padB("", 10), Buffer.from("7"), padB("", 1), padB("", 7)]));
  }
  recs.push(Buffer.concat([Buffer.from("8"), num(rows.length, 6), num(total, 12), padB("", 101)]));
  recs.push(Buffer.concat([Buffer.from("9"), padB("", 119)]));
  return Buffer.concat(recs.flatMap((b) => [b, Buffer.from("\r\n")]));
}
