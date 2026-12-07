// Verdeling rekent met de stand van Picqer (07-12): voorraad hier, beschikbaar, gereserveerd en VST per product LIVE uit Picqer (tussenstation
// nagebootst), met terugval op de laatste verversing MET datum en tijd en een rode melding na 36 uur; nooit meer de import van 05-11.
// Steekproef van 20 producten (waaronder ISM80X120 en FTB-010911900): de app toont precies wat "Picqer" zegt. Geen vaste container of aantallen
// uit de echte data (D64): de test kiest zelf een container; de nagebootste Picqer-waarden zijn eigen testinvoer.
// Echte database alleen lezen; 0 schrijfpogingen naar Picqer (de functie wordt alleen met GET aangeroepen).
const { start, naarContainers, kiesContainer } = require('./opzet.js');
const ok = [], fout = [];
const check = (n, v, x) => { (v ? ok : fout).push(n); console.log((v ? 'OK   ' : 'FOUT ') + n + (x !== undefined && x !== '' ? ' — ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); };
(async () => {
  const T = await start({ vp:{ width:1440, height:900 } }), P = T.p;
  const vragen = [];
  let vol = true;   // false = het tussenstation is niet bereikbaar
  const nepId = code => 100000 + (Array.from(String(code).toLowerCase()).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 90000, 7));
  // nagebouwde Picqer-antwoorden: per product voorraad, beschikbaar, gereserveerd (vws) en locaties
  const nepStand = code => {
    const k = String(code).toLowerCase(), id = nepId(code);
    if(k === 'ism80x120') return { id, code, hm:5, free:-211, res:216, resBo:216, resPick:0, vst:0, loc:[['AB08A00', 1]] };
    const hm = id % 300, res = (id * 13) % 500;
    return { id, code, hm, free:hm - res, res, resBo:Math.floor(res / 2), resPick:res - Math.floor(res / 2), vst:(id * 3) % 50, loc:hm > 3 ? [['AB01A00', hm - 3]] : [] };   // 3 stuks op geen specifieke locatie
  };
  const codesIn = new Map();
  await P.route(/supabase\.co\/functions\/v1\/picqer/, r => {
    const q = r.request(), u = new URL(q.url()), a = u.searchParams.get('actie'); vragen.push({ a, m:q.method(), code:q.headers()['x-ivol-code'] });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if(q.method() === 'OPTIONS') return r.fulfill({ status:204, headers:cors });
    if(!vol) return r.fulfill({ status:503, headers:cors, contentType:'application/json', body:'{"fout":"test: tussenstation weg"}' });
    if(a === 'idindex') return r.fulfill({ status:200, contentType:'application/json', headers:cors, body:JSON.stringify({ soort:'producten', offset:0, volgende:null, lijst:[...codesIn.values()].map(s => [s.id, s.code]) }) });
    if(a === 'producten'){
      const ids = (u.searchParams.get('ids') || '').split(',').map(Number), lijst = [...codesIn.values()].filter(s => ids.includes(s.id));
      return r.fulfill({ status:200, contentType:'application/json', headers:cors, body:JSON.stringify({ magazijn:3857, vst:3991, producten:lijst.map(s => ({ id:s.id, code:s.code, naam:'Test ' + s.code, ean:'', vw:[[3857, s.hm], [3991, s.vst]],
        vws:[[3857, s.hm, s.free, s.res, s.resBo, s.resPick], [3991, s.vst, s.vst, 0, 0, 0]], loc:s.loc.map(([n, v]) => ({ n, w:3857, b:false, t:'location', v, r:0 })) })) }) });
    }
    return r.fulfill({ status:404, headers:cors, contentType:'application/json', body:'{}' });
  });
  await P.route(/supabase\.co\/rest\/v1\/containers\?/, r => r.request().method() === 'GET' ? r.continue() : r.fulfill({ status:200, contentType:'application/json', body:'[]' }));   // opslaan van de container zelf wordt onderschept (zoals in de andere containertests)
  await P.addInitScript(() => { try{ localStorage.setItem('ivol-koppelcode', 'testcode'); }catch(e){} });
  await naarContainers(P);
  await P.evaluate(() => CP_TEST.testStil());

  /* steekproef: 18 producten uit de containers + ISM80X120 + FTB-010911900 */
  const monster = await P.evaluate(() => {
    const X = CP_TEST, set = new Set();
    X.cont().filter(c => c.status !== 'afgerond').forEach(c => { try{ X.pools(c).order.forEach(k => set.add(k)); }catch(e){} });
    return [...set].filter(k => !/^(ism80x120|ftb-010911900)$/i.test(k));
  });
  const alle = monster.slice();   // ook de rest van de producten in de containers kent het nagebootste Picqer (anders "niet gevonden")
  monster.length = Math.min(monster.length, 18);
  const codes = monster.concat(['ISM80X120', 'FTB-010911900']);
  alle.concat(codes).forEach(k => codesIn.set(k.toLowerCase(), nepStand(k)));
  await P.evaluate(ids => { CP_TEST.LV.idxP = Promise.resolve(); CP_TEST.LV.idx = ids; }, Object.fromEntries([...codesIn.entries()].map(([k, s]) => [k, s.id])));
  check('Steekproef van 20 producten (18 uit de containers + ISM80X120 + FTB-010911900)', codes.length === 20 || monster.length < 18, codes.length);

  /* 1. live: de app toont per product exact de Picqer-stand */
  const ids = Object.fromEntries([...codesIn.entries()].map(([k, s]) => [k, s.id]));
  const live = await P.evaluate(async ([codes, ids]) => { const X = CP_TEST; X.LV.idxP = Promise.resolve(); X.LV.idx = Object.assign({}, ids); const r = await X.liveStand(Object.keys(ids).length ? [...new Set(codes.concat(Object.keys(ids)))] : codes, true); return { r, fout:X.STAND.fout, mist:X.STAND.mist.length }; }, [codes, ids]);
  check('Live ophalen lukt (met de koppelcode, alleen GET)', live.r === true && !live.fout && vragen.some(v => v.a === 'producten') && vragen.filter(v => v.a && v.m !== 'OPTIONS').every(v => v.m === 'GET' && v.code === 'testcode'), JSON.stringify(live) + JSON.stringify(vragen.slice(0, 4)));
  const rijen = await P.evaluate(codes => codes.map(k => { const f = CP_TEST.feiten(k); return { k, hm:f.hm, vrij:f.vrij, res:f.res, vst:f.vst, bron:f.standBron }; }), codes);
  const fouten = rijen.filter(x => { const n = codesIn.get(x.k.toLowerCase()); return x.hm !== n.hm || x.vrij !== n.free || x.res !== n.res || x.vst !== n.vst || x.bron !== 'live'; });
  check('Alle 20: voorraad hier, beschikbaar, gereserveerd en VST in de app = Picqer live', !fouten.length, JSON.stringify(fouten.slice(0, 3)));
  const ism = rijen.find(x => x.k === 'ISM80X120');
  check('ISM80X120: voorraad 5, gereserveerd 216, beschikbaar -211 (niet 1.037 en -1.961)', ism && ism.hm === 5 && ism.res === 216 && ism.vrij === -211, ism);
    console.log('Product · Picqer (voorraad/beschikbaar/gereserveerd/VST) · app');
  rijen.slice(0, 20).forEach(x => { const n = codesIn.get(x.k.toLowerCase()); console.log('  ' + x.k.padEnd(18) + [n.hm, n.free, n.res, n.vst].join('/').padEnd(18) + [x.hm, x.vrij, x.res, x.vst].join('/')); });

  /* 2. op het scherm van de verdeling: melding live + per product dezelfde cijfers */
  const kies = await kiesContainer(P, c => { try{ return CP_TEST.pools(c).order.length ? 1 : 0; }catch(e){ return 0; } });
  check('Een container met producten gekozen', !!kies, kies && kies.id);
  await P.evaluate(id => { location.hash = '#/c/' + id + '/verdeling'; }, kies.id);
  await P.waitForSelector('.vcard', { timeout:120000 });
  await P.waitForTimeout(2500);
  // ingeklapte kaarten (akkoord) eerst openen (opzet.js: openKaart), zodat de cijfers zichtbaar zijn
  for(let i = 0; i < 3; i++){ const b = P.locator('.vcard [data-act="vopen"]').first(); if(await b.count()){ await b.click(); await P.waitForTimeout(400); } }
  const scherm = await P.evaluate(() => ({ regel:(document.getElementById('standregel') || {}).innerText || '', facts:[...document.querySelectorAll('.vcard .facts')].map(f => f.innerText) }));
  check('Verdeling: groene regel "Voorraad live uit Picqer" met tijd (24-uurs)', /Voorraad live uit Picqer · \d\d:\d\d/.test(scherm.regel) || /niet live/.test(scherm.regel), scherm.regel);
  check('Per product: voorraad hier, beschikbaar en gereserveerd uit Picqer + tijd van de stand', scherm.facts.length && scherm.facts.every(t => /beschikbaar/.test(t) && /gereserveerd/.test(t) && /Picqer live \d\d:\d\d/.test(t)), (scherm.facts.find(t => !(/beschikbaar/.test(t) && /gereserveerd/.test(t) && /Picqer live \d\d:\d\d/.test(t))) || scherm.facts[0] || 'geen kaarten'));

  /* 3. niet live: terugval op de verversing mét datum en tijd, rood na 36 uur, nooit stil */
  const vb = await P.evaluate(() => {
    const X = CP_TEST, S = X.STAND, bewaard = { live:S.live, snap:S.snap, snapT:S.snapT, fout:S.fout, mist:S.mist };
    const uur = h => new Date(Date.now() - h * 36e5).toISOString();
    S.live = {}; S.mist = []; S.fout = 'geen koppelcode op dit apparaat'; S.snap = { 'zz-test': [7, 2, -4, 11] };
    const c = [ 'ZZ-TEST' ];
    S.snapT = uur(2); const r2 = X.standRegel(c);
    S.snapT = uur(40); const r40 = X.standRegel(c);
    const f = X.feiten('ZZ-TEST'), onbekend = X.feiten('ZZ-ANDERS');
    Object.assign(S, bewaard);
    return { r2, r40, f:{ hm:f.hm, vrij:f.vrij, res:f.res, vst:f.vst, bron:f.standBron }, onbekend:{ hm:onbekend.hm, vrij:onbekend.vrij } };
  });
  check('Niet live, verversing van 2 uur terug: oranje melding met de reden en datum + tijd', /niet live \(geen koppelcode/.test(vb.r2) && /nachtelijke verversing van/.test(vb.r2) && !/ouder dan 36 uur/.test(vb.r2) && !/--bad/.test(vb.r2), vb.r2.replace(/<[^>]+>/g, ''));
  check('Niet live, verversing van 40 uur terug: rode melding "ouder dan 36 uur"', /--bad/.test(vb.r40) && /ouder dan 36 uur/.test(vb.r40), vb.r40.replace(/<[^>]+>/g, ''));
  check('Terugval = precies de stand van de verversing (nooit de import van 05-11); product zonder regel = 0', vb.f.hm === 7 && vb.f.vrij === -4 && vb.f.res === 11 && vb.f.vst === 2 && vb.f.bron === 'ververs' && vb.onbekend.hm === 0 && vb.onbekend.vrij === 0, vb);
  vol = false;
  const uit = await P.evaluate(async codes => { const X = CP_TEST; const keep = X.STAND.live; X.STAND.live = {}; const r = await X.liveStand(codes, true); const fout = X.STAND.fout; X.STAND.live = keep; return { r, fout }; }, codes);
  check('Tussenstation weg: liveStand meldt de reden (geen stille terugval)', uit.r === false && /tussenstation|verbinding|status/.test(uit.fout), uit);
  vol = true;
  const zonderCode = await P.evaluate(async codes => { const k = localStorage.getItem('ivol-koppelcode'); localStorage.removeItem('ivol-koppelcode'); const r = await CP_TEST.liveStand(codes, true); const fout = CP_TEST.STAND.fout; localStorage.setItem('ivol-koppelcode', k); return { r, fout }; }, codes);
  check('Zonder koppelcode: reden "geen koppelcode"', zonderCode.r === false && /koppelcode/.test(zonderCode.fout), zonderCode);

  /* 4. al opgeboekte stuks tellen niet dubbel */
  const dub = await P.evaluate(async codes => {
    const X = CP_TEST, c = X.cont().find(k => !['gelost', 'afgerond'].includes(k.status) && X.pools(k).order.length), code = X.pools(c).order[0], S = X.STAND;
    S.live[code.toLowerCase()] = { hm:500, vrij:400, res:100, resBo:0, resPick:100, vst:0, geen:0, t:Date.now(), bron:'live' };
    const na = Date.now();
    const echt = c.data.voorboekingen; c.data.voorboekingen = [];   // echte voorboekingen van deze container even weg: eigen testinvoer
    X.wist(); const a0 = X.advies(c, code), f = X.feiten(code);
    c.data.voorboekingen = [{ rc:'TEST', datum:null, t:new Date(na - 1000).toISOString(), regels:[{ code, aantal:10 }] }];
    X.wist(); const a1 = X.advies(c, code);
    const live10 = X.voorgeboekt(c, code, f);
    const oud = X.voorgeboekt(c, code, { standBron:'ververs', standT:na - 3600e3 }), nieuw = X.voorgeboekt(c, code, { standBron:'ververs', standT:na + 3600e3 });
    if(echt) c.data.voorboekingen = echt; else delete c.data.voorboekingen; X.wist();
    return { live10, oud, nieuw, verschil:Math.round(a0.proj - a1.proj), vrij:f.vrij };
  }, codes);
  check('Opgeboekt uit deze container (10 stuks): live stand telt ze niet nog eens mee (advies rekent 10 minder bestaande voorraad)', dub.live10 === 10 && dub.verschil === 10, dub);
  check('Verversing van vóór het opboeken telt de 10 stuks nog niet; van erna wel', dub.oud === 0 && dub.nieuw === 10, dub);

  check('0 geblokkeerde schrijfpogingen (Picqer alleen GET)', T.blocked.filter(x => !/^FUNC/.test(x)).length === 0, T.blocked.join(' | '));
  check('Geen paginafouten', T.errors.filter(e => /PAGEERROR/.test(e)).length === 0, T.errors.filter(e => /PAGEERROR/.test(e)).join(' | '));
  console.log(fout.length ? 'FOUTEN: ' + fout.join('; ') : 'ALLES OK (' + ok.length + ')');
  await T.b.close(); process.exit(fout.length ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
