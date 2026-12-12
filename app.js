// ========== 1. SAVIENOJUMS AR SUPABASE ==========

var SUPABASE_URL = 'https://skyfwmjjchvjnudhrjea.supabase.co';
var SUPABASE_KEY = 'sb_publishable_5l6XZiifoA22UkH9cHz54Q_pKs5kHbQ';
var sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Vai lapa atvērta no e-pastā saņemtās saites? Jāpaņem uzreiz, kamēr Supabase vēl nav notīrījis adresi.
var adresesDala = window.location.hash + window.location.search;
var epastsApstiprinats = /[#&?]type=signup/.test(adresesDala);
var saiteNederiga = /error_code=otp_expired/.test(adresesDala);


// ========== 2. KARTE ==========

var karte = L.map('karte').setView([56.9496, 24.1052], 12);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap'
}).addTo(karte);


// ========== 3. PIN'I ==========

var pinaIkona = L.divIcon({
  className: '',
  html: '<div class="pins"><span>€</span></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -45]
});

// Tāds pats pin'š, bet ar dzeltenu apmali: tā tiek rādīti PAŠA lietotāja sludinājumi
var pinaIkonaMana = L.divIcon({
  className: '',
  html: '<div class="pins pins-mana"><span>€</span></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -45]
});

// Darba meklētāju pin'i: cits izskats (cilvēka ikona vietā €), lai tos var atšķirt no haltūrām
var IKONA_CILVEKS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';

var pinaIkonaMeklejs = L.divIcon({
  className: '',
  html: '<div class="pins pins-meklejs"><span>' + IKONA_CILVEKS + '</span></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -45]
});

// Tāds pats, bet ar dzeltenu apmali: PAŠA lietotāja sludinājums
var pinaIkonaMeklejsMana = L.divIcon({
  className: '',
  html: '<div class="pins pins-meklejs pins-mana"><span>' + IKONA_CILVEKS + '</span></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -45]
});

// IZCELTIE sludinājumi: zelta pin'š, 30% lielāks un "pukst" (animācija ir style.css, ".pins-pulss").
// Ārējais .pins-pulss tiek mērogots, lai pin'a gals paliktu tieši vietā, kur tas pienākas.
var pinaIkonaZelta = L.divIcon({
  className: '',
  html: '<div class="pins-pulss"><div class="pins pins-zelta"><span>€</span></div></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -66]
});
var pinaIkonaMeklejsZelta = L.divIcon({
  className: '',
  html: '<div class="pins-pulss"><div class="pins pins-zelta"><span>' + IKONA_CILVEKS + '</span></div></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 43],
  popupAnchor: [0, -66]
});

// Pieslēgtā lietotāja id (null, ja nav pieslēdzies). To atjauno sadaļā 5.
var manaLietotajaId = null;

// Pin'u saraksts pēc sludinājuma id (lai favorītu sarakstā varētu atrast pin'u un to atvērt)
var pinuMarkeri = {};

// Pieslēgtā lietotāja favorītu sludinājumu id
var manaFavoriti = new Set();

// Pārvērš tekstu drošā formā (lai neviens nevar ievietot savu kodu)
function drosiTeksts(teksts) {
  var d = document.createElement('div');
  d.textContent = teksts;
  return d.innerHTML;
}

// Atsevišķs slānis pin'iem, lai tos var notīrīt un ielādēt no jauna
var pinuSlanis = (L.markerClusterGroup ? L.markerClusterGroup({
  maxClusterRadius: 44,
  animate: false,
  showCoverageOnHover: false,
  spiderfyDistanceMultiplier: 1.6,
  iconCreateFunction: function (grupa) {
    var skaits = grupa.getChildCount();
    return L.divIcon({
      className: 'pinu-grupa',
      html: '<span aria-label="Sludinājumu skaits grupā: ' + skaits + '">' + skaits + '</span>',
      iconSize: [44, 44]
    });
  }
}) : L.layerGroup()).addTo(karte);

// Pārvērš datumu par tekstu: "Šodien, 14:32", "Vakar, 09:10" vai "12.11.2026., 18:05"
function formatetLaiku(isoTeksts) {
  var d = new Date(isoTeksts);
  if (isNaN(d.getTime())) return '';

  var hhmm = d.toLocaleTimeString('lv-LV', { hour: '2-digit', minute: '2-digit' });
  var tagad = new Date();
  var sodienas = new Date(tagad.getFullYear(), tagad.getMonth(), tagad.getDate());
  var dienaD = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  var starpiba = Math.round((sodienas - dienaD) / 86400000);   // dienu skaits

  if (starpiba === 0) return 'Šodien, ' + hhmm;
  if (starpiba === 1) return 'Vakar, ' + hhmm;
  return d.toLocaleDateString('lv-LV') + ', ' + hhmm;
}

// Mazas līniju ikonas sludinājuma logam
var IKONA_VIETA = '<svg class="popup-ikona" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
var IKONA_TALRUNIS = '<svg class="popup-ikona" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
var IKONA_EPASTS = '<svg class="popup-ikona" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>';
var IKONA_LAIKS = '<svg class="popup-ikona" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

// Kontaktinformācijas veids: 'epasts', 'talrunis' vai null (nav derīgs).
// Tālrunis: neobligāts +, pēc tā 8-15 cipari (atstarpes, domuzīmes un iekavas drīkst).
function kontaktaVeids(teksts) {
  teksts = (teksts || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(teksts)) return 'epasts';
  if (/^\+?[\d\s\-()]+$/.test(teksts)) {
    var cipari = teksts.replace(/\D/g, '').length;
    if (cipari >= 8 && cipari <= 15) return 'talrunis';
  }
  return null;
}
var KONTAKTU_KLUDA = 'Kontaktinformācijai jābūt derīgam tālruņa numuram vai e-pasta adresei.';

// Kontaktinformācijas rinda: e-pastam e-pasta ikona un mailto: saite,
// tālrunim tālruņa ikona un tel: saite. To izmanto gan haltūru, gan darba meklētāju kartītēs.
function izveidotKontaktuRindu(kontakti) {
  kontakti = kontakti.trim();
  var veids = kontaktaVeids(kontakti);

  // Vecākiem ierakstiem teksts var būt brīvs: tad ikonu izvēlas pēc tā, vai tekstā ir e-pasts
  var irEpasts = veids ? (veids === 'epasts') : /\S+@\S+\.\S+/.test(kontakti);

  var rinda = document.createElement('div');
  rinda.className = 'popup-rinda popup-kontakti-rinda';
  rinda.innerHTML = (irEpasts ? IKONA_EPASTS : IKONA_TALRUNIS) + '<span class="popup-kontakti"></span>';
  var vieta = rinda.querySelector('.popup-kontakti');

  if (veids) {
    var saite = document.createElement('a');
    saite.textContent = kontakti;
    if (veids === 'epasts') {
      saite.href = 'mailto:' + kontakti;
    } else {
      saite.href = 'tel:' + (kontakti.charAt(0) === '+' ? '+' : '') + kontakti.replace(/\D/g, '');
    }
    // Lai klikšķis uz saites neatver favorītu kartīti
    saite.addEventListener('click', function (e) { e.stopPropagation(); });
    vieta.appendChild(saite);
  } else {
    vieta.textContent = kontakti;
  }
  return rinda;
}

// Kontaktu vieta kartītē. Ja nepieslēdzies, datubāze kontaktus neatdod vispār
// (contact ir undefined), un tad rādām pogu "Pieslēdzies, lai redzētu kontaktus".
// Ja kontaktu nav (vecs sludinājums), nerāda neko.
var IKONA_SLEDZENE = '<svg class="popup-ikona" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

function izveidotKontaktuVietu(kontakti) {
  if (kontakti === undefined) {
    var rinda = document.createElement('div');
    rinda.className = 'popup-rinda';
    rinda.innerHTML = IKONA_SLEDZENE;

    var poga = document.createElement('button');
    poga.type = 'button';
    poga.className = 'kontakti-slegti';
    poga.textContent = 'Pieslēdzies, lai redzētu kontaktus';
    poga.addEventListener('click', function (e) {
      e.stopPropagation();
      karte.closePopup();
      atvertAuth('login', 'Lai redzētu kontaktus, jāpieslēdzas.');
    });
    rinda.appendChild(poga);
    return rinda;
  }
  if (!kontakti) return null;
  return izveidotKontaktuRindu(kontakti);
}

// Attālums līdz lietotājam kā teksts ("1,2 km no tevis"); tukšs, ja vieta nav zināma
function attalumaTeksts(platums, garums) {
  if (!manaVieta) return '';
  var m = karte.distance(manaVieta.getLatLng(), [platums, garums]);
  return m < 1000
    ? Math.round(m) + ' m no tevis'
    : (m / 1000).toFixed(1).replace('.', ',') + ' km no tevis';
}

// Zvaigznīte (favorīts). Poga pati atjauno savu izskatu pēc funkcijas atjaunot()
function izveidotZvaigzni(id, veids = 'haltura') {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'zvaigzne-btn';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

  btn.atjaunot = function () {
    var ir = manaFavoriti.has(veids + ':' + id);
    btn.classList.toggle('aktivs', ir);
    btn.title = ir ? 'Noņemt no favorītiem' : 'Pievienot favorītiem';
    btn.setAttribute('aria-pressed', ir ? 'true' : 'false');
  };
  btn.atjaunot();

  btn.addEventListener('click', async function (e) {
    e.stopPropagation();   // lai klikšķis neatver kartīti (favorītu sarakstā)
    btn.disabled = true;
    try {
      await pargretFavoritu(id, veids);
      btn.atjaunot();
    } finally {
      btn.disabled = false;
    }
  });

  return btn;
}

// Sludinājuma kartīte. To izmanto gan logs uz pin'a, gan favorītu saraksts profilā.
// h ir sludinājuma ieraksts no datubāzes; ipasibas.popup = true rāda arī "Ziņot".
// Koplietošanas saitē iekļaujam tikai sludinājuma veidu un identifikatoru.
function shareButton(kind, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nm-share';
  button.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4m-6 6 6 4"/></svg> Dalīties';
  button.onclick = event => {
    event.stopPropagation();
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('sludinajums', kind + ':' + id);
    const dialog = document.getElementById('nm-share-dialog');
    const input = dialog.querySelector('input');
    const native = dialog.querySelector('.nm-native');
    const status = dialog.querySelector('output');
    input.value = url.href;
    status.textContent = '';
    native.hidden = !navigator.share;
    native.onclick = async () => {
      try {
        await navigator.share({title:'Naudmeklis', url:url.href});
        dialog.close();
      } catch (e) {
        if (e.name !== 'AbortError') status.textContent = 'Izmanto pogu “Kopēt saiti”.';
      }
    };
    dialog.querySelector('.nm-copy').onclick = async () => {
      input.focus();
      input.select();
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent = 'Saite nokopēta!';
      } catch {
        status.textContent = 'Saite iezīmēta. Izvēlies “Kopēt” ierīces izvēlnē.';
      }
    };
    dialog.showModal();
  };
  return button;
}

let sharedListing = new URLSearchParams(location.search).get('sludinajums');
function openSharedListing() {
  if (!sharedListing) return;
  const match = /^(haltura|meklejs):([a-zA-Z0-9_-]{1,80})$/.exec(sharedListing);
  sharedListing = null;
  if (!match) return paradiPazinojumu('Nederīga sludinājuma saite.');
  const [,kind,id] = match;
  const rows = kind === 'haltura' ? visasHalturas : visiMeklejie;
  const row = rows.find(r => String(r.id) === id && isPublicListing(r));
  if (row) atvertSludinajumu(row.id,kind);
  else paradiPazinojumu('Šis sludinājums vairs nav pieejams.');
}
function isPublicListing(row) {
  return !row.hidden && !row.awaiting_payment && Date.parse(row.expires_at) > Date.now();
}

// Skaitītāju atgriež tikai autoram. Atkārtotus skatījumus pārbauda arī serveris.
const viewTimes = new Map();
let guestId;
let viewsUnavailable = false;
async function listingView(kind,row,output) {
  if (row.awaiting_payment || typeof sb.rpc !== 'function' || viewsUnavailable) return;
  const ref = String(row.id);
  const key = [manaLietotajaId,kind,ref].join(':');
  if (!output) {
    if (!isPublicListing(row) || row.user_id === manaLietotajaId ||
        Date.now() - (viewTimes.get(key) || 0) < 1800000) return;
    viewTimes.set(key,Date.now());
  }
  try {
    if (!manaLietotajaId && !output && !guestId) {
      guestId = crypto.randomUUID();
      try {
        guestId = sessionStorage.getItem('nm-view') || guestId;
        sessionStorage.setItem('nm-view',guestId);
      } catch {}
    }
    const {data,error} = await sb.rpc('nm_view',{k:kind,ref,guest:output || manaLietotajaId ? null : guestId});
    if (error) {
      if (error.code === 'PGRST202') viewsUnavailable = true;
      throw error;
    }
    if (output && data != null) output.textContent = 'Skatījumi: ' + Number(data).toLocaleString('lv-LV');
  } catch { viewTimes.delete(key); }
}

// Sarakstā skaitām tikai vismaz sekundi redzamas kartītes.
const listViews = new WeakMap();
const listObserver = window.IntersectionObserver && new IntersectionObserver(entries => {
  for (const {target, isIntersecting, intersectionRatio} of entries) {
    const item = listViews.get(target);
    if (!item) continue;
    clearTimeout(item.timer);
    if (isIntersecting && intersectionRatio >= .4) item.timer = setTimeout(() => {
      if (target.isConnected && !document.hidden && esosaisSkats === 'saraksts' &&
          !document.querySelector('dialog[open]')) listingView(item.kind,item.row);
    },1000);
  }
}, {threshold:[.4]});

function izveidotKartiti(h, ipasibas) {
  var sakne = document.createElement('div');
  sakne.className = 'popup-karte';

  // 1. Nosaukums un zvaigznīte
  var galva = document.createElement('div');
  galva.className = 'popup-galva';

  var virsraksts = document.createElement('div');
  virsraksts.className = 'popup-nosaukums';
  virsraksts.textContent = h.title;
  galva.appendChild(virsraksts);

  var zvaigzne = izveidotZvaigzni(h.id);
  galva.appendChild(zvaigzne);
  sakne.appendChild(galva);

  // 2. Cena (violeta zīmīte) un kategorija (gaiša zīmīte)
  var zimes = document.createElement('div');
  zimes.className = 'popup-zimes';

  var cenaZime = document.createElement('div');
  cenaZime.className = 'popup-cena';
  cenaZime.textContent = samaksasSumma(h);
  zimes.appendChild(cenaZime);

  if (h.category) {
    var kategorijaZime = document.createElement('div');
    kategorijaZime.className = 'popup-kategorija';
    kategorijaZime.textContent = h.category;
    zimes.appendChild(kategorijaZime);
  }
  sakne.appendChild(zimes);

  // 3. Attālums no lietotāja (rādās tikai, ja atrašanās vieta ir noteikta)
  var attalumaRinda = document.createElement('div');
  attalumaRinda.className = 'popup-rinda';
  attalumaRinda.style.display = 'none';
  attalumaRinda.innerHTML = IKONA_VIETA + '<span class="popup-attalums"></span>';
  sakne.appendChild(attalumaRinda);

  // 4. Apraksts
  const description = samaksaNo(h).text;
  if (description) {
    var aprakstsEl = document.createElement('div');
    aprakstsEl.className = 'popup-apraksts';
    aprakstsEl.textContent = description;
    sakne.appendChild(aprakstsEl);
  }

  // 5. Kontaktinformācija (vecākiem sludinājumiem tās var nebūt)
  var kontaktuEl = izveidotKontaktuVietu(h.contact);
  if (kontaktuEl) sakne.appendChild(kontaktuEl);

  // 6. Apakšējā rinda: laiks kreisajā pusē, "Ziņot" labajā pusē
  var apaksa = document.createElement('div');
  apaksa.className = 'popup-apakseja';

  var laiksEl = document.createElement('div');
  laiksEl.className = 'popup-rinda';
  var laiksTeksts = h.created_at ? formatetLaiku(h.created_at) : '';
  if (laiksTeksts) {
    laiksEl.innerHTML = IKONA_LAIKS + '<span class="popup-laiks"></span>';
    laiksEl.querySelector('.popup-laiks').textContent = laiksTeksts;
  }
  apaksa.appendChild(laiksEl);
  apaksa.appendChild(shareButton('haltura', h.id));

  if (ipasibas && ipasibas.popup) {
    var btnZinot = document.createElement('button');
    btnZinot.type = 'button';
    btnZinot.className = 'zinot-btn';
    btnZinot.textContent = '⚑ Ziņot';
    btnZinot.addEventListener('click', function () {
      atvertZinosanu(h.id, 'haltura');
    });
    apaksa.appendChild(btnZinot);
  }
  sakne.appendChild(apaksa);

  return {
    sakne: sakne,
    zvaigzne: zvaigzne,
    atjaunotAttalumu: function () {
      var t = attalumaTeksts(h.lat, h.lon);
      attalumaRinda.querySelector('.popup-attalums').textContent = t;
      attalumaRinda.style.display = t ? 'flex' : 'none';
    }
  };
}

