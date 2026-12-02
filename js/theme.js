// TP.Theme — E şablonunun vurgu rengini oyuncunun takım rengine göre ayarlar.
// setAccent('#c8102e') → :root üzerinde --e-acc, --e-acc-ink, --e-acc-soft, --e-acc-line, --e-acc-dark güncellenir.
// Çok açık/koyu renkler okunur kalacak şekilde düzeltilir. Aynı renk tekrar verilirse hiçbir şey yapmaz.
(function () {
  const TP = (window.TP = window.TP || {});
  const DEF = '#EF7F1A';
  let cur = '';
  const hex = (h) => { const n = parseInt(String(h || '').replace('#', '').padEnd(6, '0').slice(0, 6), 16); return isNaN(n) ? null : [n >> 16, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const W = [255, 255, 255], K = [0, 0, 0], BG = [237, 240, 244];
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function setAccent(h) {
    let c = hex(h) || hex(DEF);
    // beyaza çok yakın renkler (beyaz forma) zeminde kaybolur → koyulaştır; neredeyse siyah → biraz aç
    if (lum(c) > 0.8) c = mix(c, [19, 40, 77], 0.55);
    else if (lum(c) < 0.015) c = mix(c, W, 0.18);
    const key = toHex(c); if (key === cur) return; cur = key;
    const ink = contrast(c, W) >= contrast(c, [26, 20, 5]) ? '#FFFFFF' : '#1A1405';
    let dark = c; for (let i = 0; i < 12 && contrast(dark, W) < 4.5; i++) dark = mix(dark, K, 0.15); // açık zeminde metin olarak okunur ton
    const st = document.documentElement.style;
    st.setProperty('--e-acc', key);
    st.setProperty('--e-acc-ink', ink);
    st.setProperty('--e-acc-soft', toHex(mix(c, W, 0.88)));
    st.setProperty('--e-acc-line', toHex(mix(c, W, 0.7)));
    st.setProperty('--e-acc-dark', toHex(dark));
    st.setProperty('--e-acc-rgb', c.map(Math.round).join(','));
  }
  TP.Theme = { setAccent, reset: () => setAccent(DEF), get accent() { return cur; }, contrast: (a, b) => contrast(hex(a), hex(b)) };
  void BG;
})();
