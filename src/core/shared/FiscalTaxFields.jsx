// 会社を作るときの必須項目：決算月と消費税設定（免税／簡易課税／本則課税）
export const SIMPLE_TYPES = [[1, "第1種（卸売業）みなし仕入率90%"], [2, "第2種（小売業）80%"], [3, "第3種（製造業等）70%"], [4, "第4種（その他）60%"], [5, "第5種（サービス業等）50%"], [6, "第6種（不動産業）40%"]];
export const TAX_MODES = [["exempt", "免税事業者"], ["simple", "簡易課税"], ["standard", "本則課税"]];

export const emptyFiscalTax = { fiscalMonth: "", currentTerm: "", taxMode: "", taxSimpleType: "", taxMethod: "included" };
// 入力がそろっているか
export const fiscalTaxValid = (v) => !!v.fiscalMonth && Number(v.currentTerm) >= 1 && !!v.taxMode && (v.taxMode !== "simple" || !!v.taxSimpleType);

export default function FiscalTaxFields({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="sub-sep">会計の基本設定（必須）</div>
      <label className="fld"><span>決算月 *</span>
        <select className="ft-in" value={value.fiscalMonth} onChange={(e) => set({ fiscalMonth: e.target.value })}>
          <option value="">選んでください</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}月</option>)}
        </select>
      </label>
      <label className="fld"><span>今は第何期か *</span>
        <input className="ft-in" type="number" min="1" max="200" inputMode="numeric" placeholder="例：5（創業・設立の期なら 1）" value={value.currentTerm} onChange={(e) => set({ currentTerm: e.target.value })} />
      </label>
      <label className="fld"><span>消費税設定 *</span>
        <select className="ft-in" value={value.taxMode} onChange={(e) => set({ taxMode: e.target.value })}>
          <option value="">選んでください</option>
          {TAX_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      {value.taxMode === "simple" && (
        <label className="fld"><span>簡易課税の事業区分 *</span>
          <select className="ft-in" value={value.taxSimpleType} onChange={(e) => set({ taxSimpleType: e.target.value })}>
            <option value="">選んでください</option>
            {SIMPLE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      )}
      {(value.taxMode === "simple" || value.taxMode === "standard") && (
        <label className="fld"><span>経理方式</span>
          <select className="ft-in" value={value.taxMethod} onChange={(e) => set({ taxMethod: e.target.value })}>
            <option value="included">税込経理</option><option value="excluded">税抜経理</option>
          </select>
        </label>
      )}
    </>
  );
}

// APIに送る形
export const fiscalTaxBody = (v) => ({ fiscalMonth: v.fiscalMonth, currentTerm: Number(v.currentTerm), taxMode: v.taxMode, taxSimpleType: v.taxSimpleType ? Number(v.taxSimpleType) : undefined, taxMethod: v.taxMethod });
export const FISCAL_TAX_ERRORS = { missing_fiscal: "決算月を選んでください", missing_term: "今が第何期かを入力してください", missing_tax: "消費税設定を選んでください", invalid_tax: "消費税設定（簡易課税は事業区分）を確認してください" };
