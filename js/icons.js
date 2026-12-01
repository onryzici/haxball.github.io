// TOPARLAK — yerleşik arayüz simgeleri ve Canvas çizimi
(function () {
  'use strict';

  // Eski kariyer kayıtları ve maç mesajları simgeleri Unicode olarak saklayabilir.
  const aliases = {
    ball: '⚽', trophy: '🏆', medal: '🏅', star: '⭐', shield: '🛡', target: '🎯',
    goal: '🥅', boot: '👟', stadium: '🏟', team: '👥', handshake: '🤝', versus: '⚔',
    globe: '🌐 🌍', 'flag-tr': '🇹🇷', fire: '🔥', 'ref-yellow': '🟨', 'ref-red': '🟥',
    captain: '©', bench: '🪑', jersey: '🎽', stopwatch: '⏱', crown: '👑', finish: '🏁', wall: '🧱',
    volume: '🔊', mute: '🔇', dice: '🎲', check: '✔ ✅', cross: '❌', copy: '📋', edit: '✏',
    repeat: '🔁', lock: '🔒', unlock: '🔓', warning: '⚠', play: '▶', pause: '⏸', fast: '⏩',
    settings: '⚙', gamepad: '🎮', keyboard: '⌨', palette: '🎨', microphone: '🎤', headset: '🎙',
    speech: '💬 🗯', mail: '✉ 📨', send: '📤', save: '💾', door: '🚪',
    medical: '🩺', bandage: '🩹', muscle: '💪', heart: '❤ ♥ 🫀', brain: '🧠', coach: '🧑‍💼',
    contract: '📄', sign: '✍', calendar: '📅', news: '📰', phone: '📱', briefcase: '💼', camera: '📸',
    banknote: '💶 💸', coins: '💰', rise: '📈', fall: '📉', travel: '✈', birthday: '🎂', party: '🎉',
    rest: '🛌', training: '🏋', retire: '👋', scout: '🕵', gift: '🎁',
    laugh: '😂', angry: '😡 😠', thumb: '👍', happy: '😀', calm: '🙂', neutral: '😐', sad: '😕',
    exhausted: '🥵', bot: '🤖', applause: '👏', skull: '💀', sneak: '🤫', salute: '🫡', dance: '🕺 💃',
    music: '🎶 🎼 🎻 ♪ ♫ ♬', megaphone: '📣', fist: '✊ 👊', glasses: '👓', hat: '🎩', flower: '🌱',
    snow: '❄', dna: '🧬', diamond: '💎', question: '❔',
    run: '🏃', foot: '🦶', leg: '🦵', assist: '🅰', speed: '🏎', tornado: '🌪', video: '🎥',
    house: '🏡', laptop: '📺', salad: '🥗', massage: '💆', scales: '⚖', ruler: '📐', scissors: '✂',
    ear: '👂', battery: '🔋', ribbon: '🎖', 'arrow-up': '⬆ 🙋', 'arrow-down': '⬇', 'return': '↩',
    satellite: '🛰', animal: '🐯', machine: '🚜', infinity: '♾', gemstone: '🗿',
    archery: '🏹', rabbit: '🐇', fox: '🦊', bull: '🐂', rhino: '🦏', eagle: '🦅', bone: '🦴',
    helmet: '🪖', scarf: '🧣', silver: '🥈', gold: '🥇', first: '🌟 💯', 'phone-call': '📞',
    'red-dot': '🔴', 'green-dot': '🟢', cards: '🃏 🎴', controller: '🕹', celebrate: '🤸',
    exit: '➖', blocked: '🚫',
    roket: '🚀', atilma: '💨', sok: '💥', miknatis: '🧲', dev: '🦍', buz: '🧊', isinlan: '✨',
    eldiven: '🧤', hayalet: '👻', turbo: '⚡', ters: '🔄', bomba: '💣', mayin: '🧨', cagir: '🪄',
    karadelik: '🌀', yerdegis: '🔀', sahte: '🎭', devtop: '🎈', portal: '🌌', yag: '🛢', hava: '☄', kanca: '🪝',
  };
  const abilityIds = new Set(TP.ABILITY_KEYS);
  const iconIds = new Set([...Object.keys(aliases), ...abilityIds]);
  const glyphs = new Map(Object.entries(aliases).flatMap(([id, chars]) => chars.split(' ').map(char => [char, id])));
  const glyphPattern = [...glyphs.keys()].sort((a, b) => b.length - a.length).join('|');
  const pattern = `(?<!\\u200D)(${glyphPattern})[\\uFE0E\\uFE0F]?(?![\\uFE0E\\uFE0F\\u200D\\p{Emoji_Modifier}])`;
  const isIcon = new RegExp(pattern, 'u');
  const allIcons = new RegExp(isIcon.source, 'gu');
  const images = new Map();
  const url = id => `assets/icons/toparlak/${id}.webp`;

  function markup(id) {
    return iconIds.has(id) ? `<img class="tp-icon" src="${url(id)}" alt="" draggable="false">` : '';
  }

  function imageNode(id) {
    const img = document.createElement('img');
    img.className = 'tp-icon';
    img.src = url(id);
    img.alt = '';
    img.draggable = false;
    return img;
  }

  function fragment(value) {
    const f = document.createDocumentFragment();
    for (const run of textRuns(value)) f.append(run.id ? imageNode(run.id) : run.text);
    return f;
  }

  function setText(element, value) {
    const text = String(value ?? '');
    if (isIcon.test(text)) element.replaceChildren(fragment(text));
    else element.textContent = text;
  }

  // Yalnızca görüntülenen metin düğümlerini değiştirir; form değerleri ve veri öznitelikleri korunur.
  function paint(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (isIcon.test(n.data) && !n.parentElement?.closest('select, textarea, script, style')) nodes.push(n);
    }
    for (const n of nodes) n.replaceWith(fragment(n.data));
  }

  function canvasImage(id) {
    if (!images.has(id)) {
      const img = new Image();
      img.src = url(id);
      images.set(id, img);
    }
    return images.get(id);
  }

  function draw(ctx, id, x, y, size) {
    const img = canvasImage(id);
    if (img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  }

  function ready(ids) {
    return ids.map(canvasImage).every(img => img.complete);
  }

  function textRuns(text) {
    const runs = [];
    let end = 0;
    for (const m of text.matchAll(allIcons)) {
      if (m.index > end) runs.push({ text: text.slice(end, m.index) });
      runs.push({ id: glyphs.get(m[1]) });
      end = m.index + m[0].length;
    }
    if (end < text.length) runs.push({ text: text.slice(end) });
    return runs;
  }

  function layout(ctx, text, size) {
    return textRuns(text).map(run => ({ ...run, w: run.id ? size : ctx.measureText(run.text).width }));
  }

  function width(ctx, text, size) {
    if (!isIcon.test(text)) return ctx.measureText(text).width;
    return layout(ctx, text, size).reduce((sum, run) => sum + run.w, 0);
  }

  // Karma metin ve simgeleri tek satır olarak ortalar.
  function drawText(ctx, text, x, y, size, maxWidth, stroke = false) {
    if (!isIcon.test(text)) {
      const args = maxWidth == null ? [text, x, y] : [text, x, y, maxWidth];
      if (stroke) ctx.strokeText(...args);
      ctx.fillText(...args);
      return;
    }
    const runs = layout(ctx, text, size);
    const total = runs.reduce((sum, run) => sum + run.w, 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.min(1, (maxWidth ?? total) / total), 1);
    const iconY = ctx.textBaseline === 'middle' ? 0 : -size * 0.34;
    ctx.textAlign = 'left';
    let left = -total / 2;
    for (const run of runs) {
      if (run.id) draw(ctx, run.id, left + run.w / 2, iconY, size);
      else {
        if (stroke) ctx.strokeText(run.text, left, 0);
        ctx.fillText(run.text, left, 0);
      }
      left += run.w;
    }
    ctx.restore();
  }

  TP.Icons = { markup, paint, setText, draw, drawText, width, ready };
  for (const id of ['laugh', 'fire', 'angry', 'thumb', 'question']) canvasImage(id);
  paint(document.body);
})();
