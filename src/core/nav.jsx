// src/core/nav.jsx ── 左メニュー（説明資料のメニュー構成）。01〜08のグループと、その下の画面。
// module：その画面を使うのに必要な権限（モジュールID）。Comp が無い画面は「準備中」ページ（planned に実装予定の内容）を出す。
import { lazy } from "react";
const SalesHub = lazy(() => import("../modules/sales/SalesHub.jsx"));
const MeishiPage = lazy(() => import("../modules/sales/Meishi.jsx"));
const DealsPage = lazy(() => import("../modules/sales/DealsPage.jsx"));
const Activities = lazy(() => import("../modules/sales/Activities.jsx"));
const Receivables = lazy(() => import("../modules/sales/Receivables.jsx"));
const SalesAnalysis = lazy(() => import("../modules/sales/SalesAnalysis.jsx"));
const Campaigns = lazy(() => import("../modules/sales/Campaigns.jsx"));
const AiChat = lazy(() => import("../modules/sales/AiChat.jsx"));
const DocList = lazy(() => import("../modules/quote/DocList.jsx"));
const SalesSettings = lazy(() => import("../modules/sales/SalesSettings.jsx"));
const ItemMaster = lazy(() => import("../modules/inventory/ItemMaster.jsx"));
const StockPage = lazy(() => import("../modules/inventory/StockPage.jsx"));
const Stocktake = lazy(() => import("../modules/inventory/Stocktake.jsx"));
const Orders = lazy(() => import("../modules/inventory/Orders.jsx"));
const Forecast = lazy(() => import("../modules/inventory/Forecast.jsx"));
const Movements = lazy(() => import("../modules/inventory/Movements.jsx"));
const Expenses = lazy(() => import("../modules/accounting/Expenses.jsx"));
const Journal = lazy(() => import("../modules/accounting/Journal.jsx"));
const FixedAssets = lazy(() => import("../modules/accounting/FixedAssets.jsx"));
const JournalIO = lazy(() => import("../modules/accounting/JournalIO.jsx"));
const AccountingSettings = lazy(() => import("../modules/accounting/AccountingSettings.jsx"));
const Bank = lazy(() => import("../modules/accounting/Bank.jsx"));
const CashPage = lazy(() => import("../modules/accounting/CashPage.jsx"));
const PayrollSettings = lazy(() => import("../modules/payroll/PayrollSettings.jsx"));
const LaborSettings = lazy(() => import("../modules/payroll/LaborSettings.jsx"));
const SalaryRun = lazy(() => import("../modules/payroll/SalaryRun.jsx"));
const WageLedger = lazy(() => import("../modules/payroll/WageLedger.jsx"));
const SlipDelivery = lazy(() => import("../modules/payroll/SlipDelivery.jsx"));
const Insurance = lazy(() => import("../modules/payroll/Insurance.jsx"));
const Subsidy = lazy(() => import("../modules/payroll/Subsidy.jsx"));
const Overtime = lazy(() => import("../modules/payroll/Overtime.jsx"));
const BonusRun = lazy(() => import("../modules/payroll/BonusRun.jsx"));
const YearEnd = lazy(() => import("../modules/payroll/YearEnd.jsx"));
const Gensen = lazy(() => import("../modules/payroll/Gensen.jsx"));
const EmployeeBook = lazy(() => import("../modules/hr/EmployeeBook.jsx"));
const ShiftBoard = lazy(() => import("../modules/hr/ShiftBoard.jsx"));
const EmployeeDetail = lazy(() => import("../modules/hr/EmployeeDetail.jsx"));
const Leave = lazy(() => import("../modules/hr/Leave.jsx"));
const StressCheck = lazy(() => import("../modules/hr/StressCheck.jsx"));
const OrgChart = lazy(() => import("../modules/hr/OrgChart.jsx"));
const Circular = lazy(() => import("../modules/ga/Circular.jsx"));
const Licenses = lazy(() => import("../modules/ga/Licenses.jsx"));
const Contracts = lazy(() => import("../modules/ga/Contracts.jsx"));
const AssetLedger = lazy(() => import("../modules/ga/AssetLedger.jsx"));
const Elearning = lazy(() => import("../modules/ga/Elearning.jsx"));
const SupplierLedger = lazy(() => import("../modules/ga/SupplierLedger.jsx"));
const Register = lazy(() => import("../modules/pos/Register.jsx"));
const OrderBoard = lazy(() => import("../modules/pos/OrderBoard.jsx"));
const Tables = lazy(() => import("../modules/pos/Tables.jsx"));
const MenuSetup = lazy(() => import("../modules/pos/MenuSetup.jsx"));
const Reservations = lazy(() => import("../modules/pos/Reservations.jsx"));
const OnlinePay = lazy(() => import("../modules/pos/OnlinePay.jsx"));
const RegisterClose = lazy(() => import("../modules/pos/RegisterClose.jsx"));
const Sales = lazy(() => import("../modules/pos/Sales.jsx"));
const PosSettings = lazy(() => import("../modules/pos/PosSettings.jsx"));
const Attendance = lazy(() => import("../modules/attendance/index.jsx"));
const Minutes = lazy(() => import("../modules/work/Minutes.jsx"));
const Calendar = lazy(() => import("../modules/work/Calendar.jsx"));
const Assistant = lazy(() => import("../modules/work/Assistant.jsx"));
const Storage = lazy(() => import("../modules/work/Storage.jsx"));
const Tasks = lazy(() => import("../modules/tasks/index.jsx"));
const Chat = lazy(() => import("../modules/chat/index.jsx"));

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
    { id: "salessettings", label: "営業管理設定", module: "quote", Comp: wrap(SalesSettings) },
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
    { id: "cash", label: "資金繰り", module: "accounting", Comp: wrap(CashPage) },
    { id: "jimport", label: "仕訳インポート・エクスポート", module: "accounting", Comp: wrap(JournalIO) },
    { id: "bank", label: "口座・入出金", module: "accounting", Comp: wrap(Bank) },
    { id: "asettings", label: "会計設定", module: "accounting", Comp: wrap(AccountingSettings) },
  ] },
  { id: "payroll", no: "04", label: "労務管理", color: "#B23A48", subs: [
    { id: "salary", label: "給与計算", module: "payroll", Comp: wrap(SalaryRun) },
    { id: "bonus", label: "賞与計算", module: "payroll", Comp: wrap(BonusRun) },
    { id: "wageledger", label: "賃金台帳", module: "payroll", Comp: wrap(WageLedger) },
    { id: "slip", label: "明細Web配信", module: "payroll", Comp: wrap(SlipDelivery) },
    { id: "nencho", label: "年末調整", module: "payroll", Comp: wrap(YearEnd) },
    { id: "gensen", label: "源泉徴収票", module: "payroll", Comp: wrap(Gensen) },
    { id: "insurance", label: "社会保険・労働保険", module: "payroll", Comp: wrap(Insurance) },
    { id: "subsidy", label: "助成金診断AI", module: "payroll", Comp: wrap(Subsidy) },
    { id: "overtime", label: "残業・36協定", module: "payroll", Comp: wrap(Overtime) },
    { id: "psettings", label: "給与設定", module: "payroll", Comp: wrap(PayrollSettings) },
    { id: "laborsettings", label: "労務管理設定", module: "payroll", Comp: wrap(LaborSettings) },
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
    { id: "possettings", label: "POSレジ設定", module: "pos", Comp: wrap(PosSettings) },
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
