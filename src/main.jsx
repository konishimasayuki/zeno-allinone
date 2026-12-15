import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "./core/auth/AuthContext.jsx";
import App from "./App.jsx";
import BootstrapPage from "./core/bootstrap/BootstrapPage.jsx";
import CustomerOrder from "./order/CustomerOrder.jsx";
import SignPage from "./order/SignPage.jsx";
import "./styles.css";

// /bootstrap は通常のログイン・認証チェックを一切経由しない緊急用ページ。
// それ以外は今まで通り通常のAppを表示する。
const isBootstrap = window.location.pathname.replace(/\/+$/, "") === "/bootstrap";

// /o/<トークン> はお客様向けのモバイルオーダー（ログイン不要・スタッフ画面とは別系統）
const orderMatch = window.location.pathname.match(/^\/o\/([A-Za-z0-9_-]+)\/?$/);

// /s/<トークン> は電子契約の相手先署名ページ（ログイン不要）
const signMatch = window.location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/);

// Android/PCのChromeが出すインストール案内を取っておき、設定の「アプリとして追加」ボタンから呼び出す
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__zenoInstall = e; window.dispatchEvent(new Event("zeno:installready")); });

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {signMatch ? (
      <SignPage token={signMatch[1]} />
    ) : orderMatch ? (
      <CustomerOrder token={orderMatch[1]} />
    ) : isBootstrap ? (
      <BootstrapPage />
    ) : (
      <AuthProvider>
        <App />
      </AuthProvider>
    )}
  </React.StrictMode>
);
