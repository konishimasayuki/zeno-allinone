// 各モジュールの入口コンポーネントを登録する表。
// 担当者は自分のモジュールを作ったらここに1行追加するだけ。
import SalesModule from "./sales/index.jsx";
import HrModule from "./hr/index.jsx";
import InventoryModule from "./inventory/index.jsx";
import GaModule from "./ga/index.jsx";
import AccountingModule from "./accounting/index.jsx";
import PayrollModule from "./payroll/index.jsx";
import QuoteModule from "./quote/index.jsx";
import PosModule from "./pos/index.jsx";
import AttendanceModule from "./attendance/index.jsx";
import TasksModule from "./tasks/index.jsx";
import ChatModule from "./chat/index.jsx";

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
