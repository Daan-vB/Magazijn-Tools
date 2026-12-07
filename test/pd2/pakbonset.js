// Pakbonlezer op de 16 echte pakbonnen (Daan 07-12). De bestanden bevatten prijzen en bankgegevens en staan NOOIT in de repo:
// map via PAKBONSET (standaard ~/Daan_Projects/Pakbonnen-testset/Pakbonnen-testset); is de map er niet, dan slaat deze test over.
// Libs (pdf.js, xlsx, tesseract + eng-taaldata) komen lokaal uit NODE_PATH (de CDN is in de testomgeving soms geblokkeerd).
// Leest alleen: er wordt niets bewaard, elke schrijfpoging is onderschept; geen Picqer.
const fs = require('fs'), path = require('path'), os = require('os');
const MAP = process.env.PAKBONSET || path.join(os.homedir(), 'Daan_Projects/Pakbonnen-testset/Pakbonnen-testset');
if(!fs.existsSync(MAP)){ console.log('Map met testpakbonnen niet gevonden (' + MAP + '): test overgeslagen.'); process.exit(0); }
const { start, naarContainers } = require('./opzet.js');
const ok = [], fout = [];
const check = (n, v, x) => { (v ? ok : fout).push(n); console.log((v ? 'OK   ' : 'FOUT ') + n + (x ? ' — ' + String(x).slice(0, 400) : '')); };
const lib = m => { try{ return fs.readFileSync(require.resolve(m)); }catch(e){ return null; } };
const LIBS = { pdf:lib('pdfjs-dist/build/pdf.min.js'), werker:lib('pdfjs-dist/build/pdf.worker.min.js'), xlsx:lib('xlsx/dist/xlsx.full.min.js'),
  tess:lib('tesseract.js/dist/tesseract.min.js'), tworker:lib('tesseract.js/dist/worker.min.js'), eng:lib('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz') };
const coreDir = (() => { try{ return path.dirname(require.resolve('tesseract.js-core/package.json')); }catch(e){ return null; } })();
if(!LIBS.pdf || !LIBS.werker || !LIBS.xlsx){ console.log('LIBS ontbreken (pdfjs-dist 3.11.174, xlsx 0.18.5): test overgeslagen. Zet NODE_PATH.'); process.exit(0); }
const js = b => ({ status:200, contentType:'application/javascript', body:b });
const BESTANDEN = fs.readdirSync(MAP).filter(f => /\.(pdf|xlsx?|csv)$/i.test(f)).sort();
// verwachte uitkomst (OPDRACHT.md 07-12) staat bij de bestanden: <map>/verwacht.js (bedrijfsdata, dus niet in de repo); zonder dat bestand wordt alleen gelezen
const V = fs.existsSync(path.join(MAP, 'verwacht.js')) ? require(path.join(MAP, 'verwacht.js')) : { vergelijk:(uit, check) => Object.entries(uit).forEach(([f, r]) => check('lees ' + f, !r.fout, r.fout || JSON.stringify((r.docs || []).map(d => [d.container, d.regels.length])))) };
(async () => {
  const T = await start({ vp:{ width:1440, height:900 } }), P = T.p;
  await P.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/.*\/pdf\.min\.js/, r => r.fulfill(js(LIBS.pdf)));
  await P.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/.*\/pdf\.worker\.min\.js/, r => r.fulfill(js(LIBS.werker)));
  await P.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx\//, r => r.fulfill(js(LIBS.xlsx)));
  if(LIBS.tess){
    await T.ctx.route(/jsdelivr\.net\/npm\/tesseract\.js@[\d.]+\/dist\/tesseract\.min\.js/, r => r.fulfill(js(LIBS.tess)));
    await T.ctx.route(/jsdelivr\.net\/npm\/tesseract\.js@[\d.]+\/dist\/worker\.min\.js/, r => r.fulfill(js(LIBS.tworker)));
    await T.ctx.route(/jsdelivr\.net\/npm\/tesseract\.js-core@[\d.]+\/(.+)/, r => { const f = path.join(coreDir, r.request().url().split('/').pop()); fs.existsSync(f) ? r.fulfill({ status:200, contentType:/wasm$/.test(f) ? 'application/wasm' : 'application/javascript', body:fs.readFileSync(f), headers:{ 'access-control-allow-origin':'*' } }) : r.fulfill({ status:404, body:'' }); });
    await T.ctx.route(/jsdelivr\.net\/npm\/@tesseract\.js-data\/eng@/, r => r.fulfill({ status:200, contentType:'application/gzip', body:LIBS.eng, headers:{ 'access-control-allow-origin':'*' } }));
  }
  await naarContainers(P, '#/');
  await P.waitForFunction(() => window.pdfjsLib && window.XLSX, null, { timeout:30000 });
  await P.evaluate(() => { CP_TEST.testStil(); });
  const uit = {};
  for(const f of BESTANDEN){
    if(process.env.ALLEEN && !new RegExp(process.env.ALLEEN).test(f)) continue;
    if(process.env.ZONDER_OCR && /NL-30[56]/.test(f)){ uit[f] = { fout:'OCR overgeslagen' }; continue; }
    console.log('… ' + f);
    const b64 = fs.readFileSync(path.join(MAP, f)).toString('base64');
    uit[f] = await P.evaluate(async ([naam, b64]) => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const type = /\.pdf$/i.test(naam) ? 'application/pdf' : '';
      try{
        const t0 = Date.now(), { res, methode, text } = await CP_TEST.leesBestand(new File([bin], naam, { type }), () => {});
        return { methode, text:String(text || "").slice(0, 12000), lev:res.lev || null, ref:res.ref || null, po:res.po || null, verzonden:res.verzonden || null, ms:Date.now() - t0,
          docs:(res.docs || []).map(d => ({ container:d.container || null, totaal_stuks:d.totaal_stuks ?? null, totaal_eenheden:d.totaal_eenheden ?? null, regels:d.regels.map(r => ({ code:r.pakbon_code || r.productcode || '', omsch:r.omschrijving || '', aantal:r.aantal, per:r.per, totaal:r.totaal, soort:r.soort, po:r.po || null, nakijken:!!(r.nakijken || r.geenCode), pallets:r.pallets ?? null })) })) };
      }catch(e){ return { fout:e.message }; }
    }, [f, b64]);
    // ETA zonder datum: documentdatum + 8 weken (leverancier zonder eigen doorlooptijd), gemarkeerd als verwacht
    if(uit[f].verzonden) uit[f].eta = await P.evaluate(v => {
      const X = CP_TEST, c = X.ensureData({ id:90990, leverancier:'Zzz Testleverancier zonder historie', status:'concept', data:{ verzonden:v.datum } });
      X.zetEtaAuto(c); return { losdatum:c.losdatum, verwacht:!!c.data.verwacht, verwachtDatum:X.plusDagen(v.datum, 56) };
    }, uit[f].verzonden);
  }
  if(process.env.DUMP){ fs.writeFileSync(process.env.DUMP, JSON.stringify(uit, null, 1)); console.log('dump →', process.env.DUMP); }
  V.vergelijk(uit, check, BESTANDEN);
  check('0 geblokkeerde schrijfpogingen, 0 schrijfacties naar Picqer', T.blocked.length === 0, T.blocked.join(' | '));
  await T.b.close();
  console.log('\n' + (fout.length ? 'FOUT: ' + fout.length + ' — ' + fout.join(' | ') : 'ALLES OK (' + ok.length + ')'));
  process.exit(fout.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
