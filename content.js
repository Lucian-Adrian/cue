(async () => {
  const run = (window.__cueRun = (window.__cueRun || 0) + 1);
  if (window.__cueCleanup) { window.__cueCleanup(); window.__cueCleanup = null; }
  document.querySelectorAll('.cue-dot,.cue-pill,.cue-whisper').forEach(n => n.remove());

  if (!document.getElementById('cue-css')) {
    const s = document.createElement('style');
    s.id = 'cue-css';
    s.textContent = `
.cue-dot{position:fixed;width:6px;height:6px;border-radius:50%;background:#34c38f;box-shadow:0 0 0 3px #34c38f28;
  z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .25s}
.cue-pill{position:fixed;right:14px;bottom:14px;z-index:2147483647;font:500 11.5px/1.4 system-ui,sans-serif;color:#e8ecf2;
  background:#14171ee6;backdrop-filter:blur(6px);padding:6px 11px;border-radius:999px;max-width:380px;opacity:0;
  transition:opacity .25s;pointer-events:none;box-shadow:0 2px 12px #0004;border:1px solid #ffffff14}
.cue-whisper{margin:6px 0 0;font:400 12px/1.35 system-ui,sans-serif;color:#888;opacity:.18;transition:opacity .2s;
  user-select:none;cursor:default}
.cue-whisper:hover{opacity:.82}
.cue-show{opacity:.9}
.cue-hidden{opacity:0!important;pointer-events:none!important}`;
    document.head.append(s);
  }

  if (!window.__cueKeyBound) {
    window.__cueKeyBound = true;
    window.addEventListener('keydown', e => {
      if (e.target?.closest?.('input,textarea,[contenteditable]')) return;
      if (e.key === '"') {
        document.querySelectorAll('.cue-dot,.cue-whisper').forEach(n => n.classList.toggle('cue-hidden'));
      } else if (e.key === 'Escape') {
        if (window.__cueCleanup) { window.__cueCleanup(); window.__cueCleanup = null; }
        document.querySelectorAll('.cue-dot,.cue-pill,.cue-whisper').forEach(n => n.remove());
      }
    });
  }

  const pill = Object.assign(document.createElement('div'), { className: 'cue-pill', textContent: 'thinking…' });
  document.body.append(pill);
  requestAnimationFrame(() => pill.classList.add('cue-show'));
  const say = (t, ms = 3200) => {
    pill.textContent = t;
    if (ms > 0) setTimeout(() => { pill.classList.remove('cue-show'); setTimeout(() => pill.remove(), 300); }, ms);
  };

  // Yield one frame so "thinking…" paints before DOM extraction on large pages
  await new Promise(r => requestAnimationFrame(r));
  if (run !== window.__cueRun) return;

  try {
    const visible = el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };

    // Clean text extraction that prevents KaTeX/MathJax double-reading
    function cleanText(el) {
      if (!el.querySelector?.('.katex, mjx-container')) return (el.innerText || el.textContent || '').trim();
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.katex').forEach(k => {
        const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
        if (tex) k.replaceWith(document.createTextNode(` ${tex} `));
      });
      clone.querySelectorAll('mjx-container').forEach(m => {
        const mml = m.querySelector('mjx-assistive-mml')?.textContent?.trim();
        if (mml) m.replaceWith(document.createTextNode(` ${mml} `));
      });
      return (clone.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    }

    const selObj = getSelection();
    const picked = selObj?.toString().trim() || '';
    const moodleQues = [...document.querySelectorAll('.que')].filter(visible);

    // Narrow candidate scope: selection container > Moodle .que blocks > document
    let roots;
    if (picked && selObj.rangeCount) {
      const anc = selObj.getRangeAt(0).commonAncestorContainer;
      roots = [anc.nodeType === 1 ? anc : anc.parentElement || document];
    } else if (moodleQues.length) {
      roots = moodleQues;
    } else {
      roots = [document];
    }

    const candSel = 'label,[role=radio],[role=checkbox],[role=option],[role=button],li,button,td,.answer .r0,.answer .r1,.option,.choice';
    const rawItems = [];
    for (let qi = 0; qi < roots.length; qi++) {
      const qTag = moodleQues.length > 1 ? `|Q${qi + 1}` : '';
      for (const el of roots[qi].querySelectorAll(candSel)) {
        if (rawItems.length >= 350) break;
        if (!visible(el)) continue;
        const t = cleanText(el);
        if (t.length > 0 && t.length <= 1000) rawItems.push({ el, t, qTag });
      }
    }
    const items = rawItems
      .filter((item, _, arr) => !arr.some(o => o !== item && item.el.contains(o.el)))
      .slice(0, 180);

    // Collect non-empty <select> dropdowns with surrounding row/label context
    const selectEntries = [];
    for (const root of roots) {
      for (const s of root.querySelectorAll('select')) {
        if (!visible(s)) continue;
        const opts = [...s.options].filter(o => o.value !== '' && o.textContent.trim()).map((o, j) => `${j + 1}. ${o.textContent.trim()}`);
        if (!opts.length) continue;
        const row = s.closest('tr, p, .subquestion, .qtext');
        const ctx = row ? cleanText(row).replace(/\s+/g, ' ').slice(0, 80) : '';
        selectEntries.push({ el: s, line: `Dropdown ${selectEntries.length + 1}${ctx ? ` (${ctx})` : ''}: ${opts.join(' | ')}` });
      }
    }

    let page;
    if (picked) {
      page = picked;
    } else if (moodleQues.length) {
      page = moodleQues.map((q, i) => {
        const qt = q.querySelector('.qtext') ? cleanText(q.querySelector('.qtext')) : '';
        const ab = q.querySelector('.ablock') ? cleanText(q.querySelector('.ablock')) : '';
        return `Q${i + 1}: ${qt}${ab ? '\n' + ab : ''}`;
      }).join('\n\n');
    } else {
      page = cleanText(document.body);
    }
    page = page.replace(/\n{3,}/g, '\n\n').slice(0, 15000);

    // Only capture images inside Moodle question blocks or user's selection
    const image = await captureQuestionImage(moodleQues, picked ? roots[0] : null);
    if (run !== window.__cueRun) return;

    const list = items.map((it, i) => `[${i}${it.qTag}] ${it.t.replace(/[ \t]+/g, ' ')}`).join('\n');
    const dropdownBlock = selectEntries.map(e => e.line).join('\n');
    const prompt = `You are a concise study assistant reading a web page${image ? ' with an attached image' : ''}.
Identify the question(s) and the likely correct answer(s). Reply in the same language as the question.
Candidate clickable elements are numbered below.
Reply ONLY with valid JSON:
{"ids":[numbers of correct candidates],"dropdowns":["exact option text for each dropdown in order"],"answers":[{"q":1,"answer":"short answer"}],"answer":"concise summary","why":"one short sentence"}.
Use "ids":[] if answers are dropdowns or open-ended. Use "dropdowns":[] if there are no dropdowns.

PAGE ${picked ? '(selection)' : ''}:
${page}
${dropdownBlock ? '\nDROPDOWNS:\n' + dropdownBlock : ''}
CANDIDATES:
${list || '(none)'}`;

    const cacheKey = prompt + '|' + (image ? image.length : 0);
    let r;
    if (window.__cueLast?.k === cacheKey) {
      r = window.__cueLast.r;
    } else {
      r = await chrome.runtime.sendMessage({ type: 'ask', prompt, image, meta: { q: page.slice(0, 200) } });
      if (run !== window.__cueRun) return;
      if (r?.ok) window.__cueLast = { k: cacheKey, r };
    }
    if (!r?.ok) return say('cue: ' + (r?.error || 'no reply'), 6000);

    const cueStyle = r.cueStyle || 'both';
    const startHidden = cueStyle === 'peek';
    const hits = (r.ids || []).map(i => items[i]?.el).filter(Boolean);
    const anchoredDots = [];

    function addDot(el, side) {
      const dot = Object.assign(document.createElement('div'), { className: 'cue-dot' + (startHidden ? ' cue-hidden' : '') });
      dot._el = el;
      dot._side = side;
      document.body.append(dot);
      anchoredDots.push(dot);
    }

    if (cueStyle !== 'whisper') {
      hits.forEach(el => addDot(el, 'left'));
      (r.dropdowns || []).forEach((val, idx) => {
        if (val && selectEntries[idx]) addDot(selectEntries[idx].el, 'right');
      });
    }

    function positionDots() {
      for (const dot of anchoredDots) {
        const b = dot._el.getBoundingClientRect();
        const inView = b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
        if (!inView) {
          dot.classList.remove('cue-show');
          continue;
        }
        const left = dot._side === 'right' ? Math.min(innerWidth - 10, b.right + 6) : Math.max(2, b.left - 11);
        const top = b.top + Math.min(b.height, 24) / 2 - 3;
        dot.style.left = `${left}px`;
        dot.style.top = `${top}px`;
        dot.classList.add('cue-show');
      }
    }

    if (anchoredDots.length) {
      positionDots();
      let raf = 0;
      const onMove = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; positionDots(); }); };
      window.addEventListener('scroll', onMove, { capture: true, passive: true });
      window.addEventListener('resize', onMove, { passive: true });
      const ro = new ResizeObserver(onMove);
      ro.observe(document.body);
      window.__cueCleanup = () => {
        window.removeEventListener('scroll', onMove, { capture: true });
        window.removeEventListener('resize', onMove);
        ro.disconnect();
      };
    }

    // Per-question whisper placement for Moodle, or single fallback whisper
    const wantWhisper = cueStyle === 'whisper' || cueStyle === 'peek' ||
      (cueStyle === 'both' && (moodleQues.length > 0 || !hits.length || (r.dropdowns?.length > 0)));
    if (wantWhisper) {
      const perQ = Array.isArray(r.answers) && r.answers.length && moodleQues.length > 1;
      if (perQ) {
        for (const entry of r.answers) {
          const qEl = moodleQues[(entry.q || 1) - 1];
          const anchor = qEl?.querySelector('.ablock, .qtext');
          if (anchor && entry.answer) {
            const w = Object.assign(document.createElement('p'), {
              className: 'cue-whisper' + (startHidden ? ' cue-hidden' : ''),
              textContent: String(entry.answer)
            });
            anchor.append(w);
          }
        }
      } else {
        const text = (r.dropdowns?.length ? r.dropdowns.join(', ') : '') || r.answer || '';
        const anchor = moodleQues[0]?.querySelector('.ablock, .qtext') || selectEntries[0]?.el.parentElement;
        if (anchor && text) {
          const w = Object.assign(document.createElement('p'), {
            className: 'cue-whisper' + (startHidden ? ' cue-hidden' : ''),
            textContent: r.why ? `${text} · ${r.why}` : text
          });
          anchor.append(w);
        }
      }
    }

    if (startHidden) {
      say('ready — press " to reveal', 3500);
    } else if (hits.length || r.dropdowns?.length) {
      say(r.why || r.answer || '✓', 2800);
    } else {
      say(`→ ${r.answer || 'no answer found'}`, 7000);
    }
  } catch (e) {
    say('cue: ' + (e?.message || e), 6000);
  }

  async function captureQuestionImage(moodleQues, selectionRoot) {
    const imgRoots = selectionRoot
      ? [selectionRoot]
      : moodleQues.map(q => q.querySelector('.qtext, .ablock') || q);
    if (!imgRoots.length) return null;

    let img = null;
    for (const root of imgRoots) {
      img = [...root.querySelectorAll('img, canvas, svg')].find(el => {
        const b = el.getBoundingClientRect();
        return b.width >= 48 && b.height >= 48 && getComputedStyle(el).visibility !== 'hidden';
      });
      if (img) break;
    }
    if (!img) return null;

    if (img.tagName === 'IMG' || img.tagName === 'CANVAS') {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w > 0 && h > 0) {
          const scale = Math.min(1, 1280 / Math.max(w, h));
          const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) });
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL('image/jpeg', 0.85);
        }
      } catch { /* CORS-tainted; fall through to tab crop */ }
    }

    try {
      const b = img.getBoundingClientRect();
      if (b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) return null;
      pill.style.visibility = 'hidden';
      const cap = await chrome.runtime.sendMessage({ type: 'capture' });
      pill.style.visibility = '';
      if (!cap?.ok || !cap.dataUrl) return null;
      const dpr = devicePixelRatio || 1;
      const bmp = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = cap.dataUrl;
      });
      const left = Math.max(0, b.left), top = Math.max(0, b.top);
      const right = Math.min(innerWidth, b.right), bottom = Math.min(innerHeight, b.bottom);
      const sx = Math.round(left * dpr), sy = Math.round(top * dpr);
      const sw = Math.min(bmp.width - sx, Math.round((right - left) * dpr));
      const sh = Math.min(bmp.height - sy, Math.round((bottom - top) * dpr));
      if (sw < 20 || sh < 20) return null;
      const scale = Math.min(1, 1280 / Math.max(sw, sh));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(sw * scale), height: Math.round(sh * scale) });
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    } catch {
      pill.style.visibility = '';
      return null;
    }
  }
})();