// Uzliek pin'u kartē; uzspiežot atveras sludinājuma kartīte
function pievienotPinu(h) {
  var kartite = izveidotKartiti(h, { popup: true });

  // Vai šis sludinājums pieder pieslēgtajam lietotājam?
  var irMans = manaLietotajaId !== null && h.user_id === manaLietotajaId;

  var izcelts = irIzcelts(h);

  var pins = L.marker([h.lat, h.lon], {
    icon: izcelts ? pinaIkonaZelta : (irMans ? pinaIkonaMana : pinaIkona),
    zIndexOffset: izcelts ? 2000 : (irMans ? 1000 : 0)   // izceltie virs visiem, savi virs pārējiem
  })
    .addTo(pinuSlanis)
    .bindPopup(kartite.sakne, { minWidth: 240, maxWidth: 320, className: 'sludinajuma-popup' });

  pinuMarkeri['haltura:' + h.id] = pins;

  // Kad logs atveras: atjauno attālumu un zvaigznītes stāvokli
  pins.on('popupopen', function () {
    listingView('haltura', h);
    kartite.atjaunotAttalumu();
    kartite.zvaigzne.atjaunot();
  });
}


// Darba meklētāja kartīte kartē, sarakstā un favorītos
function izveidotMeklejaKartiti(m, raditZinosanu = true) {
  var sakne = document.createElement('div');
  sakne.className = 'popup-karte';

  // 1. Vārds un uzvārds
  var virsraksts = document.createElement('div');
  virsraksts.className = 'popup-nosaukums';
  virsraksts.textContent = m.first_name + (m.last_name ? ' ' + m.last_name : '');
  var galva = document.createElement('div');
  galva.className = 'popup-galva';
  var zvaigzne = izveidotZvaigzni(m.id, 'meklejs');
  galva.append(virsraksts, zvaigzne);
  sakne.appendChild(galva);

  // 2. Violetā zīmīte
  var zime = document.createElement('div');
  zime.className = 'popup-cena';
  zime.textContent = 'Meklē darbu';
  sakne.appendChild(zime);

  // 3. Attālums no lietotāja
  var attalumaRinda = document.createElement('div');
  attalumaRinda.className = 'popup-rinda';
  attalumaRinda.style.display = 'none';
  attalumaRinda.innerHTML = IKONA_VIETA + '<span class="popup-attalums"></span>';
  sakne.appendChild(attalumaRinda);

  // 4. Apraksts
  if (m.description) {
    var aprakstsEl = document.createElement('div');
    aprakstsEl.className = 'popup-apraksts';
    aprakstsEl.textContent = m.description;
    sakne.appendChild(aprakstsEl);
  }

  // 5. Kontaktinformācija
  var kontaktuEl = izveidotKontaktuVietu(m.contact);
  if (kontaktuEl) sakne.appendChild(kontaktuEl);

  // 6. Laiks
  var apaksa = document.createElement('div');
  apaksa.className = 'popup-apakseja';
  var laiksEl = document.createElement('div');
  laiksEl.className = 'popup-rinda';
  var laiksTeksts = m.created_at ? formatetLaiku(m.created_at) : '';
  if (laiksTeksts) {
    laiksEl.innerHTML = IKONA_LAIKS + '<span class="popup-laiks"></span>';
    laiksEl.querySelector('.popup-laiks').textContent = laiksTeksts;
  }
  apaksa.appendChild(laiksEl);
  apaksa.appendChild(shareButton('meklejs', m.id));

  var btnZinot = document.createElement('button');
  btnZinot.type = 'button';
  btnZinot.className = 'zinot-btn';
  btnZinot.textContent = '⚑ Ziņot';
  btnZinot.addEventListener('click', function () {
    atvertZinosanu(m.id, 'meklejs');
  });
  if (raditZinosanu) apaksa.appendChild(btnZinot);
  sakne.appendChild(apaksa);

  return {
    sakne: sakne,
    zvaigzne: zvaigzne,
    atjaunotAttalumu: function () {
      var t = attalumaTeksts(m.lat, m.lon);
      attalumaRinda.querySelector('.popup-attalums').textContent = t;
      attalumaRinda.style.display = t ? 'flex' : 'none';
    }
  };
}

// Uzliek darba meklētāja pin'u kartē
function pievienotMeklejaPinu(m) {
  var kartite = izveidotMeklejaKartiti(m);
  var irMans = manaLietotajaId !== null && m.user_id === manaLietotajaId;

  var izcelts = irIzcelts(m);

  var pins = L.marker([m.lat, m.lon], {
    icon: izcelts ? pinaIkonaMeklejsZelta : (irMans ? pinaIkonaMeklejsMana : pinaIkonaMeklejs),
    zIndexOffset: izcelts ? 2000 : (irMans ? 1000 : 0)
  })
    .addTo(pinuSlanis)
    .bindPopup(kartite.sakne, { minWidth: 240, maxWidth: 320, className: 'sludinajuma-popup' });

  pinuMarkeri['meklejs:' + m.id] = pins;
  pins.on('popupopen', function () {
    listingView('meklejs', m);
    kartite.atjaunotAttalumu();
    kartite.zvaigzne.atjaunot();
  });
}


// ========== IZCELŠANA (maksājums) ==========

// Cik dienas sludinājums paliek izcelts. Šim skaitlim jābūt tādam pašam kā DIENAS
// Supabase funkcijā "izcelt-maksajums" (šeit tas tiek izmantots tikai tekstam).
var IZCELSANAS_DIENAS = 7;
var IZCELSANAS_CENA = document.querySelector('#maksajuma-logs .maksajuma-cena').textContent.trim();

// Vai sludinājums šobrīd ir izcelts? (highlighted_until ir datums, līdz kuram tas ir izcelts)
function irIzcelts(ieraksts) {
  return !!ieraksts.highlighted_until && new Date(ieraksts.highlighted_until) > new Date();
}

// Maksājuma logs: abas piekrišanas katru reizi jāatzīmē no jauna.
function apstiprinatMaksajumu(opcijas) {
  var logs = document.getElementById('maksajuma-logs');
  var noteikumi = document.getElementById('maksajuma-noteikumi');
  var piekritisana = document.getElementById('maksajuma-piekritisana');
  var turpinat = document.getElementById('btn-maksajuma-turpinat');
  var atcelt = document.getElementById('btn-maksajuma-atcelt');
  if (logs.open) return Promise.resolve(false);

  // Logā rādāmie teksti. Ja opcijas nav norādītas, paliek tādi, kādi ir HTML failā (izcelšana).
  var elVirsraksts = document.getElementById('maksajuma-title');
  var elCena = logs.querySelector('.maksajuma-cena');
  var elIlgums = logs.querySelector('.maksajuma-kopsavilkums span');
  var elApraksts = logs.querySelector('.maksajuma-apraksts');
  if (!apstiprinatMaksajumu.noklusejums) {
    apstiprinatMaksajumu.noklusejums = {
      virsraksts: elVirsraksts.textContent,
      cena: elCena.textContent,
      ilgums: elIlgums.textContent,
      apraksts: elApraksts.textContent
    };
  }
  var teksti = opcijas || apstiprinatMaksajumu.noklusejums;
  elVirsraksts.textContent = teksti.virsraksts;
  elCena.textContent = teksti.cena;
  elIlgums.textContent = teksti.ilgums;
  elApraksts.textContent = teksti.apraksts;
  turpinat.textContent = 'Maksāt ' + teksti.cena;

  noteikumi.checked = false;
  piekritisana.checked = false;
  turpinat.disabled = true;
  logs.returnValue = '';
  return new Promise(function (resolve) {
    function atjaunot() { turpinat.disabled = !(noteikumi.checked && piekritisana.checked); }
    function apstiprinat() { if (noteikumi.checked && piekritisana.checked) logs.close('ok'); }
    function noraidit() { logs.close('atcelts'); }
    noteikumi.addEventListener('change', atjaunot);
    piekritisana.addEventListener('change', atjaunot);
    turpinat.addEventListener('click', apstiprinat);
    atcelt.addEventListener('click', noraidit);
    logs.addEventListener('close', function () {
      noteikumi.removeEventListener('change', atjaunot);
      piekritisana.removeEventListener('change', atjaunot);
      turpinat.removeEventListener('click', apstiprinat);
      atcelt.removeEventListener('click', noraidit);
      resolve(logs.returnValue === 'ok' && noteikumi.checked && piekritisana.checked);
    }, { once: true });
    logs.showModal();
  });
}

// Sāk maksājumu: pasaka Supabase funkcijai, kuru sludinājumu izcelt, un pārvirza uz Stripe maksājuma lapu.
// Pats sludinājums tiek izcelts tikai pēc tam, kad Stripe ir paziņojis, ka nauda saņemta.
async function sakumtIzcelsanu(tabula, id, poga) {
  var sesija = await sb.auth.getSession();
  if (!sesija.data.session) {
    atvertAuth('login', 'Lai izceltu sludinājumu, jāpieslēdzas.');
    return;
  }

  if (!(await apstiprinatMaksajumu())) return;

  var pogasSaturs = Array.from(poga.childNodes);
  poga.disabled = true;
  poga.textContent = 'Uzgaidi...';

  try {
    var r = await sb.functions.invoke('izcelt-maksajums', { body: { table: tabula, id: id, terms_accepted: true, immediate_service_requested: true } });

    if (r.error) {
      var kludasTeksts = 'Neizdevās sākt maksājumu. Pamēģini vēlreiz.';
      try {
        var j = await r.error.context.json();
        if (j && j.error) kludasTeksts = j.error;
      } catch (e) { /* atstājam vispārīgo tekstu */ }
      throw new Error(kludasTeksts);
    }
    if (!r.data || !r.data.url) throw new Error('Neizdevās sākt maksājumu. Pamēģini vēlreiz.');

    window.location.href = r.data.url;   // uz Stripe maksājuma lapu
  } catch (e) {
    alert(e.message);
    poga.disabled = false;
    poga.replaceChildren(...pogasSaturs);
  }
}

// Poga "Izcelt" (un uzraksts "Izcelts līdz ...") profila sludinājuma rindai
function izveidotIzceltPogu(tabula, ieraksts) {
  var kaste = document.createElement('span');

  var poga = document.createElement('button');
  poga.type = 'button';
  poga.className = 'izcelt-btn';
  var izcelts = irIzcelts(ieraksts);
  var simbols = document.createElement('span');
  simbols.setAttribute('aria-hidden', 'true');
  simbols.textContent = '✦';
  var cena = document.createElement('strong');
  cena.className = 'profila-izcelsanas-cena';
  cena.textContent = IZCELSANAS_CENA;
  var darbiba = izcelts ? 'Pagarināt' : 'Izcelt';
  poga.append(simbols, ' ' + darbiba + ' uz ' + IZCELSANAS_DIENAS + ' dienām ', cena);
  poga.title = 'Izcelt uz ' + IZCELSANAS_DIENAS + ' dienām: sludinājums kļūst zelta krāsā un sarakstā parādās pirmais';
  if (ieraksts.hidden) {
    poga.disabled = true;   // paslēptus sludinājumus izcelt nevar
    poga.title = 'Paslēptu sludinājumu izcelt nevar';
  }
  poga.addEventListener('click', function () {
    sakumtIzcelsanu(tabula, ieraksts.id, poga);
  });
  kaste.appendChild(poga);

  if (izcelts) {
    var zime = document.createElement('small');
    zime.className = 'izcelts-lidz';
    zime.textContent = ' Izcelts līdz ' + new Date(ieraksts.highlighted_until).toLocaleDateString('lv-LV');
    kaste.appendChild(zime);
  }
  return kaste;
}


// ========== HALTŪRAS IEVIETOŠANAS MAKSA ==========
// Haltūras sludinājuma ievietošana maksā 0,50 €. Darba meklētāju sludinājumi ("Pievienot sevi") ir bezmaksas.
// Jauns haltūras sludinājums vispirms tiek saglabāts kā melnraksts (kartē neredzams), un tiek publicēts
// tikai pēc tam, kad Stripe ir paziņojis, ka nauda saņemta.

// Šeit cena ir tikai tekstam. Īstā cena ir Supabase funkcijā "ievietosana-maksajums" (CENA_CENTOS).
var IEVIETOSANAS_CENA = '0,50 €';

// Atver maksājuma logu un pārvirza uz Stripe maksājuma lapu.
// Atgriež true, ja lietotājs tika pārvirzīts uz maksājumu (citādi sludinājums paliek melnraksts).
async function sakumtIevietosanasMaksu(id, poga) {
  var sesija = await sb.auth.getSession();
  if (!sesija.data.session) {
    atvertAuth('login', 'Lai publicētu sludinājumu, jāpieslēdzas.');
    return false;
  }

  if (!(await apstiprinatIevietosanu())) return false;
  return atvertIevietosanasApmaksu(id, poga);
}

function apstiprinatIevietosanu() {
  return apstiprinatMaksajumu({
    virsraksts: 'Publicē sludinājumu',
    cena: IEVIETOSANAS_CENA,
    ilgums: 'Vienreizējs maksājums par vienu sludinājumu',
    apraksts: 'Pēc apmaksas tavs sludinājums tiks publicēts kartē un būs redzams līdz derīguma termiņa beigām ' +
      '(to redzēsi sadaļā "Mans profils").'
  });
}

async function atvertIevietosanasApmaksu(id, poga) {
  var tekstsPirms = poga ? poga.textContent : '';
  if (poga) {
    poga.disabled = true;
    poga.textContent = 'Uzgaidi...';
  }

  try {
    var r = await sb.functions.invoke('ievietosana-maksajums', {
      body: { id: id, terms_accepted: true, immediate_service_requested: true }
    });

    if (r.error) {
      var kludasTeksts = 'Neizdevās sākt maksājumu. Pamēģini vēlreiz.';
      try {
        var j = await r.error.context.json();
        if (j && j.error) kludasTeksts = j.error;
      } catch (e) { /* atstājam vispārīgo tekstu */ }
      throw new Error(kludasTeksts);
    }
    if (!r.data || !r.data.url) throw new Error('Neizdevās sākt maksājumu. Pamēģini vēlreiz.');

    window.location.href = r.data.url;   // uz Stripe maksājuma lapu
    return true;
  } catch (e) {
    alert(e.message);
    if (poga) {
      poga.disabled = false;
      poga.textContent = tekstsPirms;
    }
    return false;
  }
}

// Poga profilā pie melnraksta, kas gaida apmaksu
function izveidotApmaksasPogu(h) {
  var poga = document.createElement('button');
  poga.type = 'button';
  poga.className = 'izcelt-btn';
  poga.textContent = 'Apmaksāt un publicēt (' + IEVIETOSANAS_CENA + ')';
  poga.addEventListener('click', function () {
    sakumtIevietosanasMaksu(h.id, poga);
  });
  return poga;
}


// ========== 4. DATU IELASĪŠANA UN FILTRI ==========

// Kolonnas, ko drīkst redzēt arī nepieslēgušies lietotāji (BEZ kontaktiem).
// Pieslēgušies lietotāji ielādē visu ("*"). Tām pašām kolonnām jābūt atļautām Supabase SQL.
var GIGS_PUBLISKIE = 'id,title,category,price,description,lat,lon,user_id,created_at,expires_at,hidden,highlighted_until';
var SEEKERS_PUBLISKIE = 'id,first_name,last_name,description,lat,lon,user_id,created_at,expires_at,hidden,highlighted_until';
var ieladesNumurs = 0;           // lai vecāka (lēnāka) ielāde nepārraksta jaunāko

var visasHalturas = [];          // visas ielasītās haltūras
var visiMeklejie = [];           // visi ielasītie darba meklētāji
var izveletasKategorijas = [];   // kategorijas, ko lietotājs atzīmējis

async function ieladetPinus() {
  var ielade = ++ieladesNumurs;

  // Pieslēgtie redz arī kontaktus, nepieslēgtie ne
  var sesijaPinam = await sb.auth.getSession();
  var pieslegtsPinam = !!sesijaPinam.data.session;
  if (pedejaisPieslegts === null) manaLietotajaId = sesijaPinam.data.session?.user.id || null;

  var rezultats = await sb.from('gigs')
    .select(pieslegtsPinam ? '*' : GIGS_PUBLISKIE)
    .eq('hidden', false);
  if (ielade !== ieladesNumurs) return;   // starplaikā sākusies jaunāka ielāde

  if (rezultats.error) {
    console.error('Kļūda:', rezultats.error.message);
    document.getElementById('f-rezultati').textContent =
      'Neizdevās ielādēt haltūras. ' + latviskaKluda(rezultats.error);
    return;
  }

  visasHalturas = rezultats.data;   // iegaumējam visu sarakstu

  // Darba meklētāji. Ja kaut kas noiet greizi, haltūras tāpat tiek rādītas.
  var meklejuRez = await sb.from('seekers')
    .select(pieslegtsPinam ? '*' : SEEKERS_PUBLISKIE)
    .eq('hidden', false);
  if (ielade !== ieladesNumurs) return;

  if (meklejuRez.error) {
    console.error('Darba meklētāji:', meklejuRez.error.message);
    visiMeklejie = [];
  } else {
    visiMeklejie = meklejuRez.data;
  }
  checkAlerts(visasHalturas);
  atjaunotKategorijuSkaitu();       // uzliek skaitļus uz kategoriju pogām
  pielietotFiltrus();
  openSharedListing();
}

