// api/_lib/roles.js ── 権限テンプレート（社員に付ける「権限」）。view=見る / edit=編集（editは自動でviewにも含む）
export const ROLES = {
  admin:      { label: "管理者",       canManageUsers: true,  edit: ["sales","quote","pos","attendance","tasks","chat","inventory","accounting","payroll","hr","ga","settings"], view: [] },
  accounting: { label: "総務・経理",   canManageUsers: false, edit: ["accounting","payroll","hr","ga","quote","attendance","tasks","chat"], view: ["sales","inventory","pos"] },
  sales:      { label: "営業",         canManageUsers: false, edit: ["sales","quote","attendance","tasks","chat"], view: ["inventory","pos"] },
  manager:    { label: "店長",         canManageUsers: false, edit: ["pos","inventory","hr","attendance","tasks","chat"], view: ["sales","quote"] },
  staff:      { label: "店舗スタッフ", canManageUsers: false, edit: ["pos","attendance","tasks","chat"], view: ["inventory"] },
};
