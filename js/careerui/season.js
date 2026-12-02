// TOPARLAK — KARİYER MODU · Sezon sonu töreni ve emeklilik ekranları.
// Ortak yardımcılar ve diğer dosyaların fonksiyonları TP.CareerUI._k (K) üzerinden gelir; core.js önce yüklenir.
(function () {
  'use strict';
  const TP = window.TP;
  const K = TP.CareerUI._k;
  const { ACT, C, badge, empty, esc, extSlot, fact, go, hero, injectEnd, sfx, topbar, ui, vHub } = K;

  // ================================================================ SEZON SONU
  function vCeremony() {
    const Cr = C(), c = ui.cer || Cr.state().ceremony;
    if (!c) { ui.view = 'hub'; return vHub(); }
    const club = c.myClub && Cr.club(c.myClub);
    const league = c.myLeague ? Cr.leagueName(c.myLeague) : '';
    const move = c.moves.find(m => m.club === c.myClub);
    const champion = c.myPos === 1;
    const season = `${c.year - 1}–${String(c.year).slice(2)}`;
    const trophy = c.trophies.find(name => !champion || name !== `${league} Şampiyonluğu`);
    const topAward = c.myAwards.find(a => a.name === TP.CareerData?.AWARDS?.ballon);
    const highlight = topAward?.name || trophy || c.myAwards[0]?.name;
    const notice = c.forced ? 'Futbolculuk kariyerin sona erdi.' : c.contractEnded ? 'Serbest oyuncusun' : '';

    return topbar('Sezon Sonu', season) + `<main class="ka-main"><div class="ka-season">
      <section class="ka-season-scoreboard" aria-labelledby="ka-season-title">
        <div class="ka-season-result">
          <div class="ka-season-club">
            ${badge(club, 'lg')}
            <div>${league ? `<p>${esc(league)}</p>` : ''}
              <h1 id="ka-season-title" tabindex="-1"${ui.modal ? '' : ' data-autofocus'}>${club ? esc(club.name) : 'Kulüpsüz sezon'}</h1>
              ${c.myMove ? `<p class="ka-season-move ${c.myMove > 0 ? 'up' : 'down'}"><span aria-hidden="true">${c.myMove > 0 ? '↑' : '↓'}</span> ${c.myMove > 0 ? 'Yükseldin' : 'Küme düştün'}${move ? ` · ${esc(Cr.leagueName(move.to))}` : ''}</p>` : ''}
            </div>
          </div>
          ${c.myPos ? `<div class="ka-season-rank${champion ? ' champion' : ''}"><strong>${c.myPos}.</strong><span>${champion ? 'Lig şampiyonu' : 'Lig sırası'}</span></div>` : ''}
        </div>
        <div class="ka-season-numbers" role="group" aria-label="Sezon performansı">
          ${fact('Maç', c.stats.apps)}${fact('Gol', c.stats.goals)}${fact('Asist', c.stats.assists)}${fact('Ort. Not', c.stats.avg ? c.stats.avg.toLocaleString('tr-TR', { minimumFractionDigits: 1 }) : '—')}
        </div>
        ${highlight || notice ? `<div class="ka-season-outcomes">
          ${highlight ? `<p class="ka-season-honor"><span aria-hidden="true">${trophy && !topAward ? '🏆' : '🏅'}</span> ${esc(highlight)}</p>` : ''}
          ${notice ? `<p class="ka-season-notice">${notice}</p>` : ''}
        </div>` : ''}
      </section>
    </div></main>
      <footer class="ka-season-footer"><div>
        ${c.retireChoice && !c.forced ? '<button class="btn ghost" data-a="retireNow">Futbolu Bırak</button>' : ''}
        <button class="btn primary" data-a="cerDone">${c.forced ? 'Kariyer Özetini Gör' : 'Kariyere Devam Et'} →</button>
      </div></footer>`;
  }

  // ================================================================ EMEKLİLİK
  function vRetired() { return injectEnd(vRetired0(), extSlot('retired', {})); }
  function vRetired0() {
    const Cr = C(), s = Cr.careerSummary();
    return topbar('Kariyer Özeti', s.legend) + `<main class="ka-main"><div class="ka-ret">
      <div class="ka-ret-hero">${hero(s.char, 'ka-ret-av')}
        <div><div class="ka-lbl">BİR DEVRİN SONU</div><h1>${esc(s.name.toUpperCase())}</h1><p class="ka-legend">${esc(s.legend)}</p>
        <p class="ka-muted">${s.age} yaşında, ${s.seasons} sezonluk kariyerin ardından futbolu bıraktı. Zirvede ${s.peak} genel güç.</p></div></div>
      <div class="ka-facts lg">${fact('Maç', s.apps)}${fact('Gol', s.goals)}${fact('Asist', s.assists)}${fact('Maçın Adamı', s.motm)}${fact('Ort. Not', s.avg)}${fact('Milli Maç', s.caps)}${fact('Kupa', s.trophies.length)}${fact('Ödül', s.awards.length)}</div>
      <div class="ka-grid two">
        <section class="ka-card"><div class="ka-h">KULÜPLERİ</div>${s.clubs.map(c => `<div class="ka-aw">${badge(C().club(c.id), 'sm')}<b>${esc(c.name)}</b></div>`).join('')}</section>
        <section class="ka-card"><div class="ka-h">KUPALAR & ÖDÜLLER</div><div class="ka-troph">${s.trophies.map(t => `<div class="ka-tro"><span>🏆</span><b>${esc(t.name)}</b><small>${t.year}</small></div>`).join('')}${s.awards.map(a => `<div class="ka-tro"><span>🏅</span><b>${esc(a.name)}</b><small>${a.year}</small></div>`).join('')}</div>${!s.trophies.length && !s.awards.length ? empty('Kupasız ama gönüllerde.') : ''}</section>
      </div>
      <div class="ka-row center"><button class="btn primary" data-a="toSlots" data-autofocus>Kayıt Yuvalarına Dön</button></div>
    </div></main>`;
  }


  Object.assign(ACT, {
    cerDone: () => { sfx(true); C().continueAfterCeremony(); ui.cer = null; if (C().state().phase === 'retired') go('retired'); else { ui.tab = 'home'; go('hub'); } },
  });

  Object.assign(K, { vCeremony, vRetired, vRetired0 });
})();