// Atlasa haltūras pēc filtriem un uzliek pin'us kartē
// Samaksas veids ir daļa no sludinājuma. Cena paliek skaitlis vai null.
// Pārnesama teksta norāde arī klientiem, kas vēl neattēlo likmi pie cenas.
const samaksasVeidi = {
  job: 'Par visu darbu', hour: 'Par stundu', day: 'Par dienu', agree: 'Pēc vienošanās'
};
const likmesBeigas = /(?:^|\n\n)\[Samaksa: (par stundu|par dienu)\]$/;
function samaksaNo(h) {
  const text = h.description || '';
  if (h.price == null || h.price === '') return {type:'agree', text};
  const match = text.match(likmesBeigas);
  if (!match) return {type:'job', text};
  return {type:match[1] === 'par stundu' ? 'hour' : 'day', text:text.slice(0, match.index)};
}
function samaksasSumma(h) {
  const type = samaksaNo(h).type;
  if (type === 'agree') return samaksasVeidi.agree;
  return Number(h.price).toLocaleString('lv-LV', {minimumFractionDigits: Number.isInteger(Number(h.price)) ? 0 : 2, maximumFractionDigits: 2}) +
    ({job:' €', hour:' €/h', day:' €/dienā'})[type];
}

function samaksasPogas(anchor, filter, change) {
  const group = document.createElement('div');
  group.className = 'nm-pay';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Samaksas veids');
  const label = document.createElement('strong');
  label.textContent = 'Samaksas veids';
  group.append(label);
  function set(type) {
    group.dataset.type = type;
    group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === type));
  }
  for (const [key, title] of Object.entries(samaksasVeidi)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = key;
    button.textContent = title;
    button.onclick = () => {
      const type = filter && group.dataset.type === key ? '' : key;
      set(type);
      change(type);
    };
    group.append(button);
  }
  anchor.before(group);
  return set;
}

function samaksasLauks(input, description) {
  let amount = '';
  let type;
  const label = input.closest('label');
  const set = samaksasPogas(label || input, false, next => {
    if (type !== 'agree') amount = input.value;
    show(next);
  });
  function show(next) {
    type = next;
    set(type);
    const agree = type === 'agree';
    input.type = agree ? 'text' : 'number';
    input.readOnly = agree;
    input.required = !agree;
    if (!agree) { input.min = '0'; input.step = '0.01'; }
    input.value = agree ? samaksasVeidi.agree : amount;
    const caption = ({job:'Cena par visu darbu (€)', hour:'Cena par stundu (€)', day:'Cena par dienu (€)', agree:'Cena'})[type];
    input.setAttribute('aria-label',caption);
    input.placeholder = caption;
    if (label) label.firstChild.textContent = caption;
  }
  function load(record) {
    const pay = samaksaNo(record);
    amount = record.price == null ? '' : String(record.price);
    description.value = pay.text;
    show(pay.type);
  }
  function read() {
    if (type !== 'agree' && !input.reportValidity()) return null;
    const text = description.value.trim();
    const tag = type === 'hour' || type === 'day' ? '[Samaksa: ' + samaksasVeidi[type].toLowerCase() + ']' : '';
    if (type === 'job' && likmesBeigas.test(text)) {
      description.setCustomValidity('Noņem samaksas norādi kvadrātiekavās apraksta beigās un izvēlies samaksas veidu ar pogām.');
      description.reportValidity();
      description.setCustomValidity('');
      return null;
    }
    const full = [text, tag].filter(Boolean).join('\n\n');
    if (full.length > description.maxLength) {
      description.setCustomValidity('Saīsini aprakstu par ' + (full.length - description.maxLength) + ' rakstzīmēm, lai pietiktu vietas samaksas veidam.');
      description.reportValidity();
      description.setCustomValidity('');
      return null;
    }
    return {price:type === 'agree' ? null : input.valueAsNumber, description:full || null};
  }
  return {load, read};
}

const jaunaSamaksa = samaksasLauks(document.getElementById('h-cena'), document.getElementById('h-apraksts'));
jaunaSamaksa.load({});
let samaksasFiltrs = '';
function mainitSamaksasFiltru(type) {
  samaksasFiltrs = type;
  for (const id of ['f-min','f-max','f-apmaksatas']) {
    const control = document.getElementById(id);
    control.disabled = type === 'agree';
    if (control.disabled) {
      if (control.type === 'checkbox') control.checked = false;
      else control.value = '';
    }
  }
  pielietotFiltrus();
}
const atzimetSamaksu = samaksasPogas(document.querySelector('.cena-rinda').parentElement, true, mainitSamaksasFiltru);
atzimetSamaksu('');

function pielietotFiltrus() {
  var meklet = document.getElementById('f-meklet').value.trim().toLowerCase();
  var min = document.getElementById('f-min').value;
  var max = document.getElementById('f-max').value;
  var tikaiApmaksatas = document.getElementById('f-apmaksatas').checked;

  var rodiPiedavajumus = document.getElementById('f-rodit-piedavajumus').checked;
  var rodiMeklejus = document.getElementById('f-rodit-mekletajus').checked;

  var atlasitas = !rodiPiedavajumus ? [] : visasHalturas.filter(function (h) {
    if (samaksasFiltrs && samaksaNo(h).type !== samaksasFiltrs) return false;

    // Meklēšana nosaukumā un aprakstā
    if (meklet !== '') {
      var teksts = (h.title + ' ' + (samaksaNo(h).text || '')).toLowerCase();
      if (teksts.indexOf(meklet) === -1) return false;
    }

    // Kategorijas (ja nekas nav atzīmēts, rāda visas)
    if (izveletasKategorijas.length > 0 &&
        izveletasKategorijas.indexOf(h.category) === -1) return false;

    // Cena
    if (min !== '' && (h.price === null || h.price < Number(min))) return false;
    if (max !== '' && (h.price === null || h.price > Number(max))) return false;

    // Tikai apmaksātās
    if (tikaiApmaksatas && (!h.price || h.price <= 0)) return false;

    return true;   // visi nosacījumi izpildīti
  });

  // Darba meklētājiem nav kategorijas un cenas, tāpēc, kamēr kāds no šiem filtriem
  // ir aktīvs, viņi netiek rādīti. Meklēšana darbojas pēc vārda un apraksta.
  var kategorijaVaiCenaAktiva = !!samaksasFiltrs || izveletasKategorijas.length > 0 ||
    min !== '' || max !== '' || tikaiApmaksatas;

  var atlasitiMeklejie = (!rodiMeklejus || kategorijaVaiCenaAktiva) ? [] :
    visiMeklejie.filter(function (m) {
      if (meklet === '') return true;
      var teksts = (m.first_name + ' ' + (m.last_name || '') + ' ' + (m.description || '')).toLowerCase();
      return teksts.indexOf(meklet) !== -1;
    });

  pinuSlanis.clearLayers();
  pinuMarkeri = {};
  atlasitas.forEach(function (h) {
    pievienotPinu(h);
  });
  atlasitiMeklejie.forEach(function (m) {
    pievienotMeklejaPinu(m);
  });

  // Tā pati atlase tiek rādīta arī sarakstā
  pedejaisAtlasitais = {
    halturas: atlasitas,
    meklejie: atlasitiMeklejie,
    nekasNeIzvelets: !rodiPiedavajumus && !rodiMeklejus
  };
  atjaunotSarakstu();

  var rezultatuDalas = [];
  if (rodiPiedavajumus) rezultatuDalas.push('Atrastas haltūras: ' + atlasitas.length);
  if (rodiMeklejus) rezultatuDalas.push('Darba meklētāji: ' + atlasitiMeklejie.length);
  document.getElementById('f-rezultati').textContent =
    rezultatuDalas.length > 0 ? rezultatuDalas.join(' · ') : 'Atzīmē, ko rādīt';
}

// Uzliek katras kategorijas pogai sludinājumu skaitu (skaita visus ielādētos sludinājumus)
function atjaunotKategorijuSkaitu() {
  var skaiti = {};
  visasHalturas.forEach(function (h) {
    skaiti[h.category] = (skaiti[h.category] || 0) + 1;
  });
  document.querySelectorAll('.chip-skaits').forEach(function (el) {
    el.textContent = skaiti[el.dataset.kategorija] || 0;
  });
}

// ---------- Karte / Saraksts ----------
// Saraksts rāda tos pašus sludinājumus, kas pēc filtriem ir kartē
// (izceltie pirmie, tad tuvākie; ja atrašanās vieta nav zināma, tad jaunākie),
// un aizņem tieši to pašu vietu, kur karte.
var sarakstaVieta = document.getElementById('sludinajumu-saraksts');
var kartesElements = document.getElementById('karte');
var btnSkats = document.getElementById('btn-skats');
var esosaisSkats = 'karte';          // 'karte' vai 'saraksts'
var sarakstaKartites = [];           // sarakstā uzzīmētās kartītes
var pedejaisAtlasitais = { halturas: [], meklejie: [], nekasNeIzvelets: false };

// Uzzīmē sarakstu no pēdējās filtru atlases (tikai tad, ja saraksts tiešām ir redzams)
function atjaunotSarakstu() {
  if (esosaisSkats !== 'saraksts') return;

  if (listObserver) listObserver.disconnect();
  sarakstaVieta.textContent = '';
  sarakstaKartites = [];

  var ieraksti = [];
  pedejaisAtlasitais.halturas.forEach(function (h) {
    ieraksti.push({ veids: 'haltura', dati: h });
  });
  pedejaisAtlasitais.meklejie.forEach(function (m) {
    ieraksti.push({ veids: 'meklejs', dati: m });
  });

  // Kārtošana: vispirms izceltie sludinājumi (neatkarīgi no attāluma), tad pārējie.
  // Katrā grupā tuvākie augšā (ja zināma atrašanās vieta), citādi jaunākie augšā.
  ieraksti.forEach(function (ieraksts) {
    ieraksts.izcelts = irIzcelts(ieraksts.dati);
    if (manaVieta) {
      ieraksts.attalums = karte.distance(manaVieta.getLatLng(), [ieraksts.dati.lat, ieraksts.dati.lon]);
    }
  });
  ieraksti.sort(function (a, b) {
    if (a.izcelts !== b.izcelts) return a.izcelts ? -1 : 1;
    if (manaVieta) return a.attalums - b.attalums;
    return new Date(b.dati.created_at) - new Date(a.dati.created_at);
  });

  if (ieraksti.length === 0) {
    var tukss = document.createElement('p');
    tukss.className = 'saraksta-tukss';
    tukss.textContent = pedejaisAtlasitais.nekasNeIzvelets
      ? 'Atzīmē filtros, ko rādīt.'
      : 'Nekas netika atrasts. Pamēģini mainīt filtrus.';
    sarakstaVieta.appendChild(tukss);
    return;
  }

  ieraksti.forEach(function (ieraksts) {
    var kartite = ieraksts.veids === 'haltura'
      ? izveidotKartiti(ieraksts.dati, { popup: true })
      : izveidotMeklejaKartiti(ieraksts.dati);

    var kaste = document.createElement('div');
    kaste.className = 'saraksta-karte' + (ieraksts.izcelts ? ' saraksta-karte-izcelta' : '');
    if (ieraksts.izcelts) {
      var izceltsZime = document.createElement('div');
      izceltsZime.className = 'izcelts-zime';
      izceltsZime.textContent = '★ Izcelts';
      kaste.appendChild(izceltsZime);
    }
    kaste.appendChild(kartite.sakne);
    sarakstaVieta.appendChild(kaste);
    if (listObserver) {
      listViews.set(kaste, {kind:ieraksts.veids, row:ieraksts.dati});
      listObserver.observe(kaste);
    }

    sarakstaKartites.push(kartite);
  });
  atjaunotSarakstaDatus();
}

// Atjauno attālumus un zvaigznītes jau uzzīmētajām kartītēm
// (piem., kad noteikta atrašanās vieta vai ielādēti favorīti)
function atjaunotSarakstaDatus() {
  sarakstaKartites.forEach(function (k) {
    k.atjaunotAttalumu();
    if (k.zvaigzne) k.zvaigzne.atjaunot();
  });
}

// Pārslēdz starp karti un sarakstu
function rodiSkatu(skats) {
  esosaisSkats = skats;
  var irSaraksts = (skats === 'saraksts');

  kartesElements.hidden = irSaraksts;
  sarakstaVieta.hidden = !irSaraksts;

  if (irSaraksts) {
    if (gaidaKlikski) beigtVietasIzveli();
    karte.closePopup();
    atjaunotSarakstu();
    sarakstaVieta.scrollTop = 0;
  } else {
    karte.invalidateSize();   // karte bija paslēpta, tāpēc tai jāpārrēķina izmērs
  }

  btnSkats.querySelectorAll('.skats-opcija').forEach(function (el) {
    el.classList.toggle('aktivs', el.dataset.skats === skats);
  });
  var tituls = irSaraksts ? 'Pārslēgt uz karti' : 'Pārslēgt uz sarakstu';
  btnSkats.title = tituls;
  btnSkats.setAttribute('aria-label', tituls);
}

btnSkats.addEventListener('click', function () {
  rodiSkatu(esosaisSkats === 'karte' ? 'saraksts' : 'karte');
});


ieladetPinus();


// ========== 5. REĢISTRĀCIJA UN PIESLĒGŠANĀS ==========

var authLogs          = document.getElementById('auth-logs');
var loginSkats        = document.getElementById('auth-login-skats');
var registerSkats     = document.getElementById('auth-register-skats');
var loginZinojums     = document.getElementById('login-zinojums');
var registerZinojums  = document.getElementById('reg-zinojums');
var resetSkats        = document.getElementById('auth-reset-skats');
var newpassSkats      = document.getElementById('auth-newpass-skats');
var resetZinojums     = document.getElementById('reset-zinojums');
var newpassZinojums   = document.getElementById('np-zinojums');

// ---------- Kļūdu tulkošana latviski ----------
// Pieņem Supabase kļūdu un atgriež saprotamu tekstu latviešu valodā.
// Ja gribi pievienot jaunu tulkojumu, pievieno jaunu "if" pirms pēdējās rindas.
function latviskaKluda(kluda) {
  var kods   = kluda.code || '';
  var teksts = (kluda.message || '').toLowerCase();

  // --- Pieslēgšanās un reģistrācija ---
  if (kods === 'invalid_credentials' || teksts.indexOf('invalid login credentials') !== -1) {
    return 'Nepareizs e-pasts vai parole.';
  }
  if (kods === 'email_not_confirmed' || teksts.indexOf('email not confirmed') !== -1) {
    return 'E-pasts vēl nav apstiprināts. Atver savu e-pastu un uzspied apstiprinājuma saiti.';
  }
  if (kods === 'user_already_exists' || kods === 'email_exists' || teksts.indexOf('already registered') !== -1) {
    return 'Šis e-pasts jau tiek lietots. Mēģini pieslēgties.';
  }
  if (kods === 'same_password' || teksts.indexOf('different from the old') !== -1) {
    return 'Jaunajai parolei jābūt citādai nekā vecajai.';
  }
  if (kods === 'weak_password' || teksts.indexOf('at least 6') !== -1 || teksts.indexOf('password should be') !== -1) {
    return 'Parole ir pārāk vāja. Tai jābūt vismaz 6 simbolus garai.';
  }
  if (kods === 'email_address_invalid' || teksts.indexOf('invalid format') !== -1 ||
      (teksts.indexOf('email') !== -1 && teksts.indexOf('invalid') !== -1)) {
    return 'E-pasta adrese nav derīga.';
  }
  if (kods === 'over_request_rate_limit' || kods === 'over_email_send_rate_limit' ||
      teksts.indexOf('rate limit') !== -1 || teksts.indexOf('for security purposes') !== -1) {
    return 'Pārāk daudz mēģinājumu. Uzgaidi mirkli un mēģini vēlreiz.';
  }
  if (kods === 'signup_disabled') {
    return 'Reģistrācija pašlaik nav pieejama.';
  }

  // --- Datubāze ---
  if (kods === '42501' || teksts.indexOf('row-level security') !== -1) {
    return 'Tev nav tiesību veikt šo darbību. Mēģini pieslēgties vēlreiz.';
  }
  if (kods === 'PGRST301' || teksts.indexOf('jwt') !== -1) {
    return 'Pieslēgšanās sesija ir beigusies. Pieslēdzies vēlreiz.';
  }
  if (kods === '23505') {
    return 'Šāds ieraksts jau pastāv.';
  }
  if (kods === '23502') {
    return 'Nav aizpildīts kāds obligātais lauks.';
  }
  if (kods === '23514' || kods === '22001') {
    return 'Ievadītā vērtība nav derīga vai ir pārāk gara.';
  }
  // Mūsu pašu ziņojumi no datubāzes (piem. ziņošanas pārbaudes) jau ir latviski
  if (kods === 'P0001') {
    return kluda.message;
  }

  // --- Savienojums ---
  if (teksts.indexOf('failed to fetch') !== -1 || teksts.indexOf('network') !== -1 ||
      kluda.name === 'AuthRetryableFetchError') {
    return 'Nav savienojuma ar serveri. Pārbaudi internetu un mēģini vēlreiz.';
  }

  return 'Kaut kas nogāja greizi. Pamēģini vēlreiz.';
}

