// =====================================================================
//  IVOL Warehouse — Picqer-tussenstation (ALLEEN LEZEN)
//  Supabase Edge Function "picqer". Plak dit bestand in Supabase:
//  Edge Functions → Deploy a new function → Via Editor (naam: picqer).
//
//  Inloggen: de app met de koppelcode (header x-ivol-code). De nachtelijke ververs-workflow in GitHub met het bestaande
//  SUPABASE_ACCESS_TOKEN (header x-ivol-beheer): de functie vraagt Supabase zelf (GET api.supabase.com) of dat token de functie picqer van dit
//  project mag zien (alleen leden van het Supabase-project; GitHub zet er de functie ook mee live); het token wordt nergens bewaard of gelogd, alleen een hash 10 min
//  in het geheugen. Er komt geen nieuwe sleutel bij. Ook kan het met de servicesleutel van het project (header x-ivol-dienst).
//
//  Geheimen (Edge Functions → Secrets), nooit in de app of de repo:
//    PICQER_DOMAIN     bv. ivol.picqer.com
//    PICQER_KEY        Picqer API-sleutel
//    IVOL_CODE         zelfgekozen koppelcode; de app vraagt hem één keer per apparaat
//    PICQER_WAREHOUSE  (optioneel) idwarehouse Hoofdmagazijn, standaard 3857
//
//  Deze functie doet uitsluitend GET-verzoeken naar Picqer en geeft
//  geen klantgegevens door (geen namen, adressen of klantnummers).
//  Acties (?actie=…):
//    status      verbinding testen: magazijnen
//    vandaag     open/gepauzeerde/gesnoozede picklijsten + backorders van het Hoofdmagazijn
//    producten   ?ids=1,2,3 → productcode, naam, barcode, voorraad per magazijn (vw) en per locatie
//    picklijst   ?id=…      → opmerkingen bij één picklijst en de order (opmerking klant)
//    catalogus   ?van=0     → 1.000 producten per keer: id, code, voorraad Hoofdmagazijn en VST (alleen met voorraad)
//    locaties    ?ids=1,2   → voorraad per locatie voor max. 60 producten (voor het aanvuladvies)
//    mutaties    ?sinds=…   → welke producten sinds dat moment een voorraadmutatie hadden (Hoofdmagazijn)
//    verplaatsingen ?sinds=… → alle verplaatsingen tussen locaties sinds dat moment, met locatie-, product- en gebruikersnamen
//                              (zelfde inhoud als het bestand van "Verplaatsingen ophalen" op de Mac)
//    historielicht ?sinds=…&tot=…&paginas=N&idproduct=… → alleen verplaatsingen (location-stock-history, max. 10 pagina's van 100), zonder opzoekingen;
//                              tot gaat als untildate en idproduct als idproduct mee naar Picqer (beide optioneel)
//    idindex     ?soort=producten|locaties|gebruikers&offset=0&paginas=N → [id, code/naam], max. 10 pagina's per aanroep
//    historietest één pagina location-stock-history (laatste 24 uur) → { ok, picqerStatus, ms, aantal, retryAfter }, voor diagnose
//    bestellingen ?sinds=…&tot=…&offset=0&paginas=N → bestelde aantallen per dag en productcode uit de orders (ook als ze nog op backorder
//                              staan; zonder geannuleerde orders en concepten, min geannuleerde aantallen), max. 10 pagina's van 100 orders
//                              per aanroep; alleen [dag, productcode, aantal], geen klantgegevens. De app vraagt door tot volgende = null.
//  De geschiedenis-acties (ook bestellingen): 20 s per Picqer-aanvraag, de hele aanroep stopt zelf na 45 s; elk antwoord (ook een fout) is JSON
//  met CORS en diag { picqerStatus, ms, paginas, retryAfter }; bij een fout ook { fout, status, wacht, soort } en bij 429 wachtSec.
//  soort = picqer-weigert (sleutel of verzoek geweigerd) · picqer-druk (429) · picqer-traag (geen antwoord op tijd) · picqer-weg (niet bereikbaar)
//          · tijd-op (functie stopt zelf) · ongeldig (verkeerde vraag van de app)
//                              Optioneel &mag=1: alleen orders van het Hoofdmagazijn (orders met een ander idwarehouse tellen niet mee).
//                              Het antwoord meldt altijd hoeveel orders per idwarehouse zijn gezien (magazijnen), zonder klantgegevens.
//    gepickt     ?sinds=…&tot=…&offset=0&paginas=N → fysieke picks uit de voorraadmutaties van het Hoofdmagazijn (picking min
//                              pickingrollback) per pickdag en idproduct, max. 10 pagina's van 100 per aanroep; geen gebruikers of redenen.
//                              ?ids=1,2,3 (max. 60) → alleen [idproduct, productcode] om de mutaties op code te zetten. Ook met het Supabase-token.
//    versie      zonder koppelcode: { versie, acties } — om te zien of de nieuwe versie live staat (geen gegevens uit Picqer)
// =====================================================================

const DOMEIN = (Deno.env.get("PICQER_DOMAIN") || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
const SLEUTEL = (Deno.env.get("PICQER_KEY") || "").trim();
const CODE = (Deno.env.get("IVOL_CODE") || "").trim();
const DIENST = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
const MAGAZIJN = Number(Deno.env.get("PICQER_WAREHOUSE") || "3857");
const BASIS = Deno.env.get("PICQER_BASE") || (DOMEIN ? "https://" + (DOMEIN.includes(".") ? DOMEIN : DOMEIN + ".picqer.com") + "/api/v1" : "");
const HERKOMST = ["https://daan-vb.github.io"];
const UA = "IVOL Warehouse (github.com/Daan-vB/Magazijn-Tools)";
const VERSIE = "2026-12-07.1";   // bij elke wijziging ophogen: actie "versie" laat zien wat er live staat
const PROJECT_REF = "jarbgetbwkjtxwtcfwmq";   // token-controle alleen voor ons project (Palletlabels)
const EIGEN_PROJECT = (Deno.env.get("SUPABASE_URL") || "").startsWith("https://" + PROJECT_REF + ".supabase.co");
const BEHEER_ACTIES = ["status", "catalogus", "locaties", "locatielijst", "bestellingen", "gepickt"];   // alleen deze lees-acties met het Supabase-token (gepickt: Daan 22-11)
const ACTIES = ["status", "vandaag", "producten", "picklijst", "catalogus", "locaties", "ontvangsten", "keten", "ontvangstenlijst", "verplaatsingen",
  "historielicht", "idindex", "historietest", "bestellingen", "gepickt", "mutaties", "locatielijst", "niveaus", "lees", "versie"];

function cors(origin: string | null): Record<string, string> {
  const ok = origin && (HERKOMST.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : HERKOMST[0],
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "apikey, authorization, x-client-info, content-type, x-ivol-code",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
function antwoord(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
class Fout extends Error {
  status: number;
  soort: string;
  constructor(bericht: string, status = 502, soort = "") { super(bericht); this.status = status; this.soort = soort || (status === 400 ? "ongeldig" : ""); }
}
const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- beheer-token (ververs-workflow): Supabase zelf zegt of het token de functie picqer van ons project mag zien ----------
// Alleen project jarbgetbwkjtxwtcfwmq en alleen de functie picqer. Het token wordt nooit gelogd of bewaard: alleen de sha-256 ervan staat
// 10 min in het geheugen van deze functie, zodat niet elke aanroep Supabase opnieuw hoeft te vragen. Een fout of verlopen token = 401.
const BEHEER_OK = new Map<string, number>();
const BEHEER_LAATST = new Map<string, number>();   // laatste keer dat Supabase het token goedkeurde (grace bij een storing van api.supabase.com)
async function metBeheer(tok: string): Promise<boolean> {
  if (!EIGEN_PROJECT || !/^[\w.-]{20,400}$/.test(tok)) return false;
  const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok))))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  if ((BEHEER_OK.get(h) || 0) > Date.now()) return true;
  // Alleen 401/403/404 van Supabase betekent "token klopt niet". Een storing (5xx, time-out, DNS) is geen afwijzing: één nieuwe poging,
  // daarna geldt de laatste goedkeuring nog 6 uur (07-12: de nachtelijke verversing stopte midden in de run met 401 door zo'n storing).
  let afgekeurd = false, goed = false;
  for (let poging = 1; poging <= 2 && !goed && !afgekeurd; poging++) {
    try {
      const r = await fetch("https://api.supabase.com/v1/projects/" + PROJECT_REF + "/functions/picqer", {
        method: "GET",
        headers: { Authorization: "Bearer " + tok, Accept: "application/json", "User-Agent": UA },
        signal: AbortSignal.timeout(10000),
      });
      if (r.status === 200) {
        const f = await r.json().catch(() => ({}));
        if (f?.slug === "picqer") goed = true; else afgekeurd = true;
      } else {
        await r.body?.cancel();
        if ([401, 403, 404].includes(r.status)) afgekeurd = true; else if (poging < 2) await wacht(1500);
      }
    } catch (_e) {
      if (poging < 2) await wacht(1500);
    }
  }
  if (afgekeurd) { BEHEER_LAATST.delete(h); return false; }
  if (!goed) return (BEHEER_LAATST.get(h) || 0) > Date.now() - 6 * 3600e3;
  if (BEHEER_OK.size > 20) BEHEER_OK.clear();
  BEHEER_OK.set(h, Date.now() + 10 * 60_000);
  BEHEER_LAATST.set(h, Date.now());
  return true;
}

