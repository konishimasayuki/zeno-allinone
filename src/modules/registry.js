// 各モジュールの入口コンポーネントを登録する表。
// 担当者は自分のモジュールを作ったらここに1行追加するだけ。
import { lazy } from "react";
const SalesModule = lazy(() => import("./sales/index.jsx"));
const HrModule = lazy(() => import("./hr/index.jsx"));
const InventoryModule = lazy(() => import("./inventory/index.jsx"));
const GaModule = lazy(() => import("./ga/index.jsx"));
const AccountingModule = lazy(() => import("./accounting/index.jsx"));
const PayrollModule = lazy(() => import("./payroll/index.jsx"));
const QuoteModule = lazy(() => import("./quote/index.jsx"));
const PosModule = lazy(() => import("./pos/index.jsx"));
const AttendanceModule = lazy(() => import("./attendance/index.jsx"));
const TasksModule = lazy(() => import("./tasks/index.jsx"));
const ChatModule = lazy(() => import("./chat/index.jsx"));

export const MODULE_COMPONENTS = {
  sales: SalesModule,
  hr: HrModule,
  inventory: InventoryModule,
  ga: GaModule,
  accounting: AccountingModule,
  payroll: PayrollModule,
  quote: QuoteModule,
  pos: PosModule,
  attendance: AttendanceModule,
  tasks: TasksModule,
  chat: ChatModule,
};
