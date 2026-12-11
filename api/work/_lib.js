// api/work/_lib.js ── 業務支援（カレンダー・AI議事録・ストレージ・AIアシスタント）の共通キー
export const wk = {
  event: (t, id) => `zeno:${t}:work:event:${id}`,
  events: (t) => `zeno:${t}:work:events`,
  eventSeq: (t) => `zeno:${t}:work:seq:event`,
  minute: (t, id) => `zeno:${t}:work:minute:${id}`,
  minutes: (t) => `zeno:${t}:work:minutes`,
  minuteSeq: (t) => `zeno:${t}:work:seq:minute`,
  file: (t, id) => `zeno:${t}:work:file:${id}`,
  fileBody: (t, id) => `zeno:${t}:work:filebody:${id}`,
  files: (t) => `zeno:${t}:work:files`,
  fileSeq: (t) => `zeno:${t}:work:seq:file`,
};
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
export const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || "");
