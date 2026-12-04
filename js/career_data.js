// TOPARLAK — kariyer modu içerik verisi (ligler, kulüpler, metinler, olaylar)
window.TP = window.TP || {};

TP.CareerData = {
  LEAGUES: [
    { id: 'tr1', name: 'Süper Lig', country: 'TR', tier: 1, fmt: 5, up: 0, down: 2 },
    { id: 'tr2', name: '1. Lig', country: 'TR', tier: 2, fmt: 5, up: 2, down: 2 },
    { id: 'tr3', name: '2. Lig', country: 'TR', tier: 3, fmt: 4, up: 2, down: 2 },
    { id: 'tr4', name: '3. Lig', country: 'TR', tier: 4, fmt: 4, up: 2, down: 2 },
    { id: 'tr5', name: 'Bölgesel Amatör Lig', country: 'TR', tier: 5, fmt: 3, up: 2, down: 0 },
    { id: 'eng', name: 'İngiltere Premier', country: 'EN', tier: 1, fmt: 5, up: 0, down: 0 },
    { id: 'esp', name: 'İspanya Primera', country: 'ES', tier: 1, fmt: 5, up: 0, down: 0 },
    { id: 'ita', name: 'İtalya Lega A', country: 'IT', tier: 1, fmt: 5, up: 0, down: 0 },
    { id: 'ger', name: 'Almanya Bundes 1', country: 'DE', tier: 1, fmt: 5, up: 0, down: 0 },
    { id: 'fra', name: 'Fransa Ligue Élite', country: 'FR', tier: 1, fmt: 5, up: 0, down: 0 },
  ],

  CLUBS: [
    // ---- Süper Lig (67-82)
    { id: 'galata', name: 'Galata SK', short: 'GAL', league: 'tr1', rating: 81, c1: '#a90432', c2: '#fdb912', pattern: 'yarim', prestige: 5, city: 'İstanbul' },
    { id: 'kadikoy', name: 'Kadıköy SK', short: 'KAD', league: 'tr1', rating: 80, c1: '#0b2a6b', c2: '#ffed00', pattern: 'dikey', prestige: 5, city: 'İstanbul' },
    { id: 'dolmabahce', name: 'Dolmabahçe JK', short: 'DOL', league: 'tr1', rating: 77, c1: '#111111', c2: '#ffffff', pattern: 'dikey', prestige: 5, city: 'İstanbul' },
    { id: 'firtina', name: 'Trabzon Fırtına', short: 'TRF', league: 'tr1', rating: 75, c1: '#7b1e3a', c2: '#5fb3e4', pattern: 'dikey', prestige: 4, city: 'Trabzon' },
    { id: 'basak', name: 'Başak FK', short: 'BSK', league: 'tr1', rating: 72, c1: '#ef7f1a', c2: '#13284d', pattern: 'duz', prestige: 3, city: 'İstanbul' },
    { id: 'canik', name: 'Canik 19 SK', short: 'CAN', league: 'tr1', rating: 70, c1: '#e30613', c2: '#ffffff', pattern: 'yatay', prestige: 3, city: 'Samsun' },
    { id: 'guzelyali', name: 'Güzelyalı SK', short: 'GZY', league: 'tr1', rating: 69, c1: '#ffd200', c2: '#d4121e', pattern: 'yarim', prestige: 3, city: 'İzmir' },
    { id: 'mevlana', name: 'Mevlana SK', short: 'MEV', league: 'tr1', rating: 67, c1: '#00843d', c2: '#ffffff', pattern: 'yatay', prestige: 2, city: 'Konya' },

    // ---- 1. Lig (61-71)
    { id: 'baskent', name: 'Başkent Gücü', short: 'BAS', league: 'tr2', rating: 71, c1: '#0a1f5c', c2: '#ffd400', pattern: 'dikey', prestige: 3, city: 'Ankara' },
    { id: 'uludag', name: 'Uludağ SK', short: 'ULU', league: 'tr2', rating: 69, c1: '#00843d', c2: '#ffffff', pattern: 'dikey', prestige: 3, city: 'Bursa' },
    { id: 'porsuk', name: 'Porsuk Şimşek', short: 'POR', league: 'tr2', rating: 67, c1: '#d71920', c2: '#111111', pattern: 'yarim', prestige: 3, city: 'Eskişehir' },
    { id: 'adapazari', name: 'Adapazarı SK', short: 'ADA', league: 'tr2', rating: 66, c1: '#0d7a3b', c2: '#111111', pattern: 'dikey', prestige: 2, city: 'Sakarya' },
    { id: 'palandoken', name: 'Palandöken SK', short: 'PAL', league: 'tr2', rating: 65, c1: '#0058a8', c2: '#ffffff', pattern: 'duz', prestige: 2, city: 'Erzurum' },
    { id: 'sur', name: 'Sur SK', short: 'SUR', league: 'tr2', rating: 64, c1: '#0e8a3a', c2: '#d4121e', pattern: 'yatay', prestige: 2, city: 'Diyarbakır' },
    { id: 'marti', name: 'Marmara Martı', short: 'MRT', league: 'tr2', rating: 62, c1: '#c8102e', c2: '#1d3c78', pattern: 'capraz', prestige: 2, city: 'Balıkesir' },
    { id: 'abant', name: 'Abant SK', short: 'ABA', league: 'tr2', rating: 61, c1: '#e30613', c2: '#ffffff', pattern: 'sevron', prestige: 2, city: 'Bolu' },

    // ---- 2. Lig (55-65)
    { id: 'kapadokya', name: 'Kapadokya FK', short: 'KAP', league: 'tr3', rating: 64, c1: '#c1662b', c2: '#f4e3c3', pattern: 'sevron', prestige: 2, city: 'Nevşehir' },
    { id: 'maden', name: 'Zonguldak Maden', short: 'ZMD', league: 'tr3', rating: 62, c1: '#222222', c2: '#e30613', pattern: 'yatay', prestige: 2, city: 'Zonguldak' },
    { id: 'kaymak', name: 'Afyon Kaymak SK', short: 'AFY', league: 'tr3', rating: 61, c1: '#7a1f2b', c2: '#ffffff', pattern: 'duz', prestige: 2, city: 'Afyonkarahisar' },
    { id: 'yaprak', name: 'Tokat Yaprak FK', short: 'TOK', league: 'tr3', rating: 60, c1: '#3a8d2f', c2: '#f2d33b', pattern: 'capraz', prestige: 1, city: 'Tokat' },
    { id: 'findik', name: 'Ordu Fındık SK', short: 'ORD', league: 'tr3', rating: 58, c1: '#6b3f1f', c2: '#e8c07a', pattern: 'halka', prestige: 1, city: 'Ordu' },
    { id: 'egegucu', name: 'Muğla Ege Gücü', short: 'MUG', league: 'tr3', rating: 57, c1: '#1c7fd1', c2: '#ffffff', pattern: 'yatay', prestige: 1, city: 'Muğla' },
    { id: 'kars', name: 'Kars Kartal SK', short: 'KRS', league: 'tr3', rating: 56, c1: '#1a1a1a', c2: '#f4c400', pattern: 'dikey', prestige: 1, city: 'Kars' },
    { id: 'selimiye', name: 'Edirne Selimiye', short: 'EDR', league: 'tr3', rating: 55, c1: '#b31b1b', c2: '#f7d117', pattern: 'yarim', prestige: 1, city: 'Edirne' },

    // ---- 3. Lig (49-59)
    { id: 'leblebi', name: 'Çorum Leblebi SK', short: 'COR', league: 'tr4', rating: 59, c1: '#e30613', c2: '#111111', pattern: 'dikey', prestige: 2, city: 'Çorum' },
    { id: 'cayspor', name: 'Rize Çay SK', short: 'RIZ', league: 'tr4', rating: 57, c1: '#1e8f4e', c2: '#0b3d91', pattern: 'yatay', prestige: 1, city: 'Rize' },
    { id: 'kayisi', name: 'Malatya Kayısı', short: 'MLT', league: 'tr4', rating: 55, c1: '#f29400', c2: '#111111', pattern: 'yarim', prestige: 1, city: 'Malatya' },
    { id: 'sogut', name: 'Bilecik Söğüt SK', short: 'BLC', league: 'tr4', rating: 54, c1: '#0b6e4f', c2: '#f4f4f4', pattern: 'capraz', prestige: 1, city: 'Bilecik' },
    { id: 'hali', name: 'Uşak Halı SK', short: 'USK', league: 'tr4', rating: 53, c1: '#8b1a1a', c2: '#e6b450', pattern: 'dama', prestige: 1, city: 'Uşak' },
    { id: 'dalga', name: 'Sinop Dalga FK', short: 'SNP', league: 'tr4', rating: 52, c1: '#0a4f8c', c2: '#9fd3f2', pattern: 'sevron', prestige: 1, city: 'Sinop' },
    { id: 'bozkir', name: 'Kırşehir Bozkır', short: 'KIR', league: 'tr4', rating: 50, c1: '#c9a227', c2: '#5a3a1a', pattern: 'duz', prestige: 1, city: 'Kırşehir' },
    { id: 'amasra', name: 'Bartın Amasra FK', short: 'BRT', league: 'tr4', rating: 49, c1: '#1565c0', c2: '#ffca28', pattern: 'halka', prestige: 1, city: 'Bartın' },

    // ---- Bölgesel Amatör Lig (40-52) — İstanbul mahalle kulüpleri
    { id: 'kuzguncuk', name: 'Kuzguncuk SK', short: 'KUZ', league: 'tr5', rating: 52, c1: '#2e7d32', c2: '#fbc02d', pattern: 'dikey', prestige: 1, city: 'İstanbul' },
    { id: 'fikirtepe', name: 'Fikirtepe İdman', short: 'FKT', league: 'tr5', rating: 50, c1: '#283593', c2: '#ffffff', pattern: 'yatay', prestige: 1, city: 'İstanbul' },
    { id: 'bagcilar', name: 'Bağcılar Yıldız', short: 'BAG', league: 'tr5', rating: 48, c1: '#6a1b9a', c2: '#ffd54f', pattern: 'capraz', prestige: 1, city: 'İstanbul' },
    { id: 'balat', name: 'Balat Kapı SK', short: 'BAL', league: 'tr5', rating: 46, c1: '#e65100', c2: '#3e2723', pattern: 'dama', prestige: 1, city: 'İstanbul' },
    { id: 'moda', name: 'Moda Sahil SK', short: 'MOD', league: 'tr5', rating: 45, c1: '#00acc1', c2: '#ffffff', pattern: 'halka', prestige: 1, city: 'İstanbul' },
    { id: 'okmeydani', name: 'Okmeydanı Spor', short: 'OKM', league: 'tr5', rating: 44, c1: '#c62828', c2: '#1a237e', pattern: 'yarim', prestige: 1, city: 'İstanbul' },
    { id: 'tarlabasi', name: 'Tarlabaşı Gücü', short: 'TRL', league: 'tr5', rating: 42, c1: '#455a64', c2: '#ff7043', pattern: 'sevron', prestige: 1, city: 'İstanbul' },
    { id: 'cihangir', name: 'Cihangir Kedileri', short: 'CIH', league: 'tr5', rating: 40, c1: '#f8bbd0', c2: '#212121', pattern: 'duz', prestige: 1, city: 'İstanbul' },

    // ---- İngiltere (74-89)
    { id: 'mansky', name: 'Manchester Sky', short: 'MSK', league: 'eng', rating: 88, c1: '#6cabdd', c2: '#1c2c5b', pattern: 'duz', prestige: 5, city: 'Manchester' },
    { id: 'merseyred', name: 'Mersey Red', short: 'MRD', league: 'eng', rating: 87, c1: '#c8102e', c2: '#ffffff', pattern: 'duz', prestige: 5, city: 'Liverpool' },
    { id: 'gunners', name: 'Highbury Gunners', short: 'HGU', league: 'eng', rating: 86, c1: '#ef0107', c2: '#ffffff', pattern: 'yarim', prestige: 5, city: 'Londra' },
    { id: 'trafford', name: 'Trafford Devils', short: 'TRD', league: 'eng', rating: 82, c1: '#da291c', c2: '#111111', pattern: 'duz', prestige: 5, city: 'Manchester' },
    { id: 'stamford', name: 'Stamford Blues', short: 'STB', league: 'eng', rating: 83, c1: '#034694', c2: '#ffffff', pattern: 'duz', prestige: 5, city: 'Londra' },
    { id: 'lilywhite', name: 'N17 Lilywhites', short: 'N17', league: 'eng', rating: 79, c1: '#ffffff', c2: '#132257', pattern: 'duz', prestige: 4, city: 'Londra' },
    { id: 'magpies', name: 'Tyneside Magpies', short: 'TYN', league: 'eng', rating: 78, c1: '#111111', c2: '#ffffff', pattern: 'dikey', prestige: 4, city: 'Newcastle' },
    { id: 'villapark', name: 'Villa Park Lions', short: 'VPL', league: 'eng', rating: 75, c1: '#670e36', c2: '#95bfe5', pattern: 'yarim', prestige: 4, city: 'Birmingham' },

    // ---- İspanya (72-88)
    { id: 'blanco', name: 'Madrid Blanco', short: 'MDB', league: 'esp', rating: 88, c1: '#ffffff', c2: '#febe10', pattern: 'duz', prestige: 5, city: 'Madrid' },
    { id: 'blaugrana', name: 'Blaugrana CF', short: 'BLG', league: 'esp', rating: 86, c1: '#a50044', c2: '#004d98', pattern: 'dikey', prestige: 5, city: 'Barselona' },
    { id: 'manzanares', name: 'Manzanares Rojo', short: 'MZR', league: 'esp', rating: 83, c1: '#cb3524', c2: '#ffffff', pattern: 'dikey', prestige: 5, city: 'Madrid' },
    { id: 'submarino', name: 'Submarino Amarillo', short: 'SUB', league: 'esp', rating: 79, c1: '#ffe667', c2: '#005187', pattern: 'duz', prestige: 4, city: 'Villarreal' },
    { id: 'leones', name: 'Bilbao Leones', short: 'BIL', league: 'esp', rating: 78, c1: '#ee2523', c2: '#ffffff', pattern: 'dikey', prestige: 4, city: 'Bilbao' },
    { id: 'txuri', name: 'Donosti Txuri', short: 'DON', league: 'esp', rating: 77, c1: '#0067b1', c2: '#ffffff', pattern: 'dikey', prestige: 4, city: 'San Sebastián' },
    { id: 'nervion', name: 'Sevilla Nervión', short: 'SEV', league: 'esp', rating: 75, c1: '#ffffff', c2: '#d4021d', pattern: 'halka', prestige: 4, city: 'Sevilla' },
    { id: 'mestalla', name: 'Valencia Mestalla', short: 'VAL', league: 'esp', rating: 72, c1: '#ffffff', c2: '#111111', pattern: 'sevron', prestige: 4, city: 'Valencia' },

    // ---- İtalya (72-86)
    { id: 'nerazzurro', name: 'Milano Nerazzurro', short: 'NER', league: 'ita', rating: 86, c1: '#0068a8', c2: '#111111', pattern: 'dikey', prestige: 5, city: 'Milano' },
    { id: 'bianconero', name: 'Torino Bianconero', short: 'BNC', league: 'ita', rating: 84, c1: '#111111', c2: '#ffffff', pattern: 'dikey', prestige: 5, city: 'Torino' },
    { id: 'partenope', name: 'Partenope Azzurri', short: 'NAP', league: 'ita', rating: 84, c1: '#12a0d7', c2: '#ffffff', pattern: 'duz', prestige: 4, city: 'Napoli' },
    { id: 'rossonero', name: 'Milano Rossonero', short: 'ROS', league: 'ita', rating: 82, c1: '#fb090b', c2: '#111111', pattern: 'dikey', prestige: 5, city: 'Milano' },
    { id: 'bergamo', name: 'Bergamo Dea', short: 'DEA', league: 'ita', rating: 81, c1: '#1e71b8', c2: '#111111', pattern: 'dikey', prestige: 4, city: 'Bergamo' },
    { id: 'lupa', name: 'Roma Lupa', short: 'LUP', league: 'ita', rating: 79, c1: '#8e1f2f', c2: '#f0bc42', pattern: 'duz', prestige: 4, city: 'Roma' },
    { id: 'aquila', name: 'Roma Aquila', short: 'AQU', league: 'ita', rating: 77, c1: '#87d8f7', c2: '#ffffff', pattern: 'capraz', prestige: 4, city: 'Roma' },
    { id: 'viola', name: 'Firenze Viola', short: 'FIO', league: 'ita', rating: 73, c1: '#482e92', c2: '#ffffff', pattern: 'sevron', prestige: 3, city: 'Floransa' },

    // ---- Almanya (71-87)
    { id: 'munchenrot', name: 'München Rot', short: 'MUN', league: 'ger', rating: 87, c1: '#dc052d', c2: '#ffffff', pattern: 'duz', prestige: 5, city: 'Münih' },
    { id: 'werkself', name: 'Rhein Werkself', short: 'WRK', league: 'ger', rating: 84, c1: '#e32221', c2: '#111111', pattern: 'sevron', prestige: 4, city: 'Leverkusen' },
    { id: 'westfalen', name: 'Westfalen Gelb', short: 'WES', league: 'ger', rating: 83, c1: '#fde100', c2: '#111111', pattern: 'duz', prestige: 5, city: 'Dortmund' },
    { id: 'sachsen', name: 'Sachsen Rasen', short: 'SAC', league: 'ger', rating: 80, c1: '#ffffff', c2: '#dd0741', pattern: 'halka', prestige: 3, city: 'Leipzig' },
    { id: 'adler', name: 'Frankfurt Adler', short: 'ADL', league: 'ger', rating: 77, c1: '#111111', c2: '#e1000f', pattern: 'yarim', prestige: 4, city: 'Frankfurt' },
    { id: 'neckar', name: 'Neckar Weiss-Rot', short: 'NEC', league: 'ger', rating: 76, c1: '#ffffff', c2: '#e32219', pattern: 'yatay', prestige: 3, city: 'Stuttgart' },
    { id: 'fohlen', name: 'Niederrhein Fohlen', short: 'FOH', league: 'ger', rating: 73, c1: '#ffffff', c2: '#00a651', pattern: 'capraz', prestige: 4, city: 'Mönchengladbach' },
    { id: 'weser', name: 'Weser Grün-Weiss', short: 'WSR', league: 'ger', rating: 71, c1: '#1d9053', c2: '#ffffff', pattern: 'sevron', prestige: 3, city: 'Bremen' },

    // ---- Fransa (70-85)
    { id: 'lutece', name: 'Lutèce SG', short: 'LUT', league: 'fra', rating: 85, c1: '#004170', c2: '#da291c', pattern: 'dikey', prestige: 5, city: 'Paris' },
    { id: 'phoceens', name: 'Phocéens Marseille', short: 'PHO', league: 'fra', rating: 79, c1: '#ffffff', c2: '#2faee0', pattern: 'duz', prestige: 4, city: 'Marsilya' },
    { id: 'rocher', name: 'Rocher Monaco', short: 'MON', league: 'fra', rating: 78, c1: '#e2001a', c2: '#ffffff', pattern: 'capraz', prestige: 4, city: 'Monako' },
    { id: 'gones', name: 'Lyon Gones', short: 'GON', league: 'fra', rating: 76, c1: '#ffffff', c2: '#1a3e8c', pattern: 'sevron', prestige: 4, city: 'Lyon' },
    { id: 'dogues', name: 'Lille Dogues', short: 'DOG', league: 'fra', rating: 76, c1: '#e01e13', c2: '#1b2a4e', pattern: 'duz', prestige: 3, city: 'Lille' },
    { id: 'sangetor', name: 'Lens Sang et Or', short: 'LNS', league: 'fra', rating: 74, c1: '#ffe500', c2: '#e30613', pattern: 'dikey', prestige: 3, city: 'Lens' },
    { id: 'aiglons', name: 'Nice Aiglons', short: 'NIC', league: 'fra', rating: 73, c1: '#e30613', c2: '#111111', pattern: 'dikey', prestige: 3, city: 'Nice' },
    { id: 'rougenoir', name: 'Rennes Rouge-Noir', short: 'REN', league: 'fra', rating: 70, c1: '#e13327', c2: '#111111', pattern: 'yarim', prestige: 3, city: 'Rennes' },
  ],

  CUPS: [
    { id: 'trcup', name: 'Türkiye Kupası', country: 'TR', leagues: ['tr1', 'tr2'] },
    { id: 'encup', name: 'İngiltere Kupası', country: 'EN', leagues: ['eng'] },
    { id: 'escup', name: 'İspanya Kral Kupası', country: 'ES', leagues: ['esp'] },
    { id: 'itcup', name: 'İtalya Kupası', country: 'IT', leagues: ['ita'] },
    { id: 'decup', name: 'Almanya Kupası', country: 'DE', leagues: ['ger'] },
    { id: 'frcup', name: 'Fransa Kupası', country: 'FR', leagues: ['fra'] },
    // kıta kupaları: finaller tarafsız statta, stat her sezon listeden seçilir
    { id: 'ucl', name: 'Şampiyonlar Ligi', country: 'EU', euro: true, size: 16,
      finals: ['Wembley · Londra', 'Allianz Arena · Münih', 'Atatürk Olimpiyat · İstanbul', 'Metropolitano · Madrid', 'San Siro · Milano', 'Puskás Aréna · Budapeşte', 'Stade de France · Paris', 'Estádio da Luz · Lizbon'] },
    { id: 'uel', name: 'Avrupa Ligi', country: 'EU', euro: true, size: 8,
      finals: ['Aviva Stadium · Dublin', 'San Mamés · Bilbao', 'Puskás Aréna · Budapeşte', 'Şükrü Saracoğlu · İstanbul', 'Johan Cruijff ArenA · Amsterdam', 'Olympiastadion · Berlin', 'Estadio de la Cerámica · Villarreal', 'Stadio Olimpico · Roma'] },
  ],

  NATIONS: [
    { id: 'TR', name: 'Türkiye', c1: '#e30a17', c2: '#ffffff', rating: 76 },
    { id: 'ES', name: 'İspanya', c1: '#c60b1e', c2: '#ffc400', rating: 87 },
    { id: 'AR', name: 'Arjantin', c1: '#75aadb', c2: '#ffffff', rating: 87 },
    { id: 'FR', name: 'Fransa', c1: '#1b3f8b', c2: '#ffffff', rating: 86 },
    { id: 'BR', name: 'Brezilya', c1: '#ffdf00', c2: '#009c3b', rating: 85 },
    { id: 'EN', name: 'İngiltere', c1: '#ffffff', c2: '#1d2b5a', rating: 85 },
    { id: 'PT', name: 'Portekiz', c1: '#c8102e', c2: '#046a38', rating: 84 },
    { id: 'DE', name: 'Almanya', c1: '#ffffff', c2: '#111111', rating: 83 },
    { id: 'NL', name: 'Hollanda', c1: '#f36c21', c2: '#ffffff', rating: 82 },
    { id: 'IT', name: 'İtalya', c1: '#0066b3', c2: '#ffffff', rating: 82 },
    { id: 'BE', name: 'Belçika', c1: '#e30613', c2: '#111111', rating: 80 },
    { id: 'HR', name: 'Hırvatistan', c1: '#ffffff', c2: '#e30613', rating: 79 },
    { id: 'MA', name: 'Fas', c1: '#c1272d', c2: '#006233', rating: 79 },
    { id: 'UY', name: 'Uruguay', c1: '#5cbfeb', c2: '#111111', rating: 78 },
    { id: 'JP', name: 'Japonya', c1: '#0a2a8a', c2: '#ffffff', rating: 77 },
    { id: 'US', name: 'ABD', c1: '#ffffff', c2: '#0a3161', rating: 75 },
  ],

  INTL: [
    { id: 'euro', name: 'Avrupa Şampiyonası', every: 4, offset: 0 },
    { id: 'world', name: 'Dünya Kupası', every: 4, offset: 2 },
  ],

  FIRST_NAMES: {
    TR: ['Emre', 'Burak', 'Mert', 'Can', 'Kaan', 'Arda', 'Yusuf', 'Ömer', 'Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Hakan',
      'Serkan', 'Onur', 'Barış', 'Cem', 'Deniz', 'Efe', 'Eren', 'Furkan', 'Gökhan', 'Halil', 'İbrahim', 'İsmail', 'Kerem',
      'Kubilay', 'Murat', 'Oğuz', 'Ozan', 'Recep', 'Sinan', 'Tolga', 'Uğur', 'Umut', 'Volkan', 'Yiğit', 'Batuhan', 'Berk',
      'Doğukan', 'Enes', 'Taha', 'Selim', 'Alper', 'Tuna', 'Emir', 'Çağan', 'Şükrü', 'Görkem', 'Erdem'],
    EN: ['Jack', 'Harry', 'Oliver', 'George', 'Charlie', 'James', 'Thomas', 'William', 'Daniel', 'Joe', 'Sam', 'Ben',
      'Luke', 'Ryan', 'Callum', 'Lewis', 'Josh', 'Kieran', 'Connor', 'Liam', 'Nathan', 'Tom', 'Alfie', 'Archie', 'Reece', 'Jamie'],
    ES: ['Pablo', 'Javier', 'Sergio', 'Alejandro', 'Daniel', 'Adrián', 'Álvaro', 'David', 'Diego', 'Mario', 'Iván', 'Rubén',
      'Carlos', 'Hugo', 'Marcos', 'Raúl', 'Jorge', 'Íker', 'Unai', 'Gonzalo', 'Víctor', 'Alberto', 'Nacho', 'Pedro', 'Manu', 'Óscar'],
    IT: ['Marco', 'Luca', 'Andrea', 'Francesco', 'Alessandro', 'Matteo', 'Lorenzo', 'Davide', 'Simone', 'Federico', 'Riccardo',
      'Stefano', 'Giuseppe', 'Antonio', 'Giovanni', 'Nicolò', 'Gabriele', 'Tommaso', 'Pietro', 'Daniele', 'Fabio', 'Emanuele',
      'Mattia', 'Edoardo', 'Filippo', 'Samuele'],
    DE: ['Lukas', 'Leon', 'Jonas', 'Finn', 'Paul', 'Felix', 'Tim', 'Jan', 'Niklas', 'Max', 'Moritz', 'Julian', 'Tobias',
      'Florian', 'Sebastian', 'Philipp', 'Kevin', 'Dennis', 'Marco', 'Fabian', 'Lennart', 'Nico', 'Elias', 'Benedikt', 'Jannik', 'Malte'],
    FR: ['Lucas', 'Hugo', 'Théo', 'Nathan', 'Louis', 'Enzo', 'Mathis', 'Tom', 'Clément', 'Maxime', 'Antoine', 'Julien',
      'Alexandre', 'Thomas', 'Romain', 'Quentin', 'Bastien', 'Florian', 'Yanis', 'Rayan', 'Mehdi', 'Baptiste', 'Adrien',
      'Corentin', 'Valentin', 'Jules', 'Raphaël'],
  },

  LAST_NAMES: {
    TR: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan', 'Doğan',
      'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Erdem', 'Korkmaz', 'Güneş', 'Bulut',
      'Aksoy', 'Keskin', 'Tekin', 'Uçar', 'Ateş', 'Bozkurt', 'Karaca', 'Sarı', 'Taş', 'Coşkun', 'Duman', 'Akın', 'Toprak',
      'Ekinci', 'Avcı', 'Güler', 'Tunç', 'Karataş', 'Akbulut', 'Erdoğdu', 'Sönmez', 'Çakır', 'Kocabaş'],
    EN: ['Smith', 'Jones', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Thomas', 'Johnson', 'Roberts', 'Walker', 'Wright',
      'Robinson', 'Thompson', 'White', 'Hughes', 'Edwards', 'Green', 'Hall', 'Wood', 'Harris', 'Clarke', 'Jackson', 'Turner',
      'Hill', 'Cooper', 'Ward', 'Morris'],
    ES: ['García', 'Martínez', 'López', 'Sánchez', 'González', 'Rodríguez', 'Fernández', 'Pérez', 'Gómez', 'Martín',
      'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Navarro', 'Torres', 'Domínguez',
      'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Blanco', 'Molina'],
    IT: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno',
      'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana',
      'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferri'],
    DE: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Koch',
      'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann',
      'Lange', 'Werner', 'Krause', 'Lehmann', 'Köhler'],
    FR: ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon',
      'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard',
      'André', 'Mercier', 'Dupont', 'Lambert', 'Bonnet'],
  },

  // {p} oyuncu, {c} kulüp, {o} rakip, {n} sayı, {l} lig, {s} skor
  NEWS: {
    win: [
      '{c}, {o} karşısında {s} kazandı. Tribünlerde bayram havası!',
      'Üç puan geldi! {c} sahadan {s} galibiyetle ayrıldı, rakip {o} çaresiz kaldı.',
      '{l} ekibi {c}, {o} engelini {s} aştı. Soyunma odasında müzik hiç susmadı.',
      'Manşet hazır: "{c} durdurulamıyor!" Rakip {o} bu kez {s} yenildi.',
      '{o} maçı {s} bitti. {c} taraftarı stattan şarkılarla çıktı.',
      'Hücum hattı ateş püskürdü: {c} {s} kazandı, {o} savunması akşamı unutmak isteyecek.',
    ],
    loss: [
      'Kötü gün: {c}, {o} karşısında {s} kaybetti.',
      'Hüsran! {o} savunmamızı delik deşik etti. Skor: {s}.',
      'Teknik direktör maç sonu sessiz: {c} sahadan {s} mağlubiyetle ayrıldı.',
      'Taraftar ıslıkladı: {c} – {o} maçı {s} bitti, puanlar rakibe gitti.',
      'Yorumcular acımadı: "{c} bu maçta yoktu." Rakip {o} {s} kazandı.',
      'Otobüs sessizdi... {o} deplasmanından {s} yenilgiyle dönüldü.',
    ],
    draw: [
      '{c} ile {o} yenişemedi: {s}.',
      'Puanlar paylaşıldı. {c} – {o}: {s}.',
      'Bol pozisyonlu maçta kazanan çıkmadı: {s}. {c} bir puanla yetindi.',
      '"Bir puan da puandır" dedi kaptan. {c}, {o} ile {s} berabere kaldı.',
      'Direkler, kurtarışlar, iptal edilen gol... Sonuç yine de {s}.',
    ],
    hattrick: [
      'HAT-TRICK! {p}, {o} filelerini tam {n} kez havalandırdı!',
      'Maç topu eve gidiyor: {p}, {o} karşısında {n} gol attı!',
      '{p} şov yaptı! {c} formasıyla {n} gol, {o} savunması yerle bir.',
      'Sosyal medya tek bir ismi konuşuyor: {p}. Tek maçta {n} gol!',
      'Kaleci {p} görünce artık titriyor: {n} gol, bir gecede.',
    ],
    goal: [
      '{p} ağları buldu! {c}, {o} karşısında onun golüyle sevindi.',
      'Golcü {p} yine iş başında. Sezonun {n}. golü geldi.',
      'Bir gol, bir kutlama, bir efsane adayı: {p}.',
      '{p}, rakip {o} filelerini havalandırdı. Tribünler adını haykırdı.',
      'Ceza sahasında doğru yerde, doğru zamanda: {p} yine affetmedi.',
    ],
    motm: [
      'Maçın adamı seçildi: {p}! {o} karşısında sahanın her yerindeydi.',
      'Uzmanların notu tam: {p} maçın en iyisi seçildi.',
      '{c} teknik ekibi tek isim söyledi: {p}. Maçın oyuncusu ödülü onun.',
      'İstatistikler yalan söylemez: {p} bu maçın yıldızıydı.',
      'Rakip hoca bile tebrik etti: "{p} bugün başka bir seviyedeydi."',
    ],
    transferRumor: [
      'Kulis: {o} gözlemcileri {p} için tribündeydi!',
      'İddia: {o}, {p} için teklif hazırlıyor.',
      'Menajerler telefonda... {p} ile {o} arasında ilk temas kuruldu.',
      'Spor gazetesi yazdı: "{p} transferi yazın bir numaralı gündemi olacak."',
      '{o}, {p} transferini gündemine aldı.',
      'Havalimanında görüntülendi! {p} ile {o} arasında sıcak temas mı var?',
    ],
    injury: [
      'Kötü haber: {p} sakatlandı, yaklaşık {n} hafta sahalardan uzak kalacak.',
      '{c} sağlık ekibinden açıklama: {p} için {n} haftalık tedavi süreci başladı.',
      '{p} antrenmanda acı içinde yere yığıldı. Tahmini dönüş: {n} hafta.',
      'Talihsizlik! {p} sakatlığı nedeniyle {n} hafta yok.',
      'Taraftarlardan {p} için "geçmiş olsun" kampanyası. Hedef: {n} hafta sonra sahalara dönüş.',
    ],
    promotion: [
      'YÜKSELDİK! {c} yeni sezonda {l} sahnesinde!',
      'Kutlamalar sabaha kadar sürdü: {c} artık bir üst ligde.',
      'Yükselme kesinleşti! {p} ve arkadaşları kulüp tarihine geçti.',
      'Üstü açık otobüs hazır: {c} yeni sezonu {l} ile karşılayacak.',
      'Şehirde korna sesleri: {c} bir basamak daha yukarıda!',
    ],
    relegation: [
      'Kara gün: {c} bir alt lige düştü.',
      'Gözyaşları... {c} küme düştü, yeni sezonda {l} mücadelesi verecek.',
      'Yönetime istifa çağrısı: {c} ligde tutunamadı.',
      '"Döneceğiz" pankartları asıldı. {c} düştü ama taraftar takımını yalnız bırakmadı.',
    ],
    title: [
      'ŞAMPİYON {c}! {l} kupası müzeye gidiyor.',
      '{c} sezonu zirvede bitirdi! {p} kupayı havaya kaldırdı.',
      'Şehir meydanı doldu taştı: {c}, {l} şampiyonu!',
      'Tarihi sezon: {c} {n} puanla şampiyonluğa ulaştı.',
      'Konfeti yağmuru! {p}: "Bu kupa bu şehrin hakkıydı."',
    ],
    cupWin: [
      'Kupa bizim! {c} finalde {o} karşısında {s} kazandı.',
      '{p} kupayı öptü: {c}, {o} engelini aşarak kupanın sahibi oldu.',
      'Final düdüğü çaldı, {c} kupaya uzandı! Skor: {s}.',
      'Kupa gecesi: {c} oyuncuları {o} karşısında tarih yazdı.',
    ],
    debut: [
      '{p}, {c} formasıyla ilk kez sahaya çıktı!',
      'Kariyerinde ilk resmi maç: {p}, {o} karşısında forma giydi.',
      'Yeni yüz: {p} ilk dakikalarını aldı. Heyecanı gözlerinden okunuyordu.',
      'Tribünler yeni oyuncuyu alkışladı: {p} sahneye çıktı.',
    ],
    nationalCall: [
      'Milli davet! {p}, aday kadroda.',
      'Teknik direktörden sürpriz: {p} milli takıma çağrıldı.',
      'Ülkesini temsil edecek: {p} milli takım kadrosunda.',
      '{p} için büyük gün: Milli takım kampından telefon geldi.',
      'Federasyon açıkladı: {p} kamp kadrosunda. Ailesi gözyaşlarını tutamadı.',
    ],
    benched: [
      '{p} bu hafta yedek kulübesinde başladı. Formda düşüş mü?',
      'Teknik direktör tercihini yaptı: {p} ilk 11\'de yok.',
      'Kulübede sabırsızlık: {p} süre bekliyor.',
      'Yorumcular soruyor: {p} neden oynamıyor?',
    ],
    contract: [
      'İmzalar atıldı! {p}, {c} ile {n} yıllık sözleşme imzaladı.',
      '{c} resmi açıklamayı yaptı: {p} artık kadromuzda.',
      '{p} ve {c} anlaştı. Sözleşme süresi: {n} yıl.',
      'Kulüp kameralarına konuşan {p}: "Buraya tarih yazmaya geldim."',
      'Forma basıldı, fotoğraflar çekildi: {p} resmen {c} oyuncusu.',
    ],
    retirement: [
      'Bir devrin sonu: {p} kramponlarını astı.',
      '{p} veda maçında gözyaşlarını tutamadı. Kariyeri boyunca {n} gol attı.',
      'Futbol dünyası ayakta: {p} emekliliğini açıkladı.',
      '"Teşekkürler futbol." {p} profesyonel kariyerine nokta koydu.',
    ],
    award: [
      '{p} ödül gecesinin yıldızıydı! Vitrine yeni bir parça.',
      'Smokin giydi, sahneye çıktı, ödülü aldı: {p}.',
      '{l} jürisinin tercihi {p} oldu. Salon ayakta alkışladı.',
      '{p}: "Bu ödül takım arkadaşlarımın." Mütevazı yıldız alkış topladı.',
    ],
    trialPass: [
      'Seçmeler sonuçlandı: {p}, kulüplerin dikkatini çekti!',
      'Hoca tek cümle kurdu: "Bu çocukta iş var." {p} seçmeleri geçti.',
      'Mahalle sahasından kulübe: {p} ilk sözleşmesine yaklaşıyor.',
      'Gözlemciler {p} için olumlu rapor verdi.',
    ],
    trialFail: [
      'Bu sefer olmadı: {p}, seçmelerde istediği sonucu alamadı.',
      'Teknik ekip "biraz daha gelişmeli" dedi. {p} için yeni bir kapı aranıyor.',
      'Hayal kırıklığı ama son değil: {p} başka seçmelere hazırlanıyor.',
      'Seçmeler {p} için zor geçti. Ama büyük kariyerler de reddedilerek başlar.',
    ],
    birthday: [
      'İyi ki doğdun {p}! Bugün tam {n} yaşına girdi.',
      'Soyunma odasında pasta sürprizi: {p} {n} yaşında!',
      '{c} ailesi {p} için doğum günü kutlaması yaptı. Mum sayısı: {n}.',
      'Bir yaş daha, bir hedef daha: {p} {n} yaşına bastı.',
    ],
  },

  MANAGER: {
    praise: [
      'Son haftalarda harikasın evlat. Böyle devam et.',
      'Antrenmandaki enerjin bütün takıma yayılıyor, farkındayım.',
      'Maç analizinde senin koşu haritana bakıp gülümsedim. Aynen devam!',
      'Seni bu kulübe getirmekle ne kadar doğru yaptığımızı kanıtlıyorsun.',
      'Yönetim kurulunda adın geçti. Merak etme, iyi anlamda!',
    ],
    warn: [
      'Son maçlarda seni tanıyamadım. Kafan nerede?',
      'Antrenmana geç kalıyorsun. Bir dahakine maçı kulübeden izlersin.',
      'Pozisyonunu koruman lazım. Takım bir bütün, tek başına oynayamazsın.',
      'Formun düşüyor. Bu hafta ekstra çalışmanı bekliyorum.',
      'Basına konuşmadan önce bir düşün. Soyunma odası her şeyi okuyor.',
    ],
    drop: [
      'Bu hafta kadroda yoksun. Kendini toparla, sonra konuşuruz.',
      'Kararımı verdim: bir süre dinlenip kafanı toplayacaksın.',
      'Takımın ihtiyacı başka. Bu maçı tribünden izleyeceksin.',
      'Disiplin her şeyden önce gelir. Bu hafta kadro dışısın.',
    ],
    start: [
      'Hafta sonu ilk 11\'desin. Sana güveniyorum.',
      'Formayı hak ettin. Sahaya çık ve göster.',
      'Bu maç senin maçın olabilir. Baştan başlıyorsun.',
      'Rakibin savunması yavaş, senin hızına ihtiyacım var. İlk 11\'desin.',
      'Isınmayı ciddiye al, ilk düdükle birlikte sahadasın.',
    ],
    newRole: [
      'Yeni rolün hayırlı olsun. Sorumluluğun da arttı, unutma.',
      'Artık takımın önemli parçalarından birisin. Rolünü güncelledik.',
      'Kaptanlık bandına bir adım daha yaklaştın. Yeni rolünle tanış.',
      'Performansın göz ardı edilemezdi. Kadrodaki yerin değişti.',
    ],
  },

  // Cevap kuralı (tests/career.test.js denetler): her cevapta en az bir artı ve bir eksi var, hiçbir cevap
  // başka bir cevaptan her yönden kötü değil. Cevaplar toplamla değil hangi değeri büyüttükleriyle ayrılır:
  // hoca (trust), medya/taraftar (fame), kendin (morale), vücut (fitness), cüzdan (wage).
  PRESS: [
    { q: 'Derbi öncesi rakip hakkında ne düşünüyorsun?', tags: ['derby'], a: [
      { t: 'Saygı duyuyoruz ama sahada ezeceğiz.', morale: 2, trust: -3, fame: 5 },
      { t: 'Güçlü bir takım. Kendi oyunumuza odaklanıyoruz.', morale: 1, trust: 5, fame: -2 },
      { t: 'Derbi derbidir, form durumu sayılmaz. Ter dökeceğiz.', morale: 4, trust: 2, fame: -1 } ] },
    { q: 'Derbide rakip taraftarın tezahüratları seni etkiler mi?', tags: ['derby'], a: [
      { t: 'Ne kadar bağırırlarsa o kadar motive olurum.', morale: 3, trust: -2, fame: 5 },
      { t: 'Kulaklarımı kapatıp topa odaklanırım.', morale: 1, trust: 4, fame: -1 },
      { t: 'Açıkçası biraz geriliyorum, ama bu normal.', morale: 4, trust: 1, fame: -2 } ] },
    { q: 'Derbiyi kazanan gol atarsan nasıl sevineceksin?', tags: ['derby'], a: [
      { t: 'Rakip tribünün önüne koşarım, sözüm söz!', morale: 3, trust: -4, fame: 6 },
      { t: 'Takım arkadaşlarıma koşarım, o gol hepimizin.', morale: 2, trust: 4, fame: -1 },
      { t: 'Önce golü atalım, sevinci sonra düşünürüz.', morale: -1, trust: 5, fame: 0 } ] },
    { q: 'Bu ağır yenilginin sebebi neydi sence?', tags: ['loss'], a: [
      { t: 'Hepimiz kötüydük, ben de dahil. Özür dileriz.', morale: -2, trust: 5, fame: 1 },
      { t: 'Hakem kararları maçın kaderini değiştirdi.', morale: 2, trust: -2, fame: 4 },
      { t: 'Taktik olarak rakibe uyum sağlayamadık.', morale: 3, trust: -3, fame: 2 } ] },
    { q: 'Taraftar ıslıkladı. Onlara ne söylemek istersin?', tags: ['loss'], a: [
      { t: 'Haklılar. Sahada cevap vereceğiz.', morale: -1, trust: 4, fame: 2 },
      { t: 'Zor günlerde destek bekliyorduk açıkçası.', morale: 4, trust: 1, fame: -3 },
      { t: 'Islık da sevgiden gelir. Bizi uyandırdılar.', morale: 1, trust: -1, fame: 4 } ] },
    { q: 'Üst üste kayıplar... Teknik direktöre güveniniz sürüyor mu?', tags: ['loss'], a: [
      { t: 'Sonuna kadar. Hocamızın arkasındayız.', morale: 0, trust: 6, fame: -2 },
      { t: 'Bunu yönetim değerlendirir, ben futbolcuyum.', morale: 4, trust: -1, fame: -1 },
      { t: 'Bazı şeylerin değişmesi gerektiği ortada.', morale: 1, trust: -6, fame: 6 } ] },
    { q: 'Harika bir galibiyet! Bu performansın sırrı neydi?', tags: ['win'], a: [
      { t: 'Takım ruhu. Herkes birbiri için koştu.', morale: 2, trust: 4, fame: -1 },
      { t: 'Bütün hafta bu maça çalıştık, plan tuttu.', morale: -1, trust: 5, fame: 1 },
      { t: 'Bugün durdurulamazdım, bunu herkes gördü.', morale: 4, trust: -3, fame: 5 } ] },
    { q: 'Bu galibiyetle zirve yarışında iddialı mısınız?', tags: ['win'], a: [
      { t: 'Şampiyonluk hedefimiz, saklamıyoruz!', morale: 3, trust: -2, fame: 4 },
      { t: 'Maç maç bakıyoruz, hayal kurmak için erken.', morale: 1, trust: 5, fame: -2 },
      { t: 'Biz yarışta değiliz, yarışı biz belirliyoruz.', morale: 2, trust: -4, fame: 6 } ] },
    { q: 'Maç sonu dans eden videon viral oldu. Ne diyorsun?', tags: ['win', 'general'], a: [
      { t: 'Bir dahakine koreografi daha da sağlam olacak!', morale: 3, trust: -3, fame: 6 },
      { t: 'Anlık bir sevinçti, odak futbolda.', morale: -1, trust: 4, fame: 1 },
      { t: 'Arkadaşlar zorladı, ben masumum!', morale: 4, trust: -1, fame: 2 } ] },
    { q: 'Başka kulüplerle adın anılıyor. Ayrılık mı yakın?', tags: ['transfer'], a: [
      { t: 'Burada mutluyum, sözleşmeme saygılıyım.', morale: 1, trust: 5, fame: -2 },
      { t: 'Futbolda her şey olabilir, kapılar açık.', morale: 1, trust: -4, fame: 5 },
      { t: 'Menajerim konuşur, ben sahada konuşurum.', morale: 3, trust: -1, fame: 1 } ] },
    { q: 'Büyük bir Avrupa kulübünün ilgisi seni heyecanlandırıyor mu?', tags: ['transfer'], a: [
      { t: 'Kim heyecanlanmaz ki? Hayalim orada oynamak.', morale: 4, trust: -5, fame: 5 },
      { t: 'Gurur verici ama aklım bir sonraki maçta.', morale: 1, trust: 4, fame: -1 },
      { t: 'Haberleri okumuyorum, ilgi beni ilgilendirmiyor.', morale: 3, trust: 1, fame: -2 } ] },
    { q: 'Kulübün sana yeni sözleşme önerdiği konuşuluyor. Doğru mu?', tags: ['transfer'], a: [
      { t: 'Görüşmeler olumlu, yakında imza atarız.', morale: 1, trust: 5, fame: -1 },
      { t: 'Doğru teklif gelirse düşünürüm.', morale: 1, trust: -4, fame: 4 },
      { t: 'Sözleşme konuşmak için doğru zaman değil.', morale: 3, trust: 1, fame: -2 } ] },
    { q: 'Bu yaşta bu kadar ilgiyi nasıl yönetiyorsun?', tags: ['young'], a: [
      { t: 'Ailem ayaklarımı yere bastırıyor.', morale: 3, trust: 3, fame: -1 },
      { t: 'Açıkçası keyfini çıkarıyorum!', morale: 4, trust: -3, fame: 4 },
      { t: 'Telefonumu kapatıp antrenmana odaklanıyorum.', morale: 0, trust: 5, fame: -2 } ] },
    { q: 'Kendini hangi efsaneye benzetiyorsun?', tags: ['young'], a: [
      { t: 'Kimseye benzemek istemiyorum, kendi yolumu çizeceğim.', morale: 4, trust: -1, fame: 2 },
      { t: 'Daha çok erken, önce kadroda kalıcı olayım.', morale: 0, trust: 5, fame: -2 },
      { t: 'Birkaç yıl sonra çocuklar bana benzemek isteyecek.', morale: 2, trust: -4, fame: 6 } ] },
    { q: 'Altyapıdan gelen genç bir oyuncu olarak hedefin ne?', tags: ['young'], a: [
      { t: 'Bu kulübün kaptanı olmak.', morale: 2, trust: 4, fame: -1 },
      { t: 'Avrupa\'nın en büyük sahnelerinde oynamak.', morale: 2, trust: -3, fame: 5 },
      { t: 'Her antrenmanda bir adım daha iyi olmak.', morale: -1, trust: 5, fame: 0 } ] },
    { q: 'Milli takım formasını giymek sana ne ifade ediyor?', tags: ['national'], a: [
      { t: 'Hayatımın en büyük onuru. Tarifi yok.', morale: 3, trust: -1, fame: 4 },
      { t: 'Büyük sorumluluk; hakkını vermeye çalışacağım.', morale: 1, trust: 4, fame: -1 },
      { t: 'Kulübümdeki performansımın doğal sonucu.', morale: 2, trust: 3, fame: -2 } ] },
    { q: 'Turnuvada hedefiniz ne kadar yüksek?', tags: ['national'], a: [
      { t: 'Kupayı almaya geldik, başka hedef yok!', morale: 2, trust: -2, fame: 5 },
      { t: 'Gruptan çıkmak ilk adım, sonra bakarız.', morale: 1, trust: 4, fame: -2 },
      { t: 'Milletimizi gururlandırmak istiyoruz.', morale: 4, trust: -1, fame: 2 } ] },
    { q: 'Milli takımda yedek kalmak seni üzdü mü?', tags: ['national'], a: [
      { t: 'Kadroda olmak bile büyük şeref.', morale: -1, trust: 4, fame: 1 },
      { t: 'Elbette üzüldüm, şansımı bekliyorum.', morale: 3, trust: 1, fame: -1 },
      { t: 'Bence oynamam gerekiyordu, hoca da bunu biliyor.', morale: 1, trust: -5, fame: 5 } ] },
    { q: 'Maçlar arasında boş zamanında ne yapıyorsun?', tags: ['general'], a: [
      { t: 'Oyun oynuyorum, takımda kimse beni yenemiyor!', morale: 2, trust: -1, fame: 4 },
      { t: 'Ailemle vakit geçiriyorum, en iyi dinlenme bu.', morale: 4, trust: 1, fame: -1 },
      { t: 'Maç videoları izliyorum, futbol hep aklımda.', morale: -1, trust: 5, fame: 0 } ] },
    { q: 'Sosyal medyada eleştirilere nasıl yaklaşıyorsun?', tags: ['general'], a: [
      { t: 'Okumuyorum bile. Sahada konuşuyorum.', morale: 1, trust: 4, fame: -2 },
      { t: 'Bazen haklılar, bazen eğleniyorum.', morale: 3, trust: -1, fame: 2 },
      { t: 'Cevap veriyorum, kimse beni ezemez!', morale: 1, trust: -4, fame: 6 } ] },
    { q: 'Takım içinde en çok kiminle anlaşıyorsun?', tags: ['general'], a: [
      { t: 'Herkesle iyiyiz, burası bir aile.', morale: 1, trust: 4, fame: -1 },
      { t: 'Kaptanımız bana ağabeylik yapıyor.', morale: 3, trust: 3, fame: -1 },
      { t: 'Malzemeci abi! Asıl yıldız o.', morale: 3, trust: -1, fame: 4 } ] },
    { q: 'Hafta sonu zorlu bir deplasman var. Beklentin ne?', tags: ['general'], a: [
      { t: 'Üç puanla döneceğiz, söz.', morale: 2, trust: -2, fame: 4 },
      { t: 'Zor bir maç, sabırlı oynamamız gerek.', morale: 0, trust: 5, fame: -2 },
      { t: 'Deplasman, ev sahibi fark etmez. Top yuvarlak.', morale: 4, trust: 1, fame: -1 } ] },
    { q: 'Sakatlıktan sonra kendini nasıl hissediyorsun?', tags: ['general'], a: [
      { t: 'Eskisinden de güçlüyüm, merak etmeyin.', morale: 3, trust: -2, fame: 3 },
      { t: 'Ritmi yakalamam biraz zaman alacak.', morale: -1, trust: 5, fame: -1 },
      { t: 'Sağlık ekibimize teşekkür ederim, harika iş çıkardılar.', morale: 3, trust: 2, fame: -1 } ] },
    { q: 'Gol sevincinin bir anlamı var mı?', tags: ['general', 'win'], a: [
      { t: 'Mahalledeki çocuklara selam. Oradan geldim.', morale: 1, trust: -1, fame: 5 },
      { t: 'Ailemize özel bir işaret, sır olarak kalsın.', morale: 4, trust: 1, fame: -1 },
      { t: 'Yok, o an ne gelirse yapıyorum!', morale: 3, trust: -2, fame: 3 } ] },
    { q: 'Kupada alt lig ekibiyle eşleştiniz. Hafife alır mısınız?', tags: ['general'], a: [
      { t: 'Asla. Kupa sürprizlere açıktır.', morale: -1, trust: 5, fame: 0 },
      { t: 'Kadro farkı ortada, rahat geçeriz.', morale: 3, trust: -4, fame: 4 },
      { t: 'Onlar için final maçı; biz de öyle oynayacağız.', morale: 2, trust: 3, fame: -1 } ] },
    { q: 'Hakem kararı yüzünden puan kaybettiniz. Yorumun?', tags: ['loss', 'draw'], a: [
      { t: 'Görüntüler ortada, herkes gördü.', morale: 1, trust: -2, fame: 4 },
      { t: 'Hakemi değil kendimizi sorgulamalıyız.', morale: -1, trust: 5, fame: 0 },
      { t: 'Yorum yapmayacağım, ceza almak istemem.', morale: 3, trust: 1, fame: -2 } ] },
    { q: 'Beraberlik sonrası soyunma odasında hava nasıl?', tags: ['draw'], a: [
      { t: 'Kızgınız, bu maçı kazanmalıydık.', morale: 1, trust: 4, fame: -1 },
      { t: 'Bir puan bizim için değerli.', morale: 4, trust: -1, fame: -1 },
      { t: 'Bazı arkadaşlar bugün yeterince koşmadı.', morale: 1, trust: -5, fame: 5 } ] },
    { q: 'Kariyerinin sonunda nasıl hatırlanmak istersin?', tags: ['general'], a: [
      { t: 'Her topa canını veren adam olarak.', morale: 2, trust: 4, fame: -1 },
      { t: 'Kupalarla, rekorlarla, efsane olarak!', morale: 3, trust: -2, fame: 5 },
      { t: 'İyi bir takım arkadaşı olarak, bu yeter.', morale: 1, trust: 5, fame: -2 } ] },
  ],

  // wage: haftalık maaşın katı (eksi = harcama, artı = kazanç); mesaj gelirken euroya çevrilir
  EVENTS: [
    { id: 'party', title: 'Doğum Günü Partisi', body: 'Takım arkadaşın maçtan iki gün önce büyük bir parti veriyor. Bütün takım orada olacak.', a: [
      { t: 'Gidip sabaha kadar eğlen', morale: 7, trust: -4, fame: 3, fitness: -10 },
      { t: 'Kısa bir uğra, erkenden çık', morale: 3, trust: 2, fitness: -3 },
      { t: 'Kibarca reddet, evde dinlen', morale: -3, trust: 3, fitness: 5 } ] },
    { id: 'charity', title: 'Hastane Ziyareti', body: 'Kulüp, çocuk hastanesine bir ziyaret düzenliyor. Gönüllü oyuncu aranıyor.', a: [
      { t: 'Hemen katıl, forma da imzala', morale: 4, fame: 4, fitness: -3 },
      { t: 'Bağış yap ama gitme', morale: 2, trust: 1, fame: 2, wage: -2 },
      { t: 'Bu hafta yoğunum, pas geç', trust: 1, fame: -3, fitness: 3 } ] },
    { id: 'ad', title: 'Reklam Teklifi', body: 'Bir enerji içeceği markası seni reklam yüzü yapmak istiyor. Çekim antrenman gününe denk geliyor.', a: [
      { t: 'Kabul et, para paradır', trust: -4, fame: 4, wage: 4 },
      { t: 'Antrenman sonrasına kaydırmalarını iste', fame: 2, fitness: -4, wage: 2 },
      { t: 'Reddet, şimdi futbol zamanı', trust: 4, fame: -1 } ] },
    { id: 'fan', title: 'Hayran Mektubu', body: 'Bir çocuk sana el yazısıyla mektup göndermiş: "Büyüyünce senin gibi olacağım."', a: [
      { t: 'İmzalı forma ile cevap ver', morale: 5, fame: 2, wage: -1 },
      { t: 'Sosyal medyada paylaş', morale: 1, trust: -1, fame: 5 },
      { t: 'Mektubu çerçeveletip odana as, kimseye söyleme', morale: 4, fame: -1 } ] },
    { id: 'rival', title: 'Kadroda Rekabet', body: 'Kulüp senin pozisyonuna yeni bir oyuncu aldı. Herkes ilk 11 savaşını konuşuyor.', a: [
      { t: 'Ekstra antrenmana kal, yerini koru', morale: 1, trust: 5, fitness: -6 },
      { t: 'Yeni gelene yardım et, kaynaşın', morale: 4, trust: -1, fame: 2 },
      { t: 'Hocaya gidip durumu sor', morale: 5, trust: -2 } ] },
    { id: 'interview', title: 'Televizyon Programı', body: 'Popüler bir spor programı seni canlı yayına çağırıyor. Program gece yarısına kadar sürüyor.', a: [
      { t: 'Git, esprili ol, şov yap', morale: 2, trust: -2, fame: 7, fitness: -4 },
      { t: 'Telefonla bağlan, kısa tut', morale: 2, fame: 3, fitness: -1 },
      { t: 'Reddet', trust: 3, fame: -2, fitness: 2 } ] },
    { id: 'injuryscare', title: 'Bilekte Ağrı', body: 'Antrenman sonrası ayak bileğinde hafif bir sızı var. Maç yaklaşıyor.', a: [
      { t: 'Sağlık ekibine hemen göster', morale: -2, trust: 3, fitness: 5 },
      { t: 'Buz koy, kimseye söyleme', morale: 2, trust: 2, fitness: -6 },
      { t: 'Özel fizyoterapiste git', morale: 1, fitness: 8, wage: -2 } ] },
    { id: 'family', title: 'Aile Ziyareti', body: 'Ailen hafta sonu şehre geliyor. Annen en sevdiğin yemeği yapacağını söyledi.', a: [
      { t: 'Bütün günü onlarla geçir', morale: 7, trust: -2, fitness: 2 },
      { t: 'Maça bilet al, tribünden izlesinler', morale: 5, fame: 2, wage: -1 },
      { t: 'Kamp nedeniyle ertelemelerini iste', morale: -3, trust: 4, fitness: 1 } ] },
    { id: 'hometown', title: 'Memleket Sahası', body: 'Çocukluğunun geçtiği mahalle sahası yıkılmak üzere. Mahalleli senden destek istiyor.', a: [
      { t: 'Sahanın yenilenmesini finanse et', morale: 6, fame: 5, wage: -4 },
      { t: 'Sosyal medyada kampanya başlat', morale: 2, trust: -2, fame: 5 },
      { t: 'Sezon sonu yardım edeceğine söz ver, şimdi maça odaklan', morale: -2, trust: 4, fame: -1 } ] },
    { id: 'gossip', title: 'Magazin Manşeti', body: 'Bir magazin dergisi seni gece kulübünde gördüğünü iddia ediyor. Aslında evdeydin!', a: [
      { t: 'Yalanlama yap, avukatını devreye sok', trust: 3, fame: 2, wage: -2 },
      { t: 'Esprili bir paylaşımla dalga geç', morale: 2, trust: -2, fame: 5 },
      { t: 'Hiç umursama', morale: 4, fame: -2 } ] },
    { id: 'captain', title: 'Kaptanın Tavsiyesi', body: 'Takım kaptanı seni yemeğe davet etti. Kariyerin hakkında konuşmak istiyor.', a: [
      { t: 'Can kulağıyla dinle', morale: 2, trust: 4, fitness: -2 },
      { t: 'Hesabı sen öde, gönlünü kazan', morale: 2, trust: 5, wage: -1 },
      { t: 'Kibarca reddet, erken yat', morale: 1, trust: -3, fitness: 3 } ] },
    { id: 'bet', title: 'Şüpheli Teklif', body: 'Tanımadığın biri maç hakkında "küçük bir bilgi" karşılığında para teklif ediyor.', a: [
      { t: 'Hemen kulübe ve federasyona bildir', morale: -3, trust: 6, fame: 4 },
      { t: 'Telefonu kapat, unut gitsin', morale: 3, trust: -1 } ] },
    { id: 'streamer', title: 'Yayıncı Daveti', body: 'Ünlü bir yayıncı seni canlı yayında kendisiyle futbol oyunu oynamaya çağırıyor.', a: [
      { t: 'Katıl ve onu ez!', morale: 3, trust: -1, fame: 5, fitness: -2 },
      { t: 'Katıl ama kibarca kaybet', trust: 2, fame: 3, fitness: -1 },
      { t: 'Zamanım yok', trust: 2, fame: -2, fitness: 3 } ] },
    { id: 'diet', title: 'Beslenme Uyarısı', body: 'Kulüp diyetisyeni yağ oranının arttığını söylüyor. Tatlı krizlerin fark edilmiş.', a: [
      { t: 'Sıkı diyete başla', morale: -4, trust: 3, fitness: 6 },
      { t: 'Haftada bir kaçamak hakkı iste', morale: 2, trust: -1, fitness: 3 },
      { t: 'Baklava vazgeçilmezdir', morale: 6, trust: -2, fitness: -5 } ] },
    { id: 'youthcamp', title: 'Futbol Okulu', body: 'Yerel bir futbol okulu, çocuklarla bir gün geçirmeni istiyor.', a: [
      { t: 'Bütün gün çocuklarla top oyna', morale: 5, fame: 4, fitness: -4 },
      { t: 'Bir saatliğine uğra, imza dağıt', morale: 2, fame: 3, fitness: -1 },
      { t: 'Malzeme gönder', trust: 2, fame: 3, wage: -2 } ] },
    { id: 'storm', title: 'Taraftar Öfkesi', body: 'Kötü sonuçlardan sonra bir grup taraftar antrenman tesisinin önünde bekliyor.', a: [
      { t: 'Yanlarına git, dinle, konuş', morale: -3, trust: 2, fame: 4 },
      { t: 'Arka kapıdan çık', morale: 3, fame: -3 },
      { t: 'Kaptanla birlikte ortak açıklama yap', morale: -1, trust: 4, fame: 1 } ] },
    { id: 'car', title: 'Lüks Araba Kataloğu', body: 'Menajerin sana son model bir spor araba kataloğu attı: "Artık hak ettin!"', a: [
      { t: 'Hemen al, bir kere yaşıyoruz', morale: 6, trust: -2, fame: 4, wage: -12 },
      { t: 'Sade bir araba yeter', morale: 2, trust: 1, wage: -3 },
      { t: 'Ailene ev al', morale: 6, fame: 2, wage: -8 } ] },
    { id: 'rain', title: 'Sağanak Antrenman', body: 'Antrenman sahası çamur içinde. Hoca yine de ekstra koşu istiyor.', a: [
      { t: 'Çamurda herkesten fazla koş', morale: -1, trust: 5, fitness: -5 },
      { t: 'Normal tempoda tamamla', morale: 1, trust: 2, fitness: -1 },
      { t: 'Kapalı salona geçmeyi öner', morale: 2, trust: -3, fitness: 3 } ] },
    { id: 'tiktok', title: 'Viral Video', body: 'Antrenmanda attığın topuk golü bir milyon izlenmeyi geçti.', a: [
      { t: 'Benzer bir video daha çek', morale: 3, trust: -3, fame: 6 },
      { t: 'Takım arkadaşlarını etiketle', morale: 2, trust: 3, fame: -1 },
      { t: 'Odaklan, ilgiye kapılma', trust: 5, fame: -2 } ] },
    { id: 'sleep', title: 'Uykusuz Geceler', body: 'Son günlerde uyumakta zorlanıyorsun. Maç baskısı mı, kahve mi?', a: [
      { t: 'Uyku uzmanına görün', morale: 2, fitness: 6, wage: -1 },
      { t: 'Kahveyi bırak', morale: -2, fitness: 4 },
      { t: 'Gece maç izlemeye devam', morale: 3, trust: 1, fitness: -4 } ] },
  ],

  // Yaşam tarzı. cat: PERK_CATS kimliği. tier: basamaklı kategoride sıra (yenisi eskisinin yerini alır).
  // resale: satınca/yükseltince geri dönen pay. once: kalıcı, iptal edilemez. weekly < 0: haftalık gelir.
  // fx: xpMult, injuryMult, fitnessRegen (haftalık), moraleBase (moralin döndüğü taban +), fameTarget (popülerlik hedefi +),
  //     offerMult (sponsor teklif şansı çarpanı +), dealTries (pazarlık deneme hakkı +), legacy (Efsane Yolu puanı +)
  PERK_CATS: [
    { id: 'ev', name: 'Ev', tiered: true, base: 'Aile evinde kalıyorsun', short: 'Aile evi', desc: 'Tek bir evin olur; yenisini alınca eskisini satarsın.' },
    { id: 'ulasim', name: 'Ulaşım', tiered: true, base: 'Toplu taşımayla gidip geliyorsun', short: 'Toplu taşıma', desc: 'Tek bir aracın olur; yenisini alınca eskisini satarsın.' },
    { id: 'medya', name: 'Medya', tiered: true, base: 'Kendi telefonunla paylaşıyorsun', short: 'Kendi telefonun', desc: 'Görünürlüğün popülerlik hedefini yükseltir. Yenisi eskisinin yerini alır.' },
    { id: 'ekip', name: 'Kişisel Ekip', desc: 'Seninle çalışan uzmanlar. Hepsini birlikte tutabilirsin.' },
    { id: 'tesis', name: 'Sağlık & Tesis', desc: 'Evde kurduğun antrenman ve toparlanma alanları.' },
    { id: 'aile', name: 'Aile & Topluluk', desc: 'Kalıcı izler. Bir kez yapılır, geri alınmaz.' },
    { id: 'yatirim', name: 'Yatırım', desc: 'Para kazandıran işler. Her hafta gelir getirir.' },
  ],
  PERKS: [
    { id: 'studio', cat: 'ev', tier: 1, name: 'Kiralık Stüdyo', price: 1200, weekly: 15, resale: 0, desc: 'Ailenin evinden çıktın. Küçük ama senin.', fx: { moraleBase: 2 } },
    { id: 'flat', cat: 'ev', tier: 2, name: 'Kulübe Yakın 2+1', price: 9000, weekly: 70, resale: 0.5, desc: 'Antrenmana yürüyerek gidiyorsun; yolda yorulmuyorsun.', fx: { moraleBase: 4, fitnessRegen: 1 } },
    { id: 'residence', cat: 'ev', tier: 3, name: 'Rezidans Dairesi', price: 70000, weekly: 450, resale: 0.5, desc: 'Güvenlikli site, kapalı havuz, sessiz geceler.', fx: { moraleBase: 6, fitnessRegen: 2 } },
    { id: 'villa', cat: 'ev', tier: 4, name: 'Deniz Manzaralı Villa', price: 750000, weekly: 3500, resale: 0.5, desc: 'Sabah dalga sesiyle uyan. Huzur sahaya yansır, magazin de seni konuşur.', fx: { moraleBase: 9, fitnessRegen: 3, fameTarget: 3 } },

    { id: 'bike', cat: 'ulasim', tier: 1, name: 'Bisiklet', price: 250, weekly: 0, resale: 0.5, desc: 'Antrenmana pedal çevirerek git. Bacaklar zaten ısınmış olur.', fx: { fitnessRegen: 1 } },
    { id: 'hatch', cat: 'ulasim', tier: 2, name: 'İkinci El Araba', price: 3500, weekly: 25, resale: 0.5, desc: 'Biraz gıcırdıyor ama yağmurda ıslanmıyorsun.', fx: { moraleBase: 2 } },
    { id: 'suv', cat: 'ulasim', tier: 3, name: 'Elektrikli SUV', price: 40000, weekly: 200, resale: 0.5, desc: 'Sessiz, geniş, rahat. Deplasman dönüşlerinde arka koltukta uyuyabilirsin.', fx: { moraleBase: 3, fitnessRegen: 1 } },
    { id: 'car', cat: 'ulasim', tier: 4, name: 'Spor Araba', price: 220000, weekly: 1200, resale: 0.5, desc: 'Antrenmana stil sahibi bir girişle gel. Kameralar seni bekliyor.', fx: { moraleBase: 5, fameTarget: 3 } },
    { id: 'jet', cat: 'ulasim', tier: 5, name: 'Özel Jet', price: 3000000, weekly: 12000, resale: 0.5, desc: 'Deplasman yorgunluğuna son. Herkes senin jetini konuşuyor.', fx: { moraleBase: 6, fameTarget: 6, fitnessRegen: 3 } },

    { id: 'phone', cat: 'medya', tier: 1, name: 'Telefon & Tripod', price: 400, weekly: 0, resale: 0, desc: 'Antrenman videoları, maç sonu paylaşımları. Küçük ama düzenli.', fx: { fameTarget: 2 } },
    { id: 'creator', cat: 'medya', tier: 2, name: 'İçerik Üreticisi', price: 12000, weekly: 120, resale: 0, desc: 'Haftada iki video, iyi kurgu. Takipçin istikrarlı büyür.', fx: { fameTarget: 5 } },
    { id: 'social', cat: 'medya', tier: 3, name: 'Sosyal Medya Ajansı', price: 120000, weekly: 1000, resale: 0, desc: 'Kampanyalar, röportajlar, marka işbirlikleri. Adın her yerde.', fx: { fameTarget: 10, offerMult: 0.15 } },

    { id: 'boots', cat: 'ekip', name: 'Özel Krampon', price: 2500, weekly: 0, resale: 0, desc: 'Ayağına göre üretilmiş krampon. Daha iyi his, daha az burkulma.', fx: { injuryMult: -0.05, xpMult: 0.03 } },
    { id: 'diet', cat: 'ekip', name: 'Beslenme Uzmanı', price: 6000, weekly: 60, resale: 0, desc: 'Kişiye özel menü. Haftalık kondisyon toparlanması artar.', fx: { fitnessRegen: 3 } },
    { id: 'pt', cat: 'ekip', name: 'Kişisel Antrenör', price: 8000, weekly: 90, resale: 0, desc: 'Antrenman sonrası birebir çalışma. Gençken en çok bu işe yarar.', fx: { xpMult: 0.12 } },
    { id: 'sleepcoach', img: 'sleep', cat: 'ekip', name: 'Uyku Koçu', price: 15000, weekly: 100, resale: 0, desc: 'Düzenli uyku, ölçülen toparlanma. Maç haftası daha dinç uyanırsın.', fx: { fitnessRegen: 2, moraleBase: 1 } },
    { id: 'agent', cat: 'ekip', name: 'Kişisel Menajer', price: 20000, weekly: 150, resale: 0, desc: 'Markalarla o konuşur, pazarlıkta yanında oturur.', fx: { offerMult: 0.35, dealTries: 1 } },
    { id: 'physio', cat: 'ekip', name: 'Özel Fizyoterapist', price: 35000, weekly: 300, resale: 0, desc: 'Her maçtan sonra masaj ve kas bakımı.', fx: { injuryMult: -0.2, fitnessRegen: 2 } },
    { id: 'analyst', cat: 'ekip', name: 'Video Analisti', price: 45000, weekly: 400, resale: 0, desc: 'Her hareketin kare kare incelenir. Hatalarını daha çabuk düzeltirsin.', fx: { xpMult: 0.15 } },
    { id: 'psych', cat: 'ekip', name: 'Spor Psikoloğu', price: 60000, weekly: 450, resale: 0, desc: 'Baskı altında sakin kalmayı öğren. Kötü haftalardan çabuk toparlanırsın.', fx: { moraleBase: 5 } },

    { id: 'gym', cat: 'tesis', name: 'Ev Spor Salonu', price: 25000, weekly: 80, resale: 0.3, desc: 'Halter, koşu bandı, esneme alanı. Ekstra seans hep elinin altında.', fx: { xpMult: 0.05, fitnessRegen: 1 } },
    { id: 'cryo', cat: 'tesis', name: 'Kriyoterapi Odası', price: 600000, weekly: 3000, resale: 0.3, desc: 'Evinde kendi soğuk terapi odan. Yaş ilerledikçe kasların taze kalır.', fx: { injuryMult: -0.3, fitnessRegen: 3 } },

    { id: 'family', cat: 'aile', once: true, name: 'Ailene Ev Al', price: 60000, weekly: 0, desc: 'Seni sahalara getiren ailene bir ev. Hayatının en güzel imzası.', fx: { moraleBase: 4 } },
    { id: 'charity', cat: 'aile', once: true, name: 'Vakıf Kur', price: 400000, weekly: 1500, desc: 'Mahallendeki çocuklara burs ve forma. İnsanlar seni sahada da dışında da sever.', fx: { fameTarget: 6, moraleBase: 2 } },
    { id: 'academy', cat: 'aile', once: true, name: 'Futbol Akademisi', price: 2500000, weekly: 8000, desc: 'Adını taşıyan bir akademi. Futbolu bıraktığında da senden bahsedilir.', fx: { fameTarget: 5, legacy: 10 } },

    { id: 'cafe', cat: 'yatirim', name: 'Mahalle Kafesi', price: 30000, weekly: -300, resale: 0.6, desc: 'Eski mahallende bir kafe. Taraftarlar uğrar, kasa her hafta döner.', fx: {} },
    { id: 'rental', cat: 'yatirim', name: 'Kiralık Daireler', price: 150000, weekly: -1200, resale: 0.8, desc: 'Üç daire, düzenli kira. Futbol biter, kira devam eder.', fx: {} },
  ],

  TRAINING: [
    { id: 'shoot', name: 'Bitiricilik', icon: '🎯', attrs: ['sho'], drill: 'shoot', drillVariants: ['billiards'], desc: 'Kaleciye karşı bitiricilik çalışması. Şut gücü ve isabet gelişir.' },
    { id: 'pass', name: 'Pas & Oyun Kurma', icon: '🔁', attrs: ['pas', 'dri'], drill: 'pass', drillVariants: ['giveGo', 'corridor'], desc: 'Takım arkadaşıyla paslaşarak gol ara. Pas ve top sürme gelişir.' },
    { id: 'speed', name: 'Sürat', icon: '⚡', attrs: ['pac'], drill: 'speed', desc: 'Kısa sprintler ve çabukluk merdiveni. Hızlanman artar.' },
    { id: 'gym', name: 'Kuvvet', icon: '💪', attrs: ['phy'], drill: 'power', desc: 'Ağırlık salonunda kas çalışması. İkili mücadelede yıkılmazsın.' },
    { id: 'cardio', name: 'Dayanıklılık', icon: '🫀', attrs: ['sta'], drill: 'cardio', desc: 'Uzun koşular ve interval. Maç sonuna kadar nefesin yeter.' },
    { id: 'rest', name: 'Dinlenme', icon: '🛌', attrs: [], drill: null, desc: 'Bu hafta yükü azalt. Kondisyon ve moral toparlanır.' },
  ],

  INJURIES: [
    { name: 'Ayak bileği burkulması', weeks: [1, 3] },
    { name: 'Arka adale zorlanması', weeks: [2, 4] },
    { name: 'Kasık gerilmesi', weeks: [1, 3] },
    { name: 'Diz bağı zedelenmesi', weeks: [4, 8] },
    { name: 'Çapraz bağ kopması', weeks: [16, 26] },
    { name: 'Menisküs yırtığı', weeks: [6, 12] },
    { name: 'Kaburga çatlağı', weeks: [3, 5] },
    { name: 'Baldır kası yırtığı', weeks: [3, 6] },
    { name: 'Hafif sarsıntı', weeks: [1, 2] },
    { name: 'Omuz çıkığı', weeks: [3, 6] },
    { name: 'Aşil tendiniti', weeks: [2, 5] },
    { name: 'Metatars kırığı', weeks: [8, 12] },
  ],

  AWARDS: {
    leagueTop: 'Gol Kralı',
    leagueBest: 'Sezonun Oyuncusu',
    young: 'Yılın Genç Oyuncusu',
    ballon: 'Altın Top',
    assistKing: 'Asist Kralı',
    cupBest: 'Kupanın Oyuncusu',
    eliteBest: 'Avrupa\'nın En İyisi',
    goldenBoot: 'Altın Ayakkabı',
    teamBest: 'Takımın Yılın Oyuncusu',
    goalOfYear: 'Yılın Golü',
  },
};