// ---------- Picqer: enige netwerkfunctie, altijd GET ----------
async function pq(pad: string): Promise<any> {
  for (let poging = 1; ; poging++) {
    let r: Response;
    try {
      r = await fetch(BASIS + "/" + pad, {
        method: "GET",
        headers: { "Authorization": "Basic " + btoa(SLEUTEL + ":"), "Accept": "application/json", "User-Agent": UA },
      });
    } catch (_e) {
      if (poging < 3) { await wacht(1000 * poging); continue; }
      throw new Fout("Picqer niet bereikbaar (" + pad.split("?")[0] + ")");
    }
    if (r.status === 429 && poging < 4) { await wacht(1000 * Math.min(20, Number(r.headers.get("Retry-After")) || 5)); continue; }
    if (r.status >= 500 && poging < 3) { await wacht(1500 * poging); continue; }
    const t = await r.text();
    if (r.status === 401 || r.status === 403) throw new Fout("Picqer weigert de API-sleutel (status " + r.status + ")", 502);
    if (!r.ok) {
      let m = ""; try { m = JSON.parse(t).error_message || ""; } catch (_e) { /* geen json */ }
      throw new Fout("Picqer gaf status " + r.status + " op " + pad.split("?")[0] + (m ? ": " + m : ""));
    }
    try { return JSON.parse(t); } catch (_e) { throw new Fout("Picqer gaf geen geldige gegevens (" + pad.split("?")[0] + ")"); }
  }
}
// alle pagina's (100 per keer)
async function alles(pad: string, max: number): Promise<any[]> {
  const uit: any[] = [];
  for (let off = 0; off < max; off += 100) {
    const r = await pq(pad + (pad.includes("?") ? "&" : "?") + "offset=" + off);
    if (!Array.isArray(r) || !r.length) break;
    uit.push(...r);
    if (r.length < 100) break;
  }
  return uit;
}
// kleine parallelle verwerking, vriendelijk voor de limiet van Picqer
async function perStuk<T, U>(lijst: T[], n: number, f: (x: T) => Promise<U>): Promise<U[]> {
  const uit: U[] = new Array(lijst.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lijst.length) }, async () => {
    while (i < lijst.length) { const j = i++; uit[j] = await f(lijst[j]); }
  }));
  return uit;
}

// ---------- korte cache (scheelt verzoeken bij herladen) ----------
const CACHE = new Map<string, { t: number; d: unknown }>();
async function bewaard<T>(sleutel: string, sec: number, f: () => Promise<T>): Promise<T> {
  const c = CACHE.get(sleutel);
  if (c && Date.now() - c.t < sec * 1000) return c.d as T;
  const d = await f();
  CACHE.set(sleutel, { t: Date.now(), d });
  if (CACHE.size > 2000) CACHE.clear();
  return d;
}

// ---------- acties ----------
async function status() {
  const w = await pq("warehouses");
  return {
    magazijn: MAGAZIJN,
    magazijnen: (Array.isArray(w) ? w : []).map((x: any) => ({ id: x.idwarehouse, naam: x.name, actief: x.active !== false })),
  };
}

// gebruikers: alleen naam (voor "toegewezen aan")
async function gebruikers(): Promise<Record<string, string>> {
  return await bewaard("users", 3600, async () => {
    const u = await alles("users", 1000);
    const m: Record<string, string> = {};
    u.forEach((x: any) => { m[x.iduser] = [x.firstname || x.first_name, x.lastname || x.last_name].filter(Boolean).join(" ") || x.username || ""; });
    return m;
  });
}

async function vandaag() {
  const picks = async (st: string) => alles("picklists?status=" + st + "&idwarehouse=" + MAGAZIJN, 3000);
  const [nieuw, pauze, snooze, bo, wie] = await Promise.all([picks("new"), picks("paused"), picks("snoozed"), alles("backorders", 6000), gebruikers().catch(() => ({} as Record<string, string>))]);
  const pl = (p: any) => ({
    id: p.idpicklist, nr: p.picklistid, s: p.status, u: !!p.urgent, c: p.created,
    d: p.preferred_delivery_date || null, n: p.totalproducts ?? null, gp: p.totalpicked ?? null, toegewezen: !!p.assigned_to_iduser,
    wie: p.assigned_to_iduser ? (wie[p.assigned_to_iduser] || "") : "", o: p.idorder || null, ref: p.reference || "",
    pauze: p.paused_reason || "", tot: p.snoozed_until || null,
  });
  return {
    opgehaald: new Date().toISOString(),
    magazijn: MAGAZIJN,
    picklijsten: nieuw.concat(pauze).concat(snooze).map(pl),
    gesnoozed: snooze.length,
    backorders: bo
      .filter((b: any) => !b.idwarehouse || Number(b.idwarehouse) === MAGAZIJN)
      .map((b: any) => ({
        id: b.idbackorder, o: b.idorder, p: b.idproduct, a: Number(b.amount) || 0, v: Number(b.amount_available) || 0,
        pr: b.priority ?? null, c: b.created_at || null, ink: !!b.is_purchased, hp: !!b.has_parts, deel: !!b.part_of_idbackorder,
      })),
  };
}