// ---------- Palīgfunkcijas ----------
function epastsIrDerigs(epasts) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epasts);
}

// Parāda ziņojumu zem formas. veids: 'kluda' (sarkans), 'ok' (zaļš), 'info' (violets)
function paradiZinojumu(elements, teksts, veids) {
  elements.textContent = teksts;
  elements.className = 'auth-zinojums' + (veids === 'ok' ? ' ok' : veids === 'info' ? ' info' : '');
}

// Parāda vienu no skatiem: 'login', 'register', 'reset' (aizmirsta parole) vai 'newpass' (jauna parole)
function rutaAuthSkats(skats) {
  document.getElementById('auth-oauth-skats').hidden = (skats !== 'oauth');
  if (skats === 'register' || skats === 'oauth') {
    var pref = skats === 'register' ? 'reg' : 'oauth';
    document.getElementById(pref + '-noteikumi').checked = false;
    document.getElementById(pref === 'reg' ? 'btn-register' : 'btn-oauth-turpinat').disabled = true;
  }
  loginSkats.hidden    = (skats !== 'login');
  registerSkats.hidden = (skats !== 'register');
  resetSkats.hidden    = (skats !== 'reset');
  newpassSkats.hidden  = (skats !== 'newpass');
  paradiZinojumu(loginZinojums, '');
  paradiZinojumu(registerZinojums, '');
  paradiZinojumu(resetZinojums, '');
  paradiZinojumu(newpassZinojums, '');
}

// Atver logu. Pēc noklusējuma rāda pieslēgšanos.
// teksts (nav obligāts) ir paskaidrojums, piem. "Lai ziņotu, jāpieslēdzas."
function atvertAuth(skats, teksts) {
  skats = skats || 'login';
  rutaAuthSkats(skats);
  if (teksts) {
    var zinojumuVieta = {
      login: loginZinojums, register: registerZinojums,
      reset: resetZinojums, newpass: newpassZinojums
    }[skats];
    paradiZinojumu(zinojumuVieta, teksts, 'info');
  }
  if (!authLogs.open) authLogs.showModal();
}

// ---------- Pogas un pārslēgšanās ----------
document.getElementById('btn-pieslegties').addEventListener('click', function () {
  atvertAuth('login');
});
authLogs.addEventListener('close', function () {
  sessionStorage.removeItem('naudmeklis-pievienot');
});
document.getElementById('btn-aizvert').addEventListener('click', function () {
  authLogs.close();
});

// "Nav konta? Reģistrēties" un "Jau ir konts? Pieslēgties" (e-pastu pārnes līdzi)
document.getElementById('btn-uz-registraciju').addEventListener('click', function () {
  var epasts = document.getElementById('login-epasts').value;
  rutaAuthSkats('register');
  document.getElementById('reg-epasts').value = epasts;
});
document.getElementById('btn-uz-pieslegsanos').addEventListener('click', function () {
  var epasts = document.getElementById('reg-epasts').value;
  rutaAuthSkats('login');
  document.getElementById('login-epasts').value = epasts;
});

// ---------- Pieslēgšanās ----------
document.getElementById('login-forma').addEventListener('submit', async function (e) {
  e.preventDefault();
  var forma  = e.target;
  var epasts = document.getElementById('login-epasts').value.trim();
  var parole = document.getElementById('login-parole').value;

  if (epasts === '')              { paradiZinojumu(loginZinojums, 'Ievadi e-pasta adresi.'); return; }
  if (!epastsIrDerigs(epasts))    { paradiZinojumu(loginZinojums, 'E-pasta adrese nav derīga.'); return; }
  if (parole === '')              { paradiZinojumu(loginZinojums, 'Ievadi paroli.'); return; }

  var poga = document.getElementById('btn-login');
  poga.disabled = true;
  poga.textContent = 'Uzgaidi...';
  paradiZinojumu(loginZinojums, '');

  var rezultats;
  try {
    rezultats = await sb.auth.signInWithPassword({ email: epasts, password: parole });
  } catch (err) {
    rezultats = { error: err };
  }

  poga.disabled = false;
  poga.textContent = 'Pieslēgties';

  if (rezultats.error) {
    paradiZinojumu(loginZinojums, latviskaKluda(rezultats.error));
    return;
  }

  forma.reset();
  authLogs.close();
});
// ---------- Pieslēgšanās ar Google un Facebook ----------
var oauthPakalpojums = 'google';
['reg', 'oauth'].forEach(function (pref) {
  var check = document.getElementById(pref + '-noteikumi');
  var btn = document.getElementById(pref === 'reg' ? 'btn-register' : 'btn-oauth-turpinat');
  check.addEventListener('change', function () { btn.disabled = !check.checked; });
});
document.querySelectorAll('.google-btn, .facebook-btn').forEach(function (poga) {
  poga.addEventListener('click', function () {
    oauthPakalpojums = poga.classList.contains('facebook-btn') ? 'facebook' : 'google';
    rutaAuthSkats('oauth');
    paradiZinojumu(document.getElementById('oauth-zinojums'), '');
  });
});
document.getElementById('btn-oauth-atpakal').addEventListener('click', function () { rutaAuthSkats('login'); });
document.getElementById('btn-oauth-turpinat').addEventListener('click', async function () {
  if (!document.getElementById('oauth-noteikumi').checked) return;
  var poga = this;
  poga.disabled = true;
  var vieta = document.getElementById('oauth-zinojums');
  try {
    var r = await sb.auth.signInWithOAuth({provider: oauthPakalpojums, options: {redirectTo: window.location.origin + window.location.pathname.replace(/index\.html$/, '')}});
    if (r.error) throw r.error;
  } catch (err) {
    paradiZinojumu(vieta, latviskaKluda(err));
    poga.disabled = !document.getElementById('oauth-noteikumi').checked;
  }
});
// ---------- Reģistrācija ----------
document.getElementById('register-forma').addEventListener('submit', async function (e) {
  e.preventDefault();
  var forma   = e.target;
  var epasts  = document.getElementById('reg-epasts').value.trim();
  var parole  = document.getElementById('reg-parole').value;
  var parole2 = document.getElementById('reg-parole2').value;

  if (epasts === '')            { paradiZinojumu(registerZinojums, 'Ievadi e-pasta adresi.'); return; }
  if (!epastsIrDerigs(epasts))  { paradiZinojumu(registerZinojums, 'E-pasta adrese nav derīga.'); return; }
  if (parole.length < 6)        { paradiZinojumu(registerZinojums, 'Parolei jābūt vismaz 6 simbolus garai.'); return; }
  if (!document.getElementById('reg-noteikumi').checked) { paradiZinojumu(registerZinojums, 'Apstiprini lietošanas noteikumus.'); return; }
  if (parole !== parole2)       { paradiZinojumu(registerZinojums, 'Paroles nesakrīt.'); return; }

  var poga = document.getElementById('btn-register');
  poga.disabled = true;
  poga.textContent = 'Uzgaidi...';
  paradiZinojumu(registerZinojums, '');

  var rezultats;
  try {
    rezultats = await sb.auth.signUp({ email: epasts, password: parole });
  } catch (err) {
    rezultats = { error: err };
  }

  poga.disabled = !document.getElementById('reg-noteikumi').checked;
  poga.textContent = 'Reģistrēties';

  if (rezultats.error) {
    paradiZinojumu(registerZinojums, latviskaKluda(rezultats.error));
    return;
  }

  // Ja e-pasts jau ir reģistrēts, Supabase kļūdu neatgriež, bet "identities" ir tukšs
  var lietotajs = rezultats.data && rezultats.data.user;
  if (lietotajs && lietotajs.identities && lietotajs.identities.length === 0) {
    paradiZinojumu(registerZinojums, 'Šis e-pasts jau tiek lietots. Mēģini pieslēgties.');
    return;
  }

  // Ja apstiprināt e-pastu nav jāprasa, lietotājs jau ir pieslēdzies
  if (rezultats.data && rezultats.data.session) {
    forma.reset();
    authLogs.close();
    return;
  }

  // Citādi jāapstiprina e-pasts: pārslēdzam uz pieslēgšanos ar paskaidrojumu
  forma.reset();
  rutaAuthSkats('login');
  document.getElementById('login-epasts').value = epasts;
  paradiZinojumu(loginZinojums,
    'Reģistrācija izdevās! Nosūtījām apstiprinājuma saiti uz ' + epasts +
    '. Uzspied to, tad pieslēdzies.', 'ok');
});

// ---------- Aizmirsta parole ----------
// "Aizmirsi paroli?" atver e-pasta ievades skatu (e-pastu pārnes līdzi)
document.getElementById('btn-aizmirsu-paroli').addEventListener('click', function () {
  var epasts = document.getElementById('login-epasts').value;
  rutaAuthSkats('reset');
  document.getElementById('reset-epasts').value = epasts;
});
document.getElementById('btn-reset-atpakal').addEventListener('click', function () {
  var epasts = document.getElementById('reset-epasts').value;
  rutaAuthSkats('login');
  document.getElementById('login-epasts').value = epasts;
});

// Nosūta e-pastu ar paroles atjaunošanas saiti
document.getElementById('reset-forma').addEventListener('submit', async function (e) {
  e.preventDefault();
  var epasts = document.getElementById('reset-epasts').value.trim();

  if (epasts === '')           { paradiZinojumu(resetZinojums, 'Ievadi e-pasta adresi.'); return; }
  if (!epastsIrDerigs(epasts)) { paradiZinojumu(resetZinojums, 'E-pasta adrese nav derīga.'); return; }

  var poga = document.getElementById('btn-reset');
  poga.disabled = true;
  poga.textContent = 'Uzgaidi...';
  paradiZinojumu(resetZinojums, '');

  // Uz kurieni atgriezties pēc saites uzspiešanas (šī lapa). Šai adresei jābūt arī Supabase
  // sadaļā Authentication > URL Configuration > Redirect URLs.
  var atgriesanasAdrese = window.location.origin + window.location.pathname.replace(/index\.html$/, '');

  var rezultats;
  try {
    rezultats = await sb.auth.resetPasswordForEmail(epasts, { redirectTo: atgriesanasAdrese });
  } catch (err) {
    rezultats = { error: err };
  }

  if (rezultats.error) {
    poga.disabled = false;
    poga.textContent = 'Nosūtīt saiti';
    paradiZinojumu(resetZinojums, latviskaKluda(rezultats.error));
    return;
  }

  // Apzināti nesakām, vai šāds konts pastāv (lai citi nevarētu pārbaudīt svešus e-pastus)
  paradiZinojumu(resetZinojums,
    'Ja šāds konts pastāv, nosūtījām paroles atjaunošanas saiti uz ' + epasts +
    '. Pārbaudi arī surogātpasta (spam) mapi.', 'ok');

  // Nākamo e-pastu drīkst sūtīt tikai pēc minūtes
  setTimeout(function () {
    poga.disabled = false;
    poga.textContent = 'Nosūtīt saiti';
  }, 60000);
});

// Jaunas paroles saglabāšana (šis skats atveras pats, kad lietotājs atver saiti no e-pasta)
document.getElementById('newpass-forma').addEventListener('submit', async function (e) {
  e.preventDefault();
  var forma   = e.target;
  var parole  = document.getElementById('np-parole').value;
  var parole2 = document.getElementById('np-parole2').value;

  if (parole.length < 6)  { paradiZinojumu(newpassZinojums, 'Parolei jābūt vismaz 6 simbolus garai.'); return; }
  if (parole !== parole2) { paradiZinojumu(newpassZinojums, 'Paroles nesakrīt.'); return; }

  var poga = document.getElementById('btn-newpass');
  poga.disabled = true;
  poga.textContent = 'Uzgaidi...';
  paradiZinojumu(newpassZinojums, '');

  var rezultats;
  try {
    rezultats = await sb.auth.updateUser({ password: parole });
  } catch (err) {
    rezultats = { error: err };
  }

  poga.disabled = false;
  poga.textContent = 'Saglabāt paroli';

  if (rezultats.error) {
    paradiZinojumu(newpassZinojums, latviskaKluda(rezultats.error));
    return;
  }

  forma.reset();
  authLogs.close();
  paradiPazinojumu('✓ Parole nomainīta!');
});

document.getElementById('btn-iziet').addEventListener('click', async function () {
  try { await stopDevice(); } catch { paradiPazinojumu('Pārbaudi paziņojumu atļauju pārlūkā.'); }
  await sb.auth.signOut();
});

// Ja e-pasta saite ir novecojusi vai jau izmantota
if (saiteNederiga) {
  setTimeout(function () { paradiPazinojumu('Saite ir novecojusi vai jau izmantota. Mēģini vēlreiz.', 5000); }, 600);
}

// Seko, vai lietotājs ir pieslēdzies, un parāda pareizās pogas
var pedejaisPieslegts = null;   // lai zinātu, vai pieslēgšanās stāvoklis tiešām mainījies

sb.auth.onAuthStateChange(function (notikums, sesija) {
  var pieslegts = sesija !== null;
  if (manaLietotajaId !== (sesija?.user.id || null)) {
    setTimeout(() => {
      if (!manaLietotajaId) maniLogs.close();
      showAlerts();
    },0);
  }
  manaLietotajaId = pieslegts ? sesija.user.id : null;

  // Lietotājs atvēra paroles atjaunošanas saiti no e-pasta: parādām jaunas paroles logu
  if (notikums === 'PASSWORD_RECOVERY') {
    setTimeout(function () { atvertAuth('newpass'); }, 0);
  }

  // Lietotājs uzspieda apstiprinājuma saiti e-pastā: parādām paziņojumu ekrāna vidū (tikai vienreiz)
  if (notikums === 'SIGNED_IN' && epastsApstiprinats) {
    epastsApstiprinats = false;
    setTimeout(function () { paradiPazinojumu('✓ E-pasts apstiprināts! Tu esi pieslēdzies.', 4000); }, 0);
  }
  if (notikums !== 'INITIAL_SESSION' && (visasHalturas.length > 0 || visiMeklejie.length > 0)) pielietotFiltrus();   // pārzīmē pin'us, lai savi sludinājumi iegūtu dzelteno apmali

  // Kontakti ir redzami tikai pieslēgtiem, tāpēc pieslēdzoties vai izejot sludinājumus ielādē no jauna
  // (setTimeout, lai neizsauktu Supabase tieši šajā funkcijā)
  if (pedejaisPieslegts !== null && pedejaisPieslegts !== pieslegts) setTimeout(ieladetPinus, 0);
  pedejaisPieslegts = pieslegts;
  document.getElementById('btn-pieslegties').style.display = pieslegts ? 'none' : 'inline-block';
  document.getElementById('btn-iziet').style.display = pieslegts ? 'inline-block' : 'none';
  document.getElementById('btn-mani').style.display = pieslegts ? 'inline-block' : 'none';
  if (pieslegts && (notikums === 'SIGNED_IN' || notikums === 'INITIAL_SESSION')) {
    var veids = sessionStorage.getItem('naudmeklis-pievienot');
    if (veids === 'sevi' || veids === 'haltura') {
      sessionStorage.removeItem('naudmeklis-pievienot');
      setTimeout(function () {
        if (authLogs.open) authLogs.close();
        saktPievienosanu(veids);
      }, 0);
    }
  }

  // Favorīti: ielādē pēc pieslēgšanās, notīra pēc iziešanas
  // (setTimeout, lai neizsauktu Supabase tieši šajā funkcijā)
  if (pieslegts) {
    setTimeout(ieladetFavoritusId, 0);
  } else {
    manaFavoriti = new Set();
    atjaunotSarakstaDatus();
  }
});


// ========== 6. HALTŪRAS PIEVIENOŠANA ==========

var SEVI_LIMITA_TEKSTS = 'Tev jau ir sludinājums par sevi. To vari rediģēt vai dzēst sadaļā “Mans profils”.';

function saskaititSludinajumus(tabula, lietotajaId) {
  return sb.from(tabula).select('id', { count: 'exact', head: true }).eq('user_id', lietotajaId);
}

