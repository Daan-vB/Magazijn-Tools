// Pakbonlezer Suzhou Powell (16-12): factuur + packing list in één PDF, model over twee regels, dozen per stuk (Picqer: "Doos 1 van 3"),
// inkoopbestelling in het Engels ("Purchase order PO…"). Alles hier is EIGEN testinvoer (verzonnen codes en aantallen); echte pakbonnen
// (met prijzen en bank) staan nooit in de repo (zie pakbonset.js). Echte database alleen lezen; elke schrijfpoging is onderschept.
const { start, naarContainers } = require('./opzet.js');
const ok = [], fout = [];
const check = (n, v, x) => { (v ? ok : fout).push(n); console.log((v ? 'OK   ' : 'FOUT ') + n + (x !== undefined && x !== '' ? ' — ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); };
const SHIP = [
  'Suzhou Powell Machinery Technology Co.,Ltd', 'COMMERCIAL INVOICE',
  'TO: Testklant BV   INVOICE NO.   PX99001', 'Container No.:   ABCU1234567', 'Unit Price   Total Amount',
  'PX99001   Garbage Bin Box   TSTKL0001 -3KD   9403200000   85   $1.00   $85.00', 'Sub total   240   $240.00', 'Beneficiary: Testbank',
  'PACKING LIST', 'TO: Testklant BV   INVOICE NO.   PX99001', 'B/LNo.:   111222333', 'Container No.:   ABCU1234567', 'ETD:   Oct 19th, 2026',
  'Marks&Nos   Product name   Model   HS Code   Description   Quantity   N.W   G.W   Volume   Cartons',
  '3x240L', 'Material:', 'Galvanized steel', 'TSTKL0001-   Product size: 196*80*116cm',
  'PX99001   Garbage Bin Box   9403200000   85   500.00   600.00   27.60   255', '3KD   (length*width*height)', 'The handle has lock function', '',
  '3x240L', 'Wood grain color material:UV printing', 'TSTKL0001 -', 'PX99001   Garbage Bin Box   9403200000   Product size: 196*80*116cm   25   150.00   170.00   8.20   75', '3WOOD   (length*width*height)', 'The handle has lock function', '',
  'Small sloped roof', 'Material:', 'TSTKL0008-   Product size: 198*80*126cm', 'PX99001   Garbage Bin Box   9403200000   40   250.00   300.00   16.60   120', '3KD   (length*width*height)', 'Magnetic door', '',
  'Air Conditioner Protective Cover', 'Air Condition', 'PX99001   TSTAC03   9403200000   External dimensions: W100 x D(50–56) x H88.5   20   314.00   367.00   2.70   20', 'Cover',
  'TOTAL:   170   1214.00   1437.00   55.10   470'
].join('\n');
const PO = [
  'Purchase order PO2099-000001', 'Suzhou Powell Machinery Technology.,Ltd   Purchase order   PO2099-000001', 'Shirley   Warehouse   Hoofdmagazijn', 'Suli Road 60   Date   14-05-2026', '',
  'Supplier   Product code   Name   Amount   Price   Total',
  'TSTKL0007-3Alloy-   Doos 1 van 3 Kliko ombouw - 3 containers - Antraciet - Met   80   € 1,00   € 80,00', '1of3   lock functie',
  'TSTKL0007-3Alloy-   Doos 2 van 3 Kliko ombouw - 3 containers - Antraciet - Met   80   € 0,00   € 0,00', '2of3   lock functie',
  'TSTKL0007-3Alloy-   Doos 3 van 3 Kliko ombouw - 3 containers - Antraciet - Met   80   € 0,00   € 0,00', '3of3   lock functie',
  'TSTKL0008-3Alloy-   Doos 1 van 3 - Kliko ombouw - 3 containers - Antraciet - Met   40   € 1,00   € 40,00', '1of3   schuine deksel',
  'TSTKL0008-3Alloy-   Doos 2 van 3 - Kliko ombouw - 3 containers - Antraciet - Met   40   € 0,00   € 0,00', '2of3   schuine deksel',
  'TSTKL0008-3Alloy-   Doos 3 van 3 - Kliko ombouw - 3 containers - Antraciet - Met   40   € 0,00   € 0,00', '3of3   schuine deksel',
  'TSTKL0009-3Alloy-   Doos 1 van 3 Kliko ombouw - 3 containers - Houtlook - Met   25   € 1,00   € 25,00', '1of3   lock functie',
  'TSTKL0009-3Alloy-   Doos 2 van 3 Kliko ombouw - 3 containers - Houtlook - Met   25   € 0,00   € 0,00', '2of3   lock functie',
  'TSTKL0009-3Alloy-   Doos 3 van 3 Kliko ombouw - 3 containers - Houtlook - Met   25   € 0,00   € 0,00', '3of3   lock functie',
  'Total   530   € 31.130,00', 'Page 1'
].join('\n');
(async () => {
  const T = await start({ vp:{ width:1440, height:900 } }), P = T.p;
  await naarContainers(P, '#/');
  await P.evaluate(() => CP_TEST.testStil());
  const r = await P.evaluate(([SHIP, PO]) => {
    const X = CP_TEST, uit = {};
    const zet = (code, naam) => X.testProduct(code, naam, 'Suzhou Powell Machinery Technology.,Ltd');
    ['TSTKL0007', 'TSTKL0008'].forEach((n, i) => [1, 2, 3].forEach(d => zet(n + '-3Alloy-' + d + 'of3', 'Doos ' + d + ' van 3 Kliko ombouw - 3 containers - Antraciet - Met ' + (i ? 'schuine deksel' : 'lock functie'))));
    [1, 2, 3].forEach(d => zet('TSTKL0009-3Alloy-' + d + 'of3', 'Doos ' + d + ' van 3 Kliko ombouw - 3 containers - Houtlook - Met lock functie'));
    zet('TSTAC03', 'Airco ombouw - 100 x 50 x 88,5 cm - Antraciet');
    const s = X.leesPakbonTekst(SHIP), p = X.leesPakbonTekst(PO);
    uit.s = { lev:s.lev, prof:s.profiel, ref:s.ref, bl:s.bl, cont:s.docs.map(d => d.container), tot:s.docs[0].totaal_stuks, ev:s.docs[0].totaal_eenheden, verz:s.verzonden,
      regels:s.regels.map(x => ({ code:x.pakbon_code, totaal:x.totaal, dozen:x.dozen, oms:x.omschrijving })) };
    uit.p = { isPO:p.isPO, ref:p.ref, lev:p.lev, datum:p.poDatum, tot:p.totaal_stuks, regels:p.regels.map(x => ({ code:x.pakbon_code, pc:x.productcode, aantal:x.totaal, naam:x.omschrijving })) };
    // container zonder inkooporder: dozen komen uit Picqer
    const c = X.ensureData({ id:-91001, leverancier:s.lev, status:'concept', data:{} });
    X.vulRegels(c, s.docs[0], s, 'test.pdf', 'pdf', SHIP);
    const rij = r => ({ pb:r.pakbon_code, pc:r.productcode, m:r.match, bev:!!r.bevestigd, doos:!!r.doos, extra:!!r.doos_extra, t:r.totaal, vs:!!r.verschil });
    uit.zonderPO = { regels:c.data.regels.map(rij), kontrole:X.pakbonControle(c) };
    X.herkoppelRegels(c);
    uit.naHerkoppel = c.data.regels.map(rij);
    // inkooporder erbij
    c.data.regels.forEach(r => { r.bevestigd = false; });
    const m = X.poMatch(p, null, c);
    uit.match = m ? { sc:m.sc, zelf:m.c === c } : null;
    c.data.po = { nr:p.ref, datum:p.poDatum, regels:p.regels.map(x => ({ code:x.productcode || x.pakbon_code, aantal:x.totaal, naam:x.omschrijving })) };
    const n = X.doosPasToe(c);
    uit.metPO = { n, regels:c.data.regels.map(rij), kontrole:X.pakbonControle(c), vsTekst:c.data.regels.filter(r => r.verschil).map(r => [r.productcode, r.verschil.soort, r.verschil.pakbon, r.verschil.inkoop]) };
    return uit;
  }, [SHIP, PO]);
  const s = r.s, p = r.p;
  check('Powell herkend als leverancier', /powell/i.test(s.lev || ''), s.lev);
  check('Containernummer uit "Container No."', JSON.stringify(s.cont) === '["ABCU1234567"]', s.cont);
  check('Factuurnummer en B/L', s.ref === 'PX99001' && s.bl === '111222333', [s.ref, s.bl]);
  check('4 regels uit de packing list (geen factuur-, bank- of totaalregels)', s.regels.length === 4, s.regels.map(x => x.code));
  check('Model over twee regels samengevoegd (TSTKL0001-3KD, TSTKL0001-3WOOD)', s.regels.some(x => x.code === 'TSTKL0001-3KD') && s.regels.some(x => x.code === 'TSTKL0001-3WOOD'), s.regels.map(x => x.code));
  check('Aantallen stuks uit de packing list, totaal 170', s.regels.map(x => x.totaal).join() === '85,25,40,20' && s.tot === 170, [s.regels.map(x => x.totaal), s.tot]);
  check('Model in de regel zelf (TSTAC03) gelezen', s.regels.some(x => x.code === 'TSTAC03' && x.totaal === 20));
  check('Verzenddatum = ETD', s.verz && s.verz.datum === '2026-10-19', s.verz);
  check('Inkoopbestelling in het Engels herkend (nummer, leverancier, datum, totaal)', p.isPO && p.ref === 'PO2099-000001' && /powell/i.test(p.lev || '') && p.datum === '2026-05-14' && p.tot === 530, p);
  check('PO: code over twee regels samengevoegd, 9 dozenregels, geen prijzen', p.regels.length === 9 && p.regels[0].code === 'TSTKL0007-3Alloy-1of3' && p.regels.every(x => x.pc), p.regels.map(x => x.code));
  const z = r.zonderPO.regels, per = pb => z.filter(x => x.pb === pb);
  check('Zonder inkooporder: 3KD wordt 3 dozen van TSTKL0007 (zelfde aantal containers en uitvoering), oranje', per('TSTKL0001-3KD').length === 3 && per('TSTKL0001-3KD').every((x, i) => x.pc === 'TSTKL0007-3Alloy-' + (i + 1) + 'of3' && x.doos && !x.bev && x.m === 'voorstel'), per('TSTKL0001-3KD'));
  check('Modelnummer gelijk (TSTKL0008) → eigen dozen, oranje; Houtlook (WOOD) → TSTKL0009', per('TSTKL0008-3KD').every(x => /^TSTKL0008-3Alloy-\dof3$/.test(x.pc)) && per('TSTKL0001-3WOOD').every(x => /^TSTKL0009-3Alloy-\dof3$/.test(x.pc)) && per('TSTKL0001-3WOOD').length === 3, [per('TSTKL0008-3KD'), per('TSTKL0001-3WOOD')]);
  check('Product dat letterlijk gelijk is (TSTAC03) blijft zeker (groen)', per('TSTAC03').length === 1 && per('TSTAC03')[0].bev && per('TSTAC03')[0].m === 'exact', per('TSTAC03'));
  check('Pakbontotaal klopt: dozen 2 en 3 tellen niet dubbel (170 stuks)', r.zonderPO.kontrole.ok && r.zonderPO.kontrole.stuks === 170, r.zonderPO.kontrole);
  check('Opnieuw koppelen laat de doos-regels staan (nooit stil veranderd)', JSON.stringify(r.naHerkoppel.map(x => x.pc)) === JSON.stringify(z.map(x => x.pc)));
  check('Inkooporder hoort bij deze container (score ≥ 60%)', r.match && r.match.zelf && r.match.sc >= 0.6, r.match);
  check('Met inkooporder: afwijkingen als gele regels (85 ↔ 80, 25 ↔ 25 klopt, TSTAC03 niet in inkoop)', r.metPO.vsTekst.some(x => /TSTKL0007/.test(x[0]) && x[2] === 85 && x[3] === 80) && r.metPO.vsTekst.some(x => x[0] === 'TSTAC03' && x[1] === 'alleen-pakbon') && !r.metPO.vsTekst.some(x => /TSTKL0009/.test(x[0])), r.metPO.vsTekst);
  check('Met inkooporder: nog steeds 3 dozen per model en pakbontotaal 170', r.metPO.regels.filter(x => x.pb === 'TSTKL0001-3KD').length === 3 && r.metPO.kontrole.stuks === 170, r.metPO.kontrole);
  check('0 geblokkeerde schrijfpogingen, 0 schrijfacties naar Picqer', T.blocked.length === 0, T.blocked.join(' | '));
  await T.b.close();
  console.log('\n' + (fout.length ? 'FOUT: ' + fout.length + ' — ' + fout.join(' | ') : 'ALLES OK (' + ok.length + ')'));
  process.exit(fout.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
