// content.js — "Flow Batch" panel on Google Flow project pages.
// Flow only starts a generation on a real Enter/click (scripted events are ignored and the page runs
// reCAPTCHA), so the panel never submits by itself. Per prompt it clears Flow's box, attaches the chosen
// reference images, types the prompt and waits; you press Enter; it marks the tiles Flow creates for
// that prompt, loads the next one, and collects each finished image as <n>.<ext> (or <n>-<k>.<ext>
// when Flow makes several per prompt). At the end everything is downloaded as one zip.

(() => {
    if (window.__flowBatchPanel) return;
    window.__flowBatchPanel = true;

    const STATUS = { queued: 'chờ', sent: 'đang tạo', done: 'xong', partial: 'thiếu ảnh', failed: 'lỗi' };
    const NO_TILE_TIMEOUT_MS = 120000; // a sent prompt with no result tile after this is reported missing
    const MODELS = ['Nano Banana Pro', 'Nano Banana 2.1', 'Nano Banana 2 Lite'];
    const ASPECTS = ['16:9', '4:3', '1:1', '3:4', '9:16'];
    const projectKey = () => 'flowBatchRefs:' + location.pathname.split('/')[2];

    let items = [], byN = new Map(), sent = [], cursor = 0, runId = 0, zipName = '';
    let refs = [], assets = [], results = new Map(); // results: file name → bytes
    let studioJob = ''; // AI Studio job whose prompts are loaded; finished images are sent back to it
    let phase = 'idle'; // idle | filling | armed | stopped (no more prompts; still collecting images)
    let looping = false, lastRender = '';

    // ── Panel (built with DOM calls: Flow enforces Trusted Types, which rejects innerHTML strings) ──
    const h = (tag, props = {}, ...kids) => {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(props)) k in el ? (el[k] = v) : el.setAttribute(k, v);
        el.append(...kids);
        return el;
    };
    const options = (values, keepLabel) => [h('option', { value: '' }, keepLabel), ...values.map((v) => h('option', { value: v }, v))];
    const ui = {
        prompts: h('textarea', { placeholder: 'Mỗi dòng 1 prompt. Dòng thứ n → ảnh n.\n@tên trong prompt = gắn thành phần đó (vd @nyo)' }),
        txt: h('button', { className: 'small' }, 'Mở .txt'),
        fromStudio: h('button', { className: 'small' }, 'Lấy từ Studio'),
        file: h('input', { type: 'file', accept: '.txt', hidden: true }),
        pickRefs: h('button', { className: 'small' }, 'Chọn từ dự án'),
        refs: h('div', { className: 'thumbs' }),
        chooser: h('div', { className: 'chooser', hidden: true }),
        model: h('input', { placeholder: 'giữ như Flow' }),
        aspect: h('select', {}, ...options(ASPECTS, 'giữ như Flow')),
        count: h('select', {}, ...options(['1', '2', '3', '4'], 'giữ')),
        start: h('input', { type: 'number', min: 1, value: 1 }),
        zip: h('input', { placeholder: 'flow-batch-<ngày giờ>' }),
        run: h('button', { className: 'primary' }, 'Bắt đầu'),
        stop: h('button', { hidden: true }, 'Dừng'),
        download: h('button', { disabled: true }, 'Tải zip'),
        collect: h('button', { title: 'Ảnh đã có trong dự án (vd do tool Flow tạo): đánh số theo prompt khớp với list' }, 'Gom ảnh đã tạo'),
        status: h('div', { className: 'status' }),
        summary: h('span', { className: 'sum' }),
        list: h('ol'),
        min: h('button', { className: 'small', title: 'Thu gọn' }, '–'),
    };
    const box = h('div', { className: 'box' },
        h('header', {}, h('b', {}, 'Flow Batch'), ui.summary, ui.min),
        h('div', { className: 'body' },
            h('div', { className: 'title' }, 'Prompt', h('span', {}, ui.fromStudio, ' ', ui.txt, ui.file)),
            ui.prompts,
            h('div', { className: 'title' }, 'Ảnh tham chiếu (gắn vào mọi prompt, bấm để bỏ)', ui.pickRefs),
            ui.refs, ui.chooser,
            h('div', { className: 'row' },
                h('label', {}, 'Model', ui.model, h('datalist', { id: 'fb-models' }, ...MODELS.map((m) => h('option', { value: m })))),
                h('label', {}, 'Tỉ lệ', ui.aspect),
                h('label', { style: 'flex:0 0 64px' }, 'Ảnh/prompt', ui.count)),
            h('div', { className: 'row' },
                h('label', { style: 'flex:0 0 80px' }, 'Từ prompt #', ui.start),
                h('label', {}, 'Tên file zip', ui.zip)),
            h('div', { className: 'row' }, ui.run, ui.stop, ui.download),
            h('div', { className: 'row' }, ui.collect),
            h('div', { className: 'hint' }, 'Bắt đầu: mỗi prompt được nạp sẵn, bạn chỉ nhấn Enter. Gom ảnh đã tạo: lấy ảnh có sẵn trong dự án, đánh số theo dòng prompt khớp. Đừng cuộn lưới ảnh hay gõ vào ô prompt khi đang chạy.'),
            ui.status, ui.list));
    ui.model.setAttribute('list', 'fb-models'); // input.list is read-only, so h() can't set it
    const host = h('div', { id: 'flow-batch-host' });
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.append(h('style', {}, PANEL_CSS), box);
    document.body.append(host);
    shadow.addEventListener('keydown', (e) => e.stopPropagation()); // keep Flow shortcuts out of our inputs

    const setStatus = (msg) => (ui.status.textContent = msg);
    const FIELDS = ['prompts', 'model', 'aspect', 'count', 'start', 'zip'];
    const save = () => chrome.storage.local.set({ flowBatch: { ...Object.fromEntries(FIELDS.map((f) => [f, ui[f].value])), studioJob } });
    chrome.storage.local.get('flowBatch', ({ flowBatch: s = {} }) => {
        FIELDS.forEach((f) => s[f] != null && (ui[f].value = s[f]));
        studioJob = s.studioJob || '';
    });
    FIELDS.forEach((f) => ui[f].addEventListener('change', save));

    ui.min.onclick = () => box.classList.toggle('min');
    ui.txt.onclick = () => ui.file.click();
    ui.file.onchange = async () => {
        if (!ui.file.files[0]) return;
        ui.prompts.value = await ui.file.files[0].text();
        ui.start.value = 1;
        ui.file.value = '';
        save();
    };
    ui.run.onclick = start;
    ui.stop.onclick = () => stopSending('Đã dừng. Ảnh đang tạo vẫn được thu về.');
    ui.download.onclick = () => downloadZip(); // not the click event as the file name
    ui.collect.onclick = collectExisting;

    // ── AI Studio (local server): load its prompts; finished images go straight back to it ──
    const studio = (msg) => chrome.runtime.sendMessage({ action: 'studio', ...msg });
    ui.fromStudio.onclick = async () => {
        const r = await studio({ path: '/api/flow-prompts' });
        if (!r.ok) return setStatus(r.error);
        ui.prompts.value = r.data.prompts.join('\n');
        ui.start.value = r.data.next;
        ui.zip.value = r.data.job;
        studioJob = r.data.job;
        save();
        setStatus(`Đã lấy ${r.data.prompts.length} prompt của "${r.data.topic}", bắt đầu từ #${r.data.next}. Ảnh xong sẽ tự gửi về Studio.`);
    };
    ui.prompts.addEventListener('input', () => (studioJob = '')); // hand-edited prompts no longer match the Studio job
    async function sendToStudio(name, bytes, ext) {
        const dataUrl = await new Promise((ok) => {
            const r = new FileReader();
            r.onload = () => ok(r.result);
            r.readAsDataURL(new Blob([bytes], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` }));
        });
        const r = await studio({ method: 'POST', path: `/api/jobs/${encodeURIComponent(studioJob)}/images/${name}`, dataUrl });
        if (!r.ok) throw new Error('Studio: ' + r.error);
    }

    // ── Reference images: chosen once from the project, re-attached to every prompt (Flow clears them on submit) ──
    const thumb = (a, on, onclick) => h('figure', { className: on ? 'on' : '', title: `${a.name} · ${a.type}`, onclick },
        h('img', { src: a.src, alt: '' }), h('figcaption', {}, a.name));
    const sameAsset = (a, b) => a.name === b.name && a.src === b.src;
    function renderRefs() {
        ui.refs.replaceChildren(...refs.map((r) => thumb(r, true, () => setRefs(refs.filter((x) => x !== r)))));
        if (ui.chooser.hidden) return;
        ui.chooser.replaceChildren(
            h('div', { className: 'title' }, `${assets.length} thành phần trong dự án`, h('button', { className: 'small', onclick: () => ((ui.chooser.hidden = true), renderRefs()) }, 'Xong')),
            h('div', { className: 'thumbs' }, ...assets.map((a) => {
                const on = refs.some((r) => sameAsset(r, a));
                return thumb(a, on, () => setRefs(on ? refs.filter((r) => !sameAsset(r, a)) : [...refs, a]));
            })));
    }
    function setRefs(list) {
        refs = list;
        chrome.storage.local.set({ [projectKey()]: refs });
        renderRefs();
    }
    function loadRefs() {
        chrome.storage.local.get(projectKey(), (s) => ((refs = s[projectKey()] || []), renderRefs()));
    }
    ui.pickRefs.onclick = async () => {
        if (phase === 'filling' || phase === 'armed') return setStatus('Đang chạy, dừng trước khi đổi ảnh tham chiếu.');
        setStatus('Đang đọc danh sách thành phần của dự án…');
        try {
            assets = await FlowDom.listAssets();
            ui.chooser.hidden = false;
            renderRefs();
            setStatus(assets.length ? '' : 'Dự án chưa có ảnh hay nhân vật nào.');
        } catch (e) {
            setStatus(e.message);
        }
    };

    // While a prompt is being typed in, a stray Enter would submit half of it.
    document.addEventListener('keydown', (e) => {
        // Also while collecting: Flow's box then holds a reused prompt, and Enter would generate it again.
        if (e.key === 'Enter' && (phase === 'filling' || phase === 'collecting') && e.target !== host) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);

    // Show only inside a project; leaving it stops loading prompts. Each project has its own references.
    let shownProject = '';
    setInterval(() => {
        const inProject = location.pathname.startsWith('/project/');
        host.style.display = inProject ? '' : 'none';
        if (inProject && location.pathname !== shownProject) {
            shownProject = location.pathname;
            ui.chooser.hidden = true;
            loadRefs();
        }
        if (!inProject && (phase === 'filling' || phase === 'armed')) stopSending('Đã rời dự án nên dừng.');
    }, 1000);

    // ── Run ──
    const keyOf = (prompt) => prompt.replace(/(?<=^|\s)@[\p{L}\p{N}_-]+/gu, ' ').replace(/\s+/g, ' ').trim()
        .replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase().slice(0, 40);
    const cleanName = (s) => s.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
    const stamp = () => {
        const d = new Date(), p = (n) => String(n).padStart(2, '0');
        return `${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
    };

    async function start() {
        const lines = ui.prompts.value.split('\n').map((s) => s.trim()).filter(Boolean);
        const from = Math.max(1, parseInt(ui.start.value, 10) || 1);
        items = lines.map((text, i) => ({ n: i + 1, text, key: keyOf(text), status: 'queued', expect: 0, tagged: 0, got: 0, bad: 0, err: '' }))
            .slice(from - 1);
        if (!items.length) return setStatus(`Không có prompt nào từ #${from}.`);
        if (!FlowDom.editor()) return setStatus('Không thấy ô nhập prompt của Flow. Mở một dự án rồi thử lại.');
        zipName = cleanName(ui.zip.value) || `flow-batch-${stamp()}`;
        ui.zip.value = zipName;
        save();
        ui.run.disabled = true;
        ui.chooser.hidden = true;
        renderRefs();
        const settings = { model: ui.model.value.trim(), aspect: ui.aspect.value, count: ui.count.value };
        if (settings.model || settings.aspect || settings.count) {
            setStatus('Đang chỉnh model / tỉ lệ / số ảnh trong Flow…');
            try {
                setStatus(`Flow: ${await FlowDom.applySettings(settings)}`);
            } catch (e) {
                ui.run.disabled = false;
                return setStatus(e.message);
            }
        }
        byN = new Map(items.map((it) => [String(it.n), it]));
        sent = [];
        cursor = 0;
        results = new Map();
        ui.download.disabled = true;
        runId++;
        FlowDom.tiles().forEach((t) => (t.dataset.fbOld = '1')); // results from before this run are not ours
        ui.stop.hidden = false;
        loadNext();
        if (!looping) loop();
    }

    async function loadNext() {
        if (cursor >= items.length) return stopSending('Đã nạp hết prompt, đang chờ ảnh…');
        phase = 'filling';
        const it = items[cursor];
        setStatus(`Đang nạp #${it.n}…`);
        try {
            await FlowDom.fillPrompt(it.text, refs);
            if (phase !== 'filling') return FlowDom.clearPrompt(); // stopped meanwhile
            if (!FlowDom.editorText()) throw new Error('Không nạp được prompt vào ô của Flow');
            phase = 'armed';
            setStatus(`#${it.n} đã nạp — nhấn Enter (hoặc nút ➜) để tạo.`);
        } catch (e) {
            stopSending(`Dừng ở #${it.n}: ${e.message}`);
        }
    }

    function stopSending(msg) {
        if (phase === 'armed') FlowDom.clearPrompt(); // so a stray Enter can't send a prompt we no longer track
        phase = 'stopped';
        ui.stop.hidden = true;
        setStatus(msg);
    }

    async function loop() {
        looping = true;
        while (true) {
            try {
                await tick();
            } catch (e) {
                console.warn('[flow-batch]', e);
            }
            if (phase === 'stopped' && sent.every((it) => it.status !== 'sent')) break;
            await FlowDom.sleep(400);
        }
        looping = false;
        phase = 'idle';
        ui.run.disabled = false;
        const redo = sent.filter((it) => it.status !== 'done').map((it) => '#' + it.n);
        setStatus(`${ui.status.textContent} Xong: ${results.size} ảnh.${redo.length ? ' Cần làm lại: ' + redo.join(', ') : ''}`);
        render();
        if (results.size && !studioJob) downloadZip(); // with Studio the images are already there
    }

    async function tick() {
        // Flow clears its prompt box once it accepts a prompt.
        if (phase === 'armed' && FlowDom.editorText() === '') {
            const it = items[cursor++];
            Object.assign(it, { status: 'sent', expect: FlowDom.outputsPerPrompt(), sentAt: Date.now() });
            sent.push(it);
            ui.start.value = it.n + 1; // resume point if the page is reloaded
            save();
            loadNext();
        }
        claimNewTiles();
        await collectFinishedTiles();
        for (const it of sent) {
            if (it.status === 'sent' && it.tagged < it.expect && Date.now() - it.sentAt > NO_TILE_TIMEOUT_MS) {
                it.bad += it.expect - it.tagged;
                it.expect = it.tagged;
                it.err = 'Flow không tạo ô kết quả';
                settle(it);
            }
        }
        render();
    }

    // A new pending tile belongs to the sent prompt whose text it shows (Flow's pending tile shows the prompt).
    function claimNewTiles() {
        for (const tile of FlowDom.tiles()) {
            if (tile.dataset.fbOld || tile.dataset.fbN || !FlowDom.isPending(tile)) continue;
            const open = sent.filter((it) => it.tagged < it.expect);
            if (!open.length) return;
            const text = FlowDom.tileText(tile);
            const it = open.find((o) => o.key && text.includes(o.key)) || open[0];
            tile.dataset.fbRun = runId;
            tile.dataset.fbN = it.n;
            tile.dataset.fbSlot = ++it.tagged;
        }
    }

    async function collectFinishedTiles() {
        for (const tile of document.querySelectorAll(`[data-fb-run="${runId}"]:not([data-fb-done])`)) {
            const it = byN.get(tile.dataset.fbN);
            const img = FlowDom.finishedImage(tile);
            if (img) {
                tile.dataset.fbDone = '1';
                try {
                    const { bytes, ext } = await FlowDom.imageBytes(img);
                    const name = `${it.expect > 1 ? `${it.n}-${tile.dataset.fbSlot}` : it.n}.${ext}`;
                    results.set(name, bytes);
                    ui.download.disabled = false;
                    if (studioJob) await sendToStudio(name, bytes, ext); // a failure here still leaves it in the zip
                    it.got++;
                } catch (e) {
                    it.bad++;
                    it.err = e.message;
                }
            } else if (!FlowDom.isPending(tile)) {
                // Neither spinner nor image: a re-render in progress, or Flow put an error in the tile.
                const since = Number(tile.dataset.fbGone || 0);
                if (!since) tile.dataset.fbGone = Date.now();
                else if (Date.now() - since > 5000) {
                    tile.dataset.fbDone = '1';
                    it.bad++;
                    it.err = FlowDom.tileText(tile).slice(0, 100) || 'Flow báo lỗi';
                }
            }
            settle(it);
        }
    }

    function settle(it) {
        if (it.status !== 'sent' || it.got + it.bad < it.expect) return;
        it.status = !it.bad ? 'done' : it.got ? 'partial' : 'failed';
    }

    // Images already in the project (made by a batch tool inside Flow, or an earlier run) are numbered by
    // matching each one's full prompt to a line. Flow lists newest first, so a line gets its newest image.
    // Prompts already read are remembered per project; pressing again only looks for lines still missing.
    let lastCollect = { prompts: '', missing: null };
    async function collectExisting() {
        const lines = ui.prompts.value.split('\n').map((s) => s.trim()).filter(Boolean);
        if (!lines.length) return setStatus('Dán list prompt (hoặc Lấy từ Studio) trước.');
        if (phase !== 'idle') return setStatus('Đang chạy, đợi xong hoặc Dừng trước.');
        const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // "@", spaces, punctuation don't count
        const only = lastCollect.prompts === ui.prompts.value ? lastCollect.missing : null;
        const open = new Map(); // prompt → its line numbers still without an image
        lines.forEach((l, i) => (!only || only.includes(i + 1)) && open.set(norm(l), [...(open.get(norm(l)) || []), i + 1]));
        const missing = () => [...open.values()].flat().sort((a, b) => a - b);
        const known = new Set(lines.map(norm));
        const cacheKey = 'flowBatchPrompts:' + location.pathname.split('/')[2];
        const cache = (await chrome.storage.local.get(cacheKey))[cacheKey] || {}; // media id → prompt
        zipName = cleanName(ui.zip.value) || `flow-batch-${stamp()}`;
        results = new Map();
        phase = 'collecting';
        ui.run.disabled = ui.collect.disabled = true;
        const done = new Set(), stray = []; // stray: prompts matching no line, listed to spot a mismatch
        let got = 0, part = 0, unread = 0;
        // Without Studio, zip every 100 images so a long batch never sits in memory all at once.
        const flush = () => results.size && (downloadZip(`${zipName}-${++part}`), (results = new Map()));
        try {
            // Scrolling the virtual grid can skip rows, so scan again until a scan finds no new image.
            for (let scan = 1, fresh = 1; fresh && scan <= 4 && missing().length; scan++) {
                fresh = 0;
                for await (const tile of FlowDom.imageTiles()) {
                    const img = tile.querySelector('img[data-media-id]');
                    const id = img?.dataset.mediaId;
                    if (!id || done.has(id)) continue;
                    done.add(id);
                    fresh++;
                    setStatus(`Đang gom (lượt ${scan}): đã xem ${done.size} ảnh, thêm ${got}, còn thiếu ${missing().length}…`);
                    if (!cache[id]) {
                        cache[id] = await FlowDom.tilePrompt(tile);
                        if (!cache[id]) {
                            unread++;
                            delete cache[id];
                            continue;
                        }
                        if (done.size % 20 === 0) chrome.storage.local.set({ [cacheKey]: cache });
                    }
                    const nums = open.get(norm(cache[id]));
                    if (!known.has(norm(cache[id]))) stray.push(cache[id]);
                    const n = nums?.shift();
                    if (!n) continue;
                    const { bytes, ext } = await FlowDom.imageBytes(img);
                    // With Studio each image goes straight there, so a long batch never piles up in memory.
                    if (studioJob) await sendToStudio(`${n}.${ext}`, bytes, ext);
                    else results.set(`${n}.${ext}`, bytes);
                    got++;
                    if (results.size >= 100) flush();
                    if (!missing().length) break;
                }
            }
            const left = missing();
            lastCollect = { prompts: ui.prompts.value, missing: left };
            setStatus(`Gom xong: thêm ${got} ảnh${studioJob ? ' (đã gửi về Studio)' : ''}, còn thiếu ${left.length}/${lines.length} dòng.`
                + ` Đã xem ${done.size} ảnh: ${unread} không đọc được prompt, ${stray.length} không khớp dòng nào (danh sách bên dưới).`
                + (left.length ? ` Thiếu: #${left.slice(0, 40).join(', #')}${left.length > 40 ? '…' : ''}. Bấm lại chỉ tìm các dòng thiếu.` : ''));
            ui.list.replaceChildren(...stray.slice(0, 100).map((p) => h('li', { className: 'failed', title: p },
                h('span', { className: 'n' }, '?'), h('span', { className: 't' }, p))));
            if (part) flush();
            else if (results.size) {
                ui.download.disabled = false;
                downloadZip();
            }
        } catch (e) {
            setStatus(`Dừng khi gom (được ${got} ảnh): ${e.message}`);
        } finally {
            chrome.storage.local.set({ [cacheKey]: cache });
            await FlowDom.clearPrompt();
            phase = 'idle';
            ui.run.disabled = ui.collect.disabled = false;
        }
    }

    function downloadZip(name = zipName) {
        const files = [...results].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
            .map(([name, bytes]) => ({ name, bytes }));
        const url = URL.createObjectURL(ZipStore.makeZip(files));
        h('a', { href: url, download: `${name}.zip` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    function render() {
        const sig = items.map((it) => it.status + it.got).join() + phase;
        if (sig === lastRender) return;
        lastRender = sig;
        const done = sent.filter((it) => it.status === 'done').length;
        ui.summary.textContent = items.length ? `${sent.length}/${items.length} gửi · ${done} xong` : '';
        ui.list.replaceChildren(...items.map((it) => h('li', { className: it.status, title: it.err || it.text },
            h('span', { className: 'n' }, '#' + it.n),
            h('span', { className: 't' }, it.text),
            h('span', { className: 's' }, STATUS[it.status]))));
    }
})();