async function producten(idsTxt: string) {
  const ids = [...new Set(String(idsTxt || "").split(",").map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 150);
  if (!ids.length) throw new Fout("Geen producten gevraagd", 400);
  const lijst = await perStuk(ids, 4, (id) => bewaard("p2:" + id, 120, async () => {
    const [p, locs] = await Promise.all([pq("products/" + id), pq("products/" + id + "/locations")]);
    return {
      id,
      code: p.productcode,
      naam: p.name,
      ean: p.barcode || "",
      type: p.type || "",
      abc: p.analysis_abc_classification || "",
      perDag: p.analysis_pick_amount_per_day ?? null,
      vw: (Array.isArray(p.stock) ? p.stock : []).map((x: any) => [x.idwarehouse, Number(x.stock) || 0]),
      // de stand zoals Picqer hem toont, per magazijn: [magazijn, voorraad, beschikbaar (freestock), gereserveerd, waarvan backorders, waarvan picklijsten]
      vws: (Array.isArray(p.stock) ? p.stock : []).map((x: any) => [x.idwarehouse, Number(x.stock) || 0, Number(x.freestock) || 0, Number(x.reserved) || 0,
        Number(x.reservedbackorders) || 0, Number(x.reservedpicklists) || 0]),
      loc: (Array.isArray(locs) ? locs : []).map((l: any) => {
        const s = l.stock_for_product || {};
        return {
          n: l.name, w: l.idwarehouse ?? null, b: !!l.is_bulk_location, t: l.type || "location", vk: !!l.is_preferred,
          v: Number(s.stock ?? l.stock ?? 0) || 0,
          r: Number(s.stock_reserved_picklists ?? l.stock_reserved_picklists ?? l.reserved_picklists ?? 0) || 0,
        };
      }),
    };
  }));
  return { opgehaald: new Date().toISOString(), magazijn: MAGAZIJN, vst: VST, producten: lijst };
}

// alle producten met voorraad, 10 pagina's (1.000 producten) per aanroep
const VST = Number(Deno.env.get("PICQER_VST") || "3991");
async function catalogus(vanTxt: string) {
  const van = Math.max(0, parseInt(vanTxt || "0", 10) || 0);
  const paginas = await perStuk(Array.from({ length: 10 }, (_, i) => van + i * 100), 3, (off) => bewaard("cat:" + off, 600, () => pq("products?offset=" + off)));
  const rijen: unknown[] = [];
  let klaar = false;
  paginas.forEach((r: any) => {
    if (!Array.isArray(r) || r.length < 100) klaar = true;
    (Array.isArray(r) ? r : []).forEach((p: any) => {
      const st = (w: number) => { const x = (p.stock || []).find((s: any) => Number(s.idwarehouse) === w); return x ? Number(x.stock) || 0 : 0; };
      const hm = st(MAGAZIJN), vst = st(VST);
      const mx = (p.stock || []).find((s: any) => Number(s.idwarehouse) === MAGAZIJN);
      // 7e en 8e waarde: beschikbaar (freestock) en gereserveerd van het hoofdmagazijn, precies zoals Picqer ze toont
      const hmr = mx ? Number(mx.reserved) || 0 : 0, hmv = mx ? Number(mx.freestock) || 0 : 0;
      if (hm > 0 || vst > 0 || hmr > 0) rijen.push([p.idproduct, p.productcode, hm, vst, p.analysis_abc_classification || "", p.analysis_pick_amount_per_day ?? null, hmv, hmr]);
    });
  });
  return { van, volgende: van + 1000, klaar, rijen };
}
// voorraad per locatie, alleen wat het aanvuladvies nodig heeft
async function locaties(idsTxt: string) {
  const ids = [...new Set(String(idsTxt || "").split(",").map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 60);
  if (!ids.length) throw new Fout("Geen producten gevraagd", 400);
  const lijst = await perStuk(ids, 4, async (id) => {
    const locs = await pq("products/" + id + "/locations").catch(() => null);
    if (!Array.isArray(locs)) return [id, null];
    return [id, locs.map((l: any) => {
      const s = l.stock_for_product || {};
      return [l.name, l.idwarehouse ?? null, l.is_bulk_location ? 1 : 0, l.type === "container" ? 1 : 0,
        Number(s.stock ?? l.stock ?? 0) || 0, Number(s.stock_reserved_picklists ?? l.stock_reserved_picklists ?? 0) || 0];
    })];
  });
  return { opgehaald: new Date().toISOString(), lijst };
}
// producten met een voorraadmutatie sinds een moment (Picqer-tijd, bv. 2026-10-07 08:00:00)
async function mutaties(sinds: string) {
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(sinds || "")) throw new Fout("Ongeldig moment", 400);
  const r = await alles("stockhistory?idwarehouse=" + MAGAZIJN + "&sincedate=" + encodeURIComponent(sinds.replace("T", " ")), 8000);
  const ids = new Set<number>();
  let laatste = "";
  r.forEach((h: any) => { if (h.idproduct) ids.add(h.idproduct); if (h.changed_at && h.changed_at > laatste) laatste = h.changed_at; });
  return { sinds, laatste, regels: r.length, ids: [...ids], vol: r.length >= 8000 };
}

// alle verplaatsingen tussen locaties sinds een moment (voor Controle); zelfde vorm als het Mac-bestand
// namen van locaties, producten en gebruikers veranderen nauwelijks: onthouden scheelt veel vragen bij een lange reeks vensters
const NAMEN = new Map<string, { t: number; d: any }>();
async function naam(pad: string): Promise<any> {
  const x = NAMEN.get(pad);
  if (x && Date.now() - x.t < 6 * 3600e3) return x.d;
  const d = await pq(pad).catch(() => null);
  if (d) NAMEN.set(pad, { t: Date.now(), d });
  return d;
}
// tot (optioneel) is exclusief: zo kan de app de 60 dagen in vensters ophalen en blijft elk antwoord klein genoeg
async function verplaatsingen(sinds: string, tot = "") {
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(sinds || "")) throw new Fout("Ongeldig moment", 400);
  if (tot && !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(tot)) throw new Fout("Ongeldig moment (tot)", 400);
  const ruw = await alles("location-stock-history?sincedate=" + encodeURIComponent(sinds.replace("T", " ")) + (tot ? "&untildate=" + encodeURIComponent(tot.replace("T", " ")) : ""), 6000);
  const hist = ruw.filter((h: any) => h && h.change_type === "movement");
  const uniek = (veld: string[]) => [...new Set(hist.flatMap((h: any) => veld.map((v) => h[v])).filter((x: any) => x > 0))] as number[];
  const [magazijnen, locaties, producten, gebruikers] = await Promise.all([
    pq("warehouses").catch(() => []),
    perStuk(uniek(["idlocation", "contra_idlocation"]), 4, (id) => naam("locations/" + id)),
    perStuk(uniek(["idproduct"]), 4, (id) => naam("products/" + id)),
    perStuk(uniek(["iduser"]), 2, (id) => naam("users/" + id)),
  ]);
  return {
    bron: "picqer-location-stock-history", versie: 1, sinds, tot: tot || null, opgehaald: new Date().toISOString(),
    magazijnen: (Array.isArray(magazijnen) ? magazijnen : []).map((w: any) => ({ idwarehouse: w.idwarehouse, name: w.name })),
    historie: hist.map((h: any) => ({
      idproduct_location_stock_history: h.idproduct_location_stock_history, change_type: h.change_type, stock_change: h.stock_change,
      idlocation: h.idlocation, contra_idlocation: h.contra_idlocation, idproduct: h.idproduct, iduser: h.iduser, changed_at: h.changed_at,
    })),
    locaties: locaties.filter(Boolean).map((l: any) => ({ idlocation: l.idlocation, name: l.name, idwarehouse: l.idwarehouse })),
    producten: producten.filter(Boolean).map((p: any) => ({ idproduct: p.idproduct, productcode: p.productcode })),
    gebruikers: gebruikers.filter(Boolean).map((u: any) => ({ iduser: u.iduser, firstname: u.firstname || u.first_name || "", lastname: u.lastname || u.last_name || "", username: u.username || "" })),
    vol: ruw.length >= 6000,
  };
}

// ontvangsten (RC) per inkooporder: wat is er werkelijk opgeboekt (alleen lezen)
async function ontvangsten(refsTxt: string) {
  const refs = [...new Set((refsTxt || "").split(",").map((s) => s.trim()).filter((s) => /^[\w .\/-]{2,60}$/.test(s)))].slice(0, 10);
  if (!refs.length) throw new Fout("Geen pakbonnummer gevraagd", 400);
  const norm = (s: any) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const sleutels = refs.map(norm);
  const raakt = (o: any) => ["purchaseorderid", "reference", "supplier_orderid", "receiptid", "supplier_reference", "remarks"]
    .some((v) => { const x = norm(o && o[v]); return x && sleutels.some((k) => x.includes(k)); });
  const [ink, ontv] = await Promise.all([
    alles("purchaseorders", 500).catch(() => []),
    alles("receipts", 500),
  ]);
  const poIds = new Map<number, string>();
  ink.filter(raakt).forEach((p: any) => poIds.set(p.idpurchaseorder, p.purchaseorderid || ""));
  const gevonden = ontv.filter((r: any) => poIds.has(r.idpurchaseorder) || raakt(r));
  const detail = await perStuk(gevonden, 3, async (r: any) => {
    if (Array.isArray(r.products) && r.products.length) return r;
    return await pq("receipts/" + r.idreceipt).catch(() => r);
  });
  const getal = (p: any) => {
    for (const v of ["amount_received", "amountreceived", "received", "amount"]) { const n = Number(p[v]); if (isFinite(n) && p[v] !== undefined && p[v] !== null) return n; }
    return 0;
  };
  return {
    bron: "picqer-receipts", versie: 1, refs, opgehaald: new Date().toISOString(),
    ontvangsten: detail.map((r: any) => ({
      id: r.idreceipt, nummer: r.receiptid || "", inkooporder: r.purchaseorderid || poIds.get(r.idpurchaseorder) || "", idpurchaseorder: r.idpurchaseorder || null,
      status: r.status || "", datum: r.created_at || r.completed_at || null,
      producten: (Array.isArray(r.products) ? r.products : []).map((p: any) => ({ idproduct: p.idproduct, code: p.productcode || p.product_code || "", aantal: getal(p) })),
    })),
  };
}