// Īss paziņojums ekrāna vidū, kas pēc brīža pats pazūd
function paradiPazinojumu(teksts, ms) {
  var el = document.getElementById('pazinojums-centra');
  if (!el) {
    el = document.createElement('div');
    el.id = 'pazinojums-centra';
    el.className = 'pazinojums-centra';
    document.body.appendChild(el);
  }
  el.textContent = teksts;
  el.classList.add('redzams');
  clearTimeout(el._taimeris);
  el._taimeris = setTimeout(function () {
    el.classList.remove('redzams');
  }, ms || 2500);   // ms nav obligāts, pēc noklusējuma 2,5 sekundes
}

var halturaLogs = document.getElementById('haltura-logs');
var hZinojums = document.getElementById('h-zinojums');
var gaidaKlikski = false;
var vietasNorade = document.getElementById('vietas-norade');
var atceltVietu = document.getElementById('atcelt-vietas-izveli');

function beigtVietasIzveli() {
  gaidaKlikski = false;
  if (vietasNorade) vietasNorade.hidden = true;
}

if (atceltVietu) atceltVietu.addEventListener('click', function () {
  beigtVietasIzveli();
  document.getElementById('btn-pievienot').focus();
});
var izveletaVieta = null;
var pagaiduPins = null;

var izveleLogs = document.getElementById('pievienot-izvele-logs');
var seviLogs = document.getElementById('sevi-logs');
var sZinojums = document.getElementById('s-zinojums');
var pievienosanasVeids = 'haltura';   // 'haltura' vai 'sevi': ko šobrīd pievieno

document.getElementById('btn-pievienot').addEventListener('click', function () {
  beigtVietasIzveli();
  izveleLogs.showModal();
});

document.getElementById('btn-izvele-atcelt').addEventListener('click', function () {
  izveleLogs.close();
});
document.getElementById('btn-izvele-haltura').addEventListener('click', function () {
  saktPievienosanu('haltura');
});
document.getElementById('btn-izvele-sevi').addEventListener('click', function () {
  saktPievienosanu('sevi');
});

// Kopīga sākšana abiem veidiem: pārbauda limitu un gaida klikšķi kartē
async function saktPievienosanu(veids) {
  izveleLogs.close();

  var sesija = await sb.auth.getSession();
  if (!sesija.data.session) {
    sessionStorage.setItem('naudmeklis-pievienot', veids);
    atvertAuth('login', veids === 'sevi' ? 'Pieslēdzies, lai ievietotu sludinājumu par sevi.' : 'Pieslēdzies, lai piedāvātu darbu.');
    return;
  }

  if (veids === 'sevi') {
    var skaits = await saskaititSludinajumus('seekers', sesija.data.session.user.id);
    if (skaits.error || skaits.count == null) {
      paradiPazinojumu('Neizdevās pārbaudīt tavus sludinājumus. Mēģini vēlreiz.', 4000);
      return;
    }
    if (skaits.count >= 1) {
      paradiPazinojumu(SEVI_LIMITA_TEKSTS, 4000);
      return;
    }
  }

  pievienosanasVeids = veids;
  gaidaKlikski = true;
  if (esosaisSkats !== 'karte') rodiSkatu('karte');   // klikšķis jāizdara kartē
  var norade = veids === 'sevi'
    ? 'Izvēlies kartē aptuvenu vietu, kur vēlies, lai tevi atrod.'
    : 'Izvēlies kartē vietu, kur jāveic darbs.';
  if (!vietasNorade) { alert(norade); return; } // Iepriekš kešotai lapas versijai.
  document.getElementById('vietas-norades-teksts').textContent = norade;
  vietasNorade.hidden = false;
  atceltVietu.focus({ preventScroll: true });
}

karte.on('click', function (e) {
  if (!gaidaKlikski) return;
  beigtVietasIzveli();
  izveletaVieta = e.latlng;

  if (pagaiduPins) karte.removeLayer(pagaiduPins);
  pagaiduPins = L.marker(e.latlng).addTo(karte);

  if (pievienosanasVeids === 'sevi') {
    sZinojums.textContent = '';
    document.getElementById('s-noteikumi').checked = false;
    document.getElementById('btn-s-saglabat').disabled = true;
    seviLogs.showModal();
  } else {
    hZinojums.textContent = '';
    document.getElementById('h-noteikumi').checked = false;
    document.getElementById('btn-saglabat').disabled = saglabaHalturu;
    halturaLogs.showModal();
  }
});

document.getElementById('btn-atcelt').addEventListener('click', function () {
  halturaLogs.close();
  if (pagaiduPins) karte.removeLayer(pagaiduPins);
});

var saglabaHalturu = false;
function halturasKluda(teksts) {
  hZinojums.textContent = teksts;
  hZinojums.scrollIntoView({ block: 'nearest' });
}
document.getElementById('h-noteikumi').addEventListener('change', function () {
  hZinojums.textContent = '';
});
document.getElementById('btn-saglabat').addEventListener('click', async function () {
  if (!document.getElementById('h-noteikumi').checked) {
    halturasKluda('Lai publicētu sludinājumu, apstiprini noteikumus.');
    return;
  }
  var nosaukums = document.getElementById('h-nosaukums').value.trim();
  var kategorija = document.getElementById('h-kategorija').value;

  var kontakti = document.getElementById('h-kontakti').value.trim();


  if (nosaukums === '') {
    halturasKluda('Ieraksti nosaukumu.');
    return;
  }
  if (kontakti === '') {
    halturasKluda('Ieraksti kontaktinformāciju (tālruni vai e-pastu).');
    return;
  }
  if (!kontaktaVeids(kontakti)) {
    halturasKluda(KONTAKTU_KLUDA);
    return;
  }

  const pay = jaunaSamaksa.read();
  if (!pay) return;
  if (saglabaHalturu) return;
  saglabaHalturu = true;
  var sakumaTeksts = this.textContent;
  hZinojums.textContent = '';
  try {
    if (!(await apstiprinatIevietosanu())) return;
    this.disabled = true;
    this.textContent = 'Saglabā sludinājumu…';
    document.getElementById('btn-atcelt').disabled = true;
    var sesija = await sb.auth.getSession();
    if (!sesija.data.session) {
      halturasKluda('Lai publicētu sludinājumu, pieslēdzies vēlreiz.');
      return;
    }
    var lietotajs = sesija.data.session.user;

    var rezultats = await sb.from('gigs').insert({
      title: nosaukums,
      category: kategorija,
      price: pay.price,
      contact: kontakti,
      description: pay.description,
      lat: izveletaVieta.lat,
      lon: izveletaVieta.lng,
      user_id: lietotajs.id
    }).select('id').single();

    if (rezultats.error) {
      halturasKluda(latviskaKluda(rezultats.error));
      return;
    }

    if (pagaiduPins) karte.removeLayer(pagaiduPins);

    document.getElementById('h-nosaukums').value = '';
    jaunaSamaksa.load({});
    document.getElementById('h-kontakti').value = '';

    halturaLogs.close();
    var id = rezultats.data && rezultats.data.id;
    paradiPazinojumu('Atver maksājuma lapu…', 10000);
    if (!id || !(await atvertIevietosanasApmaksu(id, null))) {
      paradiPazinojumu('Sludinājums saglabāts kā melnraksts. Apmaksu vari turpināt sadaļā “Mans profils”.', 6000);
    }
  } catch (kluda) {
    if (halturaLogs.open) halturasKluda(latviskaKluda(kluda));
    else paradiPazinojumu('Pārbaudi melnrakstu sadaļā “Mans profils”, lai turpinātu apmaksu.', 6000);
  } finally {
    saglabaHalturu = false;
    this.disabled = false;
    this.textContent = sakumaTeksts;
    document.getElementById('btn-atcelt').disabled = false;
  }
});


// ---------- "Pievienot sevi": darba meklētāja saglabāšana ----------
document.getElementById('btn-s-atcelt').addEventListener('click', function () {
  seviLogs.close();
  if (pagaiduPins) karte.removeLayer(pagaiduPins);
});

// Esošajam 30 dienu termiņam pieskaita divus kalendāros mēnešus UTC.
// Ja mērķa mēnesī nav šī datuma, izmanto tā pēdējo dienu.
function seviTermins(tagad = Date.now()) {
  const beigas = new Date(tagad + 30 * 86400000);
  const diena = beigas.getUTCDate();
  beigas.setUTCMonth(beigas.getUTCMonth() + 3, 0);
  beigas.setUTCDate(Math.min(diena, beigas.getUTCDate()));
  return beigas.toISOString();
}

var publiceSevi = false;
document.getElementById('s-noteikumi').addEventListener('change', function () {
  document.getElementById('btn-s-saglabat').disabled = publiceSevi || !this.checked;
});
document.getElementById('btn-s-saglabat').addEventListener('click', async function () {
  if (!document.getElementById('s-noteikumi').checked) {
    sZinojums.textContent = 'Lai publicētu sludinājumu, apstiprini noteikumus.';
    return;
  }
  var vards = document.getElementById('s-vards').value.trim();
  var uzvards = document.getElementById('s-uzvards').value.trim();
  var kontakti = document.getElementById('s-kontakti').value.trim();
  var apraksts = document.getElementById('s-apraksts').value.trim();

  if (vards === '') {
    sZinojums.textContent = 'Ieraksti vārdu.';
    return;
  }
  if (kontakti === '') {
    sZinojums.textContent = 'Ieraksti kontaktinformāciju (tālruni vai e-pastu).';
    return;
  }
  if (!kontaktaVeids(kontakti)) {
    sZinojums.textContent = KONTAKTU_KLUDA;
    return;
  }
  if (apraksts === '') {
    sZinojums.textContent = 'Uzraksti aprakstu.';
    return;
  }

  if (publiceSevi) return;
  publiceSevi = true;
  this.disabled = true;
  try {
    var sesija = await sb.auth.getSession();
    if (!sesija.data.session) {
      sZinojums.textContent = 'Lai publicētu sludinājumu, pieslēdzies vēlreiz.';
      return;
    }
    var lietotajs = sesija.data.session.user;
    var skaits = await saskaititSludinajumus('seekers', lietotajs.id);
    if (skaits.error || skaits.count == null) {
      sZinojums.textContent = 'Neizdevās pārbaudīt tavus sludinājumus. Mēģini vēlreiz.';
      return;
    }
    if (skaits.count >= 1) {
      sZinojums.textContent = SEVI_LIMITA_TEKSTS;
      return;
    }

    var rezultats = await sb.from('seekers').insert({
      expires_at: seviTermins(),
      first_name: vards,
      last_name: uzvards === '' ? null : uzvards,
      contact: kontakti,
      description: apraksts,
      lat: izveletaVieta.lat,
      lon: izveletaVieta.lng,
      user_id: lietotajs.id
    });

    if (rezultats.error) {
      // Datubāzes limits (P0001): aizveram logu un parādām paziņojumu ekrāna vidū
      if (rezultats.error.code === 'P0001') {
        if (pagaiduPins) karte.removeLayer(pagaiduPins);
        seviLogs.close();
        paradiPazinojumu(SEVI_LIMITA_TEKSTS, 4000);
        return;
      }
      sZinojums.textContent = latviskaKluda(rezultats.error);
      return;
    }

    if (pagaiduPins) karte.removeLayer(pagaiduPins);
    ieladetPinus();   // pārlādē visus pin'us no datubāzes

    document.getElementById('s-vards').value = '';
    document.getElementById('s-uzvards').value = '';
    document.getElementById('s-kontakti').value = '';
    document.getElementById('s-apraksts').value = '';
    seviLogs.close();
    paradiPazinojumu('✓ Sludinājums veiksmīgi pievienots!');
  } catch (kluda) {
    sZinojums.textContent = latviskaKluda(kluda);
  } finally {
    publiceSevi = false;
    this.disabled = !document.getElementById('s-noteikumi').checked;
  }
});


// ========== 7. MANS PROFILS (profils + mani sludinājumi) ==========

var maniLogs = document.getElementById('mani-logs');
var maniSaraksts = document.getElementById('mani-saraksts');
// Šeit ir VIENĪGĀ vieta, kur jāmaina kategorijas.
// No šī saraksta tiek izveidotas filtru pogas, izvēlne "Pievienot haltūru"
// un izvēlne sludinājumu rediģēšanā.
var kategorijas = [
  'Dārza darbi',
  'Malka un pagalms',
  'Sniega tīrīšana',
  'Pārvākšana un nešana',
  'Uzkopšana',
  'Sīki remonti',
  'Dzīvnieku pieskatīšana',
  'Citi'
];

