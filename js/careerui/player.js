// TOPARLAK — KARİYER MODU · Oyuncum › Profil sekmesi ve stat geliştirme eylemleri.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { $root, ACT, C, M, bar, closeModal, confirmBox, details, esc, extSlot, fact, formChips, go, hero, hint,
    meChar, playerStatus, render, roleBadge, sfx, toast } = K;

  // ---------------- Oyuncum
  const ATTR_HINTS = {
    pac: 'Koşu hızını ve ivmelenmeni belirler.',
    sho: 'Şut gücünü ve isabetini artırır.',
    pas: 'Paslarının isabetini artırır.',
    dri: 'Top sürerken kontrolünü artırır.',
    phy: 'Omuz omuza mücadelelerde güçlü kalmanı sağlar.',
    sta: 'Maçta daha geç yorulmanı ve haftalık kondisyonun daha hızlı toparlanmasını sağlar.',
  };
  function tPlayer() {
    const Cr = C(), p = Cr.player(), S = Cr.state();
    const attrs = Cr.ATTRS.map(k => {
      const name = Cr.ATTR_NAMES[k], value = p.attr[k], cost = Cr.attrCost(k), canRaise = Cr.canRaise(k);
      const weight = Math.round((Cr.POS[p.pos].w[k] || 0) * 100);
      const note = `${ATTR_HINTS[k]} ${p.posName} için genel güç ağırlığı %${weight}.`;
      return `<div class="ka-attr">
        <div class="ka-attr-label">${esc(name)}${hint(k, name, note)}</div>
        <b class="${value >= 80 ? 'r-hi' : value >= 70 ? 'r-good' : value >= 60 ? 'r-ok' : ''}">${value}</b>
        ${p.dp > 0 && canRaise ? `<button class="ka-plus" data-a="upAttr" data-k="${k}" ${Cr.canUpgrade(k) ? '' : 'disabled'} aria-label="${esc(name)} +1, ${cost} gelişim puanı">+1 <span>${cost} GP</span></button>` : !canRaise ? '<span class="ka-attr-limit">Potansiyel sınırı</span>' : ''}
      </div>`;
    }).join('');
    const deck = p.deck.filter(k => TP.ABILITIES?.[k]).map(k => `<span class="ka-loadout-item">${TP.Icons.markup(k)} ${esc(TP.ABILITIES[k].name)}</span>`).join('');
    return `<div class="ka-pl ka-col ka-player-profile">
      <section class="ka-card ka-pl-hero">
        ${hero(meChar(), 'ka-pl-av')}
        <div class="ka-pl-id">
          <div class="ka-pl-top">
            <div class="ka-pl-rating"><b>${p.ovr}</b><span>Genel güç</span></div>
            <div><h2>${esc(p.name)}</h2><div class="ka-pl-meta">${esc(p.posName)} · ${p.age} yaş · ${M(p.value)} ${roleBadge(p)}</div></div>
          </div>
          <div class="ka-xp"><span>Seviye ${p.level}</span>${bar(p.xp, p.xpNeed, 'y')}<small>${p.xp}/${p.xpNeed} XP</small></div>
          ${p.injury ? `<div class="ka-pl-injury red">Sakatlık · ${esc(p.injury.name)} · ${p.injury.weeks} hafta</div>` : ''}
        </div>
      </section>
      <section class="ka-card">
        <div class="ka-profile-head"><h3>Temel statlar</h3><span>${p.dp} GP ${hint('gp', 'Gelişim puanı', 'Her seviyede 3 gelişim puanı kazanırsın. Puanlarını stat yükseltmek için harcayabilirsin.')}</span></div>
        <div class="ka-attrs">${attrs}</div>
      </section>
      <section class="ka-card ka-profile-status"><div class="ka-profile-head"><h3>Oyuncu durumu</h3><button class="ka-link" data-a="tab" data-t="train">Antrenman →</button></div>
        ${playerStatus(p)}</section>
      <div class="ka-grid two ka-profile-lower">
        <section class="ka-card"><div class="ka-profile-head"><h3>Bu sezon</h3></div>
          <div class="ka-facts lg">${fact('Maç', S.ss.apps)}${fact('Gol', S.ss.goals)}${fact('Asist', S.ss.assists)}${fact('Ort. Not', S.ss.apps ? (S.ss.rsum / S.ss.apps).toFixed(2) : '—')}</div>
          ${details('Sezon ayrıntıları', `<div class="ka-facts">${fact('Maçın Adamı', S.ss.motm || 0)}${fact('Milli Maç', p.nat.caps || 0)}${fact('Potansiyel', p.pot.join('–'))}${fact('Zirve Güç', p.peak)}</div>
            <div class="ka-formrow"><span class="ka-lbl">Son 5 maç notu</span>${formChips(p.form)}</div>`)}
        </section>
        <section class="ka-card ka-col ka-loadout"><div>
          <div class="ka-profile-head"><h3>Yetenek destesi <span>${p.deck.length}/${p.slots}</span></h3>
          <button class="ka-link" data-a="cxtrGo" data-s="cards">Kartları yönet →</button></div>
          <div class="ka-chips">${deck || '<span class="ka-muted">Deste boş</span>'}</div>
        </div>${extSlot('playerLoadout', {})}</section>
      </div>
      ${extSlot('player', { u: Cr.upcoming() })}
    </div>`;
  }

  Object.assign(ACT, {
    // oyuncu
    openStatUpgrades: () => {
      sfx();
      go('hub', { tab: 'player' });
      $root().querySelector('[data-a="upAttr"]:enabled')?.focus();
    },
    upAttr: (b) => {
      const { k } = b.dataset;
      const r = C().upgradeAttr(k);
      toast(r.msg);
      sfx(r.ok);
      render();
      const root = $root();
      (root.querySelector(`[data-a="upAttr"][data-k="${k}"]:enabled`) || root.querySelector(`[popovertarget="ka-hint-${k}"]`))?.focus({ preventScroll: true });
    },
    card: (b) => { const r = C().toggleCard(b.dataset.k); if (!r.ok) toast(r.msg); sfx(r.ok); render(); },
    unlock: (b) => {
      const k = b.dataset.k, ab = TP.ABILITIES[k];
      if (C().player().tokens < 1) { toast('Kart hakkın yok. Seviye atla, kupa ve ödül kazan.'); return; }
      confirmBox(`${ab.icon} ${ab.name}`, ab.desc + ' — 1 kart hakkı harcanacak.', 'unlockYes', 'Kartı Aç', `data-k="${k}"`);
    },
    unlockYes: (b) => { const r = C().unlockCard(b.dataset.k); toast(r.msg); sfx(r.ok); closeModal(); },
  });

  Object.assign(K, { ATTR_HINTS, tPlayer });
})();