// recente ontvangsten (RC): leverancier, wie, wanneer, welke producten en aantallen (alleen lezen)
async function ontvangstenLijst(sinds: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sinds || "")) throw new Fout("Ongeldige datum", 400);
  const lijst = (await alles("receipts", 2000))
    .filter((r: any) => String(r.created_at || r.completed_at || "").slice(0, 10) >= sinds)
    .sort((a: any, b: any) => (b.idreceipt || 0) - (a.idreceipt || 0)).slice(0, 40);
  const detail = await perStuk(lijst, 3, async (r: any) => (Array.isArray(r.products) && r.products.length ? r : await pq("receipts/" + r.idreceipt).catch(() => r)));
  const lev = new Map<number, string>(), gebr = new Map<number, string>();
  const levIds = [...new Set(detail.map((r: any) => r.idsupplier).filter((x: any) => x > 0))] as number[];
  const gebrIds = [...new Set(detail.flatMap((r: any) => [r.iduser, r.idpicker, r.completed_by_iduser]).filter((x: any) => x > 0))] as number[];
  await Promise.all([
    perStuk(levIds, 3, async (id) => { const s = await pq("suppliers/" + id).catch(() => null); if (s) lev.set(id, s.name || ""); }),
    perStuk(gebrIds, 3, async (id) => { const u = await pq("users/" + id).catch(() => null); if (u) gebr.set(id, ((u.firstname || u.first_name || "") + " " + (u.lastname || u.last_name || "")).trim() || u.username || ""); }),
  ]);
  const getal = (p: any) => { for (const v of ["amount_received", "amountreceived", "received", "amount"]) { const n = Number(p[v]); if (p[v] !== undefined && p[v] !== null && isFinite(n)) return n; } return 0; };
  return {
    bron: "picqer-receipts", versie: 1, sinds, opgehaald: new Date().toISOString(),
    velden: detail[0] ? Object.keys(detail[0]) : [],
    ontvangsten: detail.map((r: any) => ({
      id: r.idreceipt, nummer: r.receiptid || "", inkooporder: r.purchaseorderid || "", status: r.status || "",
      leverancier: (r.supplier && r.supplier.name) || r.suppliername || lev.get(r.idsupplier) || "",
      wie: gebr.get(r.iduser) || gebr.get(r.idpicker) || gebr.get(r.completed_by_iduser) || "",
      aangemaakt: r.created_at || null, klaar: r.completed_at || null,
      producten: (Array.isArray(r.products) ? r.products : []).map((p: any) => ({ code: p.productcode || p.product_code || "", naam: p.name || "", aantal: getal(p) })),
    })),
  };
}

// =====================================================================
//  De hele keten in één antwoord: inkooporders (besteld, verwacht, waarde)
//  en ontvangsten (wat is er werkelijk binnengekomen, door wie, wanneer).
//  Alles alleen lezen. De app koppelt ontvangst → inkooporder → levering.
// =====================================================================
const getalVan = (o: any, velden: string[]) => {
  for (const v of velden) { const x = o && o[v]; const n = Number(x); if (x !== undefined && x !== null && x !== "" && isFinite(n)) return n; }
  return 0;
};
const tekstVan = (o: any, velden: string[]) => {
  for (const v of velden) { const x = o && o[v]; if (typeof x === "string" && x.trim()) return x.trim(); if (x && typeof x === "object" && typeof x.name === "string" && x.name.trim()) return x.name.trim(); }
  return "";
};
function poRegels(p: any) {
  return (Array.isArray(p.products) ? p.products : []).map((r: any) => ({
    idproduct: r.idproduct || null,
    code: tekstVan(r, ["productcode", "product_code"]),
    naam: tekstVan(r, ["name", "productname"]),
    besteld: getalVan(r, ["amount", "amount_ordered", "amountordered"]),
    ontvangen: getalVan(r, ["amountreceived", "amount_received", "received"]),
    prijs: getalVan(r, ["price", "purchaseprice", "productprice"]),
  }));
}
async function keten(sinds: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sinds || "")) throw new Fout("Ongeldige datum", 400);
  const [ruweInk, ruweOntv] = await Promise.all([
    alles("purchaseorders", 1500).catch(() => [] as any[]),
    alles("receipts", 1500).catch(() => [] as any[]),
  ]);
  const datumVan = (o: any) => String(tekstVan(o, ["completed_at", "created_at", "updated_at", "purchased_at"]) || "").slice(0, 10);
  const open = (p: any) => !/completed|cancelled|canceled/i.test(String(p.status || ""));
  // inkooporders: alles wat nog open staat + wat sinds de gevraagde datum is afgerond
  const inkSel = ruweInk.filter((p: any) => open(p) || datumVan(p) >= sinds)
    .sort((a: any, b: any) => (b.idpurchaseorder || 0) - (a.idpurchaseorder || 0)).slice(0, 120);
  const ontvSel = ruweOntv.filter((r: any) => datumVan(r) >= sinds)
    .sort((a: any, b: any) => (b.idreceipt || 0) - (a.idreceipt || 0)).slice(0, 60);
  // regels staan niet altijd in de lijst: dan per stuk ophalen
  const [ink, ontv] = await Promise.all([
    perStuk(inkSel, 3, async (p: any) => (Array.isArray(p.products) && p.products.length ? p : await pq("purchaseorders/" + p.idpurchaseorder).catch(() => p))),
    perStuk(ontvSel, 3, async (r: any) => (Array.isArray(r.products) && r.products.length ? r : await pq("receipts/" + r.idreceipt).catch(() => r))),
  ]);
  // namen van leveranciers en gebruikers erbij
  const levIds = [...new Set([...ink, ...ontv].map((o: any) => o.idsupplier).filter((x: any) => x > 0))] as number[];
  const gebrIds = [...new Set(ontv.flatMap((r: any) => [r.iduser, r.idpicker, r.completed_by_iduser]).filter((x: any) => x > 0))] as number[];
  const lev = new Map<number, string>(), gebr = new Map<number, string>();
  await Promise.all([
    perStuk(levIds.slice(0, 60), 3, async (id) => { const s = await pq("suppliers/" + id).catch(() => null); if (s) lev.set(id, s.name || ""); }),
    perStuk(gebrIds.slice(0, 30), 3, async (id) => { const u = await pq("users/" + id).catch(() => null); if (u) gebr.set(id, ((u.firstname || u.first_name || "") + " " + (u.lastname || u.last_name || "")).trim() || u.username || ""); }),
  ]);
  const levNaam = (o: any) => tekstVan(o, ["supplier", "suppliername", "supplier_name"]) || lev.get(o.idsupplier) || "";
  return {
    bron: "picqer-keten", versie: 1, sinds, opgehaald: new Date().toISOString(),
    velden: { inkoop: ink[0] ? Object.keys(ink[0]) : [], ontvangst: ontv[0] ? Object.keys(ontv[0]) : [], inkoopregel: ink[0] && ink[0].products && ink[0].products[0] ? Object.keys(ink[0].products[0]) : [], ontvangstregel: ontv[0] && ontv[0].products && ontv[0].products[0] ? Object.keys(ontv[0].products[0]) : [] },
    inkoop: ink.map((p: any) => ({
      id: p.idpurchaseorder, nummer: tekstVan(p, ["purchaseorderid"]), status: String(p.status || ""),
      leverancier: levNaam(p), idleverancier: p.idsupplier || null,
      besteld_op: tekstVan(p, ["purchased_at", "created_at"]) || null,
      verwacht_op: tekstVan(p, ["delivery_date", "deliverydate", "expected_delivery_date"]) || null,
      klaar_op: tekstVan(p, ["completed_at"]) || null,
      magazijn: p.idwarehouse || null,
      opmerking: tekstVan(p, ["remarks", "comment"]),
      regels: poRegels(p),
    })),
    ontvangsten: ontv.map((r: any) => ({
      id: r.idreceipt, nummer: tekstVan(r, ["receiptid"]), status: String(r.status || ""),
      inkooporder: tekstVan(r, ["purchaseorderid"]), idinkooporder: r.idpurchaseorder || null,
      leverancier: levNaam(r), wie: gebr.get(r.iduser) || gebr.get(r.idpicker) || gebr.get(r.completed_by_iduser) || "",
      aangemaakt: tekstVan(r, ["created_at"]) || null, klaar: tekstVan(r, ["completed_at"]) || null,
      producten: (Array.isArray(r.products) ? r.products : []).map((p: any) => ({
        idproduct: p.idproduct || null,
        code: tekstVan(p, ["productcode", "product_code"]),
        naam: tekstVan(p, ["name", "productname"]),
        aantal: getalVan(p, ["amount_received", "amountreceived", "received", "amount"]),
      })),
    })),
  };
}