// Iestatījumi un jaunumu saraksts ir lokāli katram kontam šajā pārlūkā.
const alertsPanel = document.getElementById('nm-alerts');
const alertEl = name => document.getElementById('nm-' + name);
let selectedPoint, alertBusy = false;
const alertTitles = new Map();
for (const category of kategorijas) {
  const label = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.value = category;
  label.append(box,category);
  alertEl('cats').append(label);
}
function alertKey() { return 'nm-alerts-v1:' + manaLietotajaId; }
function readAlerts() {
  try { return manaLietotajaId && JSON.parse(localStorage.getItem(alertKey())); }
  catch { return null; }
}
// GeoNames LV, CC BY 4.0. Atlasīti vietvārdi un noapaļoti centru punkti.
// Meklēšana notiek pārlūkā, arī tad, ja nosaukumu ievada bez diakritiskajām zīmēm.
const alertPlaces = [
  ["Aglona", 56.133, 27.007],
  ["Ainaži", 57.863, 24.359],
  ["Aizkraukle", 56.605, 25.255],
  ["Aizkraukles novads", 56.602, 25.252],
  ["Aizpute", 56.721, 21.602],
  ["Aknīste", 56.162, 25.748],
  ["Aloja", 57.767, 24.877],
  ["Alsunga", 56.982, 21.559],
  ["Alūksne", 57.422, 27.047],
  ["Alūksnes novads", 57.417, 27.0],
  ["Ape", 57.539, 26.693],
  ["Auce", 56.46, 22.902],
  ["Augšdaugavas novads", 55.96, 26.345],
  ["Baldone", 56.745, 24.401],
  ["Baloži", 56.876, 24.118],
  ["Balvi", 57.131, 27.266],
  ["Balvu novads", 57.033, 27.44],
  ["Bauska", 56.407, 24.187],
  ["Bauskas novads", 56.5, 24.333],
  ["Beberbeķi", 56.943, 23.956],
  ["Berģi", 56.986, 24.299],
  ["Bolderāja", 57.031, 24.056],
  ["Brocēni", 56.679, 22.569],
  ["Bukulti", 57.021, 24.264],
  ["Cesvaine", 56.968, 26.308],
  ["Cēsis", 57.312, 25.275],
  ["Cēsu novads", 57.242, 25.413],
  ["Dagda", 56.095, 27.537],
  ["Daugavgrīva", 57.043, 24.036],
  ["Daugavpils", 55.883, 26.533],
  ["Dienvidkurzemes novads", 56.536, 21.174],
  ["Dobele", 56.624, 23.275],
  ["Dobeles novads", 56.583, 23.167],
  ["Drabeši", 57.243, 25.277],
  ["Dreiliņi", 56.944, 24.243],
  ["Dundaga", 57.505, 22.35],
  ["Durbe", 56.589, 21.37],
  ["Dārzciems", 56.946, 24.175],
  ["Engure", 57.161, 23.225],
  ["Garkalne", 57.045, 24.42],
  ["Grobiņa", 56.535, 21.168],
  ["Gulbene", 57.178, 26.753],
  ["Gulbenes novads", 57.167, 26.667],
  ["Iecava", 56.598, 24.208],
  ["Ikšķile", 56.834, 24.497],
  ["Ilūkste", 55.978, 26.297],
  ["Inčukalns", 57.099, 24.686],
  ["Jaunaglona", 56.161, 27.007],
  ["Jaunciems", 57.039, 24.174],
  ["Jaunjelgava", 56.613, 25.083],
  ["Jaunmārupe", 56.875, 23.939],
  ["Jaunpils", 56.731, 23.012],
  ["Jelgava", 56.65, 23.713],
  ["Jelgavas novads", 56.583, 23.75],
  ["Jumprava", 56.676, 24.972],
  ["Jēkabpils", 56.499, 25.857],
  ["Jēkabpils novads", 56.333, 25.833],
  ["Jūrmala", 56.968, 23.77],
  ["Kalnciems", 56.799, 23.615],
  ["Kalngale", 57.079, 24.159],
  ["Kandava", 57.041, 22.775],
  ["Karosta", 56.551, 21.013],
  ["Kocēni", 57.521, 25.338],
  ["Koknese", 56.652, 25.436],
  ["Krustpils", 56.511, 25.861],
  ["Krāslava", 55.895, 27.168],
  ["Krāslavas novads", 55.923, 27.32],
  ["Kuldīga", 56.974, 21.957],
  ["Kuldīgas novads", 56.833, 22.0],
  ["Kārsava", 56.784, 27.688],
  ["Lielvārde", 56.721, 24.807],
  ["Liepāja", 56.505, 21.011],
  ["Liezēre", 57.018, 26.064],
  ["Lieģi", 56.582, 21.334],
  ["Limbaži", 57.513, 24.719],
  ["Limbažu novads", 57.583, 24.667],
  ["Lubāna", 56.904, 26.716],
  ["Ludza", 56.534, 27.722],
  ["Ludzas novads", 56.5, 27.75],
  ["Līgatne", 57.234, 25.041],
  ["Līvāni", 56.354, 26.176],
  ["Līvānu novads", 56.371, 26.351],
  ["Madona", 56.853, 26.217],
  ["Madonas novads", 56.833, 26.25],
  ["Matīši", 57.699, 25.159],
  ["Mazsalaca", 57.863, 25.055],
  ["Mežaparks", 57.0, 24.16],
  ["Mežciems", 56.969, 24.234],
  ["Milzkalne", 56.978, 23.226],
  ["Mārupe", 56.905, 24.051],
  ["Mārupes novads", 56.886, 23.959],
  ["Mērsrags", 57.335, 23.125],
  ["Mūrmuiža", 57.473, 25.492],
  ["Naukšēni", 57.883, 25.456],
  ["Nereta", 56.203, 25.308],
  ["Nīca", 56.346, 21.064],
  ["Ogre", 56.816, 24.614],
  ["Ogres novads", 56.876, 25.103],
  ["Olaine", 56.796, 23.937],
  ["Olaines novads", 56.791, 23.948],
  ["Ozolnieki", 56.69, 23.776],
  ["Ošupe", 56.853, 26.742],
  ["Pilsrundāle", 56.425, 23.987],
  ["Piltene", 57.224, 21.674],
  ["Piņķi", 56.942, 23.914],
  ["Pope", 57.398, 21.852],
  ["Preiļi", 56.294, 26.725],
  ["Preiļu novads", 56.273, 26.694],
  ["Priekule", 56.447, 21.59],
  ["Priekuļi", 57.315, 25.361],
  ["Pāvilosta", 56.888, 21.186],
  ["Pļaviņas", 56.618, 25.726],
  ["Ragaciems", 57.022, 23.496],
  ["Ragana", 57.181, 24.707],
  ["Rauna", 57.332, 25.609],
  ["Riebiņi", 56.343, 26.8],
  ["Roja", 57.501, 22.809],
  ["Ropažu novads", 56.966, 24.596],
  ["Rucava", 56.163, 21.162],
  ["Rēzekne", 56.51, 27.34],
  ["Rēzeknes novads", 56.5, 27.167],
  ["Rīga", 56.946, 24.106],
  ["Rūjiena", 57.898, 25.332],
  ["Sabile", 57.046, 22.573],
  ["Sala", 56.507, 25.764],
  ["Salacgrīva", 57.753, 24.359],
  ["Salaspils", 56.86, 24.365],
  ["Salaspils novads", 56.874, 24.351],
  ["Saldus", 56.664, 22.488],
  ["Saldus novads", 56.667, 22.5],
  ["Saulkrasti", 57.262, 24.415],
  ["Saulkrastu novads", 57.251, 24.426],
  ["Seda", 57.65, 25.751],
  ["Sigulda", 57.154, 24.86],
  ["Siguldas novads", 57.13, 24.864],
  ["Silene", 55.753, 26.785],
  ["Skrunda", 56.677, 22.016],
  ["Skrīveri", 56.645, 25.121],
  ["Smiltene", 57.424, 25.902],
  ["Smiltenes novads", 57.407, 26.011],
  ["Smārde", 56.954, 23.337],
  ["Staicele", 57.836, 24.747],
  ["Stalbe", 57.371, 25.031],
  ["Stende", 57.145, 22.535],
  ["Strenči", 57.626, 25.685],
  ["Subate", 56.006, 25.908],
  ["Talsi", 57.246, 22.581],
  ["Talsu novads", 57.333, 22.583],
  ["Tukuma novads", 56.917, 23.0],
  ["Tukums", 56.968, 23.156],
  ["Tērvete", 56.48, 23.389],
  ["Tīreļi", 56.84, 23.589],
  ["Ugāle", 57.275, 22.032],
  ["Ulbroka", 56.936, 24.304],
  ["Vaiņode", 56.418, 21.854],
  ["Valdemārpils", 57.371, 22.592],
  ["Valka", 57.775, 26.01],
  ["Valkas novads", 57.583, 25.917],
  ["Valmiera", 57.541, 25.428],
  ["Valmieras novads", 57.68, 25.39],
  ["Vangaži", 57.094, 24.545],
  ["Varakļāni", 56.608, 26.754],
  ["Vecpiebalga", 57.061, 25.816],
  ["Vecrīga", 56.95, 24.104],
  ["Vecumnieki", 56.606, 24.522],
  ["Ventspils", 57.395, 21.561],
  ["Ventspils novads", 57.333, 21.833],
  ["Viesīte", 56.348, 25.555],
  ["Vilce", 56.42, 23.548],
  ["Viļaka", 57.185, 27.672],
  ["Viļāni", 56.553, 26.924],
  ["Zaķumuiža", 56.97, 24.479],
  ["Zelmeņi", 56.452, 23.352],
  ["Zilupe", 56.386, 28.122],
  ["Ādaži", 57.071, 24.337],
  ["Ādažu novads", 57.109, 24.379],
  ["Čiekurkalns", 56.984, 24.173],
  ["Ēdole", 57.021, 21.691],
  ["Ērgļi", 56.898, 25.637],
  ["Ķegums", 56.745, 24.724],
  ["Ķekava", 56.827, 24.23],
  ["Ķekavas novads", 56.798, 24.226]
];
const foldPlace = text => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const placeSearch = alertEl('search');
let placeName = '', radiusKm = 0, areaMap, circle, dot, locationRequest = 0;
const radiusButtons = [5,10,25,50,100,0].map(km => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = km ? km + ' km' : 'Visa Latvija';
  b.value = km;
  b.onclick = () => {
    cancelLocation();
    radiusKm = km;
    clearSearch();
    if (!km) { selectedPoint = null; placeName = ''; }
    showPoint();
  };
  alertEl('radius').append(b);
  return b;
});
function cancelLocation() {
  locationRequest++;
  alertEl('gps').disabled = false;
  alertEl('result').textContent = '';
}
function clearSearch() {
  placeSearch.value = '';
  alertEl('places').replaceChildren();
}
function choosePlace(point, name) {
  cancelLocation();
  clearSearch();
  selectedPoint = point.map(n => Number(n.toFixed(3)));
  placeName = name;
  if (!radiusKm) radiusKm = 25;
  showPoint();
}
function showPoint() {
  const area = alertEl('area');
  area.hidden = !radiusKm;
  for (const b of radiusButtons) b.setAttribute('aria-pressed', Number(b.value) === radiusKm);
  alertEl('point').textContent = !radiusKm ? 'Izvēlētā vieta: visa Latvija' :
    selectedPoint ? 'Izvēlētā vieta: ' + (placeName || selectedPoint.join(', ')) + ' · ' + radiusKm + ' km' :
    'Izvēlies vietu kartē vai meklē pēc nosaukuma.';
  if (!radiusKm || !alertsPanel.open || !maniLogs.open) return;
  requestAnimationFrame(() => {
    if (!radiusKm || !alertsPanel.open || !maniLogs.open) return;
    if (!areaMap) {
      areaMap = L.map('nm-map', {scrollWheelZoom:false, zoomSnap:0.25, minZoom:4, maxZoom:18}).setView(selectedPoint || [56.9,24.6],selectedPoint ? 9 : 6);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(areaMap);
      areaMap.on('click', e => {
        const {lat,lng} = e.latlng;
        choosePlace([lat,lng], '');
      });
      if (window.ResizeObserver) new ResizeObserver(() => {
        if (alertEl('map').clientWidth) areaMap.invalidateSize({animate:false});
      }).observe(alertEl('map'));
    }
    areaMap.invalidateSize({animate:false});
    if (circle) { circle.remove(); dot.remove(); circle = null; }
    if (!selectedPoint) {
      areaMap.fitBounds([[55.65,20.9],[58.1,28.25]],{animate:false});
      return;
    }
    circle = L.circle(selectedPoint,{radius:radiusKm*1000,color:'#7126ad',weight:3,fillOpacity:.18,interactive:false}).addTo(areaMap);
    dot = L.circleMarker(selectedPoint,{radius:7,color:'white',weight:3,fillColor:'#5c168a',fillOpacity:1,interactive:false}).addTo(areaMap);
    areaMap.fitBounds(circle.getBounds(),{padding:[16,16],animate:false});
  });
}
alertsPanel.addEventListener('toggle', () => {
  if (alertsPanel.open) showPoint();
  else cancelLocation();
});
maniLogs.addEventListener('close',cancelLocation);
alertEl('pick').onclick = () => {
  cancelLocation();
  clearSearch();
  if (!radiusKm) radiusKm = 25;
  showPoint();
  alertEl('area').scrollIntoView({block:'nearest'});
  requestAnimationFrame(() => alertEl('map').focus({preventScroll:true}));
};
alertEl('gps').onclick = () => {
  cancelLocation();
  clearSearch();
  const ticket = locationRequest;
  const fail = () => {
    if (ticket !== locationRequest) return;
    alertEl('gps').disabled = false;
    showPoint();
    alertEl('point').textContent += ' Neizdevās noteikt atrašanās vietu. Izvēlies vietu kartē vai meklē pēc nosaukuma.';
  };
  if (!navigator.geolocation) return fail();
  alertEl('gps').disabled = true;
  alertEl('point').textContent = 'Nosakām atrašanās vietu…';
  navigator.geolocation.getCurrentPosition(({coords}) => {
    if (ticket === locationRequest) choosePlace([coords.latitude, coords.longitude], 'Mana atrašanās vieta');
  },fail,{timeout:12000,maximumAge:60000});
};
placeSearch.oninput = () => {
  cancelLocation();
  const results = alertEl('places');
  results.replaceChildren();
  const term = foldPlace(placeSearch.value);
  if (!term) return;
  const found = alertPlaces.filter(([name]) => foldPlace(name).includes(term))
    .sort(([a],[b]) => foldPlace(a).indexOf(term) - foldPlace(b).indexOf(term) || a.localeCompare(b,'lv'));
  if (!found.length) results.textContent = 'Vieta nav atrasta. Izvēlies punktu kartē.';
  for (const [name,lat,lon] of found.slice(0,8)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.onclick = () => { choosePlace([lat,lon],name); alertEl('pick').focus({preventScroll:true}); };
    results.append(b);
  }
};
placeSearch.onkeydown = e => {
  if (e.key === 'Enter') { e.preventDefault(); alertEl('places').querySelector('button')?.click(); }
  if (e.key === 'Escape' && placeSearch.value) { e.preventDefault(); clearSearch(); }
};
function showAlerts() {
  const prefs = readAlerts();
  alertEl('state').textContent = prefs ? 'Ieslēgti' : 'Izslēgti';
  alertEl('off').hidden = !prefs;
  alertEl('save').textContent = prefs ? 'Saglabāt izmaiņas' : 'Ieslēgt paziņojumus';
  cancelLocation();
  clearSearch();
  radiusKm = prefs?.km || 0;
  selectedPoint = prefs?.point || null;
  placeName = prefs?.name || '';
  showPoint();
  for (const box of alertEl('cats').querySelectorAll('input')) box.checked = !prefs || prefs.categories.includes(box.value);
  alertEl('result').textContent = '';
  renderInbox(prefs);
}
function renderInbox(prefs) {
  const inbox = alertEl('inbox');
  inbox.replaceChildren();
  const ids = prefs?.unread || [];
  const profile = document.getElementById('btn-mani');
  if (ids.length) profile.dataset.news = ids.length;
  else delete profile.dataset.news;
  if (!prefs) return;
  const title = document.createElement('strong');
  title.textContent = ids.length ? 'Jaunas haltūras (' + ids.length + ')' : 'Jaunu haltūru vēl nav.';
  inbox.append(title);
  for (const id of ids) {
    const row = visasHalturas.find(h => String(h.id) === id);
    const link = document.createElement('button');
    link.type = 'button';
    link.textContent = row?.title || alertTitles.get(id) || 'Skatīt haltūru kartē';
    link.onclick = async () => {
      const current = readAlerts();
      if (!current) return;
      current.unread = current.unread.filter(x => x !== id);
      localStorage.setItem(alertKey(),JSON.stringify(current));
      renderInbox(current);
      if (!row) await ieladetPinus();
      const fresh = visasHalturas.find(h => String(h.id) === id && isPublicListing(h));
      if (fresh) atvertSludinajumu(fresh.id,'haltura');
      else paradiPazinojumu('Šis sludinājums vairs nav pieejams.');
    };
    inbox.append(link);
  }
}
function matchesAlert(row,prefs) {
  return row.user_id !== manaLietotajaId && isPublicListing(row) &&
    prefs.categories.includes(row.category) &&
    (!prefs.km || karte.distance(prefs.point,[row.lat,row.lon]) <= prefs.km * 1000);
}
// Ierīces abonements ir atsevišķa izvēle. Atļauju prasa tikai pēc pogas nospiešanas.
const deviceButton = alertEl('device');
const deviceStatus = alertEl('push-status');
const deviceOwner = 'nm-device-owner-v1';
let deviceReady, deviceBusy = false, deviceVersion = 0;
const supportsPush = window.isSecureContext && 'serviceWorker' in navigator &&
  'PushManager' in window && 'Notification' in window;
async function pushApi(action, subscription, prefs) {
  const {data,error} = await sb.functions.invoke('naudmeklis-push', {body:{
    action, subscription:subscription?.toJSON(), prefs:prefs && {
      categories:prefs.categories, km:prefs.km, point:prefs.point
    }
  }});
  if (error || !(action === 'key' ? data?.key : data?.ok)) throw new Error('push');
  return data;
}
function hasDevice() {
  try { return !!manaLietotajaId && localStorage.getItem(deviceOwner) === manaLietotajaId; }
  catch { return false; }
}
async function prepareDevice() {
  if (deviceBusy) return;
  const version = ++deviceVersion;
  deviceButton.hidden = true;
  deviceReady = null;
  if (!manaLietotajaId || !alertsPanel.open || !maniLogs.open) return;
  if (!supportsPush) {
    deviceStatus.textContent = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
      ? 'iPhone vai iPad ierīcē ar iOS 16.4 vai jaunāku versiju Safari izvēlnē “Kopīgot” izvēlies “Pievienot sākuma ekrānam”. Tad atver Naudmekli no jaunās ikonas.'
      : 'Šis pārlūks neatbalsta ierīces paziņojumus. Ziņas joprojām vari skatīt profilā.';
    return;
  }
  if (!readAlerts()) {
    deviceStatus.textContent = 'Vispirms saglabā paziņojumu iestatījumus augstāk.';
    return;
  }
  if (Notification.permission === 'denied' && !hasDevice()) {
    deviceStatus.textContent = 'Pārlūka vietnes iestatījumos atļauj paziņojumus un atver profilu vēlreiz.';
    return;
  }
  deviceStatus.textContent = 'Pārbaudām pieejamību…';
  try {
    const reg = await navigator.serviceWorker.register('/sw.js',{scope:'/'});
    await navigator.serviceWorker.ready;
    if (version !== deviceVersion) return;
    if (hasDevice()) {
      const current = await reg.pushManager.getSubscription();
      if (version !== deviceVersion) return;
      if (current) {
        deviceReady = {reg, current};
        deviceButton.textContent = 'Izslēgt šajā ierīcē';
        deviceButton.hidden = false;
        deviceStatus.textContent = Notification.permission==='granted' ? 'Paziņojumi ierīcē ieslēgti.' : 'Pārlūkā paziņojumi ir bloķēti.';
        return;
      }
      localStorage.removeItem(deviceOwner);
    }
    const {key} = await pushApi('key');
    if (version !== deviceVersion) return;
    const bytes = atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(88,'='));
    if (bytes.length!==65) throw new Error('key');
    deviceReady = {reg,key:Uint8Array.from(bytes,c=>c.charCodeAt(0))};
    deviceButton.textContent = 'Ieslēgt šajā ierīcē';
    deviceButton.hidden = false;
    deviceStatus.textContent = 'Pēc ieslēgšanas apstiprini atļauju pārlūkā.';
  } catch {
    if (version===deviceVersion) deviceStatus.textContent = 'Ierīces paziņojumi pašlaik nav pieejami. Paziņojumi profilā turpina darboties.';
  }
}
async function stopDevice() {
  if (!hasDevice()) return;
  const reg = supportsPush && await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    let removed = false;
    try { await pushApi('remove',sub); removed=true; } catch {}
    try { await sub.unsubscribe(); } catch { if (!removed) throw new Error('unsubscribe'); }
    if (!removed) paradiPazinojumu('Abonements apturēts pārlūkā. Servera datu dzēšanu neizdevās apstiprināt.',6000);
  }
  localStorage.removeItem(deviceOwner);
  deviceReady = null;
  deviceVersion++;
}
deviceButton.onclick = async () => {
  if (!deviceReady || deviceBusy) return;
  deviceBusy = true;
  deviceButton.disabled = alertEl('save').disabled = alertEl('off').disabled = true;
  const owner = manaLietotajaId;
  const {reg,key,current} = deviceReady;
  let sub;
  try {
    if (current) {
      await stopDevice();
      deviceStatus.textContent = 'Paziņojumi šajā ierīcē izslēgti.';
      deviceButton.hidden = true;
    } else {
      const permission = await Notification.requestPermission();
      if (permission!=='granted') {
        deviceStatus.textContent = 'Atļauja nav piešķirta. Vari to mainīt pārlūka iestatījumos.';
        return;
      }
      if (!owner || owner!==manaLietotajaId || !readAlerts() || !maniLogs.open) return;
      sub = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key});
      if (owner!==manaLietotajaId) throw new Error('account');
      await pushApi('save',sub,readAlerts());
      if (owner!==manaLietotajaId) throw new Error('account');
      localStorage.setItem(deviceOwner,owner);
      deviceReady = {reg,current:sub};
      deviceButton.textContent = 'Izslēgt šajā ierīcē';
      deviceStatus.textContent = 'Paziņojumi ierīcē ieslēgti.';
    }
  } catch {
    if (sub) await sub.unsubscribe().catch(()=>{});
    deviceStatus.textContent = 'Neizdevās mainīt ierīces paziņojumus. Mēģini vēlreiz.';
  } finally {
    deviceBusy = false;
    deviceButton.disabled = alertEl('save').disabled = alertEl('off').disabled = false;
    if (current && !hasDevice()) prepareDevice();
  }
};
alertsPanel.addEventListener('toggle',prepareDevice);
maniLogs.addEventListener('close',()=>{deviceVersion++;});

