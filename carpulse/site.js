{
const T = JSON.parse(document.getElementById('t').textContent);
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/* Kod arama: veriler sayfadaki satırlardan okunur */
const form = $('find');
if (form) {
  const rows = new Map([...document.querySelectorAll('.row')].map(r => [r.dataset.c, r]));
  const show = raw => {
    const out = $('out'); out.replaceChildren();
    // Harf O ile sıfır sık karışır: ilk harften sonraki O'lar 0 sayılır
    const s = raw.toUpperCase().replace(/İ/g, 'I').replace(/[^A-Z0-9]/g, '');
    const code = s.slice(0, 1) + s.slice(1).replace(/O/g, '0');
    if (!code) return;
    if (!/^[PCBU][0-3][0-9A-F]{3}$/.test(code)) { out.append(el('p', '', T.bad)); return; }
    const r = rows.get(code);
    out.append(el('div', 'code', code));
    if (r) {
      const [, name, act] = r.children;
      out.append(el('h3', '', name.textContent), el('p', 'v ' + r.dataset.v, T.v[r.dataset.v]), el('p', '', act.textContent));
      if (r.dataset.g) { const a = el('a', '', T.guide.replace('%s', code)); a.href = r.dataset.g; out.append(a); }
    } else {
      const maker = code[1] === '1' || (code[1] === '3' && code[0] === 'P' && code[2] < '4') || (code[1] === '2' && code[0] !== 'P');
      out.append(el('h3', '', T.sys[code[0]]), el('p', '', maker ? T.maker : T.unknown));
    }
  };
  form.addEventListener('submit', e => { e.preventDefault(); show($('q').value); $('out').scrollIntoView({ block: 'nearest' }); });
  $('q').addEventListener('input', e => { if (e.target.value.trim().length >= 5) show(e.target.value); else $('out').replaceChildren(); });
  const h = decodeURIComponent(location.hash.slice(1));
  if (/^[pcbu][0-3][0-9a-f]{3}$/i.test(h)) { $('q').value = h.toUpperCase(); show(h); }
}

/* Yakıt ayarı yorumlayıcı (P0171 / P0172) */
const a = $('idle'), b = $('high');
if (a) {
  const num = i => i.value.trim() === '' ? NaN : Number(i.value.replace(',', '.').replace('−', '-'));
  const run = () => {
    const x = num(a), y = num(b), k =
      Number.isNaN(x) || Number.isNaN(y) ? 'wait' : Math.abs(x) > 60 || Math.abs(y) > 60 ? 'range' :
      (x >= 10 && y <= -10) || (x <= -10 && y >= 10) ? 'mixed' :
      x >= 10 && y >= 10 ? 'leanAll' : x >= 10 ? 'leanIdle' : y >= 10 ? 'leanLoad' :
      x <= -10 && y <= -10 ? 'richAll' : x <= -10 ? 'richIdle' : y <= -10 ? 'richLoad' : 'fine';
    $('res').textContent = T.trim[k];
  };
  a.addEventListener('input', run); b.addEventListener('input', run); run();
}
}