// opmerkingen bij één picklijst (op verzoek, één klik in de app)
async function picklijst(idTxt: string) {
  const id = parseInt(idTxt, 10);
  if (!(id > 0)) throw new Fout("Geen picklijst gevraagd", 400);
  return await bewaard("pl:" + id, 60, async () => {
    const p = await pq("picklists/" + id);
    const opm = (lijst: any) => (Array.isArray(lijst) ? lijst : []).map((c: any) => ({
      tekst: c.body || "", op: c.created_at || null,
      door: (c.author && (c.author.full_name || c.author.name || [c.author.firstname || c.author.first_name, c.author.lastname || c.author.last_name].filter(Boolean).join(" "))) || c.author_type || "",
    }));
    const [cp, o, co] = await Promise.all([
      pq("picklists/" + id + "/comments").catch(() => []),
      p.idorder ? pq("orders/" + p.idorder).catch(() => null) : Promise.resolve(null),
      p.idorder ? pq("orders/" + p.idorder + "/comments").catch(() => []) : Promise.resolve([]),
    ]);
    return {
      id, nr: p.picklistid, s: p.status, pauze: p.paused_reason || "", tot: p.snoozed_until || null, ref: p.reference || "",
      order: o ? { id: o.idorder, nr: o.orderid, ref: o.reference || "", klant: o.customer_remarks || "", status: o.status || "" } : null,
      opmerkingen: opm(cp).concat(opm(co)),
    };
  });
}

