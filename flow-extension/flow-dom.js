// flow-dom.js — everything that touches Google Flow's page (flow.google.com).
// Selectors were checked against the live app on 2026-11-28 (Vietnamese UI). Buttons are found by
// their Material icon name (add, close, arrow_forward…) so other UI languages work too.
// Flow ignores scripted clicks and key presses on its Generate button, so nothing here submits.

const FlowDom = (() => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const visible = (el) => !!el && el.offsetWidth > 0 && el.offsetHeight > 0;
    const text = (el) => (el?.innerText || '').replace(/\s+/g, ' ').trim(); // Flow splits icon and label across lines
    const ESC = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true };
    const MENTION_SPLIT = /(?<=^|\s)(@[\p{L}\p{N}_-]+)/u;

    async function waitFor(fn, ms = 4000, step = 100) {
        for (let t = 0; t < ms; t += step) {
            const v = fn();
            if (v) return v;
            await sleep(step);
        }
        return null;
    }

    // ── Prompt box (a ProseMirror editor; execCommand edits go through its normal input path) ──
    const editor = () => document.querySelector('div.ProseMirror[contenteditable="true"]');
    const editorText = () => text(editor());
    function promptBar() {
        let n = editor();
        while (n && ![...n.querySelectorAll('button')].some((b) => text(b) === 'arrow_forward')) n = n.parentElement;
        return n;
    }
    const barButton = (icon) => [...(promptBar()?.querySelectorAll('button') || [])].find((b) => visible(b) && text(b) === icon);
    const attachedCount = () => promptBar()?.querySelectorAll('img').length || 0; // reference thumbnails above the text
    const settingsChip = () => [...document.querySelectorAll('button')].find((b) => visible(b) && /\bx[1-4]$/.test(text(b)));
    const outputsPerPrompt = () => Number(text(settingsChip()).match(/x([1-4])$/)?.[1] || 1);

    const overlays = () => [...document.querySelectorAll('.cdk-overlay-pane')].filter(visible);
    async function closeOverlays() {
        for (let i = 0; i < 4 && overlays().length; i++) {
            (overlays().pop().querySelector('input') || document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', ESC));
            await sleep(300);
        }
    }

    // Focusing the editor can leave the caret at the start; text typed after a mention chip must go after it.
    function caretToEnd() {
        const ed = editor();
        if (!ed) return;
        ed.focus();
        const sel = getSelection();
        sel.selectAllChildren(ed.lastElementChild || ed);
        sel.collapseToEnd();
    }

    // Labels shown above the text, e.g. a character reference shows its name ("Nyo"); image references show none.
    const attachedNames = () => [...(promptBar()?.querySelectorAll('*') || [])]
        .filter((el) => !el.children.length && !editor()?.contains(el) && visible(el))
        .map((el) => text(el).toLowerCase()).filter(Boolean);

    // Flow's own "close" button clears text and attached references; fall back to deleting text.
    // Stop as soon as a click changes nothing: whatever is left is something Flow keeps on purpose.
    async function clearPrompt() {
        for (let i = 0; i < 3 && (editorText() || attachedCount()); i++) {
            const x = barButton('close');
            if (!x) break;
            const before = editorText() + '|' + attachedCount();
            x.click();
            await sleep(400);
            if (editorText() + '|' + attachedCount() === before) break;
        }
        const ed = editor();
        if (!ed) return;
        ed.focus();
        if (editorText()) {
            document.execCommand('selectAll');
            document.execCommand('delete');
        }
    }

    // ── Asset picker (opened by "+" or by typing "@") ──
    const picker = () => overlays().find((p) => p.querySelector('input') && p.querySelector('button[role="option"]'));
    const options = () => [...(picker()?.querySelectorAll('button[role="option"]') || [])];
    const optName = (o) => text(o.querySelector('.asset-title')) || text(o);
    const optType = (o) => text(o.querySelector('.type-subtitle'));
    const optSrc = (o) => o.querySelector('img')?.src || '';

    async function searchPicker(query, match) {
        const input = await waitFor(() => picker()?.querySelector('input'), 3000);
        if (!input) return null;
        input.focus();
        document.execCommand('selectAll');
        document.execCommand('insertText', false, query);
        // Results refresh after a debounce; an option clicked before that is replaced and the click is lost.
        await sleep(1000);
        return waitFor(() => options().find(match), 5000);
    }

    // Lists what the "+" picker offers (images, characters, uploads) for the reference chooser.
    async function listAssets() {
        const add = barButton('add');
        if (!add) throw new Error('Không thấy nút "+" của ô prompt');
        add.click();
        await waitFor(() => options().length, 4000);
        const seen = new Set();
        const assets = options().map((o) => ({ name: optName(o), type: optType(o), src: optSrc(o) }))
            .filter((a) => a.name && !seen.has(a.src || a.name) && seen.add(a.src || a.name));
        await closeOverlays();
        return assets;
    }

    // Attaches one reference image above the prompt: "+" → search → pick → "add to prompt".
    async function attachReference(ref) {
        const before = attachedCount();
        const add = barButton('add');
        if (!add) throw new Error('Không thấy nút "+" của ô prompt');
        add.click();
        const want = ref.name.toLowerCase();
        const same = (o) => optName(o).toLowerCase() === want;
        // A chosen reference carries its thumbnail URL, so two assets with the same name are told apart.
        // A name typed as @name has none: take the exact name, else the first name starting with it.
        const opt = await searchPicker(ref.name, (o) => same(o) && (!ref.src || optSrc(o) === ref.src))
            || options().find(same) || (!ref.src && options().find((o) => optName(o).toLowerCase().startsWith(want)));
        if (!opt) {
            const seen = options().slice(0, 5).map(optName).join(', ');
            await closeOverlays();
            throw new Error(`Không thấy "${ref.name}" trong dự án${seen ? ` (Flow gợi ý: ${seen})` : ''}`);
        }
        // Clicking an option usually attaches it at once; if not, the picker's "add to prompt" button does.
        opt.click();
        if (!(await waitFor(() => attachedCount() > before, 2000))) {
            [...(picker()?.querySelectorAll('button:not([role="option"])') || [])]
                .filter(visible).find((b) => !text(b).startsWith('upload'))?.click();
        }
        const ok = await waitFor(() => attachedCount() > before, 3000);
        await closeOverlays(); // a picker left open would attach a duplicate on the next confirm
        if (!ok) throw new Error(`Không gắn được ảnh tham chiếu "${ref.name}"`);
    }

    // Types "@name" and picks the matching asset, which becomes an inline mention chip.
    async function insertMention(name) {
        const want = name.toLowerCase();
        const match = (o) => optName(o).toLowerCase() === want || optName(o).toLowerCase().startsWith(want);
        for (let attempt = 0; attempt < 2; attempt++) {
            const chips = editor().querySelectorAll('.mention-chip').length;
            document.execCommand('insertText', false, '@');
            const opt = await searchPicker(name, match);
            if (opt) {
                opt.click();
                if (await waitFor(() => editor()?.querySelectorAll('.mention-chip').length > chips)) return true;
            }
            await closeOverlays();
            editor()?.focus();
            if (editorText().endsWith('@')) document.execCommand('delete'); // drop the "@" before retrying
        }
        return false;
    }

    // Names whose "@" chip Flow did not offer (it can hide some assets, e.g. characters, from "@");
    // later prompts attach those as references straight away instead of retrying the chip.
    const noChip = new Set();

    // Puts one prompt in Flow's box: clears it, attaches `refs`, types the text.
    // "@name" becomes an inline chip; if the asset is already attached (or no chip is offered) it is
    // attached as a reference and the name is typed as plain text, which gives the model the same asset.
    async function fillPrompt(prompt, refs = []) {
        if (!editor()) throw new Error('Không thấy ô nhập prompt của Flow');
        await clearPrompt();
        // Right after a submit Flow is still animating the old references away; counting them would
        // make a fresh attachment look like it never arrived.
        await waitFor(() => !attachedCount(), 1500);
        const attached = new Set(attachedNames());
        for (const ref of refs) {
            if (attached.has(ref.name.toLowerCase())) continue; // e.g. a character Flow keeps between prompts
            await attachReference(ref);
            attached.add(ref.name.toLowerCase());
        }
        caretToEnd();
        for (const part of prompt.split(MENTION_SPLIT)) {
            if (!part) continue;
            const name = part.slice(1), key = name.toLowerCase();
            if (!part.startsWith('@')) {
                document.execCommand('insertText', false, part);
            } else if (attached.has(key) || new Set(attachedNames()).has(key)) {
                document.execCommand('insertText', false, name);
            } else if (!noChip.has(key) && (await insertMention(name))) {
                caretToEnd();
            } else {
                noChip.add(key);
                try {
                    await attachReference({ name });
                } catch (e) {
                    await clearPrompt();
                    throw e;
                }
                attached.add(key);
                caretToEnd();
                document.execCommand('insertText', false, name);
            }
        }
    }

    // ── Generation settings (Flow keeps them between prompts, so they are applied once per run) ──
    async function applySettings({ model, aspect, count }) {
        const chip = settingsChip();
        if (!chip) throw new Error('Không thấy ô cài đặt (model / tỉ lệ) của Flow');
        chip.click();
        const pane = () => overlays().find((p) => p.querySelector('button[role="radio"]'));
        const radio = (ok) => [...(pane()?.querySelectorAll('button[role="radio"]') || [])].find((b) => ok(text(b)));
        if (!(await waitFor(pane))) throw new Error('Không mở được ô cài đặt của Flow');
        radio((t) => t.startsWith('image'))?.click(); // image mode, not video
        await sleep(400);
        const steps = [
            [aspect, () => radio((t) => t.endsWith(' ' + aspect)), `tỉ lệ ${aspect}`],
            [count, () => radio((t) => t === 'x' + count), `x${count}`],
        ];
        for (const [value, find, label] of steps) {
            if (!value) continue;
            const b = find();
            if (!b) {
                await closeOverlays();
                throw new Error(`Flow không có lựa chọn ${label}`);
            }
            b.click();
            await sleep(300);
        }
        if (model) {
            [...pane().querySelectorAll('button')].find((b) => text(b).endsWith('arrow_drop_down'))?.click();
            const items = await waitFor(() => {
                const list = [...document.querySelectorAll('[role="menuitem"]')].filter(visible);
                return list.length ? list : null;
            });
            const name = (i) => text(i).replace(/^\W+/u, '').toLowerCase();
            const want = model.toLowerCase();
            const item = items?.find((i) => name(i) === want) || items?.find((i) => name(i).includes(want));
            if (!item) {
                const have = (items || []).map((i) => text(i).replace(/^\W+/u, '')).join(', ');
                await closeOverlays();
                throw new Error(`Không có model "${model}". Flow đang có: ${have}`);
            }
            item.click();
            await sleep(400);
        }
        await closeOverlays();
        return text(settingsChip());
    }

    // ── Result grid. A tile element survives the pending → finished switch, so a mark on it sticks ──
    const tiles = () => [...document.querySelectorAll('flow-grid-tile-container')];
    const isPending = (tile) => !!tile.querySelector('flow-pending-tile');
    const tileText = (tile) => text(tile).toLowerCase(); // pending tiles show the prompt
    function finishedImage(tile) {
        const img = tile.querySelector('img[data-media-id]');
        return img && img.complete && img.naturalWidth > 0 ? img : null;
    }

    // The image bytes Flow serves for a finished tile, plus a file extension matching their type.
    async function imageBytes(img) {
        const res = await fetch(img.src, { credentials: 'include' });
        if (!res.ok) throw new Error(`Tải ảnh lỗi HTTP ${res.status}`);
        const blob = await res.blob();
        return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg') };
    }

    // ── Images already in the project (e.g. made by a batch tool inside Flow) ──
    // The grid is virtual: only rows near the screen exist. Scroll it from the top (newest image) to the
    // end and yield every image tile once. A few still rounds at the end let Flow load more images.
    async function* imageTiles() {
        const scroller = document.querySelector('.cdk-virtual-scrollable');
        if (!scroller) throw new Error('Không thấy lưới ảnh của dự án');
        const seen = new Set();
        scroller.scrollTop = 0;
        await sleep(1200);
        for (let idle = 0; idle < 6;) {
            let fresh = 0;
            for (const tile of tiles()) {
                const id = tile.querySelector('img[data-media-id]')?.dataset.mediaId;
                if (!id || seen.has(id)) continue;
                seen.add(id);
                fresh++;
                yield tile;
            }
            const top = scroller.scrollTop;
            scroller.scrollTop += scroller.clientHeight * 0.5;
            await sleep(1200);
            idle = scroller.scrollTop === top && !fresh ? idle + 1 : 0;
        }
    }

    // A tile shows only a short title; its "reuse prompt" button (icon "redo") puts the full prompt in the
    // box, replacing what is there. The box is not emptied first: Flow syncs an emptied box a moment later
    // and on a busy page that sync wipes the reused prompt. Unchanged text means the same prompt as before.
    async function tilePrompt(tile) {
        const reuse = [...tile.querySelectorAll('button')].find((b) => b.textContent.trim() === 'redo');
        if (!reuse || !editor()) return '';
        const before = editorText();
        reuse.click();
        await waitFor(() => editorText() && editorText() !== before, 1500);
        return editorText();
    }

    return {
        sleep, editor, editorText, outputsPerPrompt, clearPrompt, fillPrompt, listAssets, applySettings,
        tiles, isPending, tileText, finishedImage, imageBytes, imageTiles, tilePrompt,
    };
})();
