// src/order/i18n.js ── お客様画面の言語（日本語・英語・韓国語・中国語（簡体字））
export const LANGS = [["ja", "日本語"], ["en", "English"], ["ko", "한국어"], ["zh", "中文"]];

export const T = {
  ja: { menu: "メニュー", history: "注文履歴・お会計", all: "すべて", add: "追加", incl: "（税込）", search: "メニューを検索", cart: (n) => `カートを見る（${n}点）`,
    orderTitle: "ご注文内容", thisTotal: "今回の合計（税込）", send: "この内容で注文する", sending: "送信中…", back: "メニューに戻る",
    bill: "現在のお会計（税込）", taxOf: (r, g, t) => `${r}%対象 ${g}（内消費税 ${t}）`, payAtReg: "お支払いはレジでお願いします。", mine: "このスマホ", shared: "同じテーブルの皆さんの注文がまとめて表示されます。", orders: "注文履歴", none: "まだ注文がありません。", noMatch: "該当するメニューがありません。",
    orderNo: (n) => `注文 #${n}`, st: { new: "受付済み", cooking: "調理中", served: "提供済み", cancelled: "取消" }, noimg: "画像なし",
    loading: "読み込み中…", invalid: "このQRコードは無効です。お店の方にお声がけください。", loadFail: "読み込めませんでした。", dec: "減らす", inc: "増やす",
    okOrder: "ご注文を受け付けました", tooMany: "注文が多すぎます。少し待ってからお試しください", failOrder: "注文できませんでした。もう一度お試しください", netFail: "通信に失敗しました。もう一度お試しください" },
  en: { menu: "Menu", history: "Orders & bill", all: "All", add: "Add", incl: " (tax incl.)", search: "Search menu", cart: (n) => `View cart (${n})`,
    orderTitle: "Your order", thisTotal: "Total for this order (tax incl.)", send: "Place order", sending: "Sending…", back: "Back to menu",
    bill: "Current bill (tax incl.)", taxOf: (r, g, t) => `${r}% items ${g} (tax ${t})`, payAtReg: "Please pay at the register.", mine: "This phone", shared: "Orders from everyone at this table are shown together.", orders: "Order history", none: "No orders yet.", noMatch: "No matching items.",
    orderNo: (n) => `Order #${n}`, st: { new: "Received", cooking: "Preparing", served: "Served", cancelled: "Cancelled" }, noimg: "No image",
    loading: "Loading…", invalid: "This QR code is not valid. Please ask a staff member.", loadFail: "Could not load the menu.", dec: "Decrease", inc: "Increase",
    okOrder: "Your order has been received", tooMany: "Too many orders. Please wait a moment.", failOrder: "Could not place the order. Please try again.", netFail: "Connection failed. Please try again." },
  ko: { menu: "메뉴", history: "주문 내역·계산", all: "전체", add: "담기", incl: " (세금 포함)", search: "메뉴 검색", cart: (n) => `장바구니 보기 (${n}개)`,
    orderTitle: "주문 내용", thisTotal: "이번 주문 합계 (세금 포함)", send: "주문하기", sending: "전송 중…", back: "메뉴로 돌아가기",
    bill: "현재 금액 (세금 포함)", taxOf: (r, g, t) => `${r}% 대상 ${g} (소비세 ${t})`, payAtReg: "결제는 계산대에서 부탁드립니다.", mine: "이 휴대폰", shared: "같은 테이블 모든 분의 주문이 함께 표시됩니다.", orders: "주문 내역", none: "아직 주문이 없습니다.", noMatch: "해당하는 메뉴가 없습니다.",
    orderNo: (n) => `주문 #${n}`, st: { new: "접수됨", cooking: "조리 중", served: "제공 완료", cancelled: "취소" }, noimg: "이미지 없음",
    loading: "불러오는 중…", invalid: "유효하지 않은 QR 코드입니다. 직원에게 문의해 주세요.", loadFail: "불러오지 못했습니다.", dec: "줄이기", inc: "늘리기",
    okOrder: "주문이 접수되었습니다", tooMany: "주문이 너무 많습니다. 잠시 후 다시 시도해 주세요.", failOrder: "주문하지 못했습니다. 다시 시도해 주세요.", netFail: "통신에 실패했습니다. 다시 시도해 주세요." },
  zh: { menu: "菜单", history: "订单与账单", all: "全部", add: "加入", incl: "（含税）", search: "搜索菜单", cart: (n) => `查看购物车（${n}件）`,
    orderTitle: "订单内容", thisTotal: "本次合计（含税）", send: "确认下单", sending: "发送中…", back: "返回菜单",
    bill: "当前账单（含税）", taxOf: (r, g, t) => `${r}%税率部分 ${g}（含消费税 ${t}）`, payAtReg: "请在收银台付款。", mine: "本机", shared: "同一桌所有人的订单都会一起显示。", orders: "订单记录", none: "暂无订单。", noMatch: "没有符合的菜品。",
    orderNo: (n) => `订单 #${n}`, st: { new: "已接单", cooking: "制作中", served: "已上菜", cancelled: "已取消" }, noimg: "暂无图片",
    loading: "加载中…", invalid: "此二维码无效，请联系店员。", loadFail: "加载失败。", dec: "减少", inc: "增加",
    okOrder: "已收到您的订单", tooMany: "订单过多，请稍后再试。", failOrder: "下单失败，请重试。", netFail: "网络连接失败，请重试。" },
};

export function initialLang() {
  try { const s = localStorage.getItem("zeno_order_lang"); if (s && T[s]) return s; } catch {}
  const n = (navigator.language || "ja").toLowerCase();
  return n.startsWith("ko") ? "ko" : n.startsWith("zh") ? "zh" : n.startsWith("en") ? "en" : "ja";
}