// alle locaties van het Hoofdmagazijn (alleen type "location"), 1000 per keer: [id, naam, bulk, tijdelijk, exclusief, bovenliggend id, locatietype]
async function locatielijst(vanTxt: string) {
  const van = Math.max(0, parseInt(vanTxt || "0", 10) || 0);
  const paginas = await perStuk(Array.from({ length: 10 }, (_, i) => van + i * 100), 3, (off) => bewaard("loc:" + off, 600, () => pq("locations?idwarehouse=" + MAGAZIJN + "&offset=" + off)));
  const rijen: unknown[] = [];
  let klaar = false;
  paginas.forEach((r: any) => {
    if (!Array.isArray(r) || r.length < 100) klaar = true;
    (Array.isArray(r) ? r : []).forEach((l: any) => rijen.push([
      l.idlocation, l.name, l.is_bulk_location ? 1 : 0, l.unlink_on_empty ? 1 : 0, l.is_exclusive_location ? 1 : 0,
      l.parent_idlocation || null, (l.location_type && l.location_type.name) || "",
    ]));
  });
  return { van, volgende: van + 1000, klaar, rijen };
}
// aanvulniveaus per product voor het Hoofdmagazijn: [id, [aanvullen onder, vul aan tot]]
async function niveaus(idsTxt: string) {
  const ids = [...new Set(String(idsTxt || "").split(",").map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 60);
  if (!ids.length) throw new Fout("Geen producten gevraagd", 400);
  const lijst = await perStuk(ids, 4, async (id) => {
    const w = await pq("products/" + id + "/warehouses").catch(() => null);
    if (!Array.isArray(w)) return [id, null];
    const x = w.find((r: any) => Number(r.idwarehouse) === MAGAZIJN);
    return [id, x ? [x.picking_stock_replenish_trigger ?? null, x.picking_stock_replenish_to ?? null] : null];
  });
  return { opgehaald: new Date().toISOString(), lijst };
}

// ---------- lichte leesacties voor de geschiedenis (geen opzoekingen per product/locatie/gebruiker) ----------
// Eigen aanvraagfunctie: 20 s per aanvraag (AbortController) en een tijdsbudget van 45 s voor de hele aanroep, ruim onder de
// gateway-limiet van Supabase. Daarna een nette fout (JSON met CORS) in plaats van een gateway-time-out zonder CORS.
const LICHT_BUDGET_MS = 45_000;
const PQ_TIMEOUT_MS = 20_000;
type Diag = { picqerStatus: number | null; ms: number; paginas: number; retryAfter: number | null };
type Ronde = { t0: number; einde: number; diag: Diag };
const nieuweRonde = (): Ronde => { const t0 = Date.now(); return { t0, einde: t0 + LICHT_BUDGET_MS, diag: { picqerStatus: null, ms: 0, paginas: 0, retryAfter: null } }; };
const diagNu = (rd: Ronde): Diag => ({ ...rd.diag, ms: Date.now() - rd.t0 });
class LichtFout extends Fout {
  wacht: boolean;
  wachtSec: number | null;
  constructor(bericht: string, status: number, wacht: boolean, wachtSec: number | null = null, soort = "") { super(bericht, status, soort); this.wacht = wacht; this.wachtSec = wachtSec; }
}
// Retry-After van Picqer in seconden (getal of HTTP-datum), null als hij ontbreekt
function retryAfter(r: Response): number | null {
  const h = r.headers.get("Retry-After");
  if (!h) return null;
  const n = Number(h);
  const sec = isFinite(n) ? n : (Date.parse(h) - Date.now()) / 1000;
  return isFinite(sec) ? Math.max(1, Math.ceil(sec)) : null;
}
async function pqLicht(pad: string, rd: Ronde, pogingen = 3): Promise<any> {
  const naam = pad.split("?")[0];
  for (let poging = 1; ; poging++) {
    const rest = rd.einde - Date.now();
    if (rest < 3000) throw new LichtFout("Tijd op: de functie stopt zelf na " + LICHT_BUDGET_MS / 1000 + " s (" + naam + ")", 503, true, null, "tijd-op");
    const ac = new AbortController();
    const klok = setTimeout(() => ac.abort(), Math.min(PQ_TIMEOUT_MS, rest - 1000));
    let r: Response, t: string;
    rd.diag.picqerStatus = null;
    try {
      r = await fetch(BASIS + "/" + pad, {
        method: "GET",
        headers: { "Authorization": "Basic " + btoa(SLEUTEL + ":"), "Accept": "application/json", "User-Agent": UA },
        signal: ac.signal,
      });
      rd.diag.picqerStatus = r.status;
      t = await r.text();
    } catch (_e) {
      if (ac.signal.aborted) throw new LichtFout("Picqer antwoordde niet binnen " + Math.round(Math.min(PQ_TIMEOUT_MS, rest - 1000) / 1000) + " s (" + naam + ")", 503, true, null, "picqer-traag");
      if (poging < pogingen && Date.now() + 1000 * poging + 3000 < rd.einde) { await wacht(1000 * poging); continue; }
      throw new LichtFout("Picqer niet bereikbaar (" + naam + ")", 502, true, null, "picqer-weg");
    } finally { clearTimeout(klok); }
    if (r.status === 429) {
      const ra = retryAfter(r);
      rd.diag.retryAfter = ra;
      const sec = ra ?? 15;
      if (poging < pogingen && sec <= 10 && Date.now() + sec * 1000 + 5000 < rd.einde) { await wacht(sec * 1000); continue; }
      throw new LichtFout("Picqer gaf status 429 op " + naam + ": te veel verzoeken" + (ra ? ", Picqer vraagt " + ra + " s te wachten" : " (geen Retry-After)"), 429, true, sec, "picqer-druk");
    }
    if (r.status >= 500) {
      if (poging < pogingen && Date.now() + 2000 * poging + 5000 < rd.einde) { await wacht(2000 * poging); continue; }
      throw new LichtFout("Picqer gaf status " + r.status + " op " + naam, 502, true, null, "picqer-weg");
    }
    if (r.status === 401 || r.status === 403) throw new LichtFout("Picqer weigert de API-sleutel (status " + r.status + ")", 502, false, null, "picqer-weigert");
    if (!r.ok) {
      let m = ""; try { m = JSON.parse(t).error_message || ""; } catch (_e) { /* geen json */ }
      throw new LichtFout("Picqer weigert het verzoek: status " + r.status + " op " + naam + (m ? ": " + m : ""), 502, false, null, "picqer-weigert");
    }
    let j: any;
    try { j = JSON.parse(t); } catch (_e) { throw new LichtFout("Picqer gaf geen geldige gegevens (" + naam + ")", 502, true, null, "picqer-weg"); }
    rd.diag.paginas++;
    return j;
  }
}
const MOMENT = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/;
const volMoment = (t: string) => { const x = t.replace("T", " "); return x.length === 16 ? x + ":00" : x; };
const aantalPaginas = (txt: string | null, standaard: number) => Math.max(1, Math.min(10, parseInt(txt || "", 10) || standaard));
// nog genoeg tijd voor een volgende pagina? anders stopt de aanroep met wat er is (de app vraagt door)
const tijdVoorPagina = (rd: Ronde) => rd.einde - Date.now() >= PQ_TIMEOUT_MS + 3000;

// tot (optioneel) is exclusief en gaat als untildate mee; idproduct (optioneel) beperkt tot één product.
// Lukt een volgende pagina niet (tijd op, 429, Picqer-fout), dan komt wat er al is terug met vol (+ wachtSec bij 429).
async function historieLicht(sindsTxt: string, totTxt: string, paginasTxt: string | null, idTxt: string | null, rd: Ronde, offsetTxt: string | null = null) {
  if (!MOMENT.test(sindsTxt || "")) throw new Fout("Ongeldig moment (sinds)", 400);
  if (totTxt && !MOMENT.test(totTxt)) throw new Fout("Ongeldig moment (tot)", 400);
  const idproduct = idTxt ? parseInt(idTxt, 10) : 0;
  if (idTxt && !(idproduct > 0 && String(idproduct) === idTxt.trim())) throw new Fout("Ongeldig idproduct", 400);
  const sinds = volMoment(sindsTxt), tot = totTxt ? volMoment(totTxt) : null, n = aantalPaginas(paginasTxt, 8);
  const startOff = Math.max(0, Math.floor((parseInt(offsetTxt || "0", 10) || 0) / 100) * 100);
  let gedaan = 0;
  const pad = "location-stock-history?sincedate=" + encodeURIComponent(sinds) + (tot ? "&untildate=" + encodeURIComponent(tot) : "") + (idproduct ? "&idproduct=" + idproduct : "");
  const rijen: any[] = [];
  let laatste = "", klaar = false, onderbroken = "", wachtSec: number | null = null;
  for (let p = 0; p < n && !klaar; p++) {
    if (p > 0 && !tijdVoorPagina(rd)) { onderbroken = "tijd op na " + p + " pagina's"; break; }
    let pagina: any;
    try { pagina = await pqLicht(pad + "&offset=" + (startOff + p * 100), rd); }
    catch (e) {
      if (p === 0 || !(e instanceof LichtFout) || !laatste) throw e;
      onderbroken = e.message; wachtSec = e.wachtSec; break;
    }
    if (!Array.isArray(pagina) || !pagina.length) { klaar = true; break; }
    for (const h of pagina) {
      const t = String(h.changed_at || "");
      if (t && tot && t >= tot) continue;
      if (t) laatste = t;
      if (h.change_type === "movement") rijen.push({
        idproduct_location_stock_history: h.idproduct_location_stock_history, change_type: h.change_type, stock_change: h.stock_change,
        idlocation: h.idlocation, contra_idlocation: h.contra_idlocation, idproduct: h.idproduct, iduser: h.iduser, changed_at: h.changed_at,
      });
    }
    gedaan++;
    if (pagina.length < 100) klaar = true;
  }
  if (!klaar && !laatste) throw new LichtFout("Geen bruikbaar moment om verder te gaan (" + (onderbroken || "geen tijden") + ")", 502, true, wachtSec);
  return {
    bron: "picqer-historielicht", versie: 1, sinds, tot, idproduct: idproduct || null, opgehaald: new Date().toISOString(), historie: rijen, laatste: laatste || null, vol: !klaar, volgende: klaar ? null : startOff + gedaan * 100,
    ...(onderbroken ? { onderbroken } : {}), ...(wachtSec ? { wachtSec } : {}), diag: diagNu(rd),
  };
}

// bestelde aantallen (zoals de grafiek Bestellingen in Picqer): per dag en productcode, alleen lezen, geen klantgegevens.
// sinds/tot gaan als sincedate/untildate mee (aanmaakmoment van de order). Lukt een volgende pagina niet, dan komt wat er is terug met volgende.
async function bestellingen(sindsTxt: string, totTxt: string, paginasTxt: string | null, offsetTxt: string | null, rd: Ronde, alleenHoofd = false) {
  if (!MOMENT.test(sindsTxt || "")) throw new Fout("Ongeldig moment (sinds)", 400);
  if (totTxt && !MOMENT.test(totTxt)) throw new Fout("Ongeldig moment (tot)", 400);
  const sinds = volMoment(sindsTxt), tot = totTxt ? volMoment(totTxt) : null, n = aantalPaginas(paginasTxt, 10);
  const startOff = Math.max(0, Math.floor((parseInt(offsetTxt || "0", 10) || 0) / 100) * 100);
  const pad = "orders?sincedate=" + encodeURIComponent(sinds) + (tot ? "&untildate=" + encodeURIComponent(tot) : "");
  const som = new Map<string, number>();
  const magazijnen: Record<string, number> = {};   // diagnose: orders per idwarehouse zoals Picqer ze meldt ("geen" = veld ontbreekt)
  let gedaan = 0, orders = 0, buiten = 0, anderMag = 0, klaar = false, onderbroken = "", wachtSec: number | null = null;
  for (let p = 0; p < n && !klaar; p++) {
    if (p > 0 && !tijdVoorPagina(rd)) { onderbroken = "tijd op na " + p + " pagina's"; break; }
    let pagina: any;
    try { pagina = await pqLicht(pad + "&offset=" + (startOff + p * 100), rd); }
    catch (e) {
      if (p === 0 || !(e instanceof LichtFout)) throw e;
      onderbroken = e.message; wachtSec = e.wachtSec; break;
    }
    if (!Array.isArray(pagina) || !pagina.length) { klaar = true; break; }
    let ouder = 0;
    for (const o of pagina) {
      const st = String(o.status || "").toLowerCase();
      const moment = String(o.created || o.created_at || "").replace("T", " ").slice(0, 19), dag = moment.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dag)) continue;
      // buiten het gevraagde venster (als Picqer sincedate/untildate negeert): niet tellen, anders telt een order in twee vensters
      if (moment < sinds || (tot && moment > tot)) { buiten++; if (moment < sinds) ouder++; continue; }
      if (st === "cancelled" || st === "concept") continue;
      const mg = o.idwarehouse === undefined || o.idwarehouse === null || o.idwarehouse === "" ? "geen" : String(o.idwarehouse);
      magazijnen[mg] = (magazijnen[mg] || 0) + 1;
      if (alleenHoofd && mg !== "geen" && Number(mg) !== MAGAZIJN) { anderMag++; continue; }
      orders++;
      for (const r of (Array.isArray(o.products) ? o.products : [])) {
        if (r.partof_idorder_product) continue;   // onderdeel van een samengesteld product: telt via het hoofdproduct
        const code = String(r.productcode || "").trim(), a = (Number(r.amount) || 0) - (Number(r.amount_cancelled) || 0);
        if (!code || !(a > 0)) continue;
        const k = dag + "\t" + code;
        som.set(k, (som.get(k) || 0) + a);
      }
    }
    gedaan++;
    // nieuwste eerst en de hele pagina ouder dan het venster (Picqer negeert het datumfilter): verder terug heeft geen zin
    const nieuwsteEerst = Number(pagina[0]?.idorder) > Number(pagina[pagina.length - 1]?.idorder);
    if (pagina.length < 100 || (nieuwsteEerst && ouder === pagina.length)) klaar = true;
  }
  return {
    bron: "picqer-bestellingen", versie: 1, sinds, tot, opgehaald: new Date().toISOString(), orders, buiten, magazijnen, anderMag,
    rijen: [...som].map(([k, a]) => { const [d, c] = k.split("\t"); return [d, c, a]; }),
    volgende: klaar ? null : startOff + gedaan * 100,
    ...(onderbroken ? { onderbroken } : {}), ...(wachtSec ? { wachtSec } : {}), diag: diagNu(rd),
  };
}

