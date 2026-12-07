// Pakbonlezer 07-12 met zelfgemaakte voorbeelden (geen echte pakbonnen): containernummer = identiteit (bijwerken, aanvullen, splitsen),
// Excel met meerdere tabbladen/containers, Wallace-scan op reeks palletnummers, Red Sun met twee tabellen, Ningbo-codes en PO als kopregel,
// geen regels uit open inkoopaantallen, ETA = documentdatum + 8 weken. Alles in het geheugen; elke schrijfpoging wordt onderschept.
const { start } = require('./opzet.js');
const ok = [], fout = [];
const check = (n, v, x) => { (v ? ok : fout).push(n); console.log((v ? 'OK   ' : 'FOUT ') + n + (x !== undefined && x !== '' ? ' — ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 300) : '')); };
(async () => {
  const T = await start({ vp:{ width:1440, height:900 } }), P = T.p;
  await P.goto((process.env.PD2_URL || 'http://localhost:8811/') + 'containerplanning.html#/');
  await P.waitForSelector('.ccard', { timeout:200000 });
  await P.evaluate(() => CP_TEST.testStil());

  /* 1. bestaande kaarten vinden: nummer = identiteit */
  const Z = await P.evaluate(() => {
    const X = CP_TEST, mk = (id, o) => { const c = X.ensureData(Object.assign({ id, leverancier:'Zzz Testleverancier', status:'concept', data:{} }, o)); X.cont().push(c); return c; };
    const a = mk(90801, { containernummer:'TSTU1111111', pakbon_ref:'TST-1' });
    const b = mk(90802, { containernummer:'TSTU2222222 + TSTU3333333', pakbon_ref:'TST-2' });
    const z = mk(90803, { containernummer:null, pakbon_ref:'TST-3' });
    const res = ref => ({ lev:'Zzz Testleverancier', ref, po:[], docs:[] });
    const g1 = X.zoekBestaand(res('TST-9'), { container:'TSTU1111111' }, '', 'x.pdf');
    const g2 = X.zoekBestaand(res('TST-9'), { container:'TSTU3333333' }, '', 'x.pdf');
    const g3 = X.zoekBestaand(res('TST-3'), { container:'TSTU4444444' }, '', 'x.pdf');
    const g4 = X.zoekBestaand(res('TST-1'), { container:'TSTU5555555' }, '', 'x.pdf');   // ander nummer, zelfde ref: nooit dezelfde container
    return { g1:g1 && [g1.c.id, g1.nummer], g2:g2 && [g2.c.id, g2.split], g3:g3 && [g3.c.id, g3.aanvullen], g4:g4 && g4.c.id };
  });
  check('Zelfde containernummer = bijwerken (nooit een tweede kaart)', Z.g1 && Z.g1[0] === 90801 && Z.g1[1] === true, Z.g1);
  check('Kaart met twee nummers ("A + B"): bij opnieuw inlezen van één nummer wordt hij gevonden om te splitsen', Z.g2 && Z.g2[0] === 90802 && Z.g2[1] === true, Z.g2);
  check('Ontbreekt het nummer op de kaart maar staat het op het document: aanvullen (zelfde ref)', Z.g3 && Z.g3[0] === 90803 && Z.g3[1] === true, Z.g3);
  check('Ander containernummer = altijd een andere container, ook bij dezelfde ref', !Z.g4, Z.g4);

  /* 2. Excel: twee paklijst-tabbladen met elk een eigen container + PO gesplitst + PO als kopregel + kaal getal als code */
  const E = await P.evaluate(() => {
    const kop = ['Item NO', 'Name', 'Color', 'QTY', 'PCS/CTN', 'Total', 'REMARKS'];
    const tab = (nr, rijen) => [['Packinglist'], ['Container NO:', nr], [], kop, [null, null, null, 'PCS', null, 'CTNS'], ...rijen, ['Total', null, null, rijen.reduce((a, r) => a + r[3], 0), null, rijen.reduce((a, r) => a + r[3], 0)]];
    const t1 = tab('TSTU6666666', [['AA100-BLA', 'Stoel', 'Black', 40, '1PC/CTN', 40, 'PO#2026-009001'], ['AA200-BLA', 'Stoel', 'Black', 10, '1PC/CTN', 10, 'PO#2026-009001']]);
    const t2 = tab('TSTU7777777', [['BB100-BLA', 'Stoel', 'Black', 76, '1PC/CTN', 76, '50pcs from PO#9002,   26pcs from PO#9003']]);
    const ext = CPLEZER.leesExcelKoppen([{ naam:'CI', rijen:[['Commercial invoice'], ['Container NO:', 'TSTU6666666'], ['Container NO:', 'TSTU7777777'], ['Item NO', 'Name', 'QTY', 'Total'], ['AA100-BLA', 'Stoel', 40, 40], ['AA200-BLA', 'Stoel', 10, 10], ['BB100-BLA', 'Stoel', 76, 76], ['Total', null, 126, 126]] },
      { naam:'PL-1', rijen:t1 }, { naam:'PL-2', rijen:t2 }]);
    const res = CP_TEST.excelResultaat(ext);
    const bb = res.docs.find(d => d.container === 'TSTU7777777');
    return { docs:res.docs.map(d => [d.container, d.regels.length]), verd:bb && bb.regels[0].po_verdeling };
  });
  check('Excel met tabbladen PL-1/PL-2: per containernummer een eigen container met alleen zijn regels (CI-tabblad telt niet dubbel)', JSON.stringify(E.docs) === JSON.stringify([['TSTU6666666', 2], ['TSTU7777777', 1]]), E.docs);
  check('PO per regel, ook gesplitst: 50 uit 9002 + 26 uit 9003', E.verd && E.verd.length === 2 && E.verd[0].aantal === 50 && E.verd[1].aantal === 26 && /009002$/.test(E.verd[0].po), E.verd);

  const N = await P.evaluate(() => {
    const kop = ['MARK', 'DESCRIPTION', '', 'PKG', 'QTY', '', 'PRICE', 'AMOUNT'];
    const rijen = [['INVOICE'], ['CONTAINER 1*40HQ', null, 'TSTU8888888 / J1'], kop, ['1. BANISTERS (PO2026-009101, July 30, 2026)'], [null, '70198-Black', 'fixture black', 18, 1080, 'PCS', 4, 100], [null, 28300599, 5601570700999, 20, 496, 'PCS', 4, 100], [null, 'ST105-BLUE-17', '1.0m x5m', 5, 5, 'ROLL', 1, 1], ['2. WHITEBOARD (PO2026-009102, Sep 16, 2026)'], [null, '120200WM', 'whiteboard', 129, 129, 'PCS', 1, 1], ['TOTAL', null, null, 172]];
    const res = CP_TEST.excelResultaat(CPLEZER.leesExcelKoppen([{ naam:'INV', rijen }]));
    return res.regels.map(r => [r.pakbon_code, r.po].join('|'));
  });
  check('PO als kopregel boven een groep wordt de PO van de regels eronder', N[0] === '70198-Black|PO2026-009101' && N[3] === '120200WM|PO2026-009102', N);
  check('Kaal getal in de codekolom (28300599) geeft de EAN uit de omschrijving als code; ST105-BLUE-17 blijft volledig', N[1].startsWith('5601570700999|') && N[2].startsWith('ST105-BLUE-17|'), N);

  /* 3. Wallace-scan: rijen herkend aan de aansluitende reeks palletnummers; kapotte regel blijft met aantal, code onleesbaar */
  const W = await P.evaluate(() => {
    const t = ['Packing List', 'Exporter   Invoice No.   Exporter\'s Ref', 'ALAPPUZHA, KERALA, INDIA 1254, 1333, 1719, 2257', 'PRODUCTS',
      '1 [TST100NAT-KOKOSMAT NATUREL      150 | 50    3     1-3     975.000] 345.000] 1035.000| 2.58',
      '2 [TST100NAT-KOKOSMAT NATUREL      55 | 55    1     4-4     357.500 377.500] 377.500] 0.95',
      'A SUCHE RA PRER ALE = | 20 | 120 2 | 5-6 | 104.000 572.000 144.000 2.57',
      'TSM200-12MM RUBBER SMALL', '4 Se MAT (HEAVY DUTY) 100x150 cm  80  |  80  |  1  |  7-7 | 1160.000[ 180.009  180.000  1.53',
      'B/L # X/Y/Z DT: 11-Nov-2026', 'CONTAINER # TSTU9999999 / 40 HC', 'SHIPPED ON BOARD: 11-Nov-2026'].join('\n');
    const res = CP_TEST.leesPakbonTekst(t);
    return { docs:res.docs.map(d => [d.container, d.regels.map(r => [r.pakbon_code, r.totaal, r.aantal].join(':')).join(' ')]), ref:res.ref, ver:res.verzonden && res.verzonden.datum };
  });
  check('Wallace-scan: 4 rijen op reeks palletnummers, kopruis ("ALAPPUZHA, 1254, 1333") telt niet, container onderaan gelezen', W.docs.length === 1 && W.docs[0][0] === 'TSTU9999999' && W.docs[0][1] === 'TST100NAT:150:3 TST100NAT:55:1 ?:240:2 TSM200:80:1', W);
  check('Wallace-scan: verscheepdatum "shipped on board" gelezen (voor de ETA)', W.ver === '2026-11-11', W.ver);

  /* 4. Red Sun met twee tabellen op één paklijst */
  const R = await P.evaluate(() => {
    const rij = (c, n) => c + '   Whiteboard test   ' + n + '   ' + n + '   1.00   2.00   0.01   ' + n + '.0   ' + (2 * n) + '.0   0.5';
    const t = ['ZHEJIANG RED SUN EDUCATION FACILITIES CO.,LTD', 'PACKING LIST', 'Buyer:   IVOL.NL   Inv. No.:   TST-164',
      '1ST CONTAINER   CONTAINER /SEAL ：   TSTU1010101 / J1   Date:   2026/11/20', 'Marks & No.   ITEM   Type and Specifications', rij('AB1', 10), rij('AB2', 20), 'TOTAL   30   30   30.0   60.0   1.0',
      '2nd CONTAINER   CONTAINER /SEAL ：   TSTU2020202 / J2', 'Marks & No.   ITEM   Type and Specifications', rij('CD1', 5), 'TOTAL   5   10.0   0.5'].join('\n');
    const res = CP_TEST.leesPakbonTekst(t);
    return res.docs.map(d => [d.container, d.regels.length, d.totaal_stuks, d.totaal_eenheden].join(':'));
  });
  check('Red Sun: twee tabellen = twee containers, elk met zijn eigen regels en totaal', JSON.stringify(R) === JSON.stringify(['TSTU1010101:2:30:30', 'TSTU2020202:1::5']), R);

  /* 5. geen leesbare pakbon: leeg met melding; ETA zonder datum = documentdatum + 8 weken */
  const S = await P.evaluate(() => {
    const X = CP_TEST, c = X.ensureData({ id:90810, leverancier:'Zzz Testleverancier zonder historie', status:'concept', data:{ verzonden:'2026-11-02' } });
    X.zetEtaAuto(c);
    return { eta:c.losdatum, verwacht:!!c.data.verwacht, goed:X.plusDagen('2026-11-02', 56) };
  });
  check('ETA zonder datum = documentdatum + 8 weken, gemarkeerd als nog verwacht (schatting)', S.eta === S.goed && S.verwacht, S);

  check('0 geblokkeerde schrijfpogingen', T.blocked.filter(x => !/^FUNC/.test(x)).length === 0, T.blocked.join(' | '));
  check('Geen paginafouten', T.errors.filter(e => /PAGEERROR/.test(e)).length === 0, T.errors.filter(e => /PAGEERROR/.test(e)).join(' | '));
  console.log(fout.length ? 'FOUTEN: ' + fout.join('; ') : 'ALLES OK (' + ok.length + ')');
  await T.b.close(); process.exit(fout.length ? 1 : 0);
})();
