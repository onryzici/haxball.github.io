// TOPARLAK — KARİYER MODU · Kariyer merkezi kabuğu: bölüm menüsü, kulüp bandı ve sekme yönlendirmesi.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { C, M, UIX, avatar, badge, empty, esc, extSlot, fact, meChar, topbar, ui } = K;
  // sonra yüklenen dosyalardaki fonksiyonlar: çağrı anında K üzerinden bulunur
  const tCal = (...a) => K.tCal(...a);
  const tCareer = (...a) => K.tCareer(...a);
  const tHome = (...a) => K.tHome(...a);
  const tInbox = (...a) => K.tInbox(...a);
  const tLife = (...a) => K.tLife(...a);
  const tPlayer = (...a) => K.tPlayer(...a);
  const tSettings = (...a) => K.tSettings(...a);
  const tTable = (...a) => K.tTable(...a);
  const tTrain = (...a) => K.tTrain(...a);
  const tTransfer = (...a) => K.tTransfer(...a);

  const HUB_SECTIONS = [
    { name: 'Bu Hafta', tabs: [['home', 'Özet'], ['inbox', 'Gelen Kutusu']] },
    { name: 'Oyuncum', tabs: [['player', 'Profil'], ['train', 'Antrenman'], ['cxtraits', 'Özellikler']] },
    { name: 'Lig', tabs: [['cal', 'Takvim'], ['table', 'Puan Durumu'], ['rival', 'Rakip']] },
    { name: 'Kariyer', tabs: [['career', 'Yolculuk'], ['legendPath', 'Efsane Yolu'], ['transfer', 'Transfer & Sözleşme'], ['cxsponsor', 'Sponsorlar'], ['life', 'Yaşam Tarzı'], ['cxtrophy', 'Kupa Odası'], ['settings', 'Ayarlar']] },
    { name: 'Dolap', tabs: [['cxstyle', 'Sevinç & Stil'], ['cxcoop', 'Arkadaşım']] },
  ];

  // ================================================================ MERKEZ (HUB)
  function vHub() {
    const Cr = C(), S = Cr.state(), p = Cr.player();
    const clubC = S.club ? Cr.club(S.club) : null;
    const un = Cr.unread(), offers = Cr.offers().length;
    const traits = TP.CareerTraits;
    const unlock = traits?.nextUnlock();
    const ready = traits?.readyCards() || [];
    const gp = Cr.ATTRS.some(k => Cr.canUpgrade(k)) ? p.dp : 0;
    const op = unlock ? traits.state().pts : 0;
    const playerActions = [];
    if (gp) playerActions.push({ label: 'Stat geliştir', amount: `${gp} GP`, target: 'data-a="openStatUpgrades"' });
    if (op) playerActions.push({ label: 'Özellik aç', amount: `${op} ÖP`, target: `data-a="cxtrGo" data-s="tree" data-id="${esc(unlock)}"` });
    if (ready.length) playerActions.push({ label: 'Kart yükselt', amount: `${ready.length} hazır`, target: `data-a="cxtrGo" data-s="cards" data-k="${esc(ready[0])}"` });
    const baseTabs = ['home', 'inbox', 'player', 'train', 'cal', 'table', 'career', 'transfer', 'life', 'settings'];
    const extensions = UIX.tabs.filter(t => !HUB_SECTIONS.some(section => section.tabs.some(([id]) => id === t.id)));
    const sections = HUB_SECTIONS.map(section => ({ ...section, tabs: section.tabs.filter(([id]) =>
      baseTabs.includes(id) || UIX.tabs.some(t => t.id === id)) }));
    sections[3].tabs.push(...extensions.map(t => [t.id, t.name]));
    const selected = sections.find(section => section.tabs.some(([id]) => ui.tab === id)) || sections[0];
    const dot = (n, cls = '') => n ? `<i class="ka-dot ${cls}">${n}</i>` : '';
    const mailDot = un ? `<i class="ka-dot" role="img" aria-label="${un} bildirim">${un}</i>` : '';
    const playerDot = playerActions.length ? `<i class="ka-dot y" role="img" aria-label="${playerActions.length} bekleyen işlem">${playerActions.length}</i>` : '';
    const nav = sections.map(section => {
      const active = section === selected;
      return `<button class="ka-tab ${active ? 'on' : ''}" ${active ? 'aria-current="true"' : ''} data-a="tab" data-t="${active ? ui.tab : section.tabs[0]?.[0] || 'home'}">
        ${section.name}${section === sections[0] ? mailDot : section === sections[1] ? playerDot : section === sections[3] ? dot(offers, 'y') : ''}</button>`;
    }).join('');
    const subnav = selected.tabs.map(([id, name]) =>
      `<button class="ka-tab ${ui.tab === id ? 'on' : ''}" ${ui.tab === id ? 'aria-current="page"' : ''} data-a="tab" data-t="${id}">${esc(name)}${id === 'inbox' ? mailDot : ''}</button>`).join('');
    const u = Cr.upcoming();
    const band = `<div class="ka-band">
      ${clubC ? badge(clubC, 'xl') : '<div class="ka-noclub">?</div>'}
      <div class="ka-band-club"><b>${clubC ? esc(clubC.name) : 'KULÜPSÜZ'}</b><small>${clubC ? esc(Cr.leagueName(clubC.league)) : 'Serbest oyuncu'} · ${u ? esc(u.label) : ''}</small></div>
      <div class="ka-band-stats">
        <button class="ka-metric" data-a="tab" data-t="life">${fact('Bakiye', M(p.money))}</button>
        <button class="ka-metric" data-a="tab" data-t="train">${fact('Kondisyon', p.fitness + '/100')}</button>
      </div>
      ${extSlot('band', { u })}
      ${ui.tab === 'player' ? '' : `<button class="ka-band-me ka-metric" data-a="tab" data-t="player">${avatar(meChar(), 'ka-band-av')}<div><b>${esc(p.name)}</b><small>Seviye ${p.level}</small></div></button>`}
    </div>`;
    const extTab = UIX.tabs.find(t => t.id === ui.tab);
    let body = extTab ? (() => { try { return extTab.render(); } catch (e) { console.error(e); return empty('Bu bölüm açılamadı.'); } })()
      : ({ player: tPlayer, train: tTrain, cal: tCal, table: tTable, inbox: tInbox, transfer: tTransfer, life: tLife, career: tCareer, settings: tSettings }[ui.tab] || tHome)(playerActions);
    if (!extTab && ui.tab === 'career') body += extSlot(ui.tab, { u });
    return topbar('', '', `<nav class="ka-tabs ka-hub-nav" aria-label="Kariyer">${nav}</nav>`) + band
      + `<nav class="ka-tabs ka-hub-sub" aria-label="${selected.name} bölümleri">${subnav}</nav>` + `<main class="ka-main">${body}</main>`;
  }


  Object.assign(K, { HUB_SECTIONS, vHub });
})();
