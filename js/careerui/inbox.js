// TOPARLAK — KARİYER MODU · Bu Hafta › Gelen Kutusu sekmesi ve mesaj eylemleri.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { $root, ACT, C, FROMSRC, KIND_TAG, artImg, empty, esc, go, newsKind, render, sfx, toast, ui } = K;

  // ---------------- Gelen Kutusu
  const needsReply = m => m.choices && m.done == null;
  function tInbox() {
    const Cr = C(), archived = ui.inboxArchive, list = Cr.inboxMessages(archived);
    const m = list.find(x => x.id === ui.inboxSel) || list[0];
    ui.inboxSel = m?.id ?? null;
    return `<div class="ka-inbox">
      <div class="ka-inlist">
        <div class="ka-in-tools">
          <span class="ka-lbl">${list.length} MESAJ</span>
          <button class="ka-link" data-a="toggleInboxArchive">${archived ? 'Gelen kutusuna dön' : 'Arşiv'}</button>
          ${archived ? '' : `<details class="ka-in-menu"><summary>İşlemler</summary><div><button class="ka-link" data-a="readAll" ${list.some(x => !x.read && !needsReply(x)) ? '' : 'disabled'}>Tümünü okundu say</button>
            <button class="ka-link" data-a="archiveRead" ${list.some(x => x.read && !needsReply(x)) ? '' : 'disabled'}>Okunanları arşivle</button></div></details>`}
        </div>
        <div class="ka-in-rows">
          ${list.map(x => `<button class="ka-inrow ${x === m ? 'sel' : ''} ${x.read && !needsReply(x) ? '' : 'unread'}" data-a="selMsg" data-id="${x.id}">
            ${artImg(x, 'th', 'ka-inthumb')}<span class="tx"><em>${esc(KIND_TAG[newsKind(x)] || 'HABER')}</em><b>${esc(x.title)}</b><small>${esc(fromName(x.type))} · ${x.season}. sezon</small></span>${needsReply(x) ? '<i class="ka-dot y" role="img" aria-label="Cevap bekliyor">!</i>' : ''}</button>`).join('')}
        </div>
      </div>
      ${m ? `<div class="ka-inmsg">${msgHtml(m)}</div>` : empty(archived ? 'Arşiv boş.' : 'Gelen kutun boş.')}
    </div>`;
  }
  const FROMN = { news: '📰 Haber', manager: '🧑‍💼 Teknik Direktör', agent: '🤝 Menajerlik Ajansı', press: '🎤 Basın', event: '📱 Kişisel', club: '🏟️ Kulüp', national: '🇹🇷 Milli Takım', offer: '✍️ Transfer', award: '🏆 Ödül', medical: '🩺 Sağlık Ekibi' };
  const fromName = (t) => FROMN[t] || '✉️ Mesaj';
  // gazete düzeni: künye, tarih, büyük görsel, manşet, spot, gövde
  function msgHtml(m) {
    const Cr = C();
    const ch = m.choices ? `<div class="ka-paper-response"><div class="ka-lbl">CEVABIN</div><div class="ka-choices">${m.choices.map((c, i) => `<button class="ka-choice ${m.done === i ? 'on' : ''}" data-a="answer" data-id="${m.id}" data-i="${i}" ${m.done != null ? 'disabled' : ''}>${esc(c.t)}</button>`).join('')}</div>${m.reply ? `<div class="ka-alert g">${esc(m.reply)}</div>` : ''}</div>` : '';
    const y = Cr.START_YEAR + (m.season || 1) - 1;
    const lines = String(m.body || '').split('\n').map(x => x.trim()).filter(Boolean);
    const deck = lines.length > 1 ? lines[0] : '';
    const rest = lines.length > 1 ? lines.slice(1) : lines;
    const src = FROMSRC[m.type] || 'Kariyer Postası';
    const date = Cr.weekLabel(m.wk).replace(/\d{4}/, '').replace(/\s+·/, ' ·').trim();
    return `<article class="ka-paper">
      <div class="ka-paper-content">
        <header class="ka-paper-mast"><b>${m.type === 'news' ? 'TOPARLAK SPOR GAZETESİ' : esc(src.toLocaleUpperCase('tr'))}</b><small>${esc(date)} · ${y}-${String(y + 1).slice(2)} sezonu · Kariyerinin ${m.season}. sezonu</small></header>
        <figure class="ka-paper-fig">${artImg(m, 'hd')}</figure>
        <div class="ka-paper-kick">${m.icon || '📰'} ${esc(KIND_TAG[newsKind(m)] || 'HABER')}</div>
        <h2 class="ka-paper-h">${esc(m.title)}</h2>
        ${deck ? `<p class="ka-paper-deck">${esc(deck)}</p>` : ''}
        <div class="ka-paper-by">${esc(src)}${m.type === 'news' ? ' · Spor Servisi' : ''}</div>
        <div class="ka-paper-b ${rest.join(' ').length > 260 ? 'cols' : ''}">${rest.map(l => `<p>${esc(l)}</p>`).join('')}</div>
      </div>
      ${ch}
      ${m.type === 'offer' ? '<div class="ka-row"><button class="btn small" data-a="tab" data-t="transfer">Tekliflere Git →</button></div>' : ''}
    </article>`;
  }


  Object.assign(ACT, {
    // diğer
    selMsg: (b) => {
      ui.inboxSel = +b.dataset.id;
      C().markRead(ui.inboxSel);
      sfx();
      render();
      $root().querySelector('.ka-inrow.sel')?.focus();
    },
    openMsg: (b) => {
      const message = C().inbox().find(m => m.id === +b.dataset.id);
      if (!message) return;
      if (!message.read) C().markRead(message.id);
      sfx();
      go('hub', { tab: 'inbox', inboxSel: message.id, inboxArchive: !!message.archived });
    },
    readAll: () => {
      C().markAllRead();
      render();
      const menu = $root().querySelector('.ka-in-menu');
      if (menu) { menu.open = true; menu.querySelector('summary').focus({ preventScroll: true }); }
    },
    archiveRead: () => {
      C().archiveReadMessages();
      sfx();
      render();
      const root = $root();
      (root.querySelector('.ka-inrow.sel') || root.querySelector('[data-a="toggleInboxArchive"]'))?.focus({ preventScroll: true });
    },
    toggleInboxArchive: () => {
      ui.inboxArchive = !ui.inboxArchive;
      ui.inboxSel = null;
      sfx();
      render();
      $root().querySelector('[data-a="toggleInboxArchive"]')?.focus({ preventScroll: true });
    },
    answer: (b) => {
      const Cr = C(), id = +b.dataset.id;
      const inInbox = ui.view === 'hub' && ui.tab === 'inbox' && !ui.inboxArchive;
      const pending = inInbox ? Cr.inboxMessages().filter(needsReply) : [];
      const next = pending[pending.findIndex(m => m.id === id) + 1] || pending[0];
      const r = Cr.answer(id, +b.dataset.i);
      sfx(r.ok);
      if (!r.ok) { toast(r.msg); return; }
      toast(r.msg, 2600);
      if (next && next.id !== id) {
        ui.inboxSel = next.id;
        queueMicrotask(() => $root().querySelector('.ka-inmsg .ka-choice:enabled')?.focus());
      }
      render();
    },
  });

  Object.assign(K, { needsReply, tInbox, FROMN, fromName, msgHtml });
})();