alertEl('save').onclick = async () => {
  const categories = Array.from(alertEl('cats').querySelectorAll(':checked'), b => b.value);
  if (!categories.length) {
    alertEl('result').textContent = 'Izvēlies vismaz vienu kategoriju.';
    return;
  }
  const km = radiusKm;
  if (alertEl('gps').disabled || placeSearch.value.trim() || (km && !selectedPoint)) {
    alertEl('result').textContent = 'Vispirms apstiprini vietu, izvēloties to sarakstā vai kartē.';
    alertEl('point').scrollIntoView({block:'nearest'});
    return;
  }
  const prefs = {km,point:km ? selectedPoint : null,name:km ? placeName : '',categories,unread:[],seen:[]};
  const previous = readAlerts();
  if (previous) prefs.unread = previous.unread.filter(id => {
    const row = visasHalturas.find(h => String(h.id) === id);
    return !row || matchesAlert(row,prefs);
  });
  prefs.seen = [...new Set([...(readAlerts()?.seen || []), ...visasHalturas.filter(h => matchesAlert(h,prefs)).map(h => String(h.id))])];
  const key = alertKey();
  try {
    if (hasDevice()) {
      if (deviceBusy) return;
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (key !== alertKey()) return;
      if (sub) await pushApi('save',sub,prefs);
      else localStorage.removeItem(deviceOwner);
      if (key !== alertKey()) return;
    }
    localStorage.setItem(key,JSON.stringify(prefs));
    showAlerts();
    prepareDevice();
    alertEl('result').textContent = 'Paziņojumi ieslēgti. Iestatījumi saglabāti.';
  } catch { alertEl('result').textContent = 'Neizdevās saglabāt iestatījumus. Pārbaudi savienojumu un mēģini vēlreiz.'; }
};
alertEl('off').onclick = async () => {
  const key = alertKey();
  try { await stopDevice(); } catch {
    alertEl('result').textContent = 'Neizdevās apturēt ierīces paziņojumus. Mēģini vēlreiz.';
    return;
  }
  if (key !== alertKey()) return;
  localStorage.removeItem(alertKey());
  showAlerts();
  prepareDevice();
  alertEl('result').textContent = 'Paziņojumi izslēgti.';
};
function checkAlerts(rows) {
  const prefs = readAlerts();
  if (!prefs) return;
  alertTitles.clear();
  for (const row of rows) alertTitles.set(String(row.id), row.title);
  const ids = rows.filter(h => matchesAlert(h,prefs)).map(h => String(h.id));
  const added = ids.filter(id => !prefs.seen.includes(id));
  prefs.unread = [...added,...prefs.unread.filter(id => ids.includes(id))];
  prefs.seen = ids;
  try { localStorage.setItem(alertKey(),JSON.stringify(prefs)); } catch { return; }
  renderInbox(prefs);
  if (added.length) {
    paradiPazinojumu('✓ Jaunas haltūras (' + added.length + ') sadaļā “Mans profils”',6000);
    if (maniLogs.open) alertsPanel.open = true;
  }
}
async function pollAlerts() {
  if (document.hidden || alertBusy || !readAlerts()) return;
  alertBusy = true;
  const key = alertKey();
  try {
    const {data,error} = await sb.from('gigs').select('id,title,user_id,category,lat,lon,expires_at,hidden,awaiting_payment').eq('hidden',false);
    if (!error && key === alertKey()) checkAlerts(data);
  } catch {
    // Atkārtojam pārbaudi nākamajā ciklā, saglabājot nelasītos paziņojumus.
  } finally { alertBusy = false; }
}
setInterval(pollAlerts,60000);
document.addEventListener('visibilitychange',pollAlerts);
window.addEventListener('storage',e => { if (e.key === alertKey()) showAlerts(); });

// Aizpilda kategoriju izvēlni logā "Pievienot haltūru"
var hKategorijaIzvelne = document.getElementById('h-kategorija');
kategorijas.forEach(function (k) {
  var o = document.createElement('option');
  o.textContent = k;
  hKategorijaIzvelne.appendChild(o);
});

document.getElementById('btn-mani').addEventListener('click', function () {
  document.getElementById('favoriti-skaits').textContent = manaFavoriti.size;
  rodiProfilaTabu('sludinajumi');
  showAlerts();
  alertsPanel.open = !!alertEl('inbox').querySelector('button');
  maniLogs.showModal();
  if (alertsPanel.open) prepareDevice();
  showPoint();
  ieladetManus();
});
document.getElementById('btn-mani-aizvert').addEventListener('click', function () {
  maniLogs.close();
});

async function ieladetManus() {
  maniSaraksts.textContent = 'Ielādē...';
  document.getElementById('profils-skaits').textContent = '';

  var sesija = await sb.auth.getSession();
  if (!sesija.data.session) return;

  // Profila augšdaļa: e-pasts un avatārs ar e-pasta pirmo burtu
  var epasts = sesija.data.session.user.email || '';
  document.getElementById('profils-epasts').textContent = epasts;
  document.getElementById('profils-avatars').textContent =
    epasts ? epasts.charAt(0).toUpperCase() : '?';

  var lietotajaId = sesija.data.session.user.id;

  var rezultats = await sb.from('gigs')
    .select('*')
    .eq('user_id', lietotajaId)
    .order('created_at', { ascending: false });

  if (rezultats.error) {
    maniSaraksts.textContent = latviskaKluda(rezultats.error);
    return;
  }

  var meklejuRezultats = await sb.from('seekers')
    .select('*')
    .eq('user_id', lietotajaId)
    .order('created_at', { ascending: false });

  if (meklejuRezultats.error) {
    maniSaraksts.textContent = latviskaKluda(meklejuRezultats.error);
    return;
  }

  maniSaraksts.textContent = '';

  var skaits = rezultats.data.length + meklejuRezultats.data.length;
  document.getElementById('profils-skaits').textContent = skaits;
  if (skaits === 0) {
    maniSaraksts.textContent = 'Tev vēl nav sludinājumu.';
    return;
  }

  rezultats.data.forEach(function (h) {
    maniSaraksts.appendChild(izveidotProfilaKarti('gigs', h));
  });
  meklejuRezultats.data.forEach(function (m) {
    maniSaraksts.appendChild(izveidotProfilaKarti('seekers', m));
  });
}

// Abiem sludinājumu veidiem izmanto vienu profila kartītes veidni.
function izveidotProfilaKarti(tabula, ieraksts) {
  var irHaltura = tabula === 'gigs';
  var karte = document.getElementById('profila-sludinajums').content.firstElementChild.cloneNode(true);
  var forma = karte.querySelector('form');
  var lauki = forma.elements;
  var rediget = karte.querySelector('.profila-rediget');
  var saglabat = forma.querySelector('[type="submit"]');
  var dzest = forma.querySelector('.profila-dzest');
  var darbibas = karte.querySelector('.profila-darbibas');
  var gaidaApmaksu = irHaltura && ieraksts.awaiting_payment;
  if (!gaidaApmaksu) {
    const kind = irHaltura ? 'haltura' : 'meklejs';
    const views = document.createElement('span');
    views.className = 'nm-views';
    darbibas.before(views);
    listingView(kind,ieraksts,views);
    if (isPublicListing(ieraksts)) darbibas.append(shareButton(kind,ieraksts.id));
  }
  darbibas.prepend(gaidaApmaksu ? izveidotApmaksasPogu(ieraksts) : izveidotIzceltPogu(tabula, ieraksts));

  forma.querySelectorAll('[data-lauki]').forEach(function (grupa) {
    grupa.hidden = grupa.dataset.lauki !== tabula;
    grupa.querySelectorAll('input, select').forEach(function (lauks) { lauks.disabled = grupa.hidden; });
  });
  const payEditor = irHaltura ? samaksasLauks(lauki.price, lauki.description) : null;
  if (irHaltura) {
    var kategorijuSaraksts = new Set(kategorijas);
    if (ieraksts.category) kategorijuSaraksts.add(ieraksts.category);
    kategorijuSaraksts.forEach(function (k) { lauki.category.add(new Option(k, k)); });
  }

  function atjaunotKarti() {
    karte.querySelector('.profila-kategorija').textContent = irHaltura ? ieraksts.category || 'Haltūra' : 'Darba meklētājs';
    karte.querySelector('h4').textContent = irHaltura ? ieraksts.title : [ieraksts.first_name, ieraksts.last_name].filter(Boolean).join(' ');
    karte.querySelector('.profila-apraksts').textContent = irHaltura ? samaksaNo(ieraksts).text : ieraksts.description || '';

    var atlikusasDienas = Math.ceil((new Date(ieraksts.expires_at) - Date.now()) / 86400000);
    var statuss = karte.querySelector('.profila-statuss');
    var teksts = 'Aktīvs';
    if (gaidaApmaksu) teksts = 'Gaida apmaksu';
    else if (ieraksts.hidden) teksts = 'Paslēpts';
    else if (atlikusasDienas <= 0) teksts = 'Beidzies';
    statuss.textContent = teksts;
    statuss.dataset.aktivs = String(teksts === 'Aktīvs');
    var datumi = 'Pievienots ' + new Date(ieraksts.created_at).toLocaleString('lv-LV');
    if (atlikusasDienas > 0) datumi += ' · Atlikušas ' + atlikusasDienas + ' d.';
    karte.querySelector('.profila-datumi').textContent = datumi;

    var samaksa = karte.querySelector('.profila-samaksa');
    samaksa.hidden = !irHaltura;
    if (irHaltura) {
      samaksa.querySelector('strong').textContent = samaksasSumma(ieraksts);
      samaksa.querySelector('span').textContent = samaksaNo(ieraksts).type === 'job' ? 'par visu darbu' : '';
    }
  }

  function raditFormu(atvert) {
    forma.hidden = !atvert;
    rediget.setAttribute('aria-expanded', String(atvert));
    rediget.textContent = atvert ? 'Atcelt' : 'Rediģēt';
    if (atvert) {
      forma.querySelectorAll('[name]:enabled').forEach(function (lauks) {
        lauks.value = ieraksts[lauks.name] == null ? '' : ieraksts[lauks.name];
      });
      if (payEditor) payEditor.load(ieraksts);
      forma.querySelector('[name]:enabled').focus();
    }
  }

  rediget.addEventListener('click', function () { raditFormu(forma.hidden); });
  forma.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (saglabat.disabled) return;
    var dati = { contact: lauki.contact.value.trim(), description: lauki.description.value.trim() };
    if (!dati.contact || (!irHaltura && (!lauki.first_name.value.trim() || !dati.description))) {
      alert(irHaltura ? 'Kontaktinformācija ir obligāta.' : 'Vārds, kontaktinformācija un apraksts ir obligāti.');
      return;
    }
    if (!kontaktaVeids(dati.contact)) { alert(KONTAKTU_KLUDA); return; }
    if (irHaltura) {
      dati.title = lauki.title.value.trim();
      dati.category = lauki.category.value;
      const pay = payEditor.read();
      if (!pay) return;
      Object.assign(dati, pay);
    } else {
      dati.first_name = lauki.first_name.value.trim();
      dati.last_name = lauki.last_name.value.trim() || null;
    }
    saglabat.disabled = dzest.disabled = rediget.disabled = true;
    try {
      var r = await sb.from(tabula).update(dati).eq('id', ieraksts.id);
      if (r.error) throw r.error;
      Object.assign(ieraksts, dati);
      atjaunotKarti();
      raditFormu(false);
      paradiPazinojumu('Saglabāts!');
      ieladetPinus();
    } catch (kluda) {
      alert(latviskaKluda(kluda));
    } finally {
      saglabat.disabled = dzest.disabled = rediget.disabled = false;
      if (forma.hidden) rediget.focus();
    }
  });

  dzest.addEventListener('click', async function () {
    if (!confirm('Tiešām dzēst šo sludinājumu?')) return;
    saglabat.disabled = dzest.disabled = rediget.disabled = true;
    try {
      var r = await sb.from(tabula).delete().eq('id', ieraksts.id);
      if (r.error) throw r.error;
      ieladetManus();
      ieladetPinus();
    } catch (kluda) {
      alert(latviskaKluda(kluda));
    } finally {
      saglabat.disabled = dzest.disabled = rediget.disabled = false;
    }
  });

  atjaunotKarti();
  return karte;
}


// ========== 8. FILTRU PANELIS ==========

// Kategoriju pogas izveido no esošā saraksta
var chipsVieta = document.getElementById('f-kategorijas');

// IKONAS PIE KATEGORIJĀM
// Pie katras kategorijas ieraksti ceļu uz savu ikonu, piemēram:
//   'Dārza darbi': 'ikonas/darza-darbi.svg',
// Atstāj '' (tukšu), ja ikonas vēl nav. Nosaukumam jāsakrīt ar sarakstu "kategorijas".
var kategorijuIkonas = {
  'Dārza darbi': '',
  'Malka un pagalms': '',
  'Sniega tīrīšana': '',
  'Pārvākšana un nešana': '',
  'Uzkopšana': '',
  'Sīki remonti': '',
  'Dzīvnieku pieskatīšana': '',
  'Citi': ''
};

// Vai vismaz vienai kategorijai ir ikona? (ja jā, visām rezervē vietu, lai teksts sakrīt)
var irKadaIkona = Object.keys(kategorijuIkonas).some(function (k) {
  return kategorijuIkonas[k] !== '';
});

kategorijas.forEach(function (k) {
  var chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip';

  // Ikona (pa kreisi)
  if (irKadaIkona) {
    var ikona;
    if (kategorijuIkonas[k]) {
      ikona = document.createElement('img');
      ikona.src = kategorijuIkonas[k];
      ikona.alt = '';
    } else {
      ikona = document.createElement('span');   // tukša vieta
    }
    ikona.className = 'chip-ikona';
    chip.appendChild(ikona);
  }

  // Nosaukums
  var teksts = document.createElement('span');
  teksts.className = 'chip-teksts';
  teksts.textContent = k;
  chip.appendChild(teksts);

  // Sludinājumu skaits šajā kategorijā (labajā pusē)
  var skaits = document.createElement('span');
  skaits.className = 'chip-skaits';
  skaits.dataset.kategorija = k;
  skaits.textContent = '0';
  chip.appendChild(skaits);

  // Ķeksītis (redzams tikai aktīvai kategorijai)
  var ok = document.createElement('span');
  ok.className = 'chip-ok';
  ok.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  chip.appendChild(ok);

  chip.addEventListener('click', function () {
    var vieta = izveletasKategorijas.indexOf(k);
    if (vieta === -1) {
      izveletasKategorijas.push(k);          // pievieno
      chip.classList.add('aktivs');
    } else {
      izveletasKategorijas.splice(vieta, 1); // noņem
      chip.classList.remove('aktivs');
    }
    pielietotFiltrus();
  });

  chipsVieta.appendChild(chip);
});

atjaunotKategorijuSkaitu();   // ja sludinājumi jau ielādēti, uzreiz uzliek skaitļus

// Katru reizi, kad lietotājs kaut ko ieraksta vai atzīmē, filtrus pielieto no jauna
['f-meklet', 'f-min', 'f-max'].forEach(function (id) {
  document.getElementById(id).addEventListener('input', pielietotFiltrus);
});
document.getElementById('f-apmaksatas').addEventListener('change', pielietotFiltrus);
document.getElementById('f-rodit-piedavajumus').addEventListener('change', pielietotFiltrus);
document.getElementById('f-rodit-mekletajus').addEventListener('change', pielietotFiltrus);