// id → code/naam, een paar pagina's per aanroep (de app vraagt door tot volgende = null)
async function idIndex(soort: string, offsetTxt: string, paginasTxt: string | null, rd: Ronde) {
  const pad: Record<string, string> = { producten: "products", locaties: "locations", gebruikers: "users" };
  if (!pad[soort]) throw new Fout("Onbekende soort: " + soort, 400);
  const offset = Math.max(0, parseInt(offsetTxt || "0", 10) || 0);
  const n = aantalPaginas(paginasTxt, 10);
  const lijst: unknown[] = [];
  let volgende: number | null = offset, wachtSec: number | null = null;
  for (let p = 0; p < n; p++) {
    if (p > 0 && !tijdVoorPagina(rd)) break;
    const off = offset + p * 100;
    let pagina: any;
    try { pagina = await pqLicht(pad[soort] + "?offset=" + off, rd); }
    catch (e) { if (p === 0 || !(e instanceof LichtFout)) throw e; wachtSec = e.wachtSec; break; }
    const rij = Array.isArray(pagina) ? pagina : [];
    rij.forEach((x: any) => {
      if (soort === "producten") lijst.push([x.idproduct, x.productcode || ""]);
      else if (soort === "locaties") lijst.push([x.idlocation, x.name || ""]);
      else lijst.push([x.iduser, ((x.firstname || x.first_name || "") + " " + (x.lastname || x.last_name || "")).trim() || x.username || ""]);
    });
    volgende = rij.length < 100 ? null : off + 100;
    if (volgende === null) break;
  }
  return { soort, offset, volgende, lijst, ...(wachtSec ? { wachtSec } : {}), diag: diagNu(rd) };
}

// diagnose: één aanvraag, één pagina van de laatste 24 uur (Picqer-tijd, Amsterdam), zonder herhalen
async function historieTest(rd: Ronde) {
  const sinds = new Date(Date.now() - 864e5).toLocaleString("sv-SE", { timeZone: "Europe/Amsterdam" }).slice(0, 19);
  try {
    const r = await pqLicht("location-stock-history?sincedate=" + encodeURIComponent(sinds), rd, 1);
    const d = diagNu(rd);
    return { ok: true, picqerStatus: d.picqerStatus, ms: d.ms, aantal: Array.isArray(r) ? r.length : 0, retryAfter: d.retryAfter };
  } catch (e) {
    const d = diagNu(rd);
    return { ok: false, picqerStatus: d.picqerStatus, ms: d.ms, aantal: 0, retryAfter: d.retryAfter, fout: String((e as Error)?.message || e) };
  }
}

