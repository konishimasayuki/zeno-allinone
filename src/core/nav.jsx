// src/core/nav.jsx ── 左メニュー（説明資料のメニュー構成）。01〜08のグループと、その下の画面。
// module：その画面を使うのに必要な権限（モジュールID）。Comp が無い画面は「準備中」ページ（planned に実装予定の内容）を出す。
import SalesHub from "../modules/sales/SalesHub.jsx";
import MeishiPage from "../modules/sales/Meishi.jsx";
import DealsPage from "../modules/sales/DealsPage.jsx";
import Activities from "../modules/sales/Activities.jsx";
import Receivables from "../modules/sales/Receivables.jsx";
import SalesAnalysis from "../modules/sales/SalesAnalysis.jsx";
import Campaigns from "../modules/sales/Campaigns.jsx";
import AiChat from "../modules/sales/AiChat.jsx";
import DocList from "../modules/quote/DocList.jsx";
import ItemMaster from "../modules/inventory/ItemMaster.jsx";
import StockPage from "../modules/inventory/StockPage.jsx";
import Stocktake from "../modules/inventory/Stocktake.jsx";
import Orders from "../modules/inventory/Orders.jsx";
import Forecast from "../modules/inventory/Forecast.jsx";
import Movements from "../modules/inventory/Movements.jsx";
import Expenses from "../modules/accounting/Expenses.jsx";
import Journal from "../modules/accounting/Journal.jsx";
import FixedAssets from "../modules/accounting/FixedAssets.jsx";
import JournalIO from "../modules/accounting/JournalIO.jsx";
import AccountingSettings from "../modules/accounting/AccountingSettings.jsx";
import Bank from "../modules/accounting/Bank.jsx";
import Financial from "../modules/accounting/Financial.jsx";
import CashPage from "../modules/accounting/CashPage.jsx";
import PayrollSettings from "../modules/payroll/PayrollSettings.jsx";
import SalaryRun from "../modules/payroll/SalaryRun.jsx";
import SlipDelivery from "../modules/payroll/SlipDelivery.jsx";
import Insurance from "../modules/payroll/Insurance.jsx";
import Subsidy from "../modules/payroll/Subsidy.jsx";
import Overtime from "../modules/payroll/Overtime.jsx";
import BonusRun from "../modules/payroll/BonusRun.jsx";
import YearEnd from "../modules/payroll/YearEnd.jsx";
import Gensen from "../modules/payroll/Gensen.jsx";
import EmployeeBook from "../modules/hr/EmployeeBook.jsx";
import ShiftBoard from "../modules/hr/ShiftBoard.jsx";
import EmployeeDetail from "../modules/hr/EmployeeDetail.jsx";
import Leave from "../modules/hr/Leave.jsx";
import StressCheck from "../modules/hr/StressCheck.jsx";
import OrgChart from "../modules/hr/OrgChart.jsx";
import Circular from "../modules/ga/Circular.jsx";
import Licenses from "../modules/ga/Licenses.jsx";
import Contracts from "../modules/ga/Contracts.jsx";
import AssetLedger from "../modules/ga/AssetLedger.jsx";
import Elearning from "../modules/ga/Elearning.jsx";
import SupplierLedger from "../modules/ga/SupplierLedger.jsx";
import Register from "../modules/pos/Register.jsx";
import OrderBoard from "../modules/pos/OrderBoard.jsx";
import Tables from "../modules/pos/Tables.jsx";
import MenuSetup from "../modules/pos/MenuSetup.jsx";
import Reservations from "../modules/pos/Reservations.jsx";
import OnlinePay from "../modules/pos/OnlinePay.jsx";
import RegisterClose from "../modules/pos/RegisterClose.jsx";
import Sales from "../modules/pos/Sales.jsx";
import Attendance from "../modules/attendance/index.jsx";
import Minutes from "../modules/work/Minutes.jsx";
import Calendar from "../modules/work/Calendar.jsx";
import Assistant from "../modules/work/Assistant.jsx";
import Storage from "../modules/work/Storage.jsx";
import Tasks from "../modules/tasks/index.jsx";
import Chat from "../modules/chat/index.jsx";