// Notīrīt visus filtrus
document.getElementById('btn-notirit').addEventListener('click', function () {
  document.getElementById('f-meklet').value = '';
  document.getElementById('f-min').value = '';
  document.getElementById('f-max').value = '';
  document.getElementById('f-apmaksatas').checked = false;
  document.getElementById('f-rodit-piedavajumus').checked = true;
  document.getElementById('f-rodit-mekletajus').checked = true;
  izveletasKategorijas = [];
  document.querySelectorAll('.chip').forEach(function (c) {
    c.classList.remove('aktivs');
  });
  atzimetSamaksu('');
  mainitSamaksasFiltru('');
});

// Telefonā: poga "Filtri" atver un aizver paneli
document.getElementById('btn-filtri').addEventListener('click', function () {
  document.getElementById('filtri-panel').classList.toggle('atverts');
});


// ========== 9. MANA ATRAŠANĀS VIETA ==========

var manaVieta = null;         // zilais punkts
var manaPrecizitate = null;   // aplis, kas rāda noteikšanas precizitāti
var automatiskaMeklesana = true;   // true, kamēr notiek meklēšana lapas atverot

// Kad vieta ir atrasta, uzzīmē punktu
karte.on('locationfound', function (e) {
  automatiskaMeklesana = false;
  if (manaVieta) {
    karte.removeLayer(manaVieta);
    karte.removeLayer(manaPrecizitate);
  }

  // e.accuracy ir precizitāte metros
  manaPrecizitate = L.circle(e.latlng, {
    radius: e.accuracy,
    color: '#5b2a9e',
    weight: 1,
    fillOpacity: 0.1
  }).addTo(karte);

  manaVieta = L.circleMarker(e.latlng, {
    radius: 8,
    color: 'white',
    weight: 3,
    fillColor: '#2a7de1',
    fillOpacity: 1
  }).addTo(karte).bindPopup('Tu esi šeit');

  atjaunotSarakstu();   // sarakstā parādās attālumi un tas pārkārtojas pēc tuvuma
});

// Ja neizdodas (piem. lietotājs atteica atļauju)
karte.on('locationerror', function () {
  // Ja lietotājs neļāva vai vieta nav pieejama lapas atverot, klusi paliekam pie Rīgas
  if (automatiskaMeklesana) {
    automatiskaMeklesana = false;
    return;
  }
  alert('Neizdevās noteikt atrašanās vietu. Pārbaudi, vai pārlūkam ir atļauta piekļuve atrašanās vietai.');
});

// Lapas atverot, uzreiz mēģina noteikt atrašanās vietu
karte.locate({ setView: true, maxZoom: 15 });


// ========== 10. ZIŅOŠANA PAR SLUDINĀJUMU ==========

var zinotLogs = document.getElementById('zinot-logs');
var zZinojums = document.getElementById('z-zinojums');
var zinojamaisId = null;   // sludinājums, par kuru šobrīd ziņo
var zinojamaisVeids = 'haltura';   // 'haltura' vai 'meklejs'

// Pārlūka "ierīces ID": nejaušs teksts, kas saglabājas šajā pārlūkā.
// Tas palīdz atšķirt dažādas ierīces (pilnībā neuzticams, tāpēc lietojam kopā ar IP un kontu).
function iegutIericesId() {
  try {
    var id = localStorage.getItem('ierices_id');
    if (!id) {
      id = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
      localStorage.setItem('ierices_id', id);
    }
    return id;
  } catch (e) {
    return null;
  }
}

async function atvertZinosanu(id, veids) {
  var sesija = await sb.auth.getSession();

  if (!sesija.data.session) {
    atvertAuth('login', 'Lai ziņotu par sludinājumu, jāpieslēdzas.');
    return;
  }

  zinojamaisId = id;
  zinojamaisVeids = veids || 'haltura';
  zZinojums.textContent = '';
  document.getElementById('z-komentars').value = '';
  zinotLogs.showModal();
}

document.getElementById('btn-z-atcelt').addEventListener('click', function () {
  zinotLogs.close();
});

document.getElementById('btn-z-sutit').addEventListener('click', async function () {
  var iemesls = document.getElementById('z-iemesls').value;
  var komentars = document.getElementById('z-komentars').value.trim();

  var dati = {
    reason: iemesls,
    comment: komentars === '' ? null : komentars,
    device_id: iegutIericesId()
  };
  // Par haltūrām ziņojumi iet tabulā "reports", par darba meklētājiem tabulā "seeker_reports"
  var tabula;
  if (zinojamaisVeids === 'meklejs') {
    tabula = 'seeker_reports';
    dati.seeker_id = zinojamaisId;
  } else {
    tabula = 'reports';
    dati.gig_id = zinojamaisId;
  }

  var rezultats = await sb.from(tabula).insert(dati);

  if (rezultats.error) {
    if (rezultats.error.code === '23505') {
      zZinojums.textContent = 'Tu jau esi ziņojis par šo sludinājumu.';
    } else {
      zZinojums.textContent = latviskaKluda(rezultats.error);
    }
    return;
  }

  zinotLogs.close();
  alert('Paldies! Ziņojums nosūtīts.');
});


// ========== 11. FAVORĪTI ==========

// Ielasa lietotāja favorītu id (lai zvaigznītes būtu pareizi aizpildītas)
async function lasitFavoritus(arKartitem) {
  var veidi = [
    { veids: 'haltura', tabula: 'favorites', kolonna: 'gig_id', saite: 'gigs' },
    { veids: 'meklejs', tabula: 'seeker_favorites', kolonna: 'seeker_id', saite: 'seekers' }
  ];
  var atbildes = await Promise.all(veidi.map(async function (v) {
    var lauki = arKartitem ? v.kolonna + ',created_at,' + v.saite + '(*)' : v.kolonna;
    var atbilde = await sb.from(v.tabula).select(lauki);
    if (atbilde.error) return atbilde;
    return { data: atbilde.data.map(function (f) {
      return { id: f[v.kolonna], veids: v.veids, dati: f[v.saite], laiks: f.created_at };
    }) };
  }));
  return atbildes.find(function (r) { return r.error; }) ||
    { data: atbildes[0].data.concat(atbildes[1].data) };
}

async function ieladetFavoritusId() {
  var lietotajs = manaLietotajaId;
  var r = await lasitFavoritus(false);
  if (lietotajs !== manaLietotajaId) return;
  if (r.error) {
    console.error('Favorīti:', r.error.message);
    return;
  }
  manaFavoriti = new Set(r.data.map(function (f) { return f.veids + ':' + f.id; }));
  atjaunotSarakstaDatus();   // sarakstā aizpilda zvaigznītes
}

// Pievieno vai noņem favorītu. Atgriež true, ja izdevās.
async function pargretFavoritu(id, veids) {
  var sesija = await sb.auth.getSession();
  if (!sesija.data.session) {
    atvertAuth('login', 'Lai saglabātu favorītus, jāpieslēdzas.');
    return false;
  }
  var lietotajaId = sesija.data.session.user.id;

  var atslega = veids + ':' + id;
  var tabula = veids === 'meklejs' ? 'seeker_favorites' : 'favorites';
  var kolonna = veids === 'meklejs' ? 'seeker_id' : 'gig_id';
  if (manaFavoriti.has(atslega)) {
    var d = await sb.from(tabula).delete()
      .eq(kolonna, id)
      .eq('user_id', lietotajaId);
    if (d.error) {
      paradiPazinojumu(latviskaKluda(d.error), 3500);
      return false;
    }
    manaFavoriti.delete(atslega);
  } else {
    var i = await sb.from(tabula).insert({ [kolonna]: id, user_id: lietotajaId });
    if (i.error) {
      paradiPazinojumu(latviskaKluda(i.error), 3500);
      return false;
    }
    manaFavoriti.add(atslega);
  }

  atjaunotSarakstaDatus();
  // Ja favorītu saraksts profilā ir atvērts, atsvaidzina to
  if (maniLogs.open && !document.getElementById('panelis-favoriti').hidden) {
    ieladetFavoritus();
  }
  return true;
}

// Atver sludinājumu kartē: pārceļ karti uz pin'u un atver tā kartīti
async function atvertSludinajumu(id, veids) {
  maniLogs.close();
  document.getElementById('filtri-panel').classList.remove('atverts');
  rodiSkatu('karte');   // sludinājums tiek atvērts kartē

  var atrasts = (veids === 'meklejs' ? visiMeklejie : visasHalturas).some(function (g) { return g.id === id; });
  if (!atrasts) {
    await ieladetPinus();   // varbūt sludinājums pievienots pēc lapas ielādes
    atrasts = (veids === 'meklejs' ? visiMeklejie : visasHalturas).some(function (g) { return g.id === id; });
  }
  if (!atrasts) {
    paradiPazinojumu('Šis sludinājums vairs nav pieejams.', 3500);
    return;
  }

  var pins = pinuMarkeri[veids + ':' + id];
  if (!pins) {
    // Pin'š ir paslēpts ar filtriem: notīra filtrus
    document.getElementById('btn-notirit').click();
    pins = pinuMarkeri[veids + ':' + id];
  }
  if (!pins) return;

  karte.setView(pins.getLatLng(), Math.max(karte.getZoom(), 15), { animate: false });
  if (pinuSlanis.zoomToShowLayer) {
    pinuSlanis.zoomToShowLayer(pins, function () { pins.openPopup(); });
  } else {
    pins.openPopup();
  }
}

// Ielasa un parāda favorītu sarakstu profilā
async function ieladetFavoritus() {
  var vieta = document.getElementById('favoritu-saraksts');
  vieta.textContent = 'Ielādē...';

  var r = await lasitFavoritus(true);

  if (r.error) {
    vieta.textContent = latviskaKluda(r.error);
    return;
  }

  // Atstāj tikai sludinājumus, kas vēl pastāv un nav paslēpti vai beigušies
  var saraksts = r.data
    .sort(function (a, b) { return Date.parse(b.laiks) - Date.parse(a.laiks); })
    .filter(function (f) {
      var g = f.dati;
      return g && !g.hidden && new Date(g.expires_at).getTime() > Date.now();
    });

  vieta.textContent = '';

  document.getElementById('favoriti-skaits').textContent = saraksts.length;
  if (saraksts.length === 0) {
    vieta.textContent = 'Tev vēl nav favorītu. Uzspied ☆ uz sludinājuma kartē, lai to saglabātu šeit.';
    return;
  }

  saraksts.forEach(function (f) {
    var kartite = f.veids === 'meklejs' ? izveidotMeklejaKartiti(f.dati, false) : izveidotKartiti(f.dati, { popup: false });
    kartite.atjaunotAttalumu();

    // Visa kartīte ir uzspiežama: aizved uz pin'u kartē
    var kaste = document.createElement('div');
    kaste.className = 'favorita-karte';
    kaste.tabIndex = 0;
    kaste.setAttribute('role', 'button');
    kaste.appendChild(kartite.sakne);

    kaste.addEventListener('click', function () { atvertSludinajumu(f.id, f.veids); });
    kaste.addEventListener('keydown', function (e) {
      if (e.target === kaste && e.key === 'Enter') atvertSludinajumu(f.id, f.veids);
    });

    vieta.appendChild(kaste);
  });
}

// Profila cilnes: "Mani sludinājumi" | "Favorīti"
function rodiProfilaTabu(tabs) {
  var favoriti = (tabs === 'favoriti');
  document.getElementById('panelis-sludinajumi').hidden = favoriti;
  document.getElementById('panelis-favoriti').hidden = !favoriti;
  document.getElementById('tab-sludinajumi').classList.toggle('aktivs', !favoriti);
  document.getElementById('tab-favoriti').classList.toggle('aktivs', favoriti);
  document.getElementById('tab-sludinajumi').setAttribute('aria-pressed', String(!favoriti));
  document.getElementById('tab-favoriti').setAttribute('aria-pressed', String(favoriti));
  if (favoriti) ieladetFavoritus();
}

document.getElementById('tab-sludinajumi').addEventListener('click', function () {
  rodiProfilaTabu('sludinajumi');
});
document.getElementById('tab-favoriti').addEventListener('click', function () {
  rodiProfilaTabu('favoriti');
});


// ========== 12. KONTA DZĒŠANA ==========

var dzestKontaLogs  = document.getElementById('dzest-konta-logs');
var dzestCheckbox   = document.getElementById('dzest-checkbox');
var dzestPoga       = document.getElementById('btn-dzest-apstiprinat');
var dzestZinojums   = document.getElementById('dzest-zinojums');

// "Dzēst kontu" profilā: aizver profilu un atver apstiprinājuma logu
document.getElementById('btn-dzest-kontu').addEventListener('click', function () {
  maniLogs.close();
  dzestCheckbox.checked = false;
  dzestPoga.disabled = true;
  paradiZinojumu(dzestZinojums, '');
  dzestKontaLogs.showModal();
});

// Dzēšanas poga ieslēdzas tikai tad, kad atzīmēts "Es saprotu..."
dzestCheckbox.addEventListener('change', function () {
  dzestPoga.disabled = !dzestCheckbox.checked;
});

document.getElementById('btn-dzest-atcelt').addEventListener('click', function () {
  dzestKontaLogs.close();
});

dzestPoga.addEventListener('click', async function () {
  dzestPoga.disabled = true;
  dzestPoga.textContent = 'Dzēšu...';
  paradiZinojumu(dzestZinojums, '');

  // Datubāzes funkcija "dzest_manu_kontu" (sk. failu supabase-konta-dzesana.sql)
  // izdzēš lietotāja sludinājumus, favorītus un pašu kontu
  var rezultats;
  try {
    rezultats = await sb.rpc('dzest_manu_kontu');
  } catch (err) {
    rezultats = { error: err };
  }

  dzestPoga.textContent = 'Dzēst kontu';

  if (rezultats.error) {
    dzestPoga.disabled = false;
    paradiZinojumu(dzestZinojums, latviskaKluda(rezultats.error));
    return;
  }

  // Konts vairs neeksistē: notīra sesiju šajā pārlūkā
  try {
    await sb.auth.signOut({ scope: 'local' });
  } catch (err) {
    console.error('Izrakstīšanās pēc konta dzēšanas:', err);
  }

  dzestKontaLogs.close();
  ieladetPinus();
  paradiPazinojumu('Tavs konts ir izdzēsts.', 4000);
});


// ---------- Logi aizveras, uzspiežot ārpus loga ----------
// Uzspiežot uz tumšā fona ap logu, logs aizveras (tas pats, kas pogai "Aizvērt"/"Atcelt").
// Ja peli nospiež logā (piem., iezīmējot tekstu) un atlaiž ārpus tā, logs NEaizveras.
document.querySelectorAll('dialog').forEach(function (logs) {
  var nospiestsArpus = false;

  function irArpusLoga(e) {
    var r = logs.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right ||
           e.clientY < r.top  || e.clientY > r.bottom;
  }

  logs.addEventListener('pointerdown', function (e) {
    nospiestsArpus = (e.target === logs) && irArpusLoga(e);
  });

  logs.addEventListener('click', function (e) {
    if (e.target === logs && nospiestsArpus && irArpusLoga(e)) {
      logs.close();
    }
    nospiestsArpus = false;
  });
});


// ========== IZCELŠANA: atgriešanās no maksājuma lapas ==========
// Stripe atgriež lietotāju uz ?izcelts=ok (samaksāts) vai ?izcelts=atcelts (atcelts).
(function () {
  var rezultats = new URLSearchParams(window.location.search).get('izcelts');
  if (!rezultats) return;

  // Notīra adresi, lai paziņojums neatkārtotos, atjaunojot lapu
  history.replaceState(null, '', window.location.pathname + window.location.hash);

  if (rezultats === 'ok') {
    paradiPazinojumu('✓ Paldies! Maksājums saņemts, sludinājums tiks izcelts pēc brīža.', 5000);
    // Stripe paziņo mūsu serverim ar nelielu kavēšanos, tāpēc sludinājumus ielādē vēlreiz
    setTimeout(ieladetPinus, 3000);
    setTimeout(ieladetPinus, 8000);
  } else if (rezultats === 'atcelts') {
    paradiPazinojumu('Maksājums atcelts. Nauda netika noņemta.', 3500);
  }
})();

// Atgriešanās pēc haltūras ievietošanas maksājuma
(function () {
  var rezultats = new URLSearchParams(window.location.search).get('ievietots');
  if (!rezultats) return;

  // Notīra adresi, lai paziņojums neatkārtotos, atjaunojot lapu
  history.replaceState(null, '', window.location.pathname + window.location.hash);

  if (rezultats === 'ok') {
    paradiPazinojumu('Pēc maksājuma apstiprināšanas sludinājums parādīsies kartē.', 5000);
    // Stripe paziņo mūsu serverim ar nelielu kavēšanos, tāpēc sludinājumus ielādē vēlreiz
    setTimeout(ieladetPinus, 3000);
    setTimeout(ieladetPinus, 8000);
  } else if (rezultats === 'atcelts') {
    paradiPazinojumu('Maksājums atcelts. Sludinājums ir saglabāts kā melnraksts sadaļā "Mans profils".', 5000);
  }
})();
