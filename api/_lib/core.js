// api/_lib/core.js ── コア共通処理（会社/テナント・スーパー管理者・セッション・権限）
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { redis } from "./redis.js";

// スーパー管理者（運営）用の予約会社コード
export const SUPER_CODE = "z";

// 全機能（①〜⑦）の id。modules.js と一致させること。
export const ALL_MODULES = ["sales", "quote", "pos", "attendance", "tasks", "chat", "inventory", "accounting", "payroll", "hr", "ga", "settings"];

const SID_COOKIE = "zeno_sid";
const SESSION_MAXAGE = 60 * 60 * 24 * 3650; // 約10年 = ログアウトまで保持

// ---- Redis キー（接続仕様書 §6）----
export const k = {
  // 運営領域
  superAdmin: (id) => `zeno:_super:admin:${id}`,
  superAdmins: () => `zeno:_super:admins`,
  companies: () => `zeno:_super:companies`,
  company: (code) => `zeno:_super:company:${code}`,
  // 会社領域
  user: (c, id) => `zeno:${c}:core:user:${id}`,
  users: (c) => `zeno:${c}:core:users`,
  // セッション（トークン単位・会社を横断して解決できるようグローバル）
  session: (token) => `zeno:session:${token}`,
};

// 会社コードの形式（英数・ハイフン・アンダースコア／スーパー管理者用の z は1文字なので会社コードと衝突しない）
export function isValidCompanyCode(code) {
  return typeof code === "string" && /^[A-Za-z0-9_-]{2,20}$/.test(code);
}

// ---- パスワード ----
export async function hashPassword(pw) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw, hash) {
  return bcrypt.compare(pw, hash);
}

// ---- Cookie ----
export function parseCookies(req) {
  const raw = req.headers.cookie || "";
  const out = {};
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
export function setSessionCookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    `${SID_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAXAGE}`
  );
}
export function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SID_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`
  );
}

// ---- セッション ----
export function getToken(req) {
  return parseCookies(req)[SID_COOKIE] || null;
}
export async function createSession(scope, companyCode, userId) {
  const token = randomUUID();
  await redis.set(k.session(token), {
    scope, // "super" | "company"
    companyCode: companyCode || null,
    userId,
    createdAt: Date.now(),
  });
  return token; // TTLなし = ログアウトで削除するまで保持
}
export async function destroySession(token) {
  USER_CACHE.delete(token);
  if (token) await redis.del(k.session(token));
}

// ---- 現在のログインユーザー（未ログインは null）----
// ログイン確認は全APIの最初に走るので、同時取得＋短時間(5秒)のメモリキャッシュで往復を減らす
//  （同じサーバーが続けて処理するときだけ効く。無効化・退会は最大5秒で反映）
const USER_CACHE = new Map();
const USER_TTL = 5000;
export function clearUserCache() { USER_CACHE.clear(); }
export async function getCurrentUser(req) {
  const token = getToken(req);
  if (!token) return null;
  const hit = USER_CACHE.get(token);
  if (hit && hit.exp > Date.now()) return hit.v;
  const v = await loadCurrentUser(token);
  if (v) { if (USER_CACHE.size > 500) USER_CACHE.clear(); USER_CACHE.set(token, { v, exp: Date.now() + USER_TTL }); } else USER_CACHE.delete(token);
  return v;
}
async function loadCurrentUser(token) {
  const sess = await redis.get(k.session(token));
  if (!sess) return null;

  if (sess.scope === "super") {
    const admin = await redis.get(k.superAdmin(sess.userId));
    if (!admin || admin.isActive === false) return null;
    return { scope: "super", id: admin.id, name: admin.name, isSuper: true };
  }

  const [company, user] = await Promise.all([redis.get(k.company(sess.companyCode)), redis.get(k.user(sess.companyCode, sess.userId))]);
  if (!company || company.isActive === false) return null;
  if (!user || user.isActive === false) return null;
  return companyUserView(user, company);
}

// 会社ユーザーがクライアントに見る形（実際に使える画面＝会社契約 ∩ 本人許可）
export function companyUserView(u, company) {
  // デモ会社(TEST)は、機能を追加しても常に全画面が出る（契約機能の更新漏れ防止）
  const isDemo = company.code === "TEST";
  const enabled = isDemo ? ALL_MODULES : company.enabledModules || [];
  const allowed = isDemo ? ALL_MODULES : u.allowedModules || [];
  const effective = enabled.filter((m) => allowed.includes(m));
  // 「編集」できる画面（未設定の既存ユーザーは、見られる画面すべて編集可）。ここに無い画面は閲覧のみ
  const edit = isDemo ? ALL_MODULES : (Array.isArray(u.editModules) ? u.editModules : allowed);
  const editModules = effective.filter((m) => edit.includes(m));
  return {
    scope: "company",
    id: u.id,
    name: u.name,
    company: company.code,
    companyName: company.name,
    enabledModules: enabled,
    allowedModules: allowed,
    effectiveModules: effective,
    editModules,
    role: u.role || "",
    canManageUsers: !!u.canManageUsers,
    isActive: u.isActive !== false,
    createdAt: u.createdAt || null,
  };
}

// ユーザー一覧などで返す最小形
export function safeUser(u) {
  return {
    id: u.id,
    name: u.name,
    allowedModules: u.allowedModules || [],
    editModules: Array.isArray(u.editModules) ? u.editModules : (u.allowedModules || []),
    role: u.role || "",
    lastLogin: u.lastLogin || null,
    canManageUsers: !!u.canManageUsers,
    isActive: u.isActive !== false,
    createdAt: u.createdAt || null,
  };
}

// 画面(モジュール)を使えるか。閲覧(GET)は「見る」権限、更新(POST/PUT/DELETE)は「編集」権限が必要
export function canUse(me, moduleId, method = "GET") {
  if (!me || me.scope !== "company") return false;
  if (!me.effectiveModules.includes(moduleId)) return false;
  if (method === "GET" || method === "HEAD") return true;
  return (me.editModules || me.effectiveModules).includes(moduleId);
}

// ---- 複数キーを1往復で取得（N+1回避）----
// idList: IDの配列, keyFn: (id)=>Redisキー を渡すと、存在するものだけ配列で返す
export async function mgetByIds(idList, keyFn) {
  if (!idList || idList.length === 0) return [];
  const keys = idList.map(keyFn);
  const vals = await redis.mget(...keys);
  return vals.filter((v) => v != null);
}
