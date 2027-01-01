/* Konu sayfalarındaki hesap araçları (lpg, usedcar) */
{
  const c = JSON.parse(document.getElementById('k').textContent), a = document.getElementById('ka'), b = document.getElementById('kb'), o = document.getElementById('ko');
  const num = i => i.value.trim() === '' ? NaN : Number(i.value.trim().replace(',', '.').replace('−', '-').replace('%', ''));
  const rules = {
    lpg(p, g) {
      if (Number.isNaN(p) || Number.isNaN(g)) return 'wait';
      if (Math.abs(p) > 60 || Math.abs(g) > 60) return 'range';
      const d = g - p, petrolBad = Math.abs(p) > 10, gasBad = Math.abs(g) > 10;
      if (petrolBad) return Math.abs(d) < 5 ? 'petrol' : 'both';
      if (!gasBad) return Math.abs(d) < 5 ? 'fine' : 'small';
      return g > 0 ? 'lean' : 'rich';
    },
    usedcar(km, n) {
      const noKm = Number.isNaN(km), noN = Number.isNaN(n);
      if (noKm && noN) return 'wait';
      if (km < 0 || n < 0 || n > 11 || (!noN && !Number.isInteger(n))) return 'range';
      if (km < 200) return 'fresh';
      if (n >= 2) return 'some';
      if (n === 1) return 'one';
      return noN ? 'partial' : 'ok';
    }
  };
  const run = () => { o.textContent = c.t[rules[c.id](num(a), num(b))]; };
  a.addEventListener('input', run); b.addEventListener('input', run); run();
}
