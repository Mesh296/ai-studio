// panel-style.js — CSS for the Flow Batch panel (lives in its shadow root, so Flow's styles don't reach it).
const PANEL_CSS = `
:host{all:initial}
[hidden]{display:none!important}
.box{position:fixed;top:72px;right:16px;width:360px;max-height:calc(100vh - 160px);display:flex;flex-direction:column;
    background:#1b1b1f;color:#e5e7eb;border:1px solid #34343a;border-radius:12px;font:13px/1.4 system-ui,sans-serif;
    box-shadow:0 8px 30px rgba(0,0,0,.5);z-index:2147483646}
header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #2a2a2e}
header b{flex:1}
.sum{color:#9ca3af;font-size:12px}
.body{display:flex;flex-direction:column;gap:8px;padding:10px 12px;overflow:auto}
.box.min .body{display:none}
textarea,input,select{background:#111;color:#fff;border:1px solid #3a3a40;border-radius:6px;padding:6px 8px;font:inherit;width:100%;box-sizing:border-box}
textarea{min-height:110px;resize:vertical}
.hint{color:#9ca3af;font-size:11px}
.row{display:flex;gap:8px;align-items:flex-end}
.row label{display:flex;flex-direction:column;gap:2px;font-size:11px;color:#9ca3af;flex:1;min-width:0}
.title{font-size:11px;color:#9ca3af;display:flex;justify-content:space-between;align-items:center}
button{background:#2a2a30;color:#fff;border:0;border-radius:6px;padding:7px 10px;font:inherit;cursor:pointer}
button.small{padding:3px 8px;font-size:12px}
button.primary{background:#8ab4f8;color:#000;font-weight:600;flex:1}
button:disabled{opacity:.4;cursor:default}
.thumbs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.thumbs figure{margin:0;cursor:pointer;border:2px solid transparent;border-radius:6px;overflow:hidden;background:#111}
.thumbs figure.on{border-color:#8ab4f8}
.thumbs img{width:100%;aspect-ratio:1;object-fit:cover;display:block}
.thumbs figcaption{font-size:10px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 3px}
.chooser{border:1px solid #2a2a2e;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto}
.status{color:#fbbf24;min-height:18px}
ol{margin:0;padding:0;list-style:none;max-height:220px;overflow:auto;font-size:12px}
li{display:flex;gap:6px;padding:2px 0;border-bottom:1px solid #26262a}
li .n{color:#9ca3af;min-width:36px}
li .t{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
li.sent .s{color:#fbbf24} li.done .s{color:#34d399} li.partial .s,li.failed .s{color:#f87171}
`;
