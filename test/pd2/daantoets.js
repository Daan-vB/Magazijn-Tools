// DAANTOETS — de vaste regels van Daan (CLAUDE.md) als test. Verplicht groen vóór elke push (CLAUDE.md §9), samen met schermvullend.js en regressie.js.
// Regelmatrix: test/pd2/DAANTOETS.md (elke regel → schermen → controle D-nr). Een rode controle noemt de regel uit CLAUDE.md.
// Echte database alleen lezen; elke schrijfpoging wordt onderschept (productdata en eigen rijen gaan naar een kopie in het geheugen, al het andere
// wordt geblokkeerd en geteld: moet 0 zijn). Picqer (het tussenstation) wordt niet aangeroepen.
// Gebruik: repo serveren op 8811 (python3 -m http.server 8811) en `node test/pd2/daantoets.js`. ALLEEN=D17,D29 draait een deel.
const { start } = require('./opzet.js');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const B = process.env.PD2_URL || 'http://localhost:8811/';
const ok = [], fout = [], info = [];
const ALLEEN = process.env.ALLEEN ? new Set(process.env.ALLEEN.split(',')) : null;
const doe = d => !ALLEEN || ALLEEN.has(d);
function check(d, regel, waar, x){
  const naam = d + ' · CLAUDE.md ' + regel;
  (waar ? ok : fout).push(naam);
  console.log((waar ? 'OK   ' : 'FOUT ') + naam + (x ? ' — ' + String(x).slice(0, 400) : ''));
}
(async () => {
  const T = await start({ echt:true }); const P = T.p;
  const ev = (f, a) => P.evaluate(f, a);
  const wacht = ms => P.waitForTimeout(ms);
  const laadTodo = async tab => { await P.goto(B + 'ivol.html#/todo/' + tab); await P.waitForFunction(() => window.WHCP && WHCP.tel && WHCP.tel() && document.querySelector('.cp-tabs'), null, { timeout:280000 }); await wacht(400); };
  const naarTab = async tab => { await ev(t => { location.hash = '#/todo/' + t; }, tab); await wacht(700); };
  const herteken = () => ev(() => { WHCP.S.memo = null; WHTAAK.herteken(); });
  const TABS = ['overzicht', 'later', 'picklocaties', 'bulklocaties', 'hercontrole', 'gewicht', 'tewegen', 'aantal'];

  /* ---------- openen zonder tik: niets geschreven (§1 nooit stil wijzigen) ---------- */
  await laadTodo('overzicht');
  const teksten = {}, groepen = {};   // groepen per tab: tests kiezen zelf een tab met open punten (Daan 23-11)
  for(const t of TABS){ await naarTab(t); teksten[t] = await ev(() => document.querySelector('#native').innerText); groepen[t] = await ev(() => document.querySelectorAll('.cp-grp').length); }
  await P.goto(B + 'ivol.html#/doorloop/soort'); await P.waitForFunction(() => window.WHDL && WHDL.S.pad && document.querySelector('.dl'), null, { timeout:280000 }); await wacht(1500);
  teksten.doorloop = await ev(() => document.querySelector('.dl').innerText);
  await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => document.querySelector('.pd2[data-scherm]:not([data-scherm="laden"])'), null, { timeout:280000 }).catch(() => {}); await wacht(1500);
  teksten.pd2 = await ev(() => document.querySelector('#native') ? document.querySelector('#native').innerText : document.body.innerText);
  if(doe('D5')) check('D5', '§1 Nooit stil wijzigen wat Daan bevestigde: alle tabs, Doorloop en Productdata 2.0 openen zonder tik = 0 schrijfacties naar productdata of Te doen', T.pdWrites.length === 0 && !T.writes.some(k => /^wh-controle|^wh-doorloop-later$|^productdata$/.test(k)), JSON.stringify(T.writes.slice(0, 5)));
  if(doe('D3')){ const l = Object.entries(teksten).filter(([, t]) => /exporteer|upload (een|de) export|stuur (een )?screenshot|importeer eerst/i.test(t)).map(([k]) => k); check('D3', '§1 Alles live: nooit om een export, screenshot of bestand vragen', !l.length, l.join(',')); }
  if(doe('D20')){ const l = Object.entries(teksten).filter(([, t]) => /\d{1,2}:\d{2}\s?(AM|PM|am|pm)\b/.test(t)).map(([k]) => k); check('D20', '§2 Tijden altijd 24-uurs', !l.length, l.join(',')); }
  if(doe('D35')){ const l = Object.entries(teksten).filter(([, t]) => /\bhal D\b/i.test(t)).map(([k]) => k); check('D35', '§5 Drie hallen A, B, C (C met gedeelte C en D): nergens "hal D"', !l.length, l.join(',')); }
  /* ---------- D64: tests kiezen zelf (Daan 23-11): nooit een vaste echte container of vaste aantallen uit de echte data ---------- */
  if(doe('D64')){
    const dir = __dirname, vast = [];
    fs.readdirSync(dir).filter(f => /\.js$/.test(f) && f !== 'daantoets.js').forEach(f => { const t = fs.readFileSync(path.join(dir, f), 'utf8');
      [...t.matchAll(/#\/c\/(\d+)|containerVoorBesluit\(\s*\w+\s*,\s*(\d+)|\bc\.id === (\d+)|containers\?[^'"`]*id=eq\.(\d+)|pakbon_ref=eq\.([A-Z]{2}-\d+)/g)].forEach(m => { const n = m[1] || m[2] || m[3] || m[4]; if(m[5] || (n && +n < 90000)) vast.push(f + ': ' + m[0]); }); });
    check('D64', '§9 Tests kiezen zelf een container of product met open punten en openen ingeklapte kaarten eerst: geen vaste echte container (nummer of pakbon) in de tests', !vast.length, vast.slice(0, 8).join(', '));
  }
  if(doe('D40')){ const metGroep = TABS.filter(t => t !== 'overzicht' && groepen[t] > 0), zonderSel = metGroep.filter(t => !/Selectie is:/.test(teksten[t]));
    check('D40', '§10 Vaste woorden: Later · moet nog, Klaar voor Picqer, Selectie is (in elke tab met open groepen), kleurgenoten (zelfde maat)', /Later · moet nog/.test(teksten.later) && metGroep.length > 0 && !zonderSel.length && /Klaar voor Picqer/.test(teksten.picklocaties + teksten.bulklocaties + teksten.overzicht) && /zelfde maat/.test(teksten.overzicht + teksten.hercontrole + teksten.gewicht), 'tabs met groepen: ' + metGroep.join(',') + (zonderSel.length ? ' · zonder "Selectie is:": ' + zonderSel.join(',') : '')); }

  await laadTodo('overzicht');
  /* ---------- structuur van de tabs ---------- */
  if(doe('D15')){ const r = await ev(() => ({ tabs:WHCP.TABS.map(x => x[1]), zonder:Object.entries(WHCP.cats()).flatMap(([k, l]) => l.filter(x => !x.redenen || !x.redenen.length || !x.redenen[0].t).map(x => k + ':' + x.c)) }));
    check('D15', '§2 Te doen = tabs Overzicht · Later · Twijfels · Picklocaties · Bulklocaties · Hercontrole · Gewicht controleren · Te wegen · Aantal per pallet; elk punt met reden', r.tabs.join('|') === 'Overzicht|Later|Twijfels|Picklocaties|Bulklocaties|Hercontrole|Gewicht controleren|Te wegen|Aantal per pallet' && !r.zonder.length, r.tabs.join('|') + ' ' + r.zonder.slice(0, 5)); }
  if(doe('D16')){ const r = await ev(() => { const c = WHCP.cats(), t = WHCP.tel(), dub = []; Object.entries(c).forEach(([k, l]) => { const s = new Set(); l.forEach(x => { if(s.has(x.c)) dub.push(k + ':' + x.c); s.add(x.c); }); }); return { dub, tel:['picklocaties', 'bulklocaties', 'hercontrole', 'gewicht', 'tewegen', 'aantal'].every(k => t[k] === c[k].length), t, pb:['PBVF-60x90-BLUE', 'ST210-Black', 'FLM66x110-B'].map(x => Object.entries(c).filter(([, l]) => l.filter(y => y.c === x).length > 1).length) }; });
    check('D16', '§2 Eén product = één punt per tab (alle redenen eronder); tellers tellen producten (PBVF-60x90-BLUE, ST210-Black, FLM66x110-B niet dubbel)', !r.dub.length && r.tel && r.pb.every(n => n === 0), JSON.stringify(r.dub.slice(0, 5)) + ' ' + JSON.stringify(r.t)); }
  if(doe('D36')){ const r = await ev(() => { const c = WHCP.cats(), sam = Object.keys(WH.D.P).filter(x => PD2R.isSam(x) && PD2R.actief(x)); const inTab = Object.values(c).flat().filter(x => PD2R.isSam(x.c)).map(x => x.c); const g = sam.slice(0, 20).map(x => PD2R.groepVan(x)); const verg = []; return { inTab, alleen:g.every(x => /^sam\|/.test(x.k)), n:sam.length, verg }; });
    check('D36', '§6 SAM Europe: nooit in de tabs, nooit vergeleken, eigen groep', !r.inTab.length && r.alleen && !r.verg.length, JSON.stringify(r).slice(0, 300)); }
  if(doe('D28')){ const r = await ev(() => { const P = PD2R, fout = [];
      Object.keys(WH.D.P).filter(P.actief).forEach(c => { P.kleurgenoten(c).forEach(x => { if(P.maatVan(x) !== P.maatVan(c) || P.famVan(x) !== P.famVan(c)) fout.push(c + '~' + x); }); });
      const paren = [['MM-BLK-10x120', 'MM-BLK-4x120'], ['3028-3', '3028-4'], ['3028-4', '3028-5'], ['KB-blkred-4kg', 'KB-blkblue-12kg'], ['Ring-roll-3m', 'Ring-roll-6m'], ['HM-10-0-2.5', 'HM-10-0-2.5-2M'], ['Ring-rol-150-10', 'Ring-rol-150-5'], ['PD-M-BLA', 'PD-L-BLA']].filter(([a, b]) => WH.D.P[a] && WH.D.P[b]).map(([a, b]) => [a, b, P.zelfdeMaat(a, b)]);
      const wel = [['1711-white-set', '1711-black-set'], ['MM-BLK-10x120', 'MM-BLUE-10x120']].filter(([a, b]) => WH.D.P[a] && WH.D.P[b]).map(([a, b]) => [a, b, P.zelfdeMaat(a, b)]);
      return { fout:fout.slice(0, 5), paren, wel }; });
    check('D28', '§3/§10 Kleurgenoten = zelfde familie én maat (maat ook uit de naam): nooit een andere maat', !r.fout.length && r.paren.every(x => !x[2]) && r.wel.every(x => x[2]) && r.paren.length >= 6, JSON.stringify(r)); }
  if(doe('D29')){ const r = await ev(() => { const g = c => { const x = WHCP.gewichtPunt(c); return x && x.voorstel ? x.voorstel.kg : null; }, c = WHCP.cats();
      const kb = g('KB-blkred-4kg'), r3 = g('Ring-roll-3m'), r6 = g('Ring-roll-6m'), t = ['3028-3', '3028-4', '3028-5'].map(g), w = g('1711-white-set');
      const mm = c.gewicht.filter(x => /^MM-/.test(x.c) && /kleurgenoten/.test(x.reden)).map(x => x.c);
      const zonderBron = c.gewicht.filter(x => x.voorstel && !/kleurgenoten \(zelfde maat\)|andere maat, naar verhouding/.test(x.voorstel.tekst)).map(x => x.c);
      return { kb, r3, r6, t, w, mm, zonderBron, wegen:c.gewicht.filter(x => !x.voorstel).map(x => x.c).slice(0, 8) }; });
    check('D29', '§4 Gewicht controleren: voorstel alleen uit kleurgenoten, andere maat alleen met rekensom, anders Naar Te wegen (KB-blkred-4kg nooit 12 kg; Ring-roll 3 m ≠ 6 m; 3028 nooit allemaal 8 kg; MM 10x120 ↔ 4x120 niet; 1711-white-set → 0,045)', r.kb !== 12 && (r.r3 === null || r.r3 !== r.r6) && !r.t.some(x => x === 8) && !r.mm.length && r.w === 0.045 && !r.zonderBron.length, JSON.stringify(r)); }
  if(doe('D37')){ const r = await ev(() => {
      // Daan beslist live verder: E400560-10KG als Weg · Archief met voorraad (en daarna als Uitlopend) alleen in het geheugen nagebootst, niets geschreven
      const P = PD2R, c = 'E400560-10KG', oud = P.S.o.p[c] ? JSON.parse(JSON.stringify(P.S.o.p[c])) : null, t = new Date().toISOString();
      const zet = w => { P.S.o.p[c] = Object.assign({ f:{} }, oud || {}, { so:{ v:'weg', st:'aangepast', t }, weg:{ v:w, st:'aangepast', t } }); P.ongeldig(c); WHCP.S.memo = null; return WHCP.cats().hercontrole.some(x => x.c === c); };
      const archief = num(WH.D.P[c] && WH.D.P[c].voorraad_hm) > 0 ? zet('archief') : true, uitlopend = zet('uitlopend');
      if(oud) P.S.o.p[c] = oud; else delete P.S.o.p[c]; P.ongeldig(c); WHCP.S.memo = null;
      function num(v){ return +v || 0; }
      const l = WHCP.cats().hercontrole, wegVan = c => (PD2R.wegWaarde(c) || {}).v || '';
      return { e4archief:archief, e4uitlopend:uitlopend, uitl:l.filter(x => x.so === 'weg' && wegVan(x.c) === 'uitlopend').map(x => x.c), 
        wegSoort:l.filter(x => x.redenen.some(y => /soort/.test(y.t) && /Kleurgenoten/.test(y.t)) && (x.so === 'weg' || x.voorstellen.some(v => v.soort === 'weg'))).map(x => x.c),
        zonderVisie:l.filter(x => x.redenen.some(y => !y.visie)).map(x => x.c) }; });
    check('D37', '§3 Hercontrole: geen Uitlopend met voorraad, wel E400560-10KG (Archief); nooit soortfout met een Weg-kleurgenoot; elk punt met Claudes visie', !r.uitl.length && r.e4archief && !r.e4uitlopend && !r.wegSoort.length && !r.zonderVisie.length, JSON.stringify(r)); }
  if(doe('D45')){
    // beide kanten (twee sessies 23-11): (a) het vaste paar SI60120BR ↔ SI60120TP op de stand vóór Daans eigen antwoord (weekendcheck), alleen in het geheugen;
    // (b) de test kiest zelf: alle punten "oneens" uit de data, anders een nagebootst paar kleurgenoten (10 kg ↔ 4 kg), alleen in het geheugen
    const ra = await ev(() => { const P = PD2R, g = c => WHCP.gewichtPunt(c), codes = ['SI60120BR-2-0', 'SI60120TP-2-0'];
      if(!codes.every(c => WH.D.P[c])) return { overgeslagen:'producten bestaan niet meer' };
      // Daans eigen antwoorden kunnen deze twee al op "te wegen" gezet hebben (weekendcheck 23-11): de regel wordt getoetst op de stand vóór zo'n antwoord, alleen in het geheugen en daarna teruggezet
      const bewaar = codes.map(c => [c, WHPD.S.pd[c], P.S.o.p[c]]);
      codes.forEach(c => { const r = WHPD.S.pd[c]; if(r && r.data){ const d = Object.assign({}, r.data), m = Object.assign({}, r.meta || {}); delete d.kgst; delete m.kgst; WHPD.S.pd[c] = Object.assign({}, r, { data:d, meta:m }); } const p = P.S.o.p[c]; if(p && p.gew){ const q = JSON.parse(JSON.stringify(p)); delete q.gew; P.S.o.p[c] = q; } P.ongeldig(c); });
      if(window.WHCP && WHCP.S) WHCP.S.memo = null;
      try{ const si = codes.map(c => { const x = g(c); return { c, reden:x && x.reden, vs:x && x.voorstel, wegen:x && x.wegen }; }); return { si }; }
      finally { bewaar.forEach(([c, pd, po]) => { if(pd) WHPD.S.pd[c] = pd; else delete WHPD.S.pd[c]; if(po) P.S.o.p[c] = po; else delete P.S.o.p[c]; P.ongeldig(c); }); if(window.WHCP && WHCP.S) WHCP.S.memo = null; } });
    const r = await ev(() => { const P = PD2R, g = c => WHCP.gewichtPunt(c), punt = c => { const x = g(c); return { c, reden:x && x.reden, vs:x && x.voorstel, wegen:x && x.wegen }; };
      let si = WHCP.cats().gewicht.filter(x => /oneens/.test(x.reden || '')).map(x => punt(x.c)), bron = 'data';
      if(!si.length){
        const c = Object.keys(WH.D.P).find(x => { try{ if(!P.actief(x) || P.isSam(x) || P.isKoppel(x) || P.perLengte(x)) return false; const k = P.kleurgenoten(x); return k.length === 1 && !P.perLengte(k[0]) && P.kleurgenoten(k[0]).length === 1 && P.gewicht(x).st === 'niet' && P.gewicht(k[0]).st === 'niet'; }catch(e){ return false; } });
        if(c){ const d = P.kleurgenoten(c)[0], ex = WHPD.S.extra, o1 = ex[c], o2 = ex[d]; bron = 'nagebootst ' + c + ' ↔ ' + d;
          try{ ex[c] = Object.assign({}, o1 || {}, { gewicht_product_g:10000 }); ex[d] = Object.assign({}, o2 || {}, { gewicht_product_g:4000 }); P.ongeldig(c); P.ongeldig(d); si = [c, d].map(punt); }
          finally { if(o1) ex[c] = o1; else delete ex[c]; if(o2) ex[d] = o2; else delete ex[d]; P.ongeldig(c); P.ongeldig(d); WHCP.S.memo = null; } }
      }
      // nooit elkaars waarde: geen voorstel als er maar één kleurgenoot met een gewicht is en die het oneens is
      const twee = WHCP.cats().gewicht.filter(x => x.voorstel && /kleurgenoten/.test(x.voorstel.tekst) && P.kleurgenoten(x.c).filter(y => P.gewicht(y).kg > 0 || P.gewicht(y).pq > 0).length === 1).map(x => x.c);
      return { bron, si:si.slice(0, 6), n:si.length, twee }; });
    const oneens = l => l.every(x => !x.vs && x.wegen && /oneens/.test(x.reden || ''));
    check('D45', '§4 Twee tegen elkaar (SI60120BR 10 kg ↔ SI60120TP 4 kg, of een paar dat de test zelf kiest) of een gelijke stand: geen voorstel, beide Naar Te wegen met die reden; nooit elkaars waarde',
      (ra.overgeslagen || oneens(ra.si)) && r.n > 0 && oneens(r.si) && !r.twee.length, JSON.stringify({ vast:ra, zelf:r })); }
  if(doe('D46')){ const r = await ev(() => { const P = PD2R, t = new Date().toISOString(), oudBo = Object.keys(P.S.o.p).filter(c => { const p = P.S.o.p[c]; return p.so && p.so.v === 'weg' && p.weg && p.weg.v === 'backorder'; });
      const leesBo = oudBo.every(c => P.soortWaarde(c).v === 'backorder' && P.status(c).so === 'backorder');
      // Twijfel alleen in het geheugen: niet afgerond, geen gewicht- of hoeveelheidsvragen, onder Later, niet in de gewone Doorloop
      const c = Object.keys(WH.D.P).find(x => P.actief(x) && !P.isSam(x) && !P.isKoppel(x) && P.status(x).so === 'deel' && P.belangrijk().includes(x)), oud = P.S.o.p[c] ? JSON.parse(JSON.stringify(P.S.o.p[c])) : null;
      P.S.o.p[c] = Object.assign({ f:{} }, oud || {}, { so:{ v:'twijfel', st:'aangepast', t } }); P.ongeldig(c); WHCP.S.memo = null;
      const st = P.status(c), tw = { af:st.af, open:st.open, nodig:P.nodigVan(c, 'twijfel'), later:WHCP.twijfelItems().some(x => x.c === c), telLater:WHCP.tel().later };
      if(oud) P.S.o.p[c] = oud; else delete P.S.o.p[c]; P.ongeldig(c); WHCP.S.memo = null;
      // oude vorm wordt pas bij de volgende bewaaractie omgezet (in het geheugen nagebootst, zonder te schrijven)
      const b = oudBo[0], ob = b ? JSON.parse(JSON.stringify(P.S.o.p[b])) : null; let omgezet = true;
      if(b){ const was = P.S.echt; P.S.echt = false; try{ P.poZet(b, p => { p.gew = p.gew || { st:'tewegen', t }; }); omgezet = P.S.o.p[b].so.v === 'backorder' && !P.S.o.p[b].weg; } finally { P.S.echt = was; P.S.o.p[b] = ob; P.ongeldig(b); } }
      return { n:oudBo.length, leesBo, c, tw, omgezet, kies:P.SOORTEN.map(x => x[0]).includes('twijfel') && P.SOORTEN.map(x => x[0]).includes('backorder') }; });
    check('D46', '§3 Twijfel en Backorder zijn soorten: Weg · Backorder wordt gelezen als Backorder (pas bij de volgende bewaaractie omgezet); Twijfel telt niet als afgerond, geen gewicht/hoeveelheid, staat in Te doen → Twijfels', r.kies && r.leesBo && r.omgezet && !r.tw.af && r.tw.open.join() === 'soort' && !r.tw.nodig.length && r.tw.later, JSON.stringify(r)); }
  if(doe('D35')){ const r = await ev(() => { const g = PD2R.gangen(); return { g:g.map(h => h.gang), hal:[...new Set(g.map(h => h.hal))], dDeel:g.filter(h => h.gang[0] === 'D').every(h => h.hal === 'C' && h.deel === 'D'), cDeel:g.filter(h => h.gang[0] === 'C').every(h => h.hal === 'C' && h.deel === 'C'), oud:PD2R.wensNorm({ hal:'D', gang:'DD' }) }; });
    check('D35', '§5 Keuze hal → gedeelte → gang: gangen D.. = hal C gedeelte D, alleen bestaande gangen; oude pickwens "D" leest als C/D', r.hal.every(h => ['A', 'B', 'C'].includes(h)) && r.dDeel && r.cDeel && r.oud.hal === 'C' && r.oud.deel === 'D', JSON.stringify(r).slice(0, 300)); }
  if(doe('D23') || doe('D24') || doe('D25') || doe('D42')){
    const r = await ev(() => { const P = PD2R, bulk = [], pal = [], verb = [], lvl = []; let nLvl = 0, nMax = 0, nSam = 0; const bel = new Set(P.belangrijk());
      Object.keys(WH.D.P).filter(c => P.actief(c) && !P.isKoppel(c)).forEach(c => { let s; try{ s = P.status(c); }catch(e){ return; } const I = P.info(c), n = P.nodigVan(c, s.so, I);
        if(s.so === 'bulk' && (n.includes('maxpick') || n.includes('lvl') || (I.vs.maxpick && I.vs.maxpick.v) || (I.vs.lvl && I.vs.lvl.v))) bulk.push(c);
        if(['pallet', 'deel', 'bulk'].includes(s.so) && !I.bewijs && n.some(k => ['spp', 'maat', 'hoogte', 'rmax'].includes(k))) pal.push(c);
        if(n.some(k => ['gewpal', 'spd', 'verp', 'kgst', 'maxlig', 'plaatsen'].includes(k))) verb.push(c);
        if(n.includes('lvl') && !(['pallet', 'deel'].includes(s.so) && P.metVastePick(c, I))) lvl.push(c);
        if(s.so === 'pallet' && n.includes('maxpick') && I.bewijs) lvl.push('max:' + c);
        const a = bel.has(c) && s.stap.soort && s.open.includes('lvl'), b = bel.has(c) && s.stap.soort && s.so === 'deel' && I.bewijs && P.metVastePick(c, I) && s.open.includes('maxpick');
        if(a) nLvl++; if(b) nMax++; if(a || b) nSam++; });
      return { bulk, pal, verb, lvl, nLvl, nMax, nSam }; });
    if(doe('D23')) check('D23', '§3 Bulk: nooit max op pick of aanvullen bij (vraag of voorstel)', !r.bulk.length, r.bulk.slice(0, 5).join(','));
    if(doe('D24')) check('D24', '§3 VASTE REGEL palletvragen alleen met palletbewijs', !r.pal.length, r.pal.slice(0, 5).join(','));
    if(doe('D25')) check('D25', '§3/§4 Gewicht volle pallet, stuks per doos, inkoopverpakking nooit als vraag', !r.verb.length, r.verb.slice(0, 5).join(','));
    if(doe('D42')){ check('D42', '§5 Aanvullen bij (en bij Deel max op pick) alleen bij Deel/Pallet met vaste picklocatie; Pallet: max op pick nooit gevraagd', !r.lvl.length, r.lvl.slice(0, 5).join(',')); info.push('Punt 12: ' + r.nSam + ' belangrijke producten krijgen een vraag: ' + r.nLvl + ' "aanvullen bij", ' + r.nMax + ' Deel-producten ook "max op pick"'); }
  }

  /* ---------- groep → familie → product, Selectie is (§2 VASTE REGEL samenvoegen) ---------- */
  if(doe('D9') || doe('D13') || doe('D7')){
    const per = {};
    for(const t of ['later', 'picklocaties', 'bulklocaties', 'hercontrole', 'gewicht', 'tewegen', 'aantal']){
      await naarTab(t);
      per[t] = await ev(() => { const g = [...document.querySelectorAll('.cp-grp')], n = (WHCP.tel() || {})[location.hash.split('/')[2]] || 0;
        return { n, g:g.length, sel:g.every(x => /Selectie is:/.test(x.innerText)), geldt:g.every(x => /Geldt voor/.test(x.innerText) && x.querySelector('.cp-geldt code')), aan:[...document.querySelectorAll('[data-cp-sel]')].every(i => { const k = i.dataset.cpSel, j = k.indexOf('|'), cat = k.slice(0, j), c = k.slice(j + 1), l = cat === 'later' ? WHCP.laterItems() : (WHCP.cats()[cat] || []), x = l.find(y => y.c === c); return i.checked === !(x && x.uitz); }), feit:[...document.querySelectorAll('.cp-item')].every(i => /verkoop 28 d \d/.test(i.innerHTML) && /(pick |bulk |VST |geen plek |geen voorraad)/.test(i.innerHTML)), kop:g.every(x => /(product|producten) · pick [\d.]+ · bulk [\d.]+ · VST [\d.]+ · geen plek [\d.]+ · verkoop 28 d [\d.]+ · (nu in|staat nog nergens)/.test(x.querySelector('.cp-gt').textContent)), famkop:[...document.querySelectorAll('.cp-famblok .cp-gt')].every(x => /verkoop 28 d/.test(x.textContent)), fam:g.every(x => x.querySelector('[data-cp-fam]')),
          aanpas:[...document.querySelectorAll('.cp-item')].every(i => i.querySelector('a[href^="#/doorloop/p/"]')), table:!!document.querySelector('#cp-inh table') }; });
    }
    const slecht = Object.entries(per).filter(([, x]) => x.n > 0 && !(x.g > 0 && x.sel && x.geldt && x.aan && x.fam)).map(([k]) => k);
    if(doe('D9')) check('D9', '§2 VASTE REGEL samenvoegen: elke tab groep → familie → product, alles aangevinkt, één vraag "Selectie is: …", "Geldt voor" met de codes', !slecht.length, slecht.join(',') + ' ' + JSON.stringify(per).slice(0, 300));
    if(doe('D13')) check('D13', '§2 Elk punt aanpasbaar: per product "Aanpassen" (opent de Doorloop)', Object.values(per).every(x => !x.n || x.aanpas), '');
    if(doe('D7')) check('D7', '§2 Rustig scherm: geen tabellen in Te doen', Object.values(per).every(x => !x.table), '');
    if(doe('D43')) check('D43', '§2 Feiten om te kiezen: bij elk product voorraad per plek (pick/bulk/VST/geen plek) en verkoop 28 d en 6 mnd; in de kop van elke groep en familie producten, voorraad per plek, verkoop en waar de groep nu staat', Object.values(per).every(x => !x.n || (x.feit && x.kop && x.famkop)), JSON.stringify(Object.fromEntries(Object.entries(per).map(([k, x]) => [k, [x.feit, x.kop, x.famkop]]))));
  }
  if(doe('D22')){
    // de eerste tab met een open groep met soortknoppen (Picklocaties of Hercontrole); nooit een vaste tab die leeg kan zijn
    let r = null;
    for(const tab of ['picklocaties', 'hercontrole']){ if(!groepen[tab]) continue; await naarTab(tab);
      r = await ev(async () => { const g = [...document.querySelectorAll('.cp-grp')].find(x => x.querySelector('[data-cp="g-soort"][data-v="weg"]')); if(!g) return null; const k = [...g.querySelectorAll('[data-cp="g-soort"]')].map(b => b.textContent.trim()); const w = g.querySelector('[data-cp="g-soort"][data-v="weg"]'); w.click(); await new Promise(r => setTimeout(r, 900)); const g2 = document.querySelector('.cp-grp[data-gk="' + CSS.escape(g.dataset.gk) + '"]'); return { k, weg:[...g2.querySelectorAll('[data-cp="g-weg"]')].map(b => b.textContent.trim()), r:PD2R.SOORTEN.map(x => x[1]).join(','), rw:PD2R.WEG.map(x => x[1]).join(',') }; });
      if(r){ r.tab = tab; break; } }
    check('D22', '§3 Soort = Pick · Bulk · Deel · Pallet · Mix · Twijfel · Weg · Backorder (blauwdruk §8); Weg = Uitlopend / Archief', r && r.k.join(',') === 'Pick,Bulk,Deel,Pallet,Mix,Twijfel,Weg,Backorder' && r.weg.join(',') === 'Weg · Uitlopend,Weg · Archief' && r.r === 'Pick,Bulk,Deel,Pallet,Mix,Twijfel,Weg,Backorder' && r.rw === 'Uitlopend,Archief', JSON.stringify(r));
  }
  if(doe('D26')){ const r = await ev(() => { const l = WHCP.cats().picklocaties, u = l.filter(x => x.uitz); return { n:u.length, goed:u.every(x => x.pv && document.querySelector('[data-cp="g-pick"][data-een="' + CSS.escape(x.c) + '"][data-v="' + x.pv.gang + '"]') && x.voorstellen.length), uit:u.every(x => { const i = document.querySelector('[data-cp-sel="picklocaties|' + CSS.escape(x.c) + '"]'); return i && !i.checked; }) }; });
    check('D26', '§3 Waarden per product uit de eigen data: wat duidelijk ergens anders staat is een uitzondering, uitgevinkt, met een eigen voorstel en eigen knop', r.n === 0 || (r.goed && r.uit), JSON.stringify(r)); }

  /* ---------- D17 Picklocaties: Wallace · kokos → één tik → Klaar voor Picqer bij DD, ongedaan maken ---------- */
  if(doe('D17') || doe('D44')){
    // uitgangssituatie vóór het besluit (alleen in het geheugen): de pickwensen van Kokos weg
    await ev(() => { Object.keys(WHPD.S.pd).filter(c => /^KOKOS/i.test(c)).forEach(c => { const r = WHPD.S.pd[c]; if(r && r.data && r.data.pickwens){ r.data = Object.assign({}, r.data); delete r.data.pickwens; } }); WHCP.S.memo = null; });
    await naarTab('picklocaties'); await herteken(); await wacht(500);
    const voor = await ev(() => { const gr = WHCP.groepeer(WHCP.cats().picklocaties).find(g => g.naam === 'Wallace · kokos'); if(!gr) return null; const el = document.querySelector('.cp-grp[data-gk="' + CSS.escape(gr.k) + '"]');
      const aanV = c => !!el.querySelector('[data-cp-sel="picklocaties|' + CSS.escape(c) + '"]:checked');
      return { gk:gr.k, n:gr.items.length, tel:WHCP.tel().picklocaties, kop:el.querySelector('.cp-gt').textContent, voorstel:(el.querySelector('.cp-gu') || {}).textContent || '', knop:(el.querySelector('.cp-sel [data-cp="g-pick"]') || {}).dataset,
        rollen:gr.items.filter(x => /^KOKOS(100|200)/.test(x.c) && !x.uitz).map(x => x.c), rolAan:gr.items.filter(x => /^KOKOS(100|200)/.test(x.c) && !x.uitz).every(x => aanV(x.c) && x.pv.gang === 'DD'),
        matten:gr.items.filter(x => /^KOKOS80120/.test(x.c)).map(x => x.c + ':' + (x.uitz ? 'uit' : 'AAN') + ':' + (x.pv ? x.pv.gang : '-') + ':' + aanV(x.c)), mattenUit:gr.items.filter(x => /^KOKOS80120/.test(x.c)).every(x => x.uitz && !aanV(x.c) && x.pv && x.pv.gang !== 'DD'),
        oudeKnop:/Pick nodig|Wens bijwerken/.test(document.querySelector('#cp-inh').innerText) }; });
    check('D17a', '§2 Picklocaties groep "Wallace · kokos": kop met voorraad, verkoop en "nu in DD …"; voorstel C · D · DD voor de rollen; matten 80x120 uitgevinkt met eigen voorstel', voor && /nu in DD \d+/.test(voor.kop) && /verkoop 28 d [\d.]+/.test(voor.kop) && /hal C · gedeelte D · gang DD/.test(voor.voorstel) && voor.knop && voor.knop.v === 'DD' && voor.rollen.length >= 8 && voor.rolAan && voor.mattenUit, JSON.stringify(voor).slice(0, 600));
    if(voor){
      const pw0 = T.pdWrites.length;
      await P.waitForFunction(() => !document.getElementById('cp-bewaard') || document.getElementById('cp-bewaard').hidden, null, { timeout:8000 }).catch(() => {});
      await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] .cp-sel [data-cp="g-pick"]').click(), voor.gk);
      await P.waitForFunction(() => document.getElementById('cp-bewaard') && !document.getElementById('cp-bewaard').hidden && /pick in/.test(document.getElementById('cp-bewaard').innerText), null, { timeout:20000 }).catch(() => {}); await wacht(300);
      const na = await ev(codes => { const c = WHCP.cats(); return { tel:WHCP.tel().picklocaties, open:c.picklocaties.filter(x => codes.includes(x.c)).map(x => x.c), klaar:c.pickklaar.filter(x => codes.includes(x.c)).map(x => x.c + '@' + x.wens.hal + x.wens.deel + x.wens.gang), lijst:(document.getElementById('cp-klaar') || {}).innerText || '', bar:(document.getElementById('cp-bewaard') || {}).innerText || '', zicht:!!(document.getElementById('cp-bewaard') && !document.getElementById('cp-bewaard').hidden) }; }, voor.rollen);
      check('D17b', '§2 Kiezen = opslaan: één tik bewaart (geen knop "Pick nodig"), de tab telt af, de rollen staan onder "Klaar voor Picqer" bij hal C · gedeelte D · gang DD', !voor.oudeKnop && na.tel === voor.tel - voor.rollen.length && !na.open.length && na.klaar.length === voor.rollen.length && na.klaar.every(x => /@CDDD$/.test(x)) && /Hal C · gedeelte D · gang DD/.test(na.lijst), voor.tel + ' → ' + na.tel + ' · ' + na.klaar.slice(0, 4).join(' '));
      const wr = T.pdWrites.slice(pw0).filter(r => r.data && r.data.pickwens && /^KOKOS/.test(r.productcode));
      check('D2', '§1 Schrijven alleen met een kopie vooraf (wh-kopie-productdata) en nooit hal "D" in een nieuwe pickwens', wr.length > 0 && wr.every(r => ['A', 'B', 'C'].includes(r.data.pickwens.hal) && (r.data.pickwens.gang[0] !== 'D' || (r.data.pickwens.hal === 'C' && r.data.pickwens.ged === 'D'))) && T.writes.findIndex(k => /^wh-kopie-productdata-/.test(k)) > -1 && T.writes.findIndex(k => /^wh-kopie-productdata-/.test(k)) < T.writes.indexOf('productdata'), JSON.stringify(wr.slice(0, 2).map(r => r.productcode + ':' + JSON.stringify(r.data.pickwens))));
      // ongedaan maken: binnen 3 seconden zet het de rijen terug zoals ze in de database stonden (met kopie)
      const pw1 = T.pdWrites.length;
      await ev(() => { const b = document.querySelector('#cp-bewaard [data-cp-undo]'); if(b) b.click(); }); await wacht(2500);
      const terugRijen = T.pdWrites.slice(pw1).filter(r => voor.rollen.includes(r.productcode)).map(r => ({ c:r.productcode, pw:(r.data || {}).pickwens || null }));
      const db = await ev(async codes => { const q = codes.map(c => '"' + c + '"').join(','); const r = await WH.api('GET', 'productdata?productcode=in.(' + encodeURIComponent(q) + ')&select=productcode,data'); return Object.fromEntries((r || []).map(x => [x.productcode, (x.data || {}).pickwens || null])); }, voor.rollen);
      const gelijk = terugRijen.length === voor.rollen.length && terugRijen.every(x => JSON.stringify(x.pw) === JSON.stringify(db[x.c] || null));
      check('D44', '§2 Kiezen = meteen opslaan met 3 s "Bewaard · ongedaan maken"; ongedaan maken schrijft de rijen terug zoals ze in de database stonden', na.zicht && /Bewaard · .*pick in C · D · DD.*ongedaan maken/s.test(na.bar) && gelijk, JSON.stringify({ bar:na.bar, terug:terugRijen.length, gelijk }));
      // per product kiezen: een uitzondering (mat 80x120) met één tik op zijn eigen voorstel
      const m = await ev(gk => { const x = WHCP.cats().picklocaties.find(y => y.gk === gk && y.uitz); if(!x) return null; document.querySelector('[data-cp="g-pick"][data-een="' + CSS.escape(x.c) + '"]').click(); return { c:x.c, gang:x.pv.gang }; }, voor.gk); await wacht(2500);
      const mk = m ? await ev(c => (WHCP.cats().pickklaar.find(x => x.c === c) || {}).wens, m.c) : null;
      check('D44b', '§2 Kiezen bij één product: de uitzondering bewaart met één tik haar eigen voorstel', m && mk && mk.gang === m.gang, JSON.stringify({ m, mk }));
    }
  }
  if(doe('D44')){
    await naarTab('hercontrole');
    const x = await ev(() => { const x = WHCP.cats().hercontrole[0]; return x ? { c:x.c, tel:WHCP.tel().hercontrole } : null; });
    if(x){
      await P.waitForFunction(() => !document.getElementById('cp-bewaard') || document.getElementById('cp-bewaard').hidden, null, { timeout:8000 }).catch(() => {});   // de balk van een vorige keuze eerst weg
      await ev(c => document.querySelector('[data-cp="g-klopt"][data-een="' + CSS.escape(c) + '"]').click(), x.c);
      await P.waitForFunction(() => document.getElementById('cp-bewaard') && !document.getElementById('cp-bewaard').hidden && /klopt zo/.test(document.getElementById('cp-bewaard').innerText), null, { timeout:15000 }).catch(() => {});
      const na = await ev(c => ({ tel:WHCP.tel().hercontrole, er:WHCP.cats().hercontrole.some(y => y.c === c) }), x.c);
      await ev(() => { const b = document.querySelector('#cp-bewaard [data-cp-undo]'); if(b) b.click(); }); await wacht(1800);
      const terug = await ev(c => ({ tel:WHCP.tel().hercontrole, er:WHCP.cats().hercontrole.some(y => y.c === c) }), x.c);
      await wacht(3200); const weg = await ev(() => !document.getElementById('cp-bewaard') || document.getElementById('cp-bewaard').hidden);
      check('D44c', '§2 "Klopt zo" bij één product: meteen weg en de tab telt af; ongedaan maken zet het terug; de balk verdwijnt na 3 seconden', !na.er && na.tel === x.tel - 1 && terug.er && terug.tel === x.tel && weg, JSON.stringify({ x, na, terug, weg }));
    }
  }
  /* ---------- D18 Bulklocaties: PBVF als groep "Alleen bulk" ---------- */
  if(doe('D18')){
    // Daan beslist live verder: zijn "alleen bulk" voor de prikborden (PBVF) alleen in het geheugen weggehaald, zodat ze weer open staan
    await ev(() => { Object.keys(WHCP.S.klopt).filter(k => /^bulkeraf\|PBVF-/.test(k)).forEach(k => { delete WHCP.S.klopt[k]; }); WHCP.S.memo = null; });
    await naarTab('bulklocaties'); await herteken(); await wacht(500);
    const voor = await ev(() => { const gr = WHCP.groepeer(WHCP.cats().bulklocaties).find(g => g.items.some(x => /^PBVF-/.test(x.c))); return gr ? { gk:gr.k, naam:gr.naam, n:gr.items.length, tel:WHCP.tel().bulklocaties, codes:gr.items.map(x => x.c) } : null; });
    if(voor){ await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] [data-cp="g-bulkok"]').click(), voor.gk); await wacht(2500); }
    const na = voor ? await ev(codes => ({ tel:WHCP.tel().bulklocaties, eraf:WHCP.cats().bulkeraf.filter(x => codes.includes(x.c)).length, lijst:(document.getElementById('cp-klaar') || {}).innerText || '' }), voor.codes) : null;
    check('D18', '§2 Bulklocaties: PBVF als groep "Alleen bulk" → tab telt af, werklijst "picklocatie eraf" per hal → gang', voor && na.tel === voor.tel - voor.n && na.eraf === voor.n && /Klaar voor Picqer/.test(na.lijst) && !/hal D/i.test(na.lijst), JSON.stringify(voor && { naam:voor.naam, n:voor.n }) + ' ' + JSON.stringify(na).slice(0, 200));
  }
  /* ---------- D19 + D10: Voorstel overnemen, Klopt zo met uitzondering, Later ---------- */
  if(doe('D19') || doe('D10') || doe('D14')){
    await naarTab('hercontrole');
    const tr = await ev(() => { const x = WHCP.cats().hercontrole.find(y => y.c === 'TRAILER10'); return x ? { gk:x.gk, tel:WHCP.tel().hercontrole, n:WHCP.cats().hercontrole.filter(y => y.gk === x.gk).length } : null; });
    if(tr){
      // alleen TRAILER10 aangevinkt
      await ev(gk => { const el = document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"]'); el.querySelectorAll('[data-cp-sel]').forEach(i => { if(!/TRAILER10$/.test(i.dataset.cpSel)){ i.checked = false; i.dispatchEvent(new Event('change', { bubbles:true })); } }); }, tr.gk); await wacht(600);
      await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] [data-cp="g-neem"]').click(), tr.gk); await wacht(2500);
      const na = await ev(() => ({ tel:WHCP.tel().hercontrole, er:WHCP.cats().hercontrole.some(y => y.c === 'TRAILER10'), so:PD2R.po('TRAILER10') && PD2R.po('TRAILER10').so }));
      if(doe('D19')) check('D19', '§2 Beslist = weg: "Voorstel overnemen" (TRAILER10 → Deel) haalt het product uit de open lijst; de tab telt af; uitgevinkte blijven staan', !na.er && na.tel === tr.tel - 1 && na.so && na.so.v === 'deel' && na.so.st === 'aangepast', tr.tel + ' → ' + na.tel + ' ' + JSON.stringify(na.so));
    }
    const grp = await ev(() => { const gr = WHCP.groepeer(WHCP.cats().hercontrole).find(g => g.items.length >= 2); return gr ? { gk:gr.k, codes:gr.items.map(x => x.c), tel:WHCP.tel().hercontrole } : null; });
    if(grp && doe('D10')){
      await ev(([gk, c]) => { const i = document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] [data-cp-sel="hercontrole|' + CSS.escape(c) + '"]'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles:true })); }, [grp.gk, grp.codes[0]]); await wacht(600);
      const geldt = await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] .cp-geldt').innerText, grp.gk);
      await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] [data-cp="g-klopt"]').click(), grp.gk); await wacht(2500);
      const na = await ev(codes => ({ tel:WHCP.tel().hercontrole, rest:WHCP.cats().hercontrole.filter(x => codes.includes(x.c)).map(x => x.c), kl:Object.keys(WHCP.S.klopt).filter(k => k.startsWith('hercontrole|')) }), grp.codes);
      check('D10', '§2 Uitvinken voor de uitzonderingen: "Klopt zo" voor de aangevinkte, de uitgevinkte blijft staan; "Geldt voor" toont het', na.rest.length === 1 && na.rest[0] === grp.codes[0] && na.tel === grp.tel - (grp.codes.length - 1) && /uitgevinkt/.test(geldt), grp.tel + ' → ' + na.tel + ' rest ' + na.rest.join(','));
    }
    if(doe('D14')){
      // Later vanuit een tab: weg uit de open lijst, in tab Later, telt niet mee
      const l = await ev(() => { const x = WHCP.cats().aantal[0]; return x ? { c:x.c, gk:x.gk, tel:WHCP.tel().aantal, later:WHCP.tel().later, n:WHCP.cats().aantal.filter(y => y.gk === x.gk).length } : null; });
      if(l){
        await naarTab('aantal');
        await ev(gk => document.querySelector('.cp-grp[data-gk="' + CSS.escape(gk) + '"] [data-cp="g-later"]').click(), l.gk); await wacht(2500);
        const na = await ev(c => ({ tel:WHCP.tel().aantal, later:WHCP.tel().later, inLater:WHCP.laterItems().some(x => x.c === c), open:WHCP.cats().aantal.some(x => x.c === c) }), l.c);
        // Later in de Doorloop: niet vooraan, alleen in de Later-lijst
        await P.goto(B + 'ivol.html#/doorloop'); await P.waitForFunction(() => window.WHDL && WHDL.S.pad && document.querySelector('.dl'), null, { timeout:200000 }); await wacht(1000);
        const dl = await ev(async () => { const S = WHDL.S, v = S.pad.find(x => x.t !== 'klaar' && WHDL.rijenVoor(x).length); if(!v) return null; const c = WHDL.rijenVoor(v)[0], t = v.t, stap = t === 'soort' ? 'soort' : t === 'gewicht' ? 'gewicht' : 'hoev';
          await WHTAAK.later.zet([{ c, t, opm:'daantoets' }]); WHDL.bouw(''); const nog = WHDL.S.pad.some(x => x.t === t && WHDL.rijenVoor(x).includes(c)); return { c, t, nog, lijst:WHTAAK.later.lijst().some(x => x.c === c && x.t === t), zl:WHTAAK.openZL(c, stap).filter(k => k === t).length }; });
        check('D14', '§2 Later: bewaard, telt niet mee, staat in tab Later en nooit vooraan in de gewone Doorloop', !na.open && na.inLater && na.tel === l.tel - l.n && dl && !dl.nog && dl.lijst && dl.zl === 0 && T.writes.includes('wh-doorloop-later'), JSON.stringify({ voor:l, na, dl }));
      }
    }
  }
  /* ---------- Doorloop ---------- */
  await P.goto(B + 'ivol.html#/doorloop/hoev'); await P.waitForFunction(() => window.WHDL && WHDL.S.pad && document.querySelector('.dl'), null, { timeout:200000 }); await wacht(1500);
  if(doe('D11')){ const r = await ev(() => WHDL.S.pad.filter(v => v.t !== 'soort' && v.t !== 'klaar').flatMap(v => WHDL.rijenVoor(v).filter(c => !PD2R.status(c).stap.soort).map(c => v.t + ':' + c)));
    check('D11', '§2 Soort eerst: geen gewicht- of hoeveelheidsvraag zonder bevestigde soort', !r.length, r.slice(0, 5).join(',')); }
  if(doe('D8')){ const r = await ev(() => ({ n:document.querySelectorAll('.dl .vraag').length }));
    check('D8a', '§2 Eén vraag tegelijk in de Doorloop', r.n === 1, JSON.stringify(r)); }
  // productscherm PD-M-BLA (Kattenluik M): terug, zoeken, vergelijkbaar met de vaste Neem-over-regel
  await P.goto(B + 'ivol.html#/doorloop/p/PD-M-BLA/gewicht'); await wacht(2500);
  if(doe('D12') || doe('D27')){
    await ev(() => { const b = document.querySelector('[data-vergt="gewicht"]'); if(b) b.click(); }); await wacht(400);
    const r = await ev(() => ({ terug:!!document.getElementById('dl-terug'), zoek:!!document.getElementById('dl-zoekknop'), regel:(document.querySelector('.verg .neemregel') || {}).innerText || '', rijen:[...document.querySelectorAll('.verg .vrij')].map(x => x.innerText.replace(/\s+/g, ' ')), over:document.querySelectorAll('.verg [data-over]').length }));
    if(doe('D12')) check('D12', '§2 Elk invulscherm: terug, zoeken, Vergelijkbare producten met "Neem over" en de vaste regel (code, naam, waarde, bevestigd/voorstel, waarom)', r.terug && r.zoek && /^Neem over zet dit getal bij PD-M-BLA; pas definitief na Klopt\. Klopt zonder Neem over bewaart de waarde die rechts staat/.test(r.regel) && r.over > 0 && r.rijen.every(t => /bevestigd|voorstel/.test(t) && /zelfde maat|andere maat|zelfde groep/.test(t)), r.regel + ' | ' + r.rijen.slice(0, 3).join(' | '));
    if(doe('D27')){ const w = r.rijen.map(t => /zelfde maat/.test(t) ? 0 : /andere maat/.test(t) ? 1 : 2); check('D27', '§3 Volgorde van bronnen: kleurgenoten → familie → groep (leverancier + hoofdwoord), nooit "meerderheid bij de leverancier"', w.every((x, i) => i === 0 || w[i - 1] <= x) && w[0] === 0, w.join(',')); }
    // leesbare code in licht en donker
    const contrast = async () => ev(() => { const e = document.querySelector('.verg code.vcode'); if(!e) return null; const cs = getComputedStyle(e); const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number); const lum = c => { const a = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }; const l1 = lum(rgb(cs.color)), l2 = lum(rgb(cs.backgroundColor)); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); });
    const licht = await contrast(); await P.emulateMedia({ colorScheme:'dark' }); await wacht(300); const donker = await contrast(); await P.emulateMedia({ colorScheme:'light' });
    if(doe('D12')) check('D12b', '§2 Vergelijkbaar: code leesbaar in licht en donker (contrast ≥ 4,5)', licht >= 4.5 && donker >= 4.5, 'licht ' + (licht && licht.toFixed(1)) + ' · donker ' + (donker && donker.toFixed(1)));
  }
  if(doe('D21') || doe('D33') || doe('D34') || doe('D30') || doe('D22')){
    const deel = await ev(() => Object.keys(WH.D.P).find(c => PD2R.actief(c) && !PD2R.isSam(c) && !PD2R.isKoppel(c) && PD2R.status(c).so === 'deel' && PD2R.info(c).bewijs && !PD2R.isRol(c) && PD2R.gewicht(c).st !== 'gewogen'));
    await P.goto(B + 'ivol.html#/doorloop/p/' + encodeURIComponent(deel) + '/hercontrole'); await wacht(2500);
    if(doe('D22')){ const k = await ev(() => [...document.querySelectorAll('[data-pk^="soort|"]')].map(b => b.innerText)); check('D22b', '§3 Doorloop: soortkeuze Pick · Bulk · Deel · Pallet · Mix · Twijfel · Weg · Backorder', k.join(',') === 'Pick,Bulk,Deel,Pallet,Mix,Twijfel,Weg,Backorder', k.join(',')); }
    if(doe('D30')){
      const r = await ev(async c => { const k = [...document.querySelectorAll('[data-pk^="gewicht|"]')].map(b => b.innerText); document.querySelector('[data-pk="gewicht|gewogen"]').click(); await new Promise(r => setTimeout(r, 200)); delete WHDL.A(c).kg; document.getElementById('dl-klopt').click(); await new Promise(r => setTimeout(r, 300)); const m = WHDL.S.melding; WHDL.A(c).gst = undefined; delete WHDL.A(c).gst; return { k, melding:m }; }, deel);
      check('D30', '§4 Gewicht-status gewogen · vertrouwd · te wegen; gewogen zonder kg wordt niet bewaard', r.k.join(',') === 'Vertrouwd,Te wegen,Gewogen' && /Gewogen: typ de kg/.test(r.melding), JSON.stringify(r));
      await P.goto(B + 'ivol.html#/doorloop/p/' + encodeURIComponent(deel) + '/hercontrole'); await wacht(1500);
    }
    const zet = (t, v) => ev(([t, v]) => { const i = document.querySelector('.dl input[data-t="' + t + '"]'); if(!i) return 'geen veld ' + t; i.value = v; i.dispatchEvent(new Event('change', { bubbles:true })); return WHDL.S.melding; }, [t, v]);
    if(doe('D21')){ const m1 = await zet('spp', '2,5'), m2 = await zet('maxpick', '7.5'), m3 = await zet('lvl', '1,5'); check('D21', '§2 Nooit decimalen in aantallen (stuks per pallet, aanvullen bij, max op pick)', /Geen decimalen/.test(m1) && [m2, m3].every(m => /Geen decimalen/.test(m) || /geen veld/.test(m)), m1 + ' | ' + m2 + ' | ' + m3); }
    if(doe('D33')){ await zet('hoogte', '143'); const h = await ev(c => (WHDL.A(c).f || {}).hoogte, deel); check('D33', '§5 Pallethoogtes naar boven afronden op 10 cm (143 → 150)', String(h) === '150', deel + ' ' + h); }
    if(doe('D34')){
      const r = await ev(async c => { const m = [...document.querySelectorAll('[data-pk^="maat|"]')].map(b => b.dataset.pk.slice(5)); const vast = PD2R.OPSLAG_MATEN.every(x => m.includes(x)); document.getElementById('dl-maatnieuw').click(); await new Promise(r => setTimeout(r, 200)); const i = document.getElementById('dl-nieuwemaat'); i.value = '125 x 215'; document.getElementById('dl-maatok').click(); await new Promise(r => setTimeout(r, 1500)); return { vast, n:m.length, nieuw:PD2R.matenVoor(c).includes('125x215') }; }, deel);
      check('D34', '§5 Palletmaat: altijd de hele lijst vaste opslagmaten; een nieuwe maat wordt meteen bewaard en staat daarna in de lijst', r.vast && r.nieuw && T.mock['wh-palletmaten'] && JSON.stringify(T.mock['wh-palletmaten']).includes('125x215'), JSON.stringify(r));
    }
  }
  if(doe('D31')){ const r = await ev(() => { const c = Object.keys(WH.D.P).find(c => PD2R.actief(c) && !PD2R.isSam(c) && ['pallet', 'deel'].includes(PD2R.status(c).so) && PD2R.nOf(PD2R.waarde(c, 'spp').v) > 0 && PD2R.gewicht(c).kg > 0 && PD2R.gewicht(c).st === 'vertrouwd'); if(!c) return null; const a = WHDL.volPallet(c); WHDL.A(c).gst = 'tewegen'; const b = WHDL.volPallet(c); delete WHDL.A(c).gst; const g = PD2R.gewicht(c), spp = PD2R.nOf(PD2R.waarde(c, 'spp').v); return { c, a, b, verwacht:Math.ceil(spp * g.kg + 15) }; });
    check('D31', '§4 Gewicht volle pallet = kg × per pallet + 15, alleen bij vertrouwd of gewogen; bij te wegen wacht de berekening', r && /\(berekend\)/.test(r.a) && r.a.replace(/\D/g, '') === String(r.verwacht) && /berekend na wegen/.test(r.b), JSON.stringify(r)); }
  if(doe('D32')){ const r = await ev(() => { const P = PD2R, c = Object.keys(WH.D.P).find(c => P.actief(c) && !P.isSam(c) && !P.isRol(c) && P.status(c).so === 'pallet' && P.info(c).bewijs && P.nOf(P.waarde(c, 'spp').v) > 0 && !(P.po(c) && P.po(c).f && P.po(c).f.maxpick) && P.waarde(c, 'maxpick').st !== 'vastgelegd'); if(!c) return null; const spp = P.nOf(P.waarde(c, 'spp').v); P.poZet(c, p => { p.f.lvl = { v:'10', st:'aangepast', voor:'', t:new Date().toISOString() }; }); const mp = P.po(c).f.maxpick; return { c, spp, mp:mp && mp.v, calc:mp && mp.calc, gevraagd:P.nodigVan(c, 'pallet', P.info(c)).includes('maxpick') }; });
    check('D32', '§5 Pallet: max op pick = aanvullen bij + stuks per pallet (berekend, nooit gevraagd)', r && r.mp === String(10 + r.spp) && r.calc && !r.gevraagd, JSON.stringify(r)); }
  if(doe('D36')){ const v = await ev(() => Object.keys(WH.D.P).filter(x => !PD2R.isSam(x) && PD2R.actief(x) && !PD2R.isKoppel(x)).slice(0, 600).filter(x => WHDL.vergelijkbaar(x, 'soort').some(y => PD2R.isSam(y.c))));
    check('D36b', '§6 SAM Europe nooit in Vergelijkbare producten', !v.length, v.slice(0, 5).join(',')); }
  if(doe('D4')){ const codes = await ev(rs => rs.filter(r => !WH.D.P[r]), T.pdWrites.map(r => r.productcode)); check('D4', '§1 Productcode is heilig: elke geschreven rij heeft precies de productcode uit Picqer', T.pdWrites.length > 0 && !codes.length, T.pdWrites.length + ' rijen · ' + codes.join(',')); }
  /* ---------- Productdata 2.0: hal-filter ---------- */
  if(doe('D35')){
    await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => document.querySelector('.pd2[data-scherm]:not([data-scherm="laden"])'), null, { timeout:200000 }).catch(() => {}); await wacht(1500);
    const r = await ev(async () => { const f = document.querySelector('[data-a="filter"]'); if(f) f.click(); await new Promise(r => setTimeout(r, 600)); const h = document.querySelector('[data-f="hal"]'); return h ? [...h.options].map(o => o.textContent) : null; });
    check('D35b', '§5 Productdata 2.0: hal-filter alleen Hal A, B, C (C met gedeelte)', r && !r.some(t => /Hal D/.test(t)) && r.some(t => /Hal C/.test(t)), JSON.stringify(r));
  }
  /* ---------- Te doen op 390, 1440 en 2560 px ---------- */
  if(doe('D8')){
    const fouten = [];
    for(const [w, h] of [[390, 844], [1440, 900], [2560, 1300]]){
      await P.setViewportSize({ width:w, height:h });
      for(const t of ['overzicht', 'picklocaties', 'hercontrole', 'tewegen']){
        await laadTodo(t);
        const r = await ev(() => ({ h:document.documentElement.scrollWidth > innerWidth + 1, uit:[...document.querySelectorAll('#native *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1; }).length }));
        if(r.h || r.uit) fouten.push(t + '@' + w);
      }
    }
    await P.setViewportSize({ width:1440, height:900 });
    check('D8', '§2 Schermvullend: Te doen op 390, 1440 en 2560 px zonder horizontaal scrollen (volledig: schermvullend.js)', !fouten.length, fouten.join(','));
  }
  /* ---------- Containers ---------- */
  if(doe('D38') || doe('D39') || doe('D47')){
    // Daan 23-11: geen vaste container of vast product; de test bekijkt het advies van elk product in elke container en kiest zelf een voorbeeld
    await P.goto(B + 'containerplanning.html'); await P.waitForFunction(() => window.CP_TEST && CP_TEST.cont().length && CP_TEST.advies, null, { timeout:200000 }); await wacht(3000);
    const adv = await ev(() => { const X = CP_TEST, uit = { n:0, zonder:[], volFout:[], deelFout:[] }, getal = s => +String(s).replace(/\./g, '').replace(',', '.');
      X.cont().forEach(c => X.pools(c).order.forEach(code => { let a; try{ a = X.advies(c, code); }catch(e){ return; } if(!a) return; const t = a.uitleg || '';
        if(/productdata: Deel/.test(t) && (a.porties || []).some(x => x.soort === 'pallet' && x.dest === 'PICK')) uit.deelFout.push(c.id + ':' + code);
        const m = t.match(/max op pick ([\d.,]+)(?:, bij ([\d.,]+))?, pick nu ([\d.,]+)(?: \(([\d.,]+) op geen specifieke locatie telt niet mee\))?/); if(!m) return; uit.n++;
        const max = getal(m[1]), bij = m[2] !== undefined ? getal(m[2]) : null, nu = getal(m[3]), z = m[4] ? getal(m[4]) : 0;
        if(z > 0) uit.zonder.push({ id:c.id, code, deel:/productdata: Deel/.test(t), t:t.slice(0, 300) });
        // "pick is vol genoeg" mag alleen als pick (zonder geen specifieke locatie) boven aanvullen bij zit, of zonder aanvullen bij niet leeg is
        if(/pick is vol genoeg/.test(t) && (bij !== null ? nu <= bij : nu <= 0)) uit.volFout.push(c.id + ':' + code + ' pick nu ' + nu + (bij !== null ? ' ≤ aanvullen bij ' + bij : ' (leeg)')); }));
      return uit; });
    let kaartTekst = '', vb = null;
    if(adv.zonder.length){   // een voorbeeld met voorraad zonder plek: kaart openen (ook als hij op akkoord staat) en de uitleg lezen
      vb = adv.zonder.find(x => x.deel) || adv.zonder[0];
      await P.goto(B + 'containerplanning.html#/c/' + vb.id + '/verdeling'); await P.waitForSelector('#tabbody', { timeout:90000 }); await wacht(3000);
      const sel = '[id="v-' + vb.code + '"] [data-act="vopen"]'; if(await P.$(sel)){ await P.click(sel); await wacht(800); }
      kaartTekst = await ev(code => { const k = document.getElementById('v-' + code); return k ? k.innerText.replace(/\s+/g, ' ') : ''; }, vb.code);
    }
    if(doe('D39')) check('D39', '§7 Containers: voorraad op "geen specifieke locatie" telt niet als pick-voorraad (nooit "pick is vol genoeg" door voorraad zonder plek)', !adv.volFout.length && (!vb || /op geen specifieke locatie telt niet mee/.test(kaartTekst)),
      adv.volFout.join(', ') + ' · ' + adv.n + ' adviezen met pick-uitleg, ' + adv.zonder.length + ' met voorraad zonder plek' + (vb ? ' · kaart ' + vb.id + ':' + vb.code + ' ' + kaartTekst.slice(0, 200) : ''));
    if(doe('D47')){
      // Backorder → alleen de backorders, rest VST; Twijfel → bij lossen bepalen (productdata in het geheugen nagebootst voor een product met pallets dat de test zelf kiest)
      const r = await ev(() => { try{ const T_ = window.CP_TEST; let c = null, pool = null;
        T_.cont().some(x => T_.pools(x).order.some(code => { const p = T_.pools(x).map[code]; if(p && p.pallets.length){ c = x; pool = p; return true; } return false; }));
        if(!c) return null; const code = pool.code, orig = PDBRON.cp;
        const met = so => { PDBRON.cp = k => k === code ? Object.assign({}, orig(k) || { code:k }, { soort:so }) : orig(k); try{ return T_.adviesKern(c, pool, T_.leegEerder()); } finally { PDBRON.cp = orig; } };
        const bo = met('backorder'), tw = met('twijfel'); return { code, bo:{ uitleg:bo.uitleg, dest:bo.porties.map(x => x.dest + ':' + x.n) }, tw:{ uitleg:tw.uitleg, n:tw.porties.length } }; }catch(e){ return { fout:String(e) }; } });
      check('D47', '§3/§7 Containers: Backorder → alleen de backorders, rest VST; Twijfel → bij lossen bepalen', r && /Backorder → alleen de backorders/.test(r.bo.uitleg) && r.bo.dest.every(d => /^(BO|VST):/.test(d)) && /Twijfel — bij lossen bepalen/.test(r.tw.uitleg) && r.tw.n === 0, JSON.stringify(r));
    }
    if(doe('D38')) check('D38', '§7 Containers: Deel nooit een hele pallet naar pick (pick krijgt hele dozen of niets)', !adv.deelFout.length, adv.deelFout.join(','));
  }
  /* ---------- Containers: verkoop = bestellingen (situatie in het geheugen: eigen browser met nagebootst tussenstation) ---------- */
  if(doe('D43')){
    const T2 = await start(), P2 = T2.p;
    let perDag = {};   // Daan 23-11: de test kiest zelf een container en twee producten waarvan het advies met de verkoop rekent (35 en 22 per dag = eigen testinvoer)
    await P2.route(/supabase\.co\/functions\/v1\/picqer/, r => {
      const u = new URL(r.request().url()), cors = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' };
      if(r.request().method() === 'OPTIONS') return r.fulfill({ status:204, headers:cors });
      if(u.searchParams.get('actie') !== 'bestellingen' || r.request().method() !== 'GET') return r.fulfill({ status:404, headers:cors, body:'{}' });
      const rijen = [], d = new Date(u.searchParams.get('sinds').slice(0, 10) + 'T12:00:00'), e = (u.searchParams.get('tot') || '9999').slice(0, 10);
      for(; d.toISOString().slice(0, 10) <= e; d.setDate(d.getDate() + 1)) Object.entries(perDag).forEach(([c, a]) => rijen.push([d.toISOString().slice(0, 10), c, a]));
      return r.fulfill({ status:200, contentType:'application/json', headers:cors, body:JSON.stringify({ rijen, volgende:null }) });
    });
    await P2.goto(B + 'containerplanning.html'); await P2.waitForTimeout(3000);
    const kz = await P2.evaluate(() => (async () => { await new Promise(r => { const t = setInterval(() => { if(window.CP_TEST && CP_TEST.cont().length) { clearInterval(t); r(); } }, 300); setTimeout(r, 120000); }); const X = CP_TEST; let best = null;
      X.cont().slice().sort((a, b) => b.id - a.id).forEach(c => { const r = X.pools(c).order.filter(code => { let a; try{ a = X.advies(c, code); }catch(e){ return false; } return a && /doel |backorders \+ 1 pallet extra/.test(a.uitleg || ''); }); if(r.length >= 2 && !best) best = { id:c.id, codes:r.slice(0, 2) }; }); return best; })());
    const id = kz ? kz.id : 0; if(kz) perDag = { [kz.codes[0]]:35, [kz.codes[1]]:22 };
    await P2.evaluate(() => { localStorage.setItem('ivol-koppelcode', 'test'); localStorage.removeItem('cp-verkoop-live'); });
    await P2.goto(B + 'containerplanning.html#/c/' + id + '/verdeling');
    await P2.waitForFunction(() => /Verkoop live · bestellingen/.test(document.body.innerText), null, { timeout:90000 }).catch(() => {}); await P2.waitForTimeout(1500);
    for(const c of Object.keys(perDag)){ const sel = '[id="v-' + c + '"] [data-act="vopen"]'; if(await P2.$(sel)){ await P2.click(sel); await P2.waitForTimeout(600); } }   // ingeklapte kaarten eerst openen
    const k = await P2.evaluate(cs => cs.map(c => { const e = document.getElementById('v-' + c); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }), Object.keys(perDag));
    const goed = k.every(t => { const m = t.match(/Verkoop: ([\d.]+)\/mnd \(6 mnd\) · [\d.]+ laatste 28 dgn/); return m && +m[1].replace(/\./g, '') > 0 && !/geen verkoophistorie/.test(t); });
    check('D43', '§7 Verkoop in Containers = bestellingen uit Picqer (ook backorders): twee zelf gekozen producten (' + Object.keys(perDag).join(', ') + ', container ' + id + ') verkoop > 0, advies nooit "geen verkoophistorie"', id && k.length === 2 && goed && T2.blocked.length === 0, k.map(t => t.slice(0, 220)).join(' || '));
    await T2.b.close();
  }
  /* ---------- Containers: "Verkoop niet live" noemt de echte reden (Daan 09-11) ---------- */
  if(doe('D48')){
    const T3 = await start(), P3 = T3.p; let antw = null;
    await P3.route(/supabase\.co\/functions\/v1\/picqer/, r => {
      const cors = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*' };
      if(r.request().method() === 'OPTIONS') return r.fulfill({ status:204, headers:cors });
      return r.fulfill({ status:antw[0], contentType:'application/json', headers:cors, body:JSON.stringify(antw[1]) });
    });
    await P3.goto(B + 'containerplanning.html'); await P3.waitForTimeout(3000);
    const kz3 = await P3.evaluate(() => (async () => { await new Promise(r => { const t = setInterval(() => { if(window.CP_TEST && CP_TEST.cont().length) { clearInterval(t); r(); } }, 300); setTimeout(r, 120000); }); const X = CP_TEST; let best = null;
      X.cont().slice().sort((a, b) => b.id - a.id).forEach(c => { const r = X.pools(c).order.filter(code => { let a; try{ a = X.advies(c, code); }catch(e){ return false; } return a && /doel |backorders \+ 1 pallet extra/.test(a.uitleg || ''); }); if(r.length >= 2 && !best) best = { id:c.id, codes:r.slice(0, 2) }; }); return best; })()), id = kz3 ? kz3.id : 0;   // zelf gekozen container (geen vaste)
    const reden = async a => { antw = a; await P3.evaluate(() => { localStorage.setItem('ivol-koppelcode', 'test'); localStorage.removeItem('cp-verkoop-live'); localStorage.removeItem('cp-verkoop-deel'); }); await P3.goto('about:blank'); await P3.goto(B + 'containerplanning.html#/c/' + id + '/verdeling');
      await P3.waitForFunction(() => /Verkoop niet live:/.test(document.body.innerText), null, { timeout:90000 }).catch(() => {}); return P3.evaluate(() => (document.body.innerText.match(/Verkoop niet live[^\n]*/) || [''])[0]); };
    const r = [await reden([400, { fout:'Onbekende actie: bestellingen' }]), await reden([429, { fout:'te veel', soort:'picqer-druk' }]), await reden([502, { fout:'Picqer weigert de API-sleutel (status 401)', soort:'picqer-weigert' }]), await reden([503, { fout:'Tijd op', soort:'tijd-op' }])];
    const fn = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'functions', 'picqer', 'index.ts'), 'utf8');
    check('D48', '§7 "Verkoop niet live" noemt de echte reden (functie kent de actie niet · Picqer weigert · te traag) en de functie heeft de actie versie (zonder koppelcode)', /kent de actie "bestellingen" niet/.test(r[0]) && /Picqer weigert: te veel verzoeken/.test(r[1]) && /Picqer weigert de API-sleutel/.test(r[2]) && /te traag/.test(r[3]) && /actie"\) === "versie"/.test(fn) && T3.blocked.length === 0, r.join(' || '));
    await T3.b.close();
  }
  /* ---------- Containers: inkooporder-route, OCR, Excel op koppen, bijwerken, verwijderen/samenvoegen, Mogelijk dubbel (Daan 17-11) ---------- */
  if(['D49', 'D50', 'D51', 'D52', 'D53', 'D54'].some(doe)){
    let uit = '';
    try{ uit = execSync('node containerinkoop.js', { cwd:__dirname, timeout:900000, env:Object.assign({}, process.env, { PD2_URL:B }) }).toString(); }catch(e){ uit = String((e.stdout || '') + (e.stderr || '')); }
    const regels = uit.split('\n').filter(l => /^(OK|FOUT) /.test(l)), groep = rx => regels.filter(l => rx.test(l)), goed = g => g.length > 0 && g.every(l => /^OK/.test(l));
    const rood = g => g.filter(l => /^FOUT/.test(l)).map(l => l.slice(5, 90)).join(' | ');
    const gr = { D49:/^(OK|FOUT) +(Inkoop|Pakbon bepaalt|Vast|Scherm|Pakbon klopt|Twee containers|Verschillend containernummer|Zonder|Inkooporder zonder)/, D50:/^(OK|FOUT) +OCR/, D51:/^(OK|FOUT) +(Excel:|Selected tekst)/, D52:/^(OK|FOUT) +(Bijwerken|"Toch nieuwe|Containernummer is de identiteit)/, D53:/^(OK|FOUT) +(Containerkaart|Verwijderen|Prullenbak|Terugzetten|Samenvoegen)/, D54:/^(OK|FOUT) +(Mogelijk dubbel|Containerkop|Container zonder|Excel bekijken)/ };
    const tekst = { D49:'§7 De pakbon bepaalt de regels, de inkooporder geeft code + controle (som over containers), nooit een inkoopregel die niet op de pakbon staat; verschil = gele regel; kopie vooraf', D50:'§7 Foto-OCR: kop/fax/specificatie/totaal 0 nooit een productregel, alles oranje nakijken', D51:'§7 Excel op kopteksten en tekst-PDF Selected met kolommen (totaal 336/401, REMARKS-verdeling), leverancier niet gevonden = leeg', D52:'§7 Inlezen bij bestaande container = Bijwerken of Toch nieuwe; containernummer is de identiteit', D53:'§7 Verwijderen = prullenbak 30 dagen met Terugzetten (kopie vooraf, waarschuwing), samenvoegen', D54:'§7 Mogelijk dubbel alleen als label (nooit zelf verwijderen); Excel-bijlage als tabel' };
    for(const d of ['D49', 'D50', 'D51', 'D52', 'D53', 'D54']) if(doe(d)){ const g = groep(gr[d]); check(d, tekst[d], goed(g), g.length ? rood(g) : 'geen uitvoer van containerinkoop.js: ' + uit.slice(-200)); }
  }
  /* ---------- Containers: zelfde product op meerdere regels (Besteel, Daan 18-11) ---------- */
  if(doe('D55')){
    let uit = '';
    try{ uit = execSync('node containerbesteel.js', { cwd:__dirname, timeout:600000, env:Object.assign({}, process.env, { PD2_URL:B }) }).toString(); }catch(e){ uit = String((e.stdout || '') + (e.stderr || '')); }
    const regels = uit.split('\n').filter(l => /^(OK|FOUT) /.test(l));
    check('D55', '§7 Zelfde product op meerdere regels met andere "komt als" blijft apart; pallet-kostenregel is geen product; verdeling rekent met het totaal van alle regels in eigen pallets; zonder palletregel bij lossen bepalen', regels.length >= 5 && regels.every(l => /^OK/.test(l)), regels.filter(l => /^FOUT/.test(l)).map(l => l.slice(5, 90)).join(' | ') || (regels.length ? '' : 'geen uitvoer van containerbesteel.js: ' + uit.slice(-200)));
  }
  /* ---------- Containers: alleen pallets naar VST (Daan 19-11) ---------- */
  if(doe('D56')){
    let uit = '';
    try{ uit = execSync('node containervst.js', { cwd:__dirname, timeout:600000, env:Object.assign({}, process.env, { PD2_URL:B }) }).toString(); }catch(e){ uit = String((e.stdout || '') + (e.stderr || '')); }
    const regels = uit.split('\n').filter(l => /^(OK|FOUT) /.test(l));
    check('D56', '§7 VST neemt ALLEEN volle pallets: los (rollen, dozen, stuks) gaat nooit naar VST (eerst pick tot max op pick, rest bulk; zonder max alles bulk + bij lossen bepalen), ook niet uit oude regels of productgeheugen; pallet-regel mag wel VST; handmatig VST bij los = gele melding "VST neemt alleen pallets", geen blokkade', regels.length >= 7 && regels.every(l => /^OK/.test(l)), regels.filter(l => /^FOUT/.test(l)).map(l => l.slice(5, 90)).join(' | ') || (regels.length ? '' : 'geen uitvoer van containervst.js: ' + uit.slice(-200)));
  }
  /* ---------- Verkoop, voorraad en locaties automatisch uit live Picqer (Daan 21-11) ---------- */
  if(doe('D57')){
    const r = (...x) => { try{ return fs.readFileSync(path.join(__dirname, '..', '..', ...x), 'utf8'); }catch(e){ return ''; } };
    const wf = r('.github', 'workflows', 'ververs.yml'), py = r('.github', 'ververs', 'ververs.py'), fnc = r('supabase', 'functions', 'picqer', 'index.ts'), ivol = r('wh', 'ivol.js'), views = r('wh', 'views.js');
    const sec = /secrets\.[A-Z_]+/g, geheimen = [...new Set(wf.match(sec) || [])];
    const uit = [
      ['workflow: elke nacht (cron) + handmatige knop', /cron:/.test(wf) && /workflow_dispatch/.test(wf) && /Europe\/Amsterdam/.test(wf)],
      ['workflow gebruikt alleen het bestaande secret SUPABASE_ACCESS_TOKEN', geheimen.length === 1 && geheimen[0] === 'secrets.SUPABASE_ACCESS_TOKEN'],
      ['script leest Picqer alleen via het tussenstation (geen eigen Picqer-aanroep, geen sleutel)', !/picqer\.com|PICQER_KEY/i.test(py) && /functions\/v1\/picqer/.test(py)],
      ['script maakt vóór de eerste overschrijving een kopie wh-kopie-<naam>-20261121 (verkoop-mnd, voorraad, locaties, tabel verkoop)', /wh-kopie-\{naam\}-\{(wanneer or )?KOPIE\}/.test(py) && ['wh-verkoop-mnd', 'wh-voorraad', 'wh-locaties', '"verkoop"'].every(n => py.includes('kopie(' + (n[0] === '"' ? n : '"' + n + '"'))) ],
      ['tussenstation laat alleen GET naar Picqer toe en nieuwe versie live', /method: "GET"/.test(fnc) && !/method: "(POST|PUT|PATCH|DELETE)"/.test(fnc.replace(/\/\/.*$/gm, '')) && /x-ivol-dienst/.test(fnc)],
      ['workflow logt in met het bestaande token (tussenstation vraagt Supabase zelf, GET; token nooit in de log, geen sleutels ophalen)', /x-ivol-beheer/.test(fnc) && /api\.supabase\.com\/v1\/projects\/" \+ PROJECT_REF \+ "\/functions\/picqer/.test(fnc) && /const PROJECT_REF = "jarbgetbwkjtxwtcfwmq"/.test(fnc) && /slug !== "picqer"/.test(fnc) && /BEHEER_ACTIES\.includes\(actie\)/.test(fnc) && /fout token/.test(py) && /x-ivol-beheer/.test(py) && !/api-keys|reveal/.test(py) && !/console\.log\([^)]*tok/.test(fnc) && !/log\([^)]*\btok\b/.test(py.replace(/rechten\(tok\)/g, ''))],
      ['app toont per dataset wanneer hij ververst is en meldt oranje na 36 uur', /> 36/.test(ivol) && /> 36/.test(views) && /nachtOud/.test(ivol)],
    ];
    check('D57', '§1 Alles live uit Picqer via het tussenstation, geen exports meer: verkoop per maand, voorraad per locatie en locaties verversen elke nacht 05:30 automatisch (alleen lezen uit Picqer, kopie vooraf, geen nieuwe sleutels); datum ververst zichtbaar, oranje na 36 uur', uit.every(x => x[1]), uit.filter(x => !x[1]).map(x => x[0]).join(' | '));
  }
  /* ---------- Selected-stoelen = Pallet (Daan 22-11) ---------- */
  if(doe('D58')){
    await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => window.PD2R && PD2R.S && PD2R.S.klaar, null, { timeout:280000 }).catch(() => {});
    const r = await ev(() => {
      const R = PD2R, D = WH.D, stoel = c => /selected/i.test(String((D.P[c] || {}).leverancier || '')) && /stoel/i.test(R.naamVan(c));
      const alle = Object.keys(D.P).filter(c => stoel(c) && R.actief(c));
      const inRegel = alle.filter(c => R.selectedStoel(c, R.locInfo(c), R.inkoop(c)));
      const fout = inRegel.filter(c => { const p = R.po(c); if(p && p.so && p.so.v) return false; if(WHPD.S.pd[c] && WHPD.S.pd[c].data && WHPD.S.pd[c].data.uitlopend) return false; const s = R.soortWaarde(c); return s.v !== 'pallet' || (s.st === 'voorstel' && !/Daan 22-11/.test(s.why || '')); }).map(c => c + ':' + R.soortWaarde(c).v);
      const onderdeel = alle.filter(c => /glijder|wiel|gasveer|kussen|dopje/i.test(R.naamVan(c)) && R.selectedStoel(c, R.locInfo(c), R.inkoop(c)));
      const oud = alle.filter(c => { const i = R.inkoop(c); return i && i.laatste < WH.isoDag(new Date(Date.now() - 200 * 864e5)) && R.selectedStoel(c, R.locInfo(c), R.inkoop(c)); });
      const sf = R.soortWaarde('SF251S');
      return { n:inRegel.length, fout, onderdeel, oud, sf:{ v:sf.v, st:sf.st, why:sf.why }, aanname:!!(R.AANNAMES && R.AANNAMES.selectedstoel) };
    });
    check('D58', '§6 Selected Furniture (Daan 22-11): stoel met voorraad en inkoop in de laatste 6 maanden = soort Pallet (per volle pallet naar pick), nooit Deel; onderdelen en stoel zonder recente inkoop niet; eigen antwoord van Daan gaat voor',
      r.n > 5 && !r.fout.length && !r.onderdeel.length && !r.oud.length && r.aanname && r.sf.v === 'pallet', JSON.stringify(r).slice(0, 380));
  }
  /* ---------- nooit Pick met voorraad op bulk of bij VST (Daan 22-11) ---------- */
  if(doe('D59')){
    if(!(await ev(() => !!(window.PD2R && PD2R.S && PD2R.S.klaar)))){ await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => window.PD2R && PD2R.S && PD2R.S.klaar, null, { timeout:280000 }).catch(() => {}); }
    const r = await ev(() => {
      const R = PD2R, D = WH.D, som = a => a.reduce((s, x) => s + (x.v || 0), 0);
      const codes = Object.keys(D.P).filter(c => R.actief(c) && !R.isSam(c) && !R.isKoppel(c));
      const met = codes.filter(c => { const f = R.locInfo(c); return som(f.bulk) > 0 || (f.vst || 0) > 0; });
      const fout = [], regels = {};
      met.forEach(c => { const s = R.soortWaarde(c); if(!['voorstel', 'twijfel'].includes(s.st)) return; regels[s.r || '?'] = (regels[s.r || '?'] || 0) + 1; if(s.v === 'pick') fout.push(c + ' (' + (s.r || '') + ')'); });
      const mv = { pallet:0, deel:0, fout:[] };
      met.slice(0, 2500).forEach(c => { const s = R.soortWaarde(c); if(s.st !== 'voorstel') return; let m = null; try{ m = WHPD.intern && WHPD.intern.mvSoort ? WHPD.intern.mvSoort(c) : null; }catch(e){} if(!m) return; if(s.r === 'soort:mv-pallet'){ mv.pallet++; if(s.v !== 'pallet') mv.fout.push(c); } if(s.r === 'soort:mv-deel'){ mv.deel++; if(s.v !== 'deel') mv.fout.push(c); } if(m.soort === 'pallet' && /fam(maat)?$/.test(s.r || '')) mv.fout.push(c + ' familie vóór eigen verplaatsingen'); });
      return { n:met.length, fout:fout.slice(0, 8), nf:fout.length, regels, mv, aanname:!!(R.AANNAMES && R.AANNAMES.nooitpick) };
    });
    check('D59', '§3 VASTE REGEL nooit Pick (Daan 22-11): voorraad op bulk of bij VST (of meer inkoop dan op pick past) = nooit soortvoorstel Pick, ook niet via kleurgenoten; verplaatsingen naar pick: Pallet alleen bij de hele bulkplek in ≥ 70% van de keren (D61), anders Deel',
      r.n > 50 && r.nf === 0 && !r.mv.fout.length && r.aanname, JSON.stringify(r).slice(0, 400));
  }
  /* ---------- Twee tellingen verkoop (Daan 22-11) ---------- */
  if(doe('D60')){
    const r = (...x) => { try{ return fs.readFileSync(path.join(__dirname, '..', '..', ...x), 'utf8'); }catch(e){ return ''; } };
    const py = r('.github', 'ververs', 'ververs.py'), fnc = r('supabase', 'functions', 'picqer', 'index.ts'), core = r('wh', 'core.js'), reken = r('wh', 'pd2-reken.js'), cp = r('containerplanning.html');
    const gp = (fnc.match(/async function gepickt[\s\S]*?\n}\n/) || [''])[0];
    const uit = [
      ['tussenstation: actie gepickt leest alleen voorraadmutaties (stockhistory) van het Hoofdmagazijn, picking min pickingrollback, alleen GET', /stockhistory\?idwarehouse=" \+ MAGAZIJN/.test(gp) && /"picking"/.test(gp) && /"pickingrollback"/.test(gp) && !/method: "(POST|PUT|PATCH|DELETE)"/.test(gp) && !/iduser|reason/.test(gp.replace(/\/\/.*$/gm, ''))],
      ['token: alleen de lees-acties van de ververs plus gepickt', /const BEHEER_ACTIES = \["status", "catalogus", "locaties", "locatielijst", "bestellingen", "gepickt"\]/.test(fnc)],
      ['script schrijft verkoop-gepickt en verkoop-besteld apart', /cat_zet\("wh-verkoop-gepickt"/.test(py) && /cat_zet\("wh-verkoop-besteld"/.test(py) && /cat_zet\("wh-verkoop-besteld-gem"/.test(py)],
      ['ABC en aanvulniveaus: wh-verkoop-mnd en tabel verkoop uit gepickt (met kopie vooraf)', /cat_zet\("wh-verkoop-mnd", \{"maanden": maanden, "v": vg/.test(py) && /for c in set\(prod\) \| set\(vg\)/.test(py) && /kopie\("verkoop", verkooptabel, "20261122"\)/.test(py) && /kopie\("wh-verkoop-mnd"/.test(py)],
      ['controle: stopt als een product gepickt is zonder verkoop (moet 0 zijn)', /gepickt maar 0 verkoop \(moet 0 zijn\)/.test(py) && /if nul:\s*\n\s*raise RuntimeError/.test(py)],
      ['inkoop en backorders: app leest verkoop-besteld (Weg/Backorder en Containers-terugval)', /'wh-verkoop-besteld-gem'/.test(core) && /v6 = vkBesteld\(c\)/.test(reken) && /wh-verkoop-besteld-gem/.test(cp) && /vkBron:'besteld'/.test(cp)],
    ];
    check('D60', '§1 VASTE REGEL twee tellingen verkoop (Daan 22-11): verkoop-gepickt (fysieke picks, onderdelen van sets wel, sets niet) voor ABC en aanvulniveaus; verkoop-besteld voor inkoop en backorders; 0 producten gepickt zonder verkoop',
      uit.every(x => x[1]), uit.filter(x => !x[1]).map(x => x[0]).join(' | '));
  }
  /* ---------- Verplaatsingsregel 70% (Daan 22-11) ---------- */
  if(doe('D61')){
    if(!(await ev(() => !!(window.PD2R && PD2R.S && PD2R.S.klaar)))){ await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => window.PD2R && PD2R.S && PD2R.S.klaar, null, { timeout:280000 }).catch(() => {}); }
    const r = await ev(() => {
      const I = WHPD.intern, uit = { pallet:0, deel:0, fout:[] };
      Object.keys(WH.D.P).forEach(c => {
        let m = null, g = null; try{ m = I.mvSoort(c); g = I.mvPatroon(c); }catch(e){ return; }
        if(!m || !g) return;
        const n = g.vol ? g.vol.n : 0, tot = g.naarPick || 0;
        if(m.soort === 'pallet'){ uit.pallet++; if(!(tot && n >= 0.7 * tot)) uit.fout.push(c + ' Pallet bij ' + n + ' van ' + tot); }
        else { uit.deel++; if(g.vol && tot && n >= 0.7 * tot) uit.fout.push(c + ' Deel bij ' + n + ' van ' + tot); }
      });
      return uit;
    });
    check('D61', '§3 Verplaatsingsregel (Daan 22-11): Pallet alleen als de hele bulkplek in minstens 70% van de keren naar pick ging, anders Deel',
      !!r && r.pallet + r.deel > 20 && !r.fout.length, JSON.stringify(r).slice(0, 300));
  }
  /* ---------- Deel en Mix geen tegenstrijdigheid (Daan 22-11) ---------- */
  if(doe('D62')){
    const r = (...x) => { try{ return fs.readFileSync(path.join(__dirname, '..', '..', ...x), 'utf8'); }catch(e){ return ''; } };
    const cpd = r('wh', 'controle-pd.js'), reken = r('wh', 'pd2-reken.js');
    const s7 = (reken.match(/return \{ r:'soort:7'[^\n]*/) || [''])[0];
    const uit = [
      ['Hercontrole: kleurgenoten met Deel tegenover Mix is geen punt', /const zelfdeSoort = \(a, b\) => a === b \|\| \(\['deel', 'mix'\]\.includes\(a\) && \['deel', 'mix'\]\.includes\(b\)\)/.test(cpd) && /filter\(x => x && !zelfdeSoort\(x, so\)\)/.test(cpd)],
      ['voorstel bulk op eigen én gedeelde plekken = Deel zonder twijfel tussen Deel en Mix', !!s7 && /t\('deel'/.test(s7) && !/tw:true/.test(s7)],
    ];
    check('D62', '§3 VASTE REGEL Deel en Mix (Daan 22-11): geen tegenstrijdigheid; nooit twijfel of Hercontrole-punt tussen Deel en Mix, Daans keuzes blijven',
      uit.every(x => x[1]), uit.filter(x => !x[1]).map(x => x[0]).join(' | '));
  }
  /* ---------- repo ---------- */
  const root = path.join(__dirname, '..', '..');
  if(doe('D6')){
    const files = execSync('git ls-files', { cwd:root }).toString().split('\n').filter(Boolean);
    const geheim = files.filter(f => !/\.(png|jpg|ico)$/.test(f) && !['test/pd2/daantoets.js', 'test/pd2/DAANTOETS.md'].includes(f)).filter(f => { try{ const s = fs.readFileSync(path.join(root, f), 'utf8'); return /service_role|sb_secret_[A-Za-z0-9]/.test(s); }catch(e){ return false; } });
    const exp = files.filter(f => /\.(xlsx|xls|csv)$/i.test(f));
    check('D6', '§1 Geen API-sleutels of bedrijfsdata-exports in de repo', !geheim.length && !exp.length, geheim.concat(exp).join(','));
  }
  if(doe('D41')){ const core = fs.readFileSync(path.join(root, 'wh', 'core.js'), 'utf8'); check('D41', '§9 Warehouse, Junior en Palletlabels blijven zoals ze zijn: productdata alleen in 3.0 en Test (schakelaar wh-pd-bron niet omgezet)', /const PD_APPS = \['test', 'ivol'\];/.test(core) && !T.writes.includes('wh-pd-bron'), ''); }
  /* ---------- D65–D74: basismodel 23-11 (alleen lezen; nabootsingen alleen in het geheugen en daarna teruggezet) ---------- */
  let r76a = null;
  if(['D65', 'D66', 'D67', 'D68', 'D69', 'D70', 'D71', 'D72', 'D73', 'D74', 'D79', 'D80', 'D82'].some(doe)){
    await P.goto(B + 'ivol.html#/todo/twijfels'); await P.waitForFunction(() => window.WHCP && WHCP.tel && WHCP.tel() && window.PD2R && PD2R.S.klaar && window.WHLIVE, null, { timeout:280000 }); await wacht(1500);
    const bron = f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
    const rk = bron('wh/pd2-reken.js'), dl = bron('wh/doorloop.js'), pd = bron('wh/pd2.js'), cp = bron('containerplanning.html'), pdo = bron('wh/productdata.js'), iv = bron('wh/ivol.js'), ivh = bron('ivol.html');
    if(doe('D65')){
      // live lijst met nagebootste backorders: order 1 kan helemaal weg (2 regels), order 2 niet (één regel niet op voorraad)
      const r = await ev(() => { const B = WHLIVE.backorderCijfers([{ o:1, p:11, a:5, v:5 }, { o:1, p:12, a:3, v:3 }, { o:2, p:11, a:4, v:4 }, { o:2, p:13, a:2, v:0 }]); return { vol:B.vol, prod:B.producten.map(x => x.id + ':' + x.nodig) }; });
      check('D65', '§3 Bulk bij een order (basis 23-11): het bestelde aantal (niet 1 stuk) van bulk naar geen specifieke locatie, alleen als de hele order weg kan',
        r.vol === 1 && r.prod.sort().join() === '11:5,12:3' && !/per order 1 stuk/.test(rk) && /het bestelde aantal/.test(rk) && /verpl:Math\.max\(1, b\.nodig - st\.pickVrij\)/.test(bron('wh/live.js')), JSON.stringify(r));
    }
    // een product dat de test zelf kiest (actief, geen SAM/koppel, soort bevestigd als Deel/Pallet), alleen in het geheugen omgezet en daarna terug
    const naboots = async (fn, so) => ev(([src, so]) => { const P = PD2R, t = new Date().toISOString(), c = Object.keys(WH.D.P).find(x => P.actief(x) && !P.isSam(x) && !P.isKoppel(x) && ['deel', 'pallet'].includes(P.status(x).so) && P.belangrijk().includes(x));
      const oud = P.S.o.p[c] ? JSON.parse(JSON.stringify(P.S.o.p[c])) : null; let uit;
      try{ P.S.o.p[c] = Object.assign({ f:{} }, oud || {}, so ? { so:{ v:so, st:'aangepast', t } } : {}); delete P.S.o.p[c].gew; P.ongeldig(c); WHCP.S.memo = null; uit = (0, eval)('(' + src + ')')(c, P); }
      finally { if(oud) P.S.o.p[c] = oud; else delete P.S.o.p[c]; P.ongeldig(c); WHCP.S.memo = null; }
      return Object.assign({ c }, uit); }, [fn.toString(), so]);
    if(doe('D66')){
      // ook het vastgelegde gewicht in productdata alleen in het geheugen weg, zodat de gewichtsvraag echt open kan staan
      const r = await naboots((c, P) => { const pd = (window.WHPD && WHPD.S.pd) || {}, oudPd = pd[c]; if(oudPd && oudPd.data){ const d = Object.assign({}, oudPd.data); delete d.kgst; pd[c] = Object.assign({}, oudPd, { data:d }); } P.ongeldig(c);
        try{ const st = P.status(c); return { open:st.open, nodig:P.nodigVan(c, 'backorder'), gewVraag:!P.ZONDERGEWICHT.has('backorder'), weg:P.ZONDERGEWICHT.has('weg') && P.ZONDERGEWICHT.has('twijfel'), lev:!!st.gew.lev, gst:st.gew.st }; }
        finally { if(oudPd) pd[c] = oudPd; P.ongeldig(c); } }, 'backorder');
      check('D66', '§3 Backorder (basis 23-11): geen opslagdata, wel alle productdata: wel de gewichtsvraag, geen hoeveelheid- of palletvragen',
        r.gewVraag && r.weg && !r.nodig.length && !r.open.some(k => !['soort', 'weg', 'gewicht'].includes(k)) && (r.open.includes('gewicht') || r.lev), JSON.stringify(r));
    }
    if(doe('D67')){
      const r = await naboots((c, P) => { P.twMark([c], 'gewicht', 'test'); const tw = P.twVan(c), ti = WHCP.twKeuzeItems().some(x => x.c === c), tel = WHCP.tel(); WHCP.S.memo = null;
        return { tw:!!(tw && tw.gewicht), inTab:ti, tabs:WHCP.TABS.map(x => x[0]), telTw:tel.twijfels, laterZonderTwijfel:!WHCP.laterItems().some(x => x.cat === 'twijfel') }; });
      check('D67', '§3 Twijfel (basis 23-11): markering bij elke keuze, onthouden in Te doen → Twijfels (soort Twijfel staat daar ook), komt niet terug tijdens het verzamelen',
        r.tw && r.inTab && r.tabs.includes('twijfels') && r.tabs.indexOf('twijfels') === r.tabs.indexOf('later') + 1 && r.telTw >= 1 && r.laterZonderTwijfel && /id="dl-twijfel"/.test(dl) && /data-x="vtwijfel"/.test(bron('wh/ivol-x.js')) && /data-a="twijfel"/.test(pd) && /st\(c\)\.so !== 'twijfel'/.test(dl), JSON.stringify(r));
    }
    if(doe('D68')){
      const r = await ev(() => { const P = PD2R; let deel = 0, ja = 0; Object.keys(WH.D.P).forEach(c => { try{ if(!P.actief(c) || P.isSam(c)) return; const so = P.status(c).so; if(!['deel', 'pallet', 'bulk', 'mix'].includes(so)) return; const ex = P.extraVan(c, so); if(ex.includes('opmix')){ deel++; if(P.waarde(c, 'opmix').v === 'ja') ja++; } }catch(e){} });
        return { veld:!!(P.VELD.opmix && P.VELD.stapel), mix:P.KOLOMMEN.mix, n:deel, ja }; });
      check('D68', '§3 Op mixpallet (basis 23-11): eigenschap ja/nee naast de soort (voorstel uit de plekken), geen vaste mixgroep; stapelbaar alleen bij grote aantallen',
        r.veld && r.mix.includes('opmix') && !r.mix.includes('mixgroep') && r.n > 0 && /function grootAantal/.test(rk) && /GROOT_PALLETS = 2/.test(rk), JSON.stringify(r));
    }
    if(doe('D69')){
      const r = await ev(() => { const P = PD2R, c = Object.keys(WH.D.P).find(x => /^kokos/i.test(P.naamVan(x)) && P.actief(x) && P.isRol(x) && P.eenheid(x).e === 'cm'); if(!c) return null;
        const w = { rl:P.info(c).vs.rl.v }, oud = WH.D.P[c].leverancier; WH.D.P[c] = Object.assign({}, WH.D.P[c], { leverancier:'Hamat test' }); P.ongeldig(c);
        try{ const I = P.info(c); w.hamat = { rl:I.vs.rl && I.vs.rl.v, max:I.vs.maxpick && I.vs.maxpick.v, lvl:I.vs.lvl && I.vs.lvl.v }; } finally { WH.D.P[c] = Object.assign({}, WH.D.P[c], { leverancier:oud }); P.ongeldig(c); }
        return Object.assign({ c }, w); });
      check('D69', '§6 Kokos rollengte per leverancier (basis 23-11): Wallace 6 m, Hamat 12 m; max op pick 1800 of 2400 cm; aanvullen bij 600 cm',
        r && r.rl === '6' && r.hamat.rl === '12' && (r.hamat.max === '2400' || r.hamat.max === undefined) && r.hamat.lvl === '600', JSON.stringify(r));
    }
    if(doe('D70')){
      const r = await ev(() => { const c = Object.keys(WH.D.P).find(x => PD2R.actief(x) && !/whiteboard|^fwb/i.test(PD2R.naamVan(x) + ' ' + x)), l = PD2R.matenVoor(c); return { geen40:!l.includes('40x120') && !l.includes('40x200'), wb:['120x210', '130x210', '130x250'].every(m => l.includes(m)) }; });
      const cpM = (cp.match(/const MATEN = \[([^\]]*)\]/) || [])[1] || '', pdM = (pdo.match(/const MATEN = \[([^\]]*)\]/) || [])[1] || '';
      check('D70', '§5 Maatpallets (basis 23-11): alle maten voor opslag én transport, behalve 40x120 en 40x200 (alleen transport); lege pallet 15 kg',
        r.geen40 && r.wb && !/40x120|40x200/.test(cpM + pdM) && /PALLET_KG = 15/.test(cp), JSON.stringify(r));
    }
    if(doe('D71')){
      const r = await ev(() => { const P = PD2R, cs = Object.keys(WH.D.P).filter(c => P.levKg(c)); const c = cs[0]; if(!c) return { n:0 };
        const l = P.levKg(c), oud = P.S.o.p[c] ? JSON.parse(JSON.stringify(P.S.o.p[c])) : null, t = new Date().toISOString(); let wijkt = null, laag = null;
        try{ P.S.o.p[c] = Object.assign({ f:{} }, oud || {}, { gew:{ st:'gewogen', kg:l.kg * 1.25, t } }); P.ongeldig(c); wijkt = P.levWijkt(c); P.S.o.p[c].gew.kg = l.kg * 1.05; P.ongeldig(c); laag = P.levWijkt(c); }
        finally { if(oud) P.S.o.p[c] = oud; else delete P.S.o.p[c]; P.ongeldig(c); }
        const pdr = (window.WHPD && WHPD.S.pd) || {}, vrij = cs.find(x => !(P.S.o.p[x] && P.S.o.p[x].gew) && !(pdr[x] && pdr[x].data && pdr[x].data.kgst)), g = vrij ? P.gewicht(vrij) : null;
        return { n:cs.length, c, kg:l.kg, ref:l.ref, wijkt:!!wijkt, onder10:!laag, vrij, st:g && g.st, bron:g && g.bron }; });
      check('D71', '§4 Gewicht van de leverancier (pakbon) = vertrouwd en gaat voor op Picqer; eigen weging > 10% anders = melding (Daans weging geldt)',
        r.n > 0 && r.wijkt && r.onder10 && (!r.vrij || (r.st === 'vertrouwd' && r.bron === 'leverancier')), JSON.stringify(r));
    }
    if(doe('D72')) check('D72', '§4 Picqer-gewicht = product met eigen verpakking, nooit onze verzenddoos of -pallet (uitleg bij elke gewichtsvraag)', /eigen verpakking \(stoel in doos\), nooit onze verzenddoos of -pallet/.test(pd) && /eigen verpakking \(stoel in doos\), nooit onze verzenddoos of -pallet/.test(dl), '');
    if(doe('D73')){
      const r = await ev(() => { const P = PD2R, test = (code, lev, naam) => { const oud = WH.D.P[code]; WH.D.P[code] = Object.assign({}, oud || {}, { leverancier:lev, naam }); try{ return P.foamrand(code); } finally { if(oud) WH.D.P[code] = oud; else delete WH.D.P[code]; } };
        return { groot:test('FWB-TEST-GROOT', 'Hebei test', 'Whiteboard zonder rand - 90x150 cm'), klein:test('FWB-TEST-KLEIN', 'Hebei test', 'Whiteboard zonder rand - 60x90 cm'), ander:test('FWB-TEST-ANDER', 'Ningbo Henri', 'Whiteboard zonder rand - 90x150 cm') }; });
      check('D73', '§6 Foamrand (basis 23-11): alleen FWB-whiteboards van Hebei vanaf 90x150', r.groot && !r.klein && !r.ander, JSON.stringify(r));
    }
    if(doe('D74')) check('D74', '§9 Goedkeuren (basis 23-11): officieel alleen Daan, Ryan en Karin (rol Ryan in 3.0; Containers: akkoord, bevestigen en afronden alleen voor die rollen)',
      /GOEDKEUR_ROL = \['daan', 'ryan', 'karin'\]/.test(cp) && /GOEDKEUR_ACT\.includes\(el\.dataset\.act\) && !magGoedkeuren\(\)/.test(cp) && /ryan:'Ryan'/.test(iv) && /data-rol="ryan"/.test(ivh), '');
    if(doe('D79')){
      // de test kiest zelf een product per cm of meter (met en zonder bekende rollengte); alles alleen in het geheugen en daarna terug, niets naar productdata
      const r = await ev(() => { const P = PD2R, was = P.S.echt; P.S.echt = false;
        const cs = Object.keys(WH.D.P).filter(x => { try{ return P.actief(x) && !P.isKoppel(x) && !P.isSam(x) && !!P.perLengte(x); }catch(e){ return false; } });
        const metL = cs.find(x => P.rolL(x) > 0), zonderL = cs.find(x => !P.rolL(x)), uit = { n:cs.length, metL, zonderL };
        const zet = (c, gew) => { const oud = P.S.o.p[c] ? JSON.parse(JSON.stringify(P.S.o.p[c])) : null; let ok, g, op;
          try{ ok = P.poZet(c, p => { p.gew = gew; }); op = JSON.parse(JSON.stringify((P.S.o.p[c] || {}).gew || null)); g = P.gewicht(c); }
          finally { if(oud) P.S.o.p[c] = oud; else delete P.S.o.p[c]; P.ongeldig(c); }
          return { ok:ok !== false, op, kg:g && g.kg, rol:g && g.rol }; };
        try{
          if(metL){ uit.L = P.rolL(metL); uit.f = P.perLengte(metL).f;
            uit.perEenheid = zet(metL, { st:'gewogen', kg:0.05, t:'x' });                                    // per eenheid binnen (Picqer, reachtruck) → bewaard als volle rol
            uit.volleRol = zet(metL, Object.assign({ t:'x' }, P.gewInvoer(metL, 'gewogen', 30)));            // getypt = de volle rol
            uit.invoer = P.gewInvoer(metL, 'gewogen', 30); }
          if(zonderL) uit.zonder = zet(zonderL, { st:'gewogen', kg:0.05, t:'x' });                          // zonder lengte: niet opgeslagen
        } finally { P.S.echt = was; }
        return uit; });
      const pe = r.perEenheid || {}, vr = r.volleRol || {}, src = rk + dl + pd + bron('wh/controle-pd.js') + bron('wh/ivol-x.js');
      check('D79', '§4 Gewicht per cm/meter nooit opslaan (basis 23-11): alleen de volle rol en zijn lengte; kg per cm/meter = volle rol ÷ lengte (berekend)',
        !!r.metL && pe.ok && pe.op && pe.op.kg === undefined && Math.abs(pe.op.rol - 0.05 * r.L * r.f) < 0.01 && Math.abs(pe.kg - 0.05) < 1e-6
        && vr.ok && vr.op && vr.op.rol === 30 && vr.op.kg === undefined && Math.abs(vr.kg - 30 / (r.L * r.f)) < 1e-9 && r.invoer.rol === 30 && r.invoer.kg === undefined
        && (!r.zonderL || !r.zonder.ok)
        && /w\.kgrol = /.test(rk) && /num\(r\.data\.kgrol\) \/ \(num\(r\.data\.rolm\)/.test(pdo) && /data\.kgrol = v/.test(bron('wh/ivol-x.js')) && (src.match(/gewInvoer\(/g) || []).length >= 8,
        JSON.stringify(Object.assign({}, r, { gewInvoer:(src.match(/gewInvoer\(/g) || []).length })));
    }
    if(doe('D80')){
      // leveringsgegevens per leverancier uit de pakbonnen (een product dat de test zelf kiest) en stuks per opslagpallet per leverancier (eigen testinvoer, alleen in het geheugen)
      r76a = await ev(() => { const P = PD2R, cs = Object.keys(WH.D.P).filter(c => { try{ return P.leveringen(c).length; }catch(e){ return false; } }), c = cs[0];
        const l = c ? P.leveringen(c) : [], code = cs[1] || c, k = String(code || '').toLowerCase(), oud = WH.D.GEH[k];
        let a = null, b = null, z = null;
        try{ WH.D.GEH[k] = [Object.assign({}, (oud || [])[0] || {}, { sub:code, qty:'60', perlev:{ 'Testlev A BV':{ spp:60 }, 'Testlev B':{ spp:50 } } })]; a = P.sppLev(code, 'Testlev A'); b = P.sppLev(code, 'TESTLEV B B.V.'); z = P.sppLev(code, 'Andere leverancier'); }
        finally { if(oud) WH.D.GEH[k] = oud; else delete WH.D.GEH[k]; }
        return { n:cs.length, c, l:l.map(x => ({ lev:x.lev, vorm:x.vorm, per:x.per, n:x.n })), tekst:l.length ? P.leverTekst(l[0]) : '', a, b, z }; });
    }
    if(doe('D82')){
      // 5 hoofdcategorieën; één per groep; Daan kiest per groep (alleen in het geheugen, daarna terug); groepen en families blijven zoals ze zijn
      const r = await ev(() => { const P = PD2R, H = P.HOOFDCAT.map(x => x[1]), per = {}, oudHc = JSON.parse(JSON.stringify(P.S.o.hc || {}));
        const cs = Object.keys(WH.D.P).filter(c => { try{ return P.actief(c) && !P.isKoppel(c); }catch(e){ return false; } });
        cs.forEach(c => { const g = P.groepVan(c).k; (per[g] = per[g] || new Set()).add(P.hoofdcat(c).v); });
        const meer = Object.entries(per).filter(([, s]) => s.size > 1).map(([g]) => g), met = cs.filter(c => P.hoofdcat(c).v).length;
        const c = cs.find(x => P.hoofdcat(x).bron === 'voorstel'), gk = c && P.groepVan(c).k, fam = c && P.famVan(c), voor = c && P.hoofdcat(c).v, ander = P.HOOFDCAT.map(x => x[0]).find(v => v !== voor);
        let gekozen = null, terug = null, leden = 0;
        try{ if(gk){ P.hcZet(gk, ander); gekozen = P.hoofdcat(c); leden = cs.filter(x => P.groepVan(x).k === gk && P.hoofdcat(x).v !== ander).length; P.hcZet(gk, ''); terug = P.hoofdcat(c); } }
        finally { P.S.o.hc = oudHc; P.S.metaVuil = false; }
        return { H, groepen:Object.keys(per).length, meer:meer.slice(0, 3), met, n:cs.length, c, ander, gekozen, terug:terug && terug.v === voor && terug.bron === 'voorstel', leden, zelfdeGroep:!!c && P.groepVan(c).k === gk && P.famVan(c) === fam }; });
      const cpd = bron('wh/controle-pd.js');
      check('D82', '§6 Families (basis 23-11): voorlopig alleen 5 hoofdcategorieën (Rubber, Kantoor, Huis en tuin, Auto, Sport/fitness), één per groep, per groep te kiezen; groepen en families blijven werkgroepen',
        r.H.join('|') === 'Rubber|Kantoor|Huis en tuin|Auto|Sport/fitness' && !r.meer.length && r.met > 0 && r.gekozen && r.gekozen.v === r.ander && r.gekozen.bron === 'gekozen' && r.leden === 0 && r.terug && r.zelfdeGroep
        && /data-f="hc"/.test(pd) && /data-hc=/.test(pd) && /data-cp-hc/.test(cpd) && /hcFilt\(items\)/.test(cpd),
        JSON.stringify(r));
    }
  }
  /* ---------- D80 (Containers-deel) en D81: opslagpallet per product + leverancier; Europese leveringen niets naar VST (basis 23-11) ---------- */
  if(['D80', 'D81'].some(doe)){
    await P.goto(B + 'containerplanning.html'); await P.waitForFunction(() => window.CP_TEST && CP_TEST.cont().length && CP_TEST.sppVan && CP_TEST.isEU, null, { timeout:200000 }); await wacht(2000);
    const cp = fs.readFileSync(path.join(__dirname, '..', '..', 'containerplanning.html'), 'utf8');
    if(doe('D80')){
      // eigen testinvoer: een product dat niet in het productgeheugen staat, met 60 algemeen en per leverancier 50 (alleen in het geheugen)
      const r = await ev(() => { const X = CP_TEST; X.zetGeheugen('TEST-PERLEV-1', { qty:'60', perlev:{ 'Rubberselect':{ spp:60 }, 'Wallace Langford & Associates':{ spp:50 } } });
        return { rs:X.sppVan('TEST-PERLEV-1', 'Rubberselect'), wl:X.sppVan('TEST-PERLEV-1', 'Wallace Langford & Associates'), ander:X.sppVan('TEST-PERLEV-1', 'Hamat'), alg:X.sppVan('TEST-PERLEV-1') }; });
      const a = r76a || {};
      check('D80', '§11 Leveringsgegevens en stuks per opslagpallet per product + leverancier (rh100x150: Rubberselect 60, Wallace 50); elke pallet houdt het aantal van zijn levering; herkomst bij de levering',
        r.rs === 60 && r.wl === 50 && r.ander === 60 && r.alg === 60 && a.n > 0 && a.l.length > 0 && a.l.every(x => x.lev && x.vorm) && !!a.tekst && a.a === 60 && a.b === 50 && a.z === null
        && /p\.spp = sppVan\(code, c\.leverancier\)/.test(cp) && /rec\.perlev = Object\.assign\(\{\}, rec\.perlev \|\| \{\}, \{ \[c\.leverancier\]/.test(cp) && /verdeling:data->verdeling,herkomst:data->herkomst/.test(fs.readFileSync(path.join(__dirname, '..', '..', 'wh', 'core.js'), 'utf8')),
        JSON.stringify({ cp:r, pd2:a }));
    }
    if(doe('D81')){
      // de test kiest zelf een container waarvan het advies pallets naar VST stuurt, zet hem alleen in het geheugen op Europees en rekent opnieuw
      const r = await ev(() => { const X = CP_TEST; let best = null;
        X.cont().forEach(c => { if(best) return; try{ const pl = X.pools(c); for(const code of pl.order){ const a = X.adviesKern(c, pl.map[code], X.leegEerder()); if(a.porties.some(x => x.dest === 'VST' && (x.n || 0) > 0)){ best = { c, code }; break; } } }catch(e){} });
        if(!best) return { geen:true };
        const c = best.c, oud = c.data.herkomst, auto = X.herkomst(c); let eu = null, terug = null;
        try{ c.data.herkomst = 'eu'; X.wist(); const pl = X.pools(c), a = X.adviesKern(c, pl.map[best.code], X.leegEerder()); eu = { vst:a.porties.filter(x => x.dest === 'VST').length, uitleg:/Europese levering/.test(a.uitleg), isEU:X.isEU(c), som:a.porties.reduce((s, x) => s + (x.soort === 'pallet' ? x.n * x.per : x.n), 0) };
          if(oud === undefined) delete c.data.herkomst; else c.data.herkomst = oud; X.wist(); const a2 = X.adviesKern(c, X.pools(c).map[best.code], X.leegEerder()); terug = a2.porties.some(x => x.dest === 'VST'); }
        finally { if(oud === undefined) delete c.data.herkomst; else c.data.herkomst = oud; X.wist(); }
        return { id:c.id, code:best.code, auto, eu, terug }; });
      check('D81', '§7 Europese leveringen (basis 23-11): alles naar het hoofdmagazijn, niets naar VST; herkomst per levering (Container / Europees), handmatig VST = gele melding',
        (r.geen || (r.eu && r.eu.vst === 0 && r.eu.uitleg && r.eu.isEU && r.terug)) && /data-herk="1"/.test(cp) && /EU_MELDING = 'Europees: niets naar VST'/.test(cp) && /isEU\(c\) && x\.dest === 'VST'/.test(cp),
        JSON.stringify(r));
    }
  }
  /* ---------- D63: onmogelijke maten en gewichten (Daan 23-11): melding, en zonder bevestiging niet opgeslagen ---------- */
  if(doe('D63')){
    // als laatste: deze controle bewaart (in het geheugen) een bevestigde waarde; dat mag de volgorde kopie → productdata van D2 niet raken
    await P.goto(B + 'ivol.html#/pd2'); await P.waitForFunction(() => window.PD2R && PD2R.S && PD2R.S.klaar && window.WHGRENS, null, { timeout:280000 }); await wacht(1500);
    const g = await ev(() => { const G = window.WHGRENS; if(!G) return null; return { h:G.onmogelijk('hoogte', 143100), hOk:G.onmogelijk('hoogte', 150), kg:G.onmogelijk('kgst', 5000), kgOk:G.onmogelijk('kgst', 19.5), maat:G.onmogelijk('maat', '800x1200'), maatOk:G.onmogelijk('maat', '80x120'), onb:G.onmogelijk('kgst', 'onb') }; });
    // een product dat de test zelf kiest: hoogte 143100 → vraag; weigeren = de oude waarde blijft; bevestigen (andere waarde) = opgeslagen
    const c = await ev(() => (PD2R.belangrijk() || []).find(x => { try{ return !PD2R.status(x).kop; }catch(e){ return false; } }));
    const vragen = [], weiger = d => { vragen.push(d.message()); d.dismiss(); };
    P.on('dialog', weiger);
    const hv = c => P.evaluate(c => JSON.stringify(((PD2R.S.o.p[c] || {}).f || {}).hoogte || null), c);
    const voor = await hv(c);
    await ev(c => PD2R.poZet(c, p => { p.f.hoogte = { v:'143100', st:'aangepast', voor:'', t:new Date().toISOString() }; }), c);
    const naWeiger = await hv(c);
    P.off('dialog', weiger); const ja = d => { vragen.push(d.message()); d.accept(); }; P.on('dialog', ja);
    await ev(c => PD2R.poZet(c, p => { p.f.hoogte = { v:'143200', st:'aangepast', voor:'', t:new Date().toISOString() }; }), c);
    const naJa = await hv(c);
    P.off('dialog', ja);
    const bron = ['wh/pd2-reken.js', 'wh/productdata.js', 'containerplanning.html', 'wh/doorloop.js'].map(f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'));
    const overal = /WHGRENS\.bevestig/.test(bron[0]) && /WHGRENS\.bevestig/.test(bron[1]) && /WHGRENS\.onmogelijk\('hoogte', u\.hoogte\)/.test(bron[2]) && /WHGRENS\.onmogelijk\(v\.t/.test(bron[3]);
    check('D63', '§5 Onmogelijke maten en gewichten (hoogte 143100 cm): melding, en zonder bevestiging niet opgeslagen (Productdata 2.0, Doorloop, Te controleren, Te doen, Productdata, Containers)',
      g && g.h && !g.hOk && g.kg && !g.kgOk && g.maat && !g.maatOk && !g.onb && c && voor === naWeiger && vragen.length === 2 && /143\.100 cm kan niet/.test(vragen[0]) && /143200/.test(naJa) && overal,
      JSON.stringify({ g, c, voor, naWeiger, naJa:naJa.slice(0, 60), vragen:vragen.map(x => x.split('\n')[0]), overal }));
  }
  /* ---------- D75: Weekendcheck (Daan 23-11): afgeleid per regel, klaar-scherm, voorsteltekst met datum en feiten live ---------- */
  if(doe('D75')){
    const w = fs.readFileSync(path.join(__dirname, '..', '..', 'wh', 'weekendcheck.js'), 'utf8');
    const afg = (w.match(/function afgeleidScherm\(\)\{[\s\S]*?\n\}/) || [''])[0], kaart = (w.match(/function regelKaart\(r\)\{[\s\S]*?\n\}/) || [''])[0];
    check('D75', '§2 VASTE REGEL Weekendcheck (Daan 23-11): afgeleid per regel (Klopt / Niet goed, antwoord-rij bron daan-regel, losse producten alleen bij afwijking), vraagscherm "nog N open", klaar-scherm "x overgeslagen — bekijken", voorsteltekst met datum en feiten live',
      /regelklopt/.test(kaart) && /regelniet/.test(kaart) && /bekijk/.test(kaart) && /afw\.length/.test(kaart) && !/data-wk="(vorige|verder)"/.test(afg + kaart) && /bron:'daan-regel'/.test(w) && /'nog ' \+ nf\(open\.length\) \+ ' open \('/.test(w)
      && /overgeslagen — bekijken/.test(w) && /'Stand ' \+ tijd24\(S\.snap\.gemaakt\) \+ ' \(snapshot\): '/.test(w) && /sets tellen zelf niet mee/.test(w) && /verkoop-besteld/.test(w), '');
  }
  /* ---------- D83 / D84: Weekendcheck Kiezen en één telling voor de dekking (na check klaar 24-11) ---------- */
  if(['D83', 'D84'].some(doe)){
    const w = fs.readFileSync(path.join(__dirname, '..', '..', 'wh', 'weekendcheck.js'), 'utf8');
    if(doe('D83')){
      const zet = (w.match(/async function kzZetVeld[\s\S]*?\n\}/) || [''])[0], weg = (w.match(/async function kzKiesWeg[\s\S]*?\n\}/) || [''])[0], blok = (w.match(/function kiezenBlok\(\)\{[\s\S]*?\n\}/) || [''])[0];
      check('D83', '§1 Nooit stil wijzigen wat Daan bevestigde (Weekendcheck → Kiezen): per product één kaart met nu in productdata en jouw antwoord; Kies weekendcheck = eerst een kopie (wh-kopie-productdata-<jjjjmmdd>), dan alleen als productdata nog is wat getoond werd (verwacht), bron invul; Kies huidige schrijft niets in productdata; Weg zonder keuze = Uitlopend / Archief; blok alleen zichtbaar als er iets te kiezen is',
        /kzKopie\(\[c\]\)/.test(zet) && zet.indexOf('kzKopie') < zet.indexOf("WH.upsert('productdata'") && /bron:'invul'/.test(zet) && /intussen veranderd/.test(zet) && /wh-kopie-productdata-/.test(w)
        && !/upsert/.test((w.match(/async function kzKiesHuidig[\s\S]*?\n\}/) || [''])[0]) && /kiesweek/.test(blok) && /kieshuidig/.test(blok) && /data-w="uitlopend"/.test(blok) && /data-w="archief"/.test(blok) && /Nu in productdata/.test(blok) && /Jouw weekendcheck-antwoord/.test(blok) && /if\(!n\) return ''/.test(blok)
        && /wh-kopie-pd2-oefen-/.test(weg) && weg.indexOf("kzZetVeld") < weg.indexOf("WH.catZet('wh-pd2-oefen'") && /nog \$\{nf\(n\)\} te kiezen/.test(blok), '');
    }
    if(doe('D84')){
      check('D84', '§2 Eén telling voor de dekking: overal in de Weekendcheck de telling van Productdata 2.0 (zoals het paneel "In productdata gezet"); de oude snapshot-percentages (Productdata gevuld A/B/C) worden niet meer getoond of geëxporteerd',
        /function overzichtRegels\(\)/.test(w) && /productdata gevuld/i.test((w.match(/function overzichtRegels\(\)\{[\s\S]*?\n\}/) || [''])[0]) && !/S\.snap\.klassen|sn\.klassen/.test(w) && !/sn\.overzicht\.map|S\.snap\.overzicht\.map/.test(w) && /dekkingNa\(\)/.test(w), '');
    }
  }
  /* ---------- D85: VASTE REGEL pakbonlezer (Daan 07-12) ---------- */
  if(doe('D85')){
    const h = fs.readFileSync(path.join(__dirname, '..', '..', 'containerplanning.html'), 'utf8'), lz = fs.readFileSync(path.join(__dirname, '..', '..', 'wh', 'cplezer.js'), 'utf8');
    const ink = (h.match(/async function inkoopToepassen[\s\S]*?\n\}/) || [''])[0], zb = (h.match(/function zoekBestaand[\s\S]*?\n\}/) || [''])[0];
    check('D85', '§7 VASTE REGEL pakbonlezer (Daan 07-12): één container per containernummer (Excel-tabbladen, Red Sun-tabellen, Todo-kolom), bestaand nummer = bijwerken / aanvullen / splitsen, aantallen altijd van het document (nooit open inkoopaantallen), ETA = documentdatum + 8 weken, kaal getal als code → EAN uit de omschrijving, PO als kopregel en gesplitst, leveranciers Twinco/Fanda/Chuanyu',
      /perContainer/.test(lz) && /const nummer = true|nummer:true/.test(zb) && /split:true/.test(zb) && /aanvullen/.test(zb) && /nooit regels uit de open inkoopaantallen/.test(ink) && !/inPo\.entries\(\)\]\.filter\(\(\[k\]\) => !vastCodes/.test(ink)
      && /ETA_STANDAARD = 56/.test(h) && /parseWallaceOcr/.test(h) && /CONTAINER\\s\*\\\/\\s\*SEAL/.test(h) && /groepPO/.test(lz) && /po_verdeling/.test(lz) && /honorchain\|twinco/.test(h) && /id:'chuanyu'/.test(h) && /haijie\|fanda/.test(h)
      && fs.existsSync(path.join(__dirname, 'containernummer.js')) && fs.existsSync(path.join(__dirname, 'pakbonset.js')), '');
  }
  /* ---------- D86: VASTE REGEL verdeling rekent met de stand van Picqer (Daan 07-12) ---------- */
  if(doe('D86')){
    const h = fs.readFileSync(path.join(__dirname, '..', '..', 'containerplanning.html'), 'utf8'), fx = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'functions', 'picqer', 'index.ts'), 'utf8');
    const fe = (h.match(/function feiten\(code\)\{[\s\S]*?\n\}/) || [''])[0], kaart = (h.match(/function verdeelKaart[\s\S]*?\n\}\n/) || [''])[0], tv = (h.match(/function tabVerdeling[\s\S]*?\n\}\n/) || [''])[0];
    check('D86', '§1 VASTE REGEL stand van Picqer (Daan 07-12): de verdeling toont en gebruikt per product wat Picqer zegt (voorraad hier, beschikbaar, gereserveerd, VST) LIVE via het tussenstation; kan dat niet: de laatste verversing met datum en tijd en een rode melding na 36 uur, nooit stil terugvallen; vrij = beschikbaar; hier na levering = beschikbaar + wat deze container hier neerzet; al opgeboekte stuks tellen niet dubbel; de import in tabel producten telt niet meer; de nachtelijke verversing bewaart de stand (wh-stand) en probeert opnieuw',
      /standVan\(code\)/.test(fe) && !/voorraad_hm|vrij_hm|voorraad_vst/.test(fe) && /standRegel\(pl\.order\)/.test(tv) && /36 \* 36e5/.test(h) && /var\(--bad\)/.test((h.match(/function standRegel[\s\S]*?\n\}/) || [''])[0])
      && /beschikbaar <b>/.test(kaart) && /const na = f\.vrij - vbU \+ hierU \+ boU/.test(kaart) && /function voorgeboekt\(/.test(h) && /f\.vrij - vb \+ eerder\.hier/.test(h) && /liveStandOpen\(\+m\[1\]\)/.test(h)
      && /vws:/.test(fx) && /\[2, 3\]|\[401, 403, 404\]/.test(fx) && /BEHEER_LAATST/.test(fx) && /wh-stand/.test(fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'ververs', 'ververs.py'), 'utf8')) && /30 12 \* \* \*/.test(fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'ververs.yml'), 'utf8'))
      && fs.existsSync(path.join(__dirname, 'containerstand.js')), '');
  }
  /* ---------- D87: VASTE REGEL pakbon met modelcodes en dozen (Powell, 16-12) ---------- */
  if(doe('D87')){
    const h = fs.readFileSync(path.join(__dirname, '..', '..', 'containerplanning.html'), 'utf8');
    check('D87', '§7 VASTE REGEL pakbonlezer Powell (16-12): van factuur + packing list telt alleen de packing list (nooit prijzen of bank), model over twee regels samengevoegd, containernummer uit "Container No."; "Purchase order PO…" is een inkoopbestelling (alleen codes en controle); één pakbonstuk = de dozen van Picqer ("Doos 1 van 3"): voorstel uit de inkooporder of Picqer, nooit zeker en nooit raden bij twee mogelijkheden; dozen 2…n tellen niet dubbel in het pakbontotaal; afwijking pakbon ↔ inkoop = gele regel; een doosregel wordt nooit als 1-op-1 koppeling onthouden of stil opnieuw gekoppeld',
      /id:'powell'/.test(h) && /function leesPowell/.test(h) && /PACKING LIST/.test((h.match(/function leesPowell[\s\S]*?\n\}/) || [''])[0]) && /\(Inkoopbestelling\|Purchase order\)\\s\+PO/.test(h)
      && /const telR = R => R\.filter\(r => !r\.doos_extra\)/.test(h) && (h.match(/telR\(R\)/g) || []).length >= 6 && /match:'voorstel', bevestigd:false, factor:1, factor_bron:'vast', doos:true/.test(h) && /if\(gelijk\.length > 1\) return null/.test(h)
      && /if\(r\.doos\) return;/.test(h) && /r\.doos \|\| ALIAS\.some/.test(h) && /function doosControle/.test(h) && fs.existsSync(path.join(__dirname, 'powell.js')), '');
  }
  /* ---------- D88: monster buiten het colli-totaal (Dongguan Chuanyu, 23-12) ---------- */
  if(doe('D88')){
    const h = fs.readFileSync(path.join(__dirname, '..', '..', 'containerplanning.html'), 'utf8');
    check('D88', '§7 pakbontotaal colli (23-12): een monster dat los bij de lading zit (regel met geenColli, bijv. Woodstone 1 m²) telt wel als stuks maar niet als pallet/doos op het colli-totaal van de pakbon; de pakbon zegt dan "28 pallets" en de app telt ook 28', 
      /const colliR = r => r\.geenColli \? 0/.test(h) && (h.match(/colliR\(r\)/g) || []).length >= 3 && !/telR\(R\)\.reduce\(\(a, r\) => a \+ \(num\(r\.aantal\) \|\| 0\), 0\)/.test(h) && /sample, gaat naar Jim/.test(h), '');
  }
  /* ---------- schrijven: alles onderschept, productcode heilig ---------- */
  if(doe('D1')) check('D1', '§1 Picqer alleen lezen: 0 geblokkeerde schrijfpogingen, geen aanroep van het tussenstation', T.blocked.length === 0, JSON.stringify(T.blocked.slice(0, 3)));
  console.log('\nINFO ' + info.join('\nINFO '));
  console.log('ERRORS', T.errors.filter(e => !/Failed to load resource|locaties\.js/.test(e)).slice(0, 5).join('\n'));
  console.log(ok.length + ' OK, ' + fout.length + ' FOUT');
  if(fout.length) console.log('ROOD:\n' + fout.join('\n'));
  await T.b.close();
  if(fout.length) process.exit(1);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
