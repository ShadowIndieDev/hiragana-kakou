// ひらがなを かこう v0.7
// 3つの段階（① なぞる → ② すこし なぞる → ③ みて かく）で、ひらがなを書く練習をする。
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const ROWS = window.KANA_ROWS, WORDS = window.KANA_WORDS;
    const ASSETS = window.HIRAGANA_ASSETS || { images: {}, audio: {} };
    const STROKES = Object.assign({}, window.KANA_STROKES, window.NUMBER_STROKES);
    const KANA = ROWS.flat().filter(k => STROKES[k]);
    const NUMBERS = window.NUMBER_ITEMS || [];
    const ALL = KANA.concat(NUMBERS);
    const isNumber = k => NUMBERS.includes(k);
    const unitsOf = k => isNumber(k) ? k.length : 1;
    const KEY = 'hiragana-kakou-v1';
    const B = 109;

    // ---------- 保存（この端末だけ） ----------
    // set＝設定、rec＝文字ごとの記録、done＝今のひとまわりで書いた文字、round＝何まわり目か
    const defaults = { subject: 'kana', kana: ROWS[0].slice(), numbers: NUMBERS.slice(), order: 'kana', count: '5', flow: 'auto', need: '1', level: 'easy', judge: 'auto', pen: 'normal', cross: 'on', voice: true };
    let set = Object.assign({}, defaults), rec = {}, done = [], round = 1, numberRound = 1;
    try {
        const s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (s && typeof s === 'object') {
            if (s.set && typeof s.set === 'object') set = Object.assign(set, s.set);
            if (s.rec && typeof s.rec === 'object') rec = s.rec;
            if (Array.isArray(s.done)) done = s.done;
            if (Number(s.round) > 0) round = Number(s.round);
            if (Number(s.numberRound) > 0) numberRound = Number(s.numberRound);
        }
    } catch (e) { /* 保存が使えない時は既定のまま */ }
    if (!Array.isArray(set.kana)) set.kana = defaults.kana.slice();
    set.kana = KANA.filter(k => set.kana.includes(k));
    if (!Array.isArray(set.numbers)) set.numbers = NUMBERS.slice();
    set.numbers = NUMBERS.filter(k => set.numbers.includes(k));
    if (set.subject !== 'numbers') set.subject = 'kana';
    done = done.filter(k => ALL.includes(k));
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ set, rec, done, round, numberRound })); } catch (e) { /* 保存できなくても続ける */ } };
    const R = k => { if (!rec[k] || typeof rec[k] !== 'object') rec[k] = { s: 1, c: 0, n: 0, star: false }; const r = rec[k]; r.s = Math.min(3, Math.max(1, Number(r.s) || 1)); return r; };
    const items = () => set.subject === 'numbers' ? set.numbers : set.kana;
    const itemRows = () => set.subject === 'numbers' ? Array.from({ length: 7 }, (_, i) => NUMBERS.slice(i * 5, i * 5 + 5)) : ROWS;
    const currentRound = () => set.subject === 'numbers' ? numberRound : round;

    // ---------- 音 ----------
    let actx = null;
    const tone = (freq, at, len, vol) => {
        try {
            actx = actx || new (window.AudioContext || window.webkitAudioContext)();
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = 'sine'; o.frequency.value = freq;
            const t = actx.currentTime + at;
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len);
            o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + len + 0.05);
        } catch (e) { /* 音が出せなくても続ける */ }
    };
    const chime = () => { tone(784, 0, 0.25, 0.18); tone(1047, 0.12, 0.4, 0.18); };
    const fanfare = () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.45, 0.16)); };
    const tap = () => tone(520, 0, 0.08, 0.08);
    let player = null, sayId = 0;
    const stopVoice = () => { sayId++; try { if (player) { player.pause(); player = null; } if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 止められなくても続ける */ } };
    const say = (...parts) => {
        stopVoice();
        parts = parts.filter(Boolean);
        if (!set.voice || !parts.length) return;
        const id = sayId;
        const step = i => {
            if (id !== sayId || i >= parts.length) return;
            const next = () => setTimeout(() => step(i + 1), 180);
            try {
                const file = ASSETS.audio[parts[i]];
                if (file) { player = new Audio(file); player.onended = next; player.onerror = next; player.play().catch(() => {}); return; }
                if (!window.speechSynthesis) { next(); return; }
                const u = new SpeechSynthesisUtterance(parts[i]);
                u.lang = 'ja-JP'; u.rate = 0.8; u.pitch = 1.1; u.onend = next; u.onerror = next;
                speechSynthesis.speak(u);
            } catch (e) { /* 声が出せなくても続ける */ }
        };
        step(0);
    };

    // ---------- 線のデータ ----------
    const pathPoints = d => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
        const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); document.body.appendChild(svg);
        const len = p.getTotalLength(), n = Math.max(2, Math.ceil(len / 1.5)), pts = [];
        for (let i = 0; i <= n; i++) { const a = p.getPointAtLength(len * i / n); pts.push([a.x, a.y]); }
        svg.remove();
        return { pts, len };
    };
    const cache = {};
    const strokesOf = k => cache[k] || (cache[k] = (STROKES[k] || []).map(d => Object.assign({ path: new Path2D(d) }, pathPoints(d))));
    // 画の少ない順（同じ画数なら、線の短い順）
    let easyOrder = null;
    const byEasy = () => easyOrder || (easyOrder = ALL.slice().sort((a, b) => { const A = strokesOf(a), C = strokesOf(b); return A.length - C.length || A.reduce((s, x) => s + x.len, 0) - C.reduce((s, x) => s + x.len, 0); }));

    // ---------- 共通 ----------
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const screens = ['home', 'play', 'finish', 'record', 'settings'];
    let current = 'home';
    const show = name => {
        current = name;
        screens.forEach(s => { $(s).hidden = s !== name; });
        $('home-btn').hidden = name === 'home';
        $('settings-btn').hidden = $('record-btn').hidden = name !== 'home';
        if (name === 'home') {
            once = 0;
            $('methods').open = false;
            drawHome();
        }
        window.scrollTo(0, 0);
    };
    const message = (text, kind) => { const m = $('message'); m.textContent = text || ''; m.className = 'message' + (kind ? ' ' + kind : ''); };
    const PRAISE = ['じょうずに かけたね！', 'すごい！', 'やったね！', 'いいね！', 'ばっちり！'];
    const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
    const today = () => { const d = new Date(); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); };

    // ---------- ひとまわり ----------
    // 1回出た文字は、えらんだ文字をぜんぶ書き終わるまで出さない。
    const rest = () => items().filter(k => !done.includes(k));
    // その回だけの選択。未選択なら先生のすすめかたを使う。
    let once = 0;
    const methods = document.querySelectorAll('#methods button');
    const drawHome = () => {
        const total = items().length, d = items().filter(k => done.includes(k)).length;
        $('round-box').hidden = $('methods').hidden = !total;
        $('round-fill').style.width = total ? (100 * d / total) + '%' : '0';
        $('round-text').textContent = total ? currentRound() + 'まわりめ： ' + d + ' / ' + total + (set.subject === 'numbers' ? ' こ かいたよ' : ' もじ かいたよ') : '';
        $('home-note').textContent = total ? '' : '設定で、出す' + (set.subject === 'numbers' ? '数字' : '文字') + 'を えらんでください。';
        document.querySelectorAll('#subject-choice button').forEach(b => {
            const on = b.dataset.subject === set.subject;
            b.setAttribute('aria-pressed', String(on));
        });
        $('start-btn').disabled = !total;
        if (!total) once = 0;
        $('chosen-method').textContent = '';
        methods.forEach(b => {
            const selected = Number(b.dataset.step) === once;
            b.setAttribute('aria-pressed', String(selected));
            if (selected) $('chosen-method').textContent = b.textContent;
        });
    };

    // ---------- 1回の流れ ----------
    let queue = [], index = 0, q = null, w = null, written = [];
    const start = () => {
        if (!items().length) { drawHome(); return; }
        if (!rest().length) { done = done.filter(k => !items().includes(k)); if (set.subject === 'numbers') numberRound++; else round++; save(); }
        let p = rest();
        if (set.order === 'random') p = shuffle(p);
        else if (set.order === 'easy') p = byEasy().filter(k => p.includes(k));
        queue = p.slice(0, Number(set.count));
        index = 0; written = [];
        show('play');
        ask();
    };
    const stepsFor = k => once ? [once] : set.flow === 'three' ? [1, 2, 3] : set.flow === 'auto' ? [R(k).s] : [Number(set.flow.slice(3))];
    const drawProgress = () => {
        const box = $('progress'); box.textContent = '';
        queue.forEach((_, i) => { const d = document.createElement('i'); d.className = i < index ? 'done' : i === index ? 'now' : ''; box.appendChild(d); });
    };
    const ask = () => {
        const kana = queue[index];
        q = { kana, word: WORDS[kana] ? WORDS[kana].w : '', steps: stepsFor(kana), si: 0, done: false, helped: false };
        drawProgress();
        const pic = $('pic'), line = $('word');
        pic.hidden = line.hidden = !q.word;
        if (q.word) {
            pic.textContent = '';
            const src = ASSETS.images[kana];
            if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; pic.appendChild(img); }
            else { const s = document.createElement('span'); s.className = 'emoji'; s.textContent = WORDS[kana].e; pic.appendChild(s); }
            line.textContent = q.word;
        }
        say(kana, q.word);
        askStep();
    };
    const ASK = { 1: 'まるい しるしから じゅんばんに なぞろう', 2: 'しるしから はじめて かこう', 3: 'てほんを みて かこう' };
    const askStep = () => {
        q.done = false; q.helped = false;
        const s = q.steps[q.si];
        q.step = s;
        q.free = s === 3 && set.judge === 'teacher';
        message(''); $('next-btn').hidden = true;
        document.querySelectorAll('#steps .pill').forEach(p => {
            const n = Number(p.dataset.s);
            p.hidden = !q.steps.includes(n) && set.flow !== 'auto';
            p.classList.toggle('on', n === s); p.classList.toggle('past', n < s);
        });
        $('ask').textContent = ASK[s];
        $('play').classList.toggle('copy-mode', s === 3);
        $('play').classList.toggle('two-digits', unitsOf(q.kana) === 2);
        $('write-box').dataset.s = String(s);
        $('write-box').dataset.units = $('model-box').dataset.units = String(unitsOf(q.kana));
        $('write-box').setAttribute('aria-label', q.kana + 'を かく ます');
        $('model').setAttribute('aria-label', q.kana + 'の てほん');
        $('number-cue').hidden = !isNumber(q.kana);
        $('number-cue').textContent = q.kana;
        $('cell-note').hidden = unitsOf(q.kana) !== 2;
        $('clear-btn').hidden = false;
        $('demo-btn').hidden = q.free; $('demo-btn').textContent = s === 1 ? 'おてほん' : 'ヒント';
        $('compare-btn').hidden = $('done-btn').hidden = !q.free;
        setup(true);
    };
    const solved = () => {
        q.done = true; chime();
        $('compare-btn').hidden = $('done-btn').hidden = $('clear-btn').hidden = $('demo-btn').hidden = true;
        const last = q.si + 1 >= q.steps.length;
        if (last) finishLetter();
        message(praise(), 'good');
        const b = $('next-btn');
        b.textContent = !last ? 'つぎの だんかい' : index + 1 >= queue.length ? 'おわり' : isNumber(q.kana) ? 'つぎの すうじ' : 'つぎの もじ';
        b.hidden = false;
        draw();
    };
    // 1文字が終わった時：記録を付けて、ひとまわりの「書いた」に入れる
    const finishLetter = () => {
        const k = q.kana, r = R(k), s = q.step, clean = !q.helped;
        r.n = (r.n || 0) + 1; r.d = today();
        const img = thumb(); if (img) r.img = img; r.ls = s;
        if (s === 3 && clean) r.star = true;
        if (!once && set.flow === 'auto' && clean) {
            r.c = (r.c || 0) + 1;
            if (r.c >= Number(set.need) && r.s < 3) { r.s++; r.c = 0; }
        }
        if (!done.includes(k)) done.push(k);
        written.push({ k, img });
        save();
    };
    const next = () => {
        if (!q || !q.done) return;
        if (q.si + 1 < q.steps.length) { q.si++; tap(); askStep(); return; }
        index++;
        if (index >= queue.length) { finish(); return; }
        ask();
    };
    const finish = () => {
        const box = $('finish-stars'); box.textContent = '';
        queue.forEach((_, i) => { const s = document.createElement('span'); s.textContent = '⭐'; s.style.animationDelay = (i * 0.12) + 's'; box.appendChild(s); });
        const t = $('today'); t.textContent = '';
        written.forEach(x => {
            let el;
            if (x.img) { el = document.createElement('img'); el.src = x.img; el.alt = x.k; } else { el = document.createElement('span'); el.textContent = x.k; }
            t.appendChild(el);
        });
        $('again-btn').hidden = !items().length;
        $('finish-label').textContent = set.subject === 'numbers' ? 'きょう かいた すうじ' : 'きょう かいた もじ';
        show('finish'); fanfare(); setTimeout(() => say('できました'), 700);
    };

    // ---------- 書く所 ----------
    const setup = fresh => {
        const box = $('write-box'), size = Math.round(box.clientWidth), units = unitsOf(q.kana), height = Math.round(box.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
        [$('guide'), $('ink')].forEach(c => { c.width = Math.max(1, size * dpr); c.height = Math.max(1, height * dpr); });
        if (fresh || !w) {
            if (w) cancelAnimationFrame(w.raf);
            w = { strokes: strokesOf(q.kana), n: 0, user: [], cur: null, miss: 0, raf: 0, demo: -1, reveal: false, compare: false };
        }
        w.size = size; w.height = height; w.units = units; w.dpr = dpr; w.k = size / (B * units); w.ky = height / B;
        draw(); drawModel();
    };
    const penW = () => set.pen === 'bold' ? 9 : 6.5;
    const drawModel = () => {
        const c = $('model'), size = Math.round($('model-box').clientWidth), height = Math.round($('model-box').clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2);
        c.width = Math.max(1, size * dpr); c.height = Math.max(1, height * dpr);
        const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, height);
        g.scale(size / (B * w.units), height / B); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#3a3226';
        w.strokes.forEach(s => g.stroke(s.path));
        // 書き順の数字（書きはじめの所）
        w.strokes.forEach((s, i) => {
            g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(s.pts[0][0], s.pts[0][1], 6, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#fff'; g.font = '700 8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), s.pts[0][0], s.pts[0][1] + 0.5);
        });
    };
    const startMark = (g, s, n) => {
        g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(s.pts[0][0], s.pts[0][1], 5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = '700 6.5px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), s.pts[0][0], s.pts[0][1] + 0.4);
    };
    const arrow = (g, s) => {
        const a = s.pts[Math.min(s.pts.length - 1, 6)], b = s.pts[Math.min(s.pts.length - 1, 9)];
        if (s.len <= 22 || a === b) return;
        g.save(); g.translate(b[0], b[1]); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.fillStyle = '#e8862a';
        g.beginPath(); g.moveTo(3.2, 0); g.lineTo(-2.2, -2.8); g.lineTo(-2.2, 2.8); g.closePath(); g.fill(); g.restore();
    };
    const draw = () => {
        const t = w, g = $('guide').getContext('2d'), size = t.size, height = t.height, step = q.step;
        g.setTransform(t.dpr, 0, 0, t.dpr, 0, 0); g.clearRect(0, 0, size, height);
        const cell = size / t.units;
        for (let i = 0; i < t.units; i++) {
            if (set.cross === 'on') {
                g.strokeStyle = '#eadfca'; g.lineWidth = 2; g.setLineDash([8, 8]);
                g.beginPath(); g.moveTo(cell * (i + 0.5), 8); g.lineTo(cell * (i + 0.5), height - 8); g.moveTo(cell * i + 8, height / 2); g.lineTo(cell * (i + 1) - 8, height / 2); g.stroke(); g.setLineDash([]);
            }
        }
        if (t.units === 2) { g.strokeStyle = '#c8bda7'; g.lineWidth = 3; g.beginPath(); g.moveTo(cell, 0); g.lineTo(cell, height); g.stroke(); }
        g.save(); g.scale(t.k, t.ky); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 8;
        if (t.compare) { g.strokeStyle = '#ffc98a'; t.strokes.forEach(s => g.stroke(s.path)); }
        // ① は全部の線を見せる。②③ は、今の画の書きはじめだけ（ヒントの時は今の画の線も）
        if (step === 1) t.strokes.forEach((s, i) => { if (i !== t.n) { g.strokeStyle = '#e4ddcf'; g.stroke(s.path); } });
        const s = t.strokes[t.n];
        if (s && !q.done && !q.free) {
            if (step === 1 || t.reveal) { g.strokeStyle = '#ffd08f'; g.stroke(s.path); arrow(g, s); }
            if (step < 3 || t.reveal) startMark(g, s, t.n);
            if (t.demo >= 0) { const p = s.pts[Math.min(s.pts.length - 1, t.demo)]; g.fillStyle = '#2f6fd6'; g.beginPath(); g.arc(p[0], p[1], 4.5, 0, Math.PI * 2); g.fill(); }
        }
        g.restore();
        const x = $('ink').getContext('2d');
        x.setTransform(t.dpr, 0, 0, t.dpr, 0, 0); x.clearRect(0, 0, size, height);
        x.save(); x.scale(t.k, t.ky); inkLines(x, t.user, t.cur); x.restore();
    };
    const inkLines = (x, user, cur) => {
        x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = penW();
        const line = (pts, color) => { x.strokeStyle = color; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => x.lineTo(p[0], p[1])); if (pts.length === 1) x.lineTo(pts[0][0] + 0.1, pts[0][1]); x.stroke(); };
        user.forEach(u => line(u, '#2f6fd6'));
        if (cur) line(cur, '#5b93ea');
    };
    // 書いた字の小さな絵（記録用）
    const thumb = () => {
        try {
            if (!w.user.length) return '';
            const c = document.createElement('canvas'); c.width = 120; c.height = 120 / w.units;
            const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(120 / (B * w.units), 120 / (B * w.units)); inkLines(x, w.user, null);
            const u = c.toDataURL('image/webp', 0.7);
            return u.indexOf('data:image/webp') === 0 ? u : c.toDataURL('image/png');
        } catch (e) { return ''; }
    };
    const hint = () => {
        const t = w; if (!t || q.done || q.free || !t.strokes[t.n]) return;
        q.helped = true; t.reveal = true;
        cancelAnimationFrame(t.raf);
        const n = t.strokes[t.n].pts.length, t0 = performance.now(), dur = Math.min(2200, 500 + t.strokes[t.n].len * 14);
        const step = now => {
            if (w !== t || q.done) return;
            const r = (now - t0) / dur;
            t.demo = r >= 1 ? -1 : Math.floor(r * (n - 1));
            draw();
            if (r < 1) t.raf = requestAnimationFrame(step);
        };
        t.raf = requestAnimationFrame(step);
    };

    // ---------- 判定 ----------
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const resample = pts => {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = dist(a, b), n = Math.ceil(d / 1.5); for (let j = 1; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
        return out;
    };
    const near = (from, to, tol) => from.filter(p => to.some(o => dist(p, o) < tol)).length / from.length;
    const centre = pts => { let x = 0, y = 0; pts.forEach(p => { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; };
    // 段階と基準ごとの物差し：tol＝線からの離れ、shift＝字の位置のずれを見のがす幅、cover＝手本の線をどれだけ通ったか、on＝書いた線がどれだけ手本の近くか
    const RULE = {
        1: { easy: { tol: 13, shift: 0, cover: 0.7, on: 0.65 }, normal: { tol: 9, shift: 0, cover: 0.85, on: 0.8 } },
        2: { easy: { tol: 15, shift: 6, cover: 0.65, on: 0.6 }, normal: { tol: 11, shift: 4, cover: 0.8, on: 0.75 } },
        3: { easy: { tol: 18, shift: 20, cover: 0.6, on: 0.55 }, normal: { tol: 14, shift: 14, cover: 0.72, on: 0.68 } }
    };
    const judge = () => {
        const t = w, s = t.strokes[t.n], S = s.pts, r = RULE[t.reveal ? Math.min(q.step, 2) : q.step][set.level === 'normal' ? 'normal' : 'easy'];
        let U = resample(t.cur), drawn = 0;
        for (let i = 1; i < U.length; i++) drawn += dist(U[i - 1], U[i]);
        if (drawn < 4 && s.len > 14) return 'tap';
        if (r.shift) {
            // 位置が少しずれていても、形と向きが合っていれば良しとする
            const a = centre(U), b = centre(S); let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy);
            if (d > r.shift) { dx *= r.shift / d; dy *= r.shift / d; }
            U = U.map(p => [p[0] + dx, p[1] + dy]);
        }
        const startOK = dist(U[0], S[0]) < r.tol * 1.4, endOK = dist(U[U.length - 1], S[S.length - 1]) < r.tol * 1.6;
        const cover = near(S, U, r.tol), on = near(U, S, r.tol * 1.2);
        // 0・8のように始点と終点が近い数字も、逆向きなら書く向きを案内する。
        if (isNumber(q.kana) && s.len > 20) {
            const error = reverse => Array.from({ length: 17 }, (_, i) => {
                const u = U[Math.round((U.length - 1) * i / 16)];
                return dist(u, S[Math.round((S.length - 1) * (reverse ? 16 - i : i) / 16)]);
            }).reduce((a, b) => a + b, 0) / 17;
            if (error(true) + 6 < error(false)) return 'reverse';
        }
        if (startOK && endOK && cover >= r.cover && on >= r.on) return 'ok';
        // 終わりから書いた時（向きが逆）
        if (!startOK && dist(U[0], S[S.length - 1]) < r.tol * 1.4 && dist(U[U.length - 1], S[0]) < r.tol * 1.6 && s.len > 20) return 'reverse';
        if (!startOK) return 'start';
        if (on < r.on) return 'off';
        return 'end';
    };
    const MSG = {
        1: { start: 'まるい しるしから はじめよう', off: 'いろの ついた せんの うえを なぞろう', end: 'せんの さいごまで なぞってみよう', reverse: 'まるい しるしから はじめよう' },
        2: { start: 'まるい しるしから はじめよう', off: 'てほんを みて もういちど かいてみよう', end: 'さいごまで かいてみよう', reverse: 'まるい しるしから はじめよう' },
        3: { start: 'てほんの ばんごうを みて かいてみよう', off: 'てほんを みて もういちど かいてみよう', end: 'さいごまで かいてみよう', reverse: 'かく むきを てほんで みてみよう' }
    };
    const ink = $('ink');
    const point = e => { const r = ink.getBoundingClientRect(); return [(e.clientX - r.left) / w.k, (e.clientY - r.top) / w.ky]; };
    ink.addEventListener('pointerdown', e => {
        if (current !== 'play' || !w || !q || q.done) return;
        if (!q.free && !w.strokes[w.n]) return;
        e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch (err) { /* つかめなくても続ける */ }
        cancelAnimationFrame(w.raf); w.demo = -1;
        w.cur = [point(e)]; draw();
    });
    ink.addEventListener('pointermove', e => { if (!w || !w.cur) return; e.preventDefault(); w.cur.push(point(e)); draw(); });
    const up = () => {
        const t = w; if (!t || !t.cur || !q || q.done) return;
        if (q.free) { t.user.push(t.cur); t.cur = null; draw(); return; }
        const result = judge();
        if (result === 'ok') {
            t.user.push(t.cur); t.cur = null; t.n++; t.miss = 0; t.reveal = false;
            if (t.n >= t.strokes.length) { say(q.kana); solved(); }
            else { tone(880, 0, 0.12, 0.12); message(''); draw(); }
            return;
        }
        t.cur = null; draw();
        if (result === 'tap') return;
        t.miss++;
        message(MSG[q.step][result]);
        if (t.miss >= 2) hint();
    };
    ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', up);

    // ---------- ボタン ----------
    $('start-btn').onclick = () => { tap(); start(); };
    methods.forEach(b => {
        b.onclick = () => {
            const step = Number(b.dataset.step);
            once = once === step ? 0 : step;
            drawHome();
        };
    });
    document.querySelectorAll('#subject-choice button').forEach(b => { b.onclick = () => { set.subject = b.dataset.subject; save(); drawHome(); }; });
    $('home-btn').onclick = () => { stopVoice(); show('home'); };
    $('settings-btn').onclick = () => { drawSettings(); show('settings'); };
    $('record-btn').onclick = () => { selected = ''; drawRecord(); show('record'); };
    $('next-btn').onclick = next;
    $('again-btn').onclick = () => start();
    $('finish-home').onclick = () => show('home');
    $('pic').onclick = () => { if (q) say(q.kana, q.word); };
    $('model-box').onclick = () => { if (q) say(q.kana); };
    $('clear-btn').onclick = () => { if (q && !q.done && w) { tap(); message(''); setup(true); } };
    $('demo-btn').onclick = () => hint();
    $('compare-btn').onclick = () => { if (w && q && q.free) { w.compare = !w.compare; draw(); } };
    $('done-btn').onclick = () => { if (w && q && q.free && !q.done) {
        const filled = Array.from({ length: w.units }, (_, i) => w.user.some(pts => pts.some(p => p[0] >= B * i && p[0] < B * (i + 1))));
        if (filled.some(x => !x)) { message(w.units === 2 ? 'ふたつの ますに かいてみよう' : 'ますの なかに かいてみよう'); return; }
        w.compare = true; say(q.kana); solved();
    } };
    const voiceBtn = $('voice-btn');
    const drawVoice = () => { voiceBtn.setAttribute('aria-pressed', String(!!set.voice)); voiceBtn.textContent = set.voice ? '🔊 こえ' : '🔇 こえ'; };
    voiceBtn.onclick = () => { set.voice = !set.voice; save(); drawVoice(); if (!set.voice) stopVoice(); };
    drawVoice();
    document.addEventListener('keydown', e => { if (current === 'play' && q && q.done && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); } });
    // 見本だけが拡大・縮小される場合も、表示サイズに合わせて描き直す。
    const refreshSize = () => {
        if (current !== 'play' || !q || !w) return;
        const box = $('write-box');
        if (box.clientWidth !== w.size || box.clientHeight !== w.height) setup(false);
        else drawModel();
    };
    if (window.ResizeObserver) {
        const sizes = new ResizeObserver(refreshSize);
        sizes.observe($('model-box'));
        sizes.observe($('write-box'));
    } else window.addEventListener('resize', refreshSize);

    // ---------- 設定の画面 ----------
    const drawSettings = () => {
        const grid = $('kana-grid'); grid.textContent = '';
        $('kana-settings').hidden = set.subject === 'numbers';
        $('number-settings').hidden = set.subject !== 'numbers';
        ROWS.forEach(row => {
            row = row.filter(k => KANA.includes(k));
            const line = document.createElement('div'); line.className = 'kana-row';
            const head = document.createElement('button'); head.className = 'row-btn'; head.textContent = row[0] + '行';
            head.onclick = () => { const on = row.every(k => set.kana.includes(k)); set.kana = set.kana.filter(k => !row.includes(k)); if (!on) set.kana = set.kana.concat(row); fix(); };
            line.appendChild(head);
            row.forEach(k => {
                const b = document.createElement('button'); b.className = 'kana-btn' + (set.kana.includes(k) ? ' on' : ''); b.textContent = k;
                b.setAttribute('aria-pressed', String(set.kana.includes(k)));
                b.onclick = () => { set.kana = set.kana.includes(k) ? set.kana.filter(x => x !== k) : set.kana.concat(k); fix(); };
                line.appendChild(b);
            });
            grid.appendChild(line);
        });
        const numbers = $('number-grid'); numbers.textContent = '';
        NUMBERS.forEach(k => {
            const b = document.createElement('button'); b.className = 'number-btn';
            const label = document.createElement('span'); label.textContent = k; b.appendChild(label);
            b.setAttribute('aria-pressed', String(set.numbers.includes(k)));
            b.onclick = () => { set.numbers = set.numbers.includes(k) ? set.numbers.filter(x => x !== k) : set.numbers.concat(k); fix(); };
            numbers.appendChild(b);
        });
        document.querySelectorAll('.seg').forEach(seg => {
            const key = seg.dataset.key;
            [...seg.children].forEach(b => {
                b.classList.toggle('on', String(set[key]) === b.dataset.v);
                b.setAttribute('aria-pressed', String(String(set[key]) === b.dataset.v));
                b.onclick = () => { set[key] = b.dataset.v; save(); drawSettings(); };
            });
        });
    };
    const fix = () => { set.kana = KANA.filter(k => set.kana.includes(k)); set.numbers = NUMBERS.filter(k => set.numbers.includes(k)); save(); drawSettings(); };
    $('kana-all').onclick = () => { set.kana = KANA.slice(); fix(); };
    $('kana-none').onclick = () => { set.kana = []; fix(); };
    $('numbers-all').onclick = () => { set.numbers = NUMBERS.slice(); fix(); };
    $('numbers-none').onclick = () => { set.numbers = []; fix(); };
    $('numbers-small').onclick = () => { set.numbers = NUMBERS.filter(k => Number(k) <= 9); fix(); };
    $('numbers-large').onclick = () => { set.numbers = NUMBERS.filter(k => Number(k) >= 10); fix(); };

    // ---------- 記録の画面 ----------
    let selected = '';
    const STEP_NAME = { 1: '① なぞる', 2: '② すこし なぞる', 3: '③ みて かく' };
    const drawRecord = () => {
        const total = items().length, d = items().filter(k => done.includes(k)).length;
        $('rec-round').textContent = (set.subject === 'numbers' ? '数字' : 'ひらがな') + '：' + currentRound() + 'まわりめ： ' + d + ' / ' + total + '（のこり ' + (total - d) + '）';
        const grid = $('rec-grid'); grid.textContent = '';
        itemRows().forEach(row => {
            const line = document.createElement('div'); line.className = 'rec-row';
            row.filter(k => ALL.includes(k)).forEach(k => {
                const r = R(k), b = document.createElement('button');
                b.className = 'rec-cell' + (items().includes(k) ? '' : ' off') + (done.includes(k) && items().includes(k) ? ' done-now' : '') + (k === selected ? ' sel' : '');
                b.textContent = k;
                const badge = document.createElement('b'); badge.className = 'badge b' + r.s; badge.textContent = r.s; b.appendChild(badge);
                if (r.star) { const s = document.createElement('span'); s.className = 'star'; s.textContent = '⭐'; b.appendChild(s); }
                if (r.n) { const n = document.createElement('span'); n.className = 'n'; n.textContent = r.n + '回'; b.appendChild(n); }
                b.onclick = () => { selected = selected === k ? '' : k; drawRecord(); };
                line.appendChild(b);
            });
            grid.appendChild(line);
        });
        const box = $('rec-detail'); box.textContent = ''; box.hidden = !selected;
        if (selected) {
            const r = R(selected);
            let pic;
            if (r.img) { pic = document.createElement('img'); pic.src = r.img; pic.alt = 'さいごに かいた じ'; } else { pic = document.createElement('div'); pic.className = 'noimg'; pic.textContent = selected; }
            box.appendChild(pic);
            const info = document.createElement('div'); info.className = 'info';
            const p = document.createElement('div');
            p.textContent = '「' + selected + '」 かいた回数：' + (r.n || 0) + '回' + (r.d ? '　さいご：' + r.d + (r.ls ? '（' + STEP_NAME[r.ls] + '）' : '') : '') + (r.star ? '　⭐ 手助けなしで みて かけた' : '') + (items().includes(selected) ? '' : '　※ 今は 出す文字に 入っていません');
            info.appendChild(p);
            const lab = document.createElement('div'); lab.textContent = 'つぎに 出る時の 段階：'; info.appendChild(lab);
            const seg = document.createElement('div'); seg.className = 'seg';
            [1, 2, 3].forEach(n => {
                const b = document.createElement('button'); b.textContent = STEP_NAME[n]; b.className = r.s === n ? 'on' : '';
                b.onclick = () => { r.s = n; r.c = 0; save(); drawRecord(); };
                seg.appendChild(b);
            });
            info.appendChild(seg);
            if (done.includes(selected)) {
                const again = document.createElement('button'); again.className = 'mini'; again.style.marginTop = '8px'; again.textContent = 'この文字を もういちど 出す';
                again.onclick = () => { done = done.filter(k => k !== selected); save(); drawRecord(); };
                info.appendChild(again);
            }
            box.appendChild(info);
        }
    };
    // 消すボタンは、2回押して消す（1回目は確かめ）
    let armed = '', armTimer = 0;
    const twoStep = (btn, id, label, act) => {
        btn.onclick = () => {
            clearTimeout(armTimer);
            if (armed === id) { armed = ''; btn.textContent = label; btn.classList.remove('warn'); act(); return; }
            ['reset-round', 'reset-all'].forEach(x => { $(x).classList.remove('warn'); });
            $('reset-round').textContent = 'ひとまわりを はじめから'; $('reset-all').textContent = '記録を ぜんぶ 消す';
            armed = id; btn.textContent = 'もういちど 押すと 実行'; btn.classList.add('warn'); $('reset-note').textContent = '';
            armTimer = setTimeout(() => { armed = ''; btn.textContent = label; btn.classList.remove('warn'); }, 5000);
        };
    };
    twoStep($('reset-round'), 'reset-round', 'ひとまわりを はじめから', () => { const subjectItems = set.subject === 'numbers' ? NUMBERS : KANA; done = done.filter(k => !subjectItems.includes(k)); save(); drawRecord(); $('reset-note').textContent = '選んでいる教材のひとまわりを はじめに 戻しました。段階と 書いた字は そのままです。'; });
    twoStep($('reset-all'), 'reset-all', '記録を ぜんぶ 消す', () => { rec = {}; done = []; round = 1; numberRound = 1; selected = ''; save(); drawRecord(); $('reset-note').textContent = 'ひらがなと数字の記録を 消しました。設定は そのままです。'; });

    show('home');
    // アドレスの最後に #start を付けると、すぐに始まる（#settings は設定、#record は記録）
    const open = location.hash.slice(1);
    // #start1・#start2・#start3 は、その回だけ段階を決めて始める（設定は変えない）
    if (/^start[123]$/.test(open)) { once = Number(open.slice(5)); start(); }
    else if (open === 'start') start();
    else if (open === 'settings') { drawSettings(); show('settings'); }
    else if (open === 'record') { drawRecord(); show('record'); }
})();