// de drie geschiedenis-acties: altijd JSON met CORS en diag, ook als alles misgaat; uiterlijk na 45 s (+2 s noodrem)
// fysieke picks (verkoop-gepickt, Daan 22-11): voorraadmutaties van het Hoofdmagazijn, picking min pickingrollback, per pickdag en idproduct.
// Onderdelen van sets tellen zo vanzelf mee (die worden gepickt), sets zelf niet. Alleen GET naar Picqer; geen gebruikers, redenen of klantgegevens.
// sinds/tot gaan als sincedate/untildate mee; de aanroeper loopt door met &offset= tot volgende = null.
// Met ids (max. 60): alleen de productcodes van die producten; wat niet op tijd lukt, komt niet terug en vraagt de aanroeper opnieuw.
async function gepickt(sindsTxt: string, totTxt: string, paginasTxt: string | null, offsetTxt: string | null, idsTxt: string | null, rd: Ronde) {
  if (idsTxt) {
    const ids = [...new Set(String(idsTxt).split(",").map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 60);
    if (!ids.length) throw new Fout("Geen producten gevraagd", 400);
    const codes: [number, string | null][] = [];
    for (const id of ids) {
      if (codes.length && !tijdVoorPagina(rd)) break;
      let p: any = null;
      try { p = await pqLicht("products/" + id, rd); }
      catch (e) {
        if (!(e instanceof LichtFout) || e.wacht) { if (!codes.length) throw e; break; }   // druk of tijd op: de rest in een volgende aanroep
        p = null;                                                                       // Picqer kent het product niet (meer)
      }
      codes.push([id, p && p.productcode ? String(p.productcode) : null]);
    }
    return { bron: "picqer-producten", codes, diag: diagNu(rd) };
  }
  if (!MOMENT.test(sindsTxt || "")) throw new Fout("Ongeldig moment (sinds)", 400);
  if (!MOMENT.test(totTxt || "")) throw new Fout("Ongeldig moment (tot)", 400);
  const sinds = volMoment(sindsTxt), tot = volMoment(totTxt), n = aantalPaginas(paginasTxt, 10);
  const startOff = Math.max(0, Math.floor((parseInt(offsetTxt || "0", 10) || 0) / 100) * 100);
  const pad = "stockhistory?idwarehouse=" + MAGAZIJN + "&sincedate=" + encodeURIComponent(sinds) + "&untildate=" + encodeURIComponent(tot);
  const som = new Map<string, number>();
  let gedaan = 0, regels = 0, klaar = false, onderbroken = "", wachtSec: number | null = null;
  for (let p = 0; p < n && !klaar; p++) {
    if (p > 0 && !tijdVoorPagina(rd)) { onderbroken = "tijd op na " + p + " pagina's"; break; }
    let pagina: any;
    try { pagina = await pqLicht(pad + "&offset=" + (startOff + p * 100), rd); }
    catch (e) {
      if (p === 0 || !(e instanceof LichtFout)) throw e;
      onderbroken = e.message; wachtSec = e.wachtSec; break;
    }
    if (!Array.isArray(pagina) || !pagina.length) { klaar = true; break; }
    for (const h of pagina) {
      const t = String(h.changed_at || "").replace("T", " ").slice(0, 19), ct = String(h.change_type || "");
      if (Number(h.idwarehouse) !== MAGAZIJN || t < sinds || t > tot) continue;
      if (ct !== "picking" && ct !== "pickingrollback") continue;
      const a = -(Number(h.stock_change) || 0);   // picking -5 = 5 gepickt; terugzetten +5 = 5 minder
      if (!a || !(Number(h.idproduct) > 0)) continue;
      const k = t.slice(0, 10) + "\t" + Number(h.idproduct);
      som.set(k, (som.get(k) || 0) + a);
      regels++;
    }
    gedaan++;
    if (pagina.length < 100) klaar = true;
  }
  return {
    bron: "picqer-voorraadmutaties", versie: 1, sinds, tot, opgehaald: new Date().toISOString(), regels,
    rijen: [...som].map(([k, a]) => { const [d, id] = k.split("\t"); return [d, Number(id), a]; }),
    volgende: klaar ? null : startOff + gedaan * 100,
    ...(onderbroken ? { onderbroken } : {}), ...(wachtSec ? { wachtSec } : {}), diag: diagNu(rd),
  };
}

async function licht(actie: string, url: URL, origin: string | null): Promise<Response> {
  const rd = nieuweRonde();
  const q = (k: string) => url.searchParams.get(k);
  let noodrem: number | undefined;
  try {
    const werk = actie === "historietest" ? historieTest(rd)
      : actie === "historielicht" ? historieLicht(q("sinds") || "", q("tot") || "", q("paginas"), q("idproduct"), rd, q("offset"))
      : actie === "bestellingen" ? bestellingen(q("sinds") || "", q("tot") || "", q("paginas"), q("offset"), rd, q("mag") === "1")
      : actie === "gepickt" ? gepickt(q("sinds") || "", q("tot") || "", q("paginas"), q("offset"), q("ids"), rd)
      : idIndex(q("soort") || "", q("offset") || "0", q("paginas"), rd);
    const rem = new Promise<never>((_, nee) => {
      noodrem = setTimeout(() => nee(new LichtFout("Tijd op: de functie stopt zelf na " + LICHT_BUDGET_MS / 1000 + " s", 503, true)), LICHT_BUDGET_MS + 2000);
    });
    return antwoord(await Promise.race([werk, rem]), 200, origin);
  } catch (e) {
    const f = e instanceof Fout ? e : new Fout(String((e as Error)?.message || e));
    const lf = e instanceof LichtFout ? e : null;
    return antwoord({ fout: f.message, status: f.status, soort: f.soort || "", wacht: lf ? lf.wacht : f.status !== 400, ...(lf && lf.wachtSec ? { wachtSec: lf.wachtSec } : {}), diag: diagNu(rd) }, f.status, origin);
  } finally { clearTimeout(noodrem); }
}


// ---------- lees: alleen-lezen doorgeefluik voor de containercontrole ----------
// Eén GET naar een vooraf toegestane Picqer-route (inkooporders, ontvangsten, productgegevens, voorraadhistorie, backorders).
// Geen orders of picklijsten (klantgegevens). Eén pagina per aanroep; de aanroeper loopt zelf door met &offset=.
const LEES_TEKENS = "[\\w=&.%:+,-]*";
const LEES_TOEGESTAAN: RegExp[] = [
  new RegExp("^purchaseorders(\\?" + LEES_TEKENS + ")?$"), /^purchaseorders\/\d+$/,
  new RegExp("^receipts(\\?" + LEES_TEKENS + ")?$"), /^receipts\/\d+$/,
  /^products\/\d+$/, /^products\/\d+\/(locations|warehouses)$/, new RegExp("^products\\?" + LEES_TEKENS + "$"),
  new RegExp("^stockhistory\\?" + LEES_TEKENS + "$"), new RegExp("^location-stock-history\\?" + LEES_TEKENS + "$"),
  new RegExp("^backorders(\\?" + LEES_TEKENS + ")?$"),
  /^locations\/\d+$/, /^users\/\d+$/, /^suppliers\/\d+$/,
];
async function lees(padTxt: string) {
  const pad = String(padTxt || "").trim().replace(/^\/+/, "");
  if (!pad || pad.length > 300 || pad.includes("..") || !LEES_TOEGESTAAN.some((re) => re.test(pad))) throw new Fout("Deze Picqer-route staat niet in de leeslijst", 400);
  return { pad, opgehaald: new Date().toISOString(), data: await pq(pad) };
}

// ---------- ingang ----------
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "GET") return antwoord({ fout: "Alleen lezen: deze functie accepteert alleen GET." }, 405, origin);
  // versie: zonder koppelcode en zonder Picqer, alleen welke versie en welke acties live staan
  if (new URL(req.url).searchParams.get("actie") === "versie") return antwoord({ versie: VERSIE, acties: ACTIES }, 200, origin);
  if (!BASIS || !SLEUTEL) return antwoord({ fout: "PICQER_DOMAIN of PICQER_KEY ontbreekt bij de Secrets in Supabase." }, 500, origin);
  if (!CODE && !DIENST) return antwoord({ fout: "IVOL_CODE ontbreekt bij de Secrets in Supabase." }, 500, origin);
  const dienst = (req.headers.get("x-ivol-dienst") || "").trim();
  const metDienst = !!DIENST && dienst === DIENST;   // servicesleutel van het project: kan de database toch al alles, dus geen extra rechten
  const metCode = !!CODE && (req.headers.get("x-ivol-code") || "").trim() === CODE;
  const beheer = (req.headers.get("x-ivol-beheer") || "").trim();   // alleen een token van een lid van dit Supabase-project
  const metToken = !metDienst && !metCode && !!beheer && await metBeheer(beheer);
  if (!metDienst && !metCode && !metToken) {
    return antwoord(beheer ? { fout: "Supabase-token geeft geen toegang tot de functie picqer van dit project.", code: "beheer" }
      : { fout: "Koppelcode klopt niet.", code: "koppelcode" }, 401, origin);
  }
  const url = new URL(req.url);
  const actie = url.searchParams.get("actie") || "status";
  if (metToken && !BEHEER_ACTIES.includes(actie)) return antwoord({ fout: "Deze actie mag niet met het Supabase-token.", code: "beheer" }, 403, origin);
  try {
    if (actie === "status") return antwoord(await bewaard("status", 60, status), 200, origin);
    if (actie === "vandaag") {
      const vers = url.searchParams.get("vers") === "1";
      if (vers) CACHE.delete("vandaag");
      return antwoord(await bewaard("vandaag", 45, vandaag), 200, origin);
    }
    if (actie === "producten") return antwoord(await producten(url.searchParams.get("ids") || ""), 200, origin);
    if (actie === "picklijst") return antwoord(await picklijst(url.searchParams.get("id") || ""), 200, origin);
    if (actie === "catalogus") return antwoord(await catalogus(url.searchParams.get("van") || "0"), 200, origin);
    if (actie === "locaties") return antwoord(await locaties(url.searchParams.get("ids") || ""), 200, origin);
    if (actie === "ontvangsten") return antwoord(await ontvangsten(url.searchParams.get("refs") || ""), 200, origin);
    if (actie === "keten") return antwoord(await keten(url.searchParams.get("sinds") || ""), 200, origin);
    if (actie === "ontvangstenlijst") return antwoord(await ontvangstenLijst(url.searchParams.get("sinds") || ""), 200, origin);
    if (actie === "verplaatsingen") return antwoord(await verplaatsingen(url.searchParams.get("sinds") || "", url.searchParams.get("tot") || ""), 200, origin);
    if (actie === "historielicht" || actie === "idindex" || actie === "historietest" || actie === "bestellingen" || actie === "gepickt") return await licht(actie, url, origin);
    if (actie === "mutaties") return antwoord(await mutaties(url.searchParams.get("sinds") || ""), 200, origin);
    if (actie === "locatielijst") return antwoord(await locatielijst(url.searchParams.get("van") || "0"), 200, origin);
    if (actie === "niveaus") return antwoord(await niveaus(url.searchParams.get("ids") || ""), 200, origin);
    if (actie === "lees") return antwoord(await lees(url.searchParams.get("pad") || ""), 200, origin);
    return antwoord({ fout: "Onbekende actie: " + actie, soort: "onbekende-actie", versie: VERSIE }, 400, origin);
  } catch (e) {
    const f = e instanceof Fout ? e : new Fout(String((e as Error)?.message || e));
    return antwoord({ fout: f.message, ...(f.soort ? { soort: f.soort } : {}) }, f.status, origin);
  }
});
