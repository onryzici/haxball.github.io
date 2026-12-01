// Yetenek önizlemeleri gerçek maç motoruna zamanlanmış oyuncu girdileri verir.
(function () {
  const idle = {};
  const right = { x: 1 };
  const left = { x: -1 };
  const sprintRight = { x: 1, sp: true };
  const sprintLeft = { x: -1, sp: true };
  const sprintChargeRight = { ...sprintRight, kick: true };
  const charge = { kick: true };
  const scenarios = {
    roket: { // Top ayaktayken kaleci üzerinden doğrudan roket.
      player: [180, 12], opponent: [345, 12], ball: [212, 12], activate: 28,
    },
    atilma: { // Normal koşudan atılmaya geçip yolu kapatan rakibi savur.
      player: [-100, -45], opponent: [-18, -45], ball: [65, 15], activate: 30,
      playerInput: { 10: right, 55: idle },
    },
    sok: { // Hem rakip hem serbest top dalganın menzilinde.
      player: [-62, 12], opponent: [30, -16], ball: [18, 45, -0.7, 0], activate: 30,
    },
    miknatis: { // Önce uzaktaki topu çek, ardından şut çekmeden topla ilerle.
      player: [-115, 24], opponent: [115, 15], ball: [24, -14, 0.35, 0.1], activate: 34,
      playerInput: { 90: right, 120: idle },
    },
    dev: { // Kale çizgisinde büyüyüp normal boyda yetişilemeyen şutu kes.
      player: [-402, 28], opponent: [-224, 0], ball: [-254, 0], activate: 36,
      playerInput: { 36: sprintRight, 53: idle }, opponentInput: { 1: charge, 27: idle },
    },
    buz: { // Rakibin şutunu boz, boşta kalan topla kaleye gidip bitir.
      player: [-105, 8], opponent: [19, 8], ball: [-14, 8], activate: 30,
      playerInput: { 32: sprintRight, 115: sprintChargeRight, 145: sprintRight, 152: idle },
      opponentInput: { 8: charge, 32: { y: -1 }, 110: idle },
    },
    isinlan: { // Uzaktaki topun arkasına sıçra, ardından şut çek.
      player: [-185, 62], opponent: [215, 40], ball: [84, -38], activate: 32,
      playerInput: { 38: charge, 48: idle },
    },
    kalkan: { // İki oyuncu koşarken rakip uzaktan vurur, duvar son anda açılır.
      player: [2, 12, -2.6], opponent: [-105, 0, -2.5], ball: [-136, 0, -2.4], activate: 51,
      playerInput: { 1: sprintLeft, 78: idle },
      opponentInput: { 1: { x: -1, kick: true }, 34: left, 82: idle },
    },
    eldiven: { // Kaleci şut gelmeden eldiveni açar, topu tutup geri vurur.
      player: [-360, 0], opponent: [-228, 0], ball: [-258, 0], activate: 31,
      playerInput: { 64: charge, 77: idle }, opponentInput: { 1: charge, 45: idle },
    },
    hayalet: { // Rakibin ve altına kurduğu mayının içinden geçip topa ulaş.
      player: [-140, 5], opponent: [-36, 5], ball: [38, 5], activate: 30,
      playerInput: { 10: sprintRight, 82: idle },
      opponentAbility: 'mayin', opponentInput: { 1: { ab: 1 }, 2: idle },
    },
    turbo: { // Rakibin önüne geçip topu yakala, sür ve gol at.
      player: [-200, 0], opponent: [-192, 60], ball: [215, 0], activate: 36,
      playerInput: { 1: sprintRight, 102: sprintChargeRight, 127: sprintRight, 136: idle },
      opponentInput: { 1: sprintRight, 75: { x: 1, y: -0.45, sp: true }, 128: idle },
    },
    ters: { // Rakip ters yöne sapınca boş koridordan topu alıp gol at.
      player: [-86, 18], opponent: [110, -18], ball: [-35, 18], activate: 38,
      playerInput: { 45: sprintRight, 124: sprintChargeRight, 152: sprintRight, 159: idle },
      opponentInput: { 1: { x: -1, y: 0.5 }, 113: idle },
    },
    bomba: { // Rakip şuta hazırlanırken topu patlat, patlama yarıçapının dışında kal.
      player: [-120, 75], opponent: [42, 0], ball: [72, 0], activate: 29,
      opponentInput: { 20: charge, 145: idle },
    },
    mayin: { // Koşu hattına mayın bırak ve rakip yetişmeden yoldan çekil.
      player: [-180, 34], opponent: [100, 34], ball: [-250, 36], activate: 30,
      playerInput: { 33: { y: 1, sp: true }, 70: idle }, opponentInput: { 20: sprintLeft, 110: idle },
    },
    cagir: { // Uzaklaşan topu geri çağır ve yana hareket ederek takibini göster.
      player: [-145, 45], opponent: [74, 100], ball: [125, -42, 0.95, 0], activate: 32,
      playerInput: { 46: { y: -0.6 }, 95: idle },
    },
    karadelik: { // Girdabı topun ve rakibin arasına yerleştir.
      player: [-140, 30], opponent: [130, -36], ball: [104, 85], activate: 28,
      playerInput: { 28: right, 29: idle },
    },
    yerdegis: { // Rakibin şut pozisyonunu alıp onu topun uzağına gönder.
      player: [-146, 54], opponent: [34, -38], ball: [4, -38], activate: 30,
      opponentInput: { 10: charge, 90: idle },
    },
    zaman: { // Donan rakibin önünden topu al, etkisi bitmeden kaleye vur.
      player: [129, 8], opponent: [337, -37], ball: [211, 8], activate: 33,
      playerInput: { 34: sprintRight, 84: sprintChargeRight, 111: sprintRight, 117: idle },
      opponentInput: { 1: left, 115: idle },
    },
    sahte: { // Hareketli şut üç kopyaya ayrılır, gerçek top yoluna devam eder.
      player: [10, 0], opponent: [260, -55], ball: [41, 0], activate: 42,
      playerInput: { 1: charge, 33: idle }, opponentInput: { 52: { x: -1, y: -0.25 }, 96: idle },
    },
    devtop: { // Topun büyümesini göster, sonra kaleye vur.
      player: [336, -16], opponent: [405, 35], ball: [368, -16], activate: 30,
      playerInput: { 1: charge, 45: idle },
    },
    portal: { // Açılan girişe şut çek ve topun rakip kalenin önünden çıkışını göster.
      player: [30, 22], opponent: [367, -40], ball: [59, 22], activate: 28,
      playerInput: { 32: charge, 64: idle },
    },
    yag: { // Rakip birikintiye girerken yön değiştirmeye çalışır ve kayar.
      player: [-192, -30], opponent: [48, -30], ball: [-160, 90], activate: 28,
      playerInput: { 38: { y: -1 }, 72: idle },
      opponentInput: { 1: sprintLeft, 74: { y: 1 }, 110: idle },
    },
    hava: { // Meteor rakibi savururken diğer koridordan topu alıp gol at.
      player: [-132, 24], opponent: [120, -99], ball: [-26, 24], activate: 30,
      playerInput: { 33: sprintRight, 122: sprintChargeRight, 150: sprintRight, 157: idle },
      opponentInput: { 1: left, 52: idle },
    },
    cal: { // Roket Şutunu top uzaktayken çal, yarım saniye sonra topa vur.
      player: [108, -18], opponent: [326, 23], ball: [175, -18], activate: 30,
      playerInput: { 31: sprintRight, 43: { x: 1, kick: true }, 60: right, 64: idle },
      opponentAbility: 'roket',
    },
    kanca: { // Rakibi topun yanından menzil içinden kendine doğru sürükle.
      player: [-150, 34], opponent: [61, -25], ball: [103, 12], activate: 32,
      opponentInput: { 10: charge, 85: idle },
    },
  };

  function place(entity, [x, y, vx = 0, vy = 0]) {
    Object.assign(entity, { x, y, vx, vy });
  }

  TP.createAbilityDemo = function (key, chars) {
    const scene = scenarios[key];
    const sim = new TP.Sim({
      chars, teams: [0, 1], decks: [[key], [scene.opponentAbility || 'atilma']],
      timeLimit: 0, scoreLimit: 0, goalPause: 50, drill: true, fouls: false,
    });
    place(sim.players[0], scene.player);
    place(sim.players[1], scene.opponent);
    place(sim.ball, scene.ball);
    sim.phase = 'play';
    sim.freeze = 0;
    sim.events.length = 0;
    let tick = 0, playerInput = idle, opponentInput = idle;
    return {
      sim,
      step() {
        tick++;
        playerInput = scene.playerInput?.[tick] || playerInput;
        opponentInput = scene.opponentInput?.[tick] || opponentInput;
        sim.step([tick === scene.activate ? { ...playerInput, ab: 1 } : playerInput, opponentInput]);
        return tick >= 240 || (sim.phase === 'goal' && sim.goalTimer < 10);
      },
    };
  };
})();