const noop = () => {};
const wrap = (C, props = {}) => (p) => <C onBack={noop} {...props} {...p} />;

export const NAV = [
  { id: "sales", no: "01", label: "営業管理", color: "#1657B0", subs: [
    { id: "customers", label: "顧客台帳・商談", module: "sales", Comp: wrap(SalesHub) },
    { id: "meishi", label: "名刺管理", module: "sales", Comp: wrap(MeishiPage) },
    { id: "deals", label: "商談詳細", module: "sales", Comp: wrap(DealsPage) },
    { id: "activity", label: "活動履歴", module: "sales", Comp: wrap(Activities) },
    { id: "quote", label: "見積書・請求書・納品書", module: "quote", Comp: wrap(DocList, { type: "quote" }) },
    { id: "invoice", label: "請求・入金管理", module: "quote", Comp: wrap(Receivables) },
    { id: "ai", label: "営業AI・売上分析", module: "sales", Comp: wrap(SalesAnalysis) },
    { id: "promo", label: "販促メール", module: "sales", Comp: wrap(Campaigns) },
  ] },
  { id: "inventory", no: "02", label: "在庫・供給管理", color: "#9A5A0B", subs: [
    { id: "items", label: "商品マスタ", module: "inventory", Comp: wrap(ItemMaster) },
    { id: "stock", label: "在庫・店舗間移動", module: "inventory", Comp: wrap(StockPage) },
    { id: "movement", label: "入出庫", module: "inventory", Comp: wrap(Movements) },
    { id: "stocktake", label: "棚卸し", module: "inventory", Comp: wrap(Stocktake) },
    { id: "order", label: "発注・AI需要予測", module: "inventory", Comp: wrap(Orders) },
    { id: "forecast", label: "AI需要予測", module: "inventory", Comp: wrap(Forecast) },
    { id: "supplier", label: "仕入先", module: "ga", Comp: wrap(SupplierLedger) },
  ] },
  { id: "accounting", no: "03", label: "会計管理", color: "#0B6E52", subs: [
    { id: "expenses", label: "経費精算", module: "accounting", Comp: wrap(Expenses) },
    { id: "journal", label: "仕訳日記帳・試算表", module: "accounting", Comp: wrap(() => <Journal onBack={() => {}} />) },
    { id: "assets", label: "固定資産台帳", module: "accounting", Comp: wrap(() => <div className="page ledger"><FixedAssets /></div>) },
    { id: "financial", label: "財務三表", module: "accounting", Comp: wrap(Financial) },
    { id: "cash", label: "資金繰り", module: "accounting", Comp: wrap(CashPage) },
    { id: "jimport", label: "仕訳インポート・エクスポート", module: "accounting", Comp: wrap(JournalIO) },
    { id: "bank", label: "口座・入出金", module: "accounting", Comp: wrap(Bank) },
    { id: "asettings", label: "会計設定", module: "accounting", Comp: wrap(AccountingSettings) },
  ] },
  { id: "payroll", no: "04", label: "労務管理", color: "#B23A48", subs: [
    { id: "salary", label: "給与計算", module: "payroll", Comp: wrap(SalaryRun) },
    { id: "bonus", label: "賞与計算", module: "payroll", Comp: wrap(BonusRun) },
    { id: "slip", label: "明細Web配信", module: "payroll", Comp: wrap(SlipDelivery) },
    { id: "nencho", label: "年末調整", module: "payroll", Comp: wrap(YearEnd) },
    { id: "gensen", label: "源泉徴収票", module: "payroll", Comp: wrap(Gensen) },
    { id: "insurance", label: "社会保険・労働保険", module: "payroll", Comp: wrap(Insurance) },
    { id: "subsidy", label: "助成金診断AI", module: "payroll", Comp: wrap(Subsidy) },
    { id: "overtime", label: "残業・36協定", module: "payroll", Comp: wrap(Overtime) },
    { id: "psettings", label: "給与設定", module: "payroll", Comp: wrap(PayrollSettings) },
  ] },
  { id: "hr", no: "05", label: "人事管理", color: "#6A34A0", subs: [
    { id: "book", label: "人事台帳", module: "hr", Comp: wrap(EmployeeBook) },
    { id: "detail", label: "社員詳細", module: "hr", Comp: wrap(EmployeeDetail) },
    { id: "attendance", label: "勤怠・打刻", module: "attendance", Comp: Attendance },
    { id: "shift", label: "シフト作成", module: "hr", Comp: wrap(ShiftBoard) },
    { id: "leave", label: "休暇・各種申請", module: "hr", Comp: wrap(Leave) },
    { id: "stress", label: "ストレスチェック", module: "hr", Comp: wrap(StressCheck) },
    { id: "org", label: "組織図・人事評価", module: "hr", Comp: wrap(OrgChart) },
  ] },
  { id: "ga", no: "06", label: "総務管理", color: "#2A6F8E", subs: [
    { id: "circular", label: "社内回覧", module: "ga", Comp: wrap(Circular) },
    { id: "contract", label: "電子契約", module: "ga", Comp: wrap(Contracts) },
    { id: "license", label: "資格・免許の期限", module: "ga", Comp: wrap(Licenses) },
    { id: "asset", label: "備品・資産管理", module: "ga", Comp: wrap(AssetLedger) },
    { id: "elearning", label: "eラーニング", module: "ga", Comp: wrap(Elearning) },
  ] },
  { id: "pos", no: "07", label: "POSレジ", color: "#0F766E", subs: [
    { id: "register", label: "レジ", module: "pos", Comp: wrap(Register) },
    { id: "orders", label: "テーブルオーダー・厨房", module: "pos", Comp: wrap(OrderBoard) },
    { id: "tables", label: "テーブル・QR", module: "pos", Comp: wrap(Tables) },
    { id: "reserve", label: "予約管理", module: "pos", Comp: wrap(Reservations) },
    { id: "online", label: "オンライン決済", module: "pos", Comp: wrap(OnlinePay) },
    { id: "close", label: "レジ締め・ドロア", module: "pos", Comp: wrap(RegisterClose) },
    { id: "products", label: "バーコード・メニュー登録", module: "pos", Comp: wrap(MenuSetup) },
    { id: "sales", label: "売上分析", module: "pos", Comp: wrap(Sales) },
  ] },
  { id: "work", no: "08", label: "業務支援", color: "#BE185D", subs: [
    { id: "chat", label: "チャット・会議", module: "chat", Comp: Chat },
    { id: "minutes", label: "AI議事録", module: "chat", Comp: wrap(Minutes) },
    { id: "tasks", label: "タスク・日報", module: "tasks", Comp: Tasks },
    { id: "calendar", label: "カレンダー", module: "tasks", Comp: wrap(Calendar) },
    { id: "assistant", label: "AIアシスタント", module: "chat", Comp: wrap(Assistant) },
    { id: "storage", label: "ストレージ", module: "chat", Comp: wrap(Storage) },
  ] },
];

// 使える（権限のある）グループと画面だけに絞る
export function visibleNav(effective) {
  return NAV.map((g) => ({ ...g, subs: g.subs.filter((s) => effective.includes(s.module)) })).filter((g) => g.subs.length > 0);
}
// モジュールID（sales, quote, pos…）から、開く先のグループ/画面
export function locate(moduleId, nav) {
  for (const g of nav) { const s = g.subs.find((x) => x.module === moduleId); if (s) return { group: g.id, sub: s.id }; }
  return null;
}

export function Planned({ group, sub }) {
  return (
    <div className="page st-page">
      <div className="st-head"><small>{group.label}</small><h2>{sub.label}</h2></div>
      <section className="st-card" style={{ maxWidth: 640 }}>
        <span className="st-badge off">準備中</span>
        <h3 style={{ margin: "12px 0 8px" }}>この画面でできるようにする内容</h3>
        <ul className="plan-list">{(sub.planned || []).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </section>
    </div>
  );
}
