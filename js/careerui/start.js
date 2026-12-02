// TOPARLAK — KARİYER MODU · Kariyere başlangıç: kayıt slotları, oluşturma sihirbazı, denemeler, imza.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { ACT, APP, C, confirmBox, enterCareer, esc, fact, go, hero, meChar, offerCard, ovrBox, playSpec, render,
    sfx, toast, topbar, ui } = K;

  // ================================================================ SLOTLAR
  function vSlots() {
    const sl = C().slots();
    return topbar('Kariyer Kayıtları', '3 kayıt yuvası') + `<main class="ka-main"><div class="ka-slots">${sl.map(s => {
      if (!s.exists) return `<div class="ka-slot empty"><div class="ka-slot-n">YUVA ${s.n}</div><div class="ka-slot-plus">+</div><button class="btn primary" data-a="newCareer" data-n="${s.n}">Yeni Kariyer</button></div>`;
      const m = s.sum;
      return `<div class="ka-slot">
        <div class="ka-slot-n">YUVA ${s.n}${m.retired ? ' · <em>EMEKLİ</em>' : ''}</div>
        ${s.char ? hero(s.char, 'ka-slot-av') : ''}
        <div class="ka-slot-name">${esc(m.name)}</div>
        <div class="ka-slot-meta">${ovrBox(m.ovr)}<span>${esc(m.pos)} · ${m.age} yaş</span></div>
        <div class="ka-slot-club">${esc(m.club)}</div>
        <div class="ka-muted">${m.year}-${String(m.year + 1).slice(2)} · ${m.season}. sezon</div>
        <div class="ka-row"><button class="btn primary" data-a="loadSlot" data-n="${s.n}">${m.retired ? 'Özeti Gör' : 'Devam Et'}</button><button class="btn ghost small" data-a="delSlot" data-n="${s.n}">Sil</button></div>
      </div>`;
    }).join('')}</div>
    <p class="ka-muted center">Kariyerin her hafta otomatik kaydedilir. Esc ile ana menüye dönebilirsin.</p></main>`;
  }

  // ================================================================ SİHİRBAZ
  function vWizard() {
    const w = ui.wiz; const P = C().POS;
    const preview = (pos) => { const b = P[pos].base; return C().ATTRS.map(k => `<span><small>${C().ATTR_SHORT[k]}</small><b>${b[k]}</b></span>`).join(''); };
    return topbar('Yeni Kariyer', 'Oyuncunu yarat') + `<main class="ka-main"><div class="ka-wiz">
      <div class="ka-wiz-look">
        ${hero(Object.assign({}, w.char, { name: w.name }), 'ka-wiz-av')}
        <div class="ka-row center"><button class="btn small" data-a="wizEdit">🎨 Görünümü Düzenle</button><button class="btn ghost small" data-a="wizMain">Menü karakterini kullan</button></div>
      </div>
      <div class="ka-wiz-form">
        <label class="ka-lbl">OYUNCU ADI</label>
        <input id="crName" class="ka-input" maxlength="14" value="${esc(w.name)}" placeholder="Adın" data-autofocus>
        <label class="ka-lbl">MEVKİ</label>
        <div class="ka-pos">${['FW', 'MF', 'DF'].map(p => `<button class="ka-posbtn ${w.pos === p ? 'on' : ''}" data-a="wizPos" data-p="${p}">
          <b>${p}</b><span>${P[p].name}</span><div class="ka-posattr">${preview(p)}</div></button>`).join('')}</div>
        <p class="ka-muted">16 yaşında, ~47 genel güçle başlarsın. Antrenman, maç notları ve gelişim puanlarıyla potansiyeline doğru büyürsün.
          İlk yetenek kartın karakterinin yeteneği olur: <b>${esc((TP.ABILITIES && TP.ABILITIES[w.char.ability] || {}).name || '—')}</b>.</p>
        <div class="ka-row end"><button class="btn primary big-go" data-a="wizStart">Seçmelere Git →</button></div>
      </div>
    </div></main>`;
  }

  // ================================================================ SEÇMELER
  const TRIAL_TXT = {
    drill: { name: 'Şut Testi (45 sn)', desc: 'Karşında sadece kaleci var. 45 saniyede ne kadar gol atarsan puanın o kadar yüksek olur: her gol 9 puan (en fazla 50).' },
    match: { name: '3v3 Seçme Maçı', desc: 'Diğer adaylarla karışık takımlarda kısa bir 3v3 maç. Gözlemciler oyununu izler; maç notun puana çevrilir (en fazla 50).' },
  };
  function vTrials() {
    const list = C().trialList();
    const allDone = list.every(t => t.done);
    const total = list.reduce((a, t) => a + (t.done ? t.score : 0), 0);
    return topbar('Seçmeler', 'Bölgesel amatör kulüpler seni izliyor') + `<main class="ka-main"><div class="ka-trials">
      <div class="ka-trial-intro">${hero(meChar(), 'ka-trial-av')}<div><h2>SEÇME GÜNÜ</h2><p>Gözlemciler iki testte seni puanlayacak (toplam 100 puan). Ne kadar iyi olursan o kadar iyi kulüpler teklif yapar; 78+ puan 3. Lig kapısını bile açabilir.</p>
        <div class="ka-facts">${fact('Toplam', total + '/100')}${fact('Tamamlanan', list.filter(t => t.done).length + '/' + list.length)}</div></div></div>
      <div class="ka-trial-list">${list.map((t, i) => { const tx = TRIAL_TXT[t.id] || { name: t.name, desc: t.desc }; return `<div class="ka-trial ${t.done ? 'done' : ''}">
        <div class="ka-trial-ic">${t.icon}</div>
        <div class="ka-trial-txt"><b>${i + 1}. ${esc(tx.name)}</b><small>${esc(tx.desc)}</small></div>
        ${t.done ? `<div class="ka-trial-score"><b>${t.score}</b><small>/50 · ${esc(t.text)}</small></div>`
        : `<div class="ka-col"><button class="btn primary" data-a="trialPlay" data-i="${i}">▶ Oyna</button><button class="btn ghost small" data-a="trialSim" data-i="${i}">Simüle Et</button></div>`}
      </div>`; }).join('')}</div>
      <p class="ka-muted"><b>Oyna</b>: testi kendin oynarsın, puanı performansın belirler. <b>Simüle Et</b>: sonucu bilgisayar senin özelliklerine göre hesaplar (maçta en fazla 34 puan) — hızlıdır ama genelde daha düşük puan getirir.</p>
      ${allDone ? `<div class="ka-row end"><button class="btn primary big-go" data-a="trialFinish" data-autofocus>Sonuçları Gör →</button></div>` : ''}
    </div></main>`;
  }
  function vSigning() {
    const S = C().state();
    const offs = C().offers();
    return topbar('Teklifler', `Seçme puanın: ${S.trials.score}/100`) + `<main class="ka-main"><div class="ka-sign">
      <h2>${offs.length > 1 ? 'KULÜPLER SENİ İSTİYOR' : 'BİR KAPI AÇILDI'}</h2>
      <p class="ka-muted">Birini seç ve ilk sözleşmeni imzala. Amatör ligde maaş sembolik; asıl ödül forma ve süre.</p>
      <div class="ka-offer-cards">${offs.map(o => offerCard(o, true)).join('')}</div>
    </div></main>`;
  }
  function readWizName() { const el = document.getElementById('crName'); if (el && ui.wiz) ui.wiz.name = el.value.slice(0, 14); }

  Object.assign(ACT, {
    // slotlar
    newCareer: (b) => {
      sfx();
      const A = APP(); const base = A && A.mainChar ? A.mainChar() : (TP.randomChar ? TP.randomChar() : {});
      ui.wiz = { slot: +b.dataset.n, name: base.name || 'Oyuncu', pos: 'FW', char: base };
      go('wizard');
    },
    loadSlot: (b) => { sfx(true); if (!C().load(+b.dataset.n)) { toast('Kayıt okunamadı.'); return; } enterCareer(); },
    delSlot: (b) => confirmBox('Kariyeri sil?', 'Bu yuvadaki kariyer kalıcı olarak silinecek.', 'delSlotYes', 'Sil', `data-n="${b.dataset.n}"`),
    delSlotYes: (b) => { C().remove(+b.dataset.n); sfx(); go('slots'); },
    toSlots: () => { C().save(); C().close(); go('slots'); },
    // sihirbaz
    wizPos: (b) => { readWizName(); ui.wiz.pos = b.dataset.p; sfx(); render(); },
    wizMain: () => { readWizName(); const A = APP(); if (A && A.mainChar) { ui.wiz.char = A.mainChar(); sfx(); render(); } },
    wizEdit: () => {
      readWizName();
      const A = APP(); if (!A || !A.editChar) { toast('Karakter editörü açılamadı.'); return; }
      A.editChar(Object.assign({}, ui.wiz.char, { name: ui.wiz.name }), (ch) => { if (ch) { ui.wiz.char = ch; ui.wiz.name = ch.name || ui.wiz.name; } ui.view = 'wizard'; render(); });
    },
    wizStart: () => {
      readWizName();
      const w = ui.wiz; if (!w.name.trim()) { toast('Bir isim yaz.'); return; }
      C().newCareer({ slot: w.slot, name: w.name.trim(), pos: w.pos, char: w.char });
      sfx(true); go('trials');
    },
    // seçmeler
    trialPlay: (b) => { const i = +b.dataset.i; playSpec(C().trialSpec(i), (res) => { const o = C().submitTrial(i, res && !res.abandoned ? res : null); go('trials'); toast(`Seçme puanı: ${o.score}/50 · ${o.text}`, 3000); }); },
    trialSim: (b) => { const o = C().submitTrial(+b.dataset.i, null); sfx(); render(); toast(`Seçme puanı: ${o.score}/50 · ${o.text}`, 3000); },
    trialFinish: () => { C().finishTrials(); sfx(true); go('signing'); },
  });

  Object.assign(K, { vSlots, vWizard, TRIAL_TXT, vTrials, vSigning, readWizName });
})();
