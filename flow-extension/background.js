// background.js — relays the panel's requests to the local AI Studio server (studio/server.py).
// A page on flow.google.com may not call localhost itself; the extension's worker can.
const STUDIO = 'http://127.0.0.1:8787';

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.action !== 'studio') return;
    (async () => {
        const init = { method: msg.method || 'GET', headers: { 'X-Studio': '1' } };
        if (msg.dataUrl) init.body = await (await fetch(msg.dataUrl)).blob();
        const res = await fetch(STUDIO + msg.path, init);
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, data } : { ok: false, error: data.error || `HTTP ${res.status}` };
    })()
        .catch(() => ({ ok: false, error: 'Không kết nối được AI Studio. Đã chạy python3 studio/server.py chưa?' }))
        .then(reply);
    return true; // reply asynchronously
});
