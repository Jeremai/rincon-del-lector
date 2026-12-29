// El Rincón del Lector: buscador de libros (Google Books + Hardcover)
// Las claves se leen de los secretos GOOGLE_BOOKS_KEY y HARDCOVER_TOKEN. Solo responde a personas con cuenta.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clave = (n: string) => (Deno.env.get(n) || "").trim();
const pedir = async (u: string, o: any = {}) => { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); };
const lista = (x: any): any[] => { if (typeof x === "string") { try { x = JSON.parse(x); } catch { return []; } } return Array.isArray(x) ? x : []; };
const obj = (x: any): any => { if (typeof x === "string") { try { x = JSON.parse(x); } catch { return {}; } } return x || {}; };
const foto = (x: any) => { const u = obj(x).url || ""; return /^https:\/\//.test(u) ? u : ""; };

// ---------- Google Books
const isbn13 = (l: any) => lista(l).find((i) => i.type === "ISBN_13")?.identifier || lista(l).find((i) => i.type === "ISBN_10")?.identifier || "";
async function google(q: string, extra = "", max = 20) {
  const k = clave("GOOGLE_BOOKS_KEY"); if (!k) return null;
  const d = await pedir(`https://www.googleapis.com/books/v1/volumes?country=ES&printType=books&maxResults=${max}${extra}&q=${encodeURIComponent(q)}&key=${k}`);
  return lista(d.items).map((v) => { const i = v.volumeInfo || {}; return { isbn: isbn13(i.industryIdentifiers), title: i.title || "", author: lista(i.authors).slice(0, 3).join(", "), generos: lista(i.categories).join(" "), pages: i.pageCount || 0, year: +String(i.publishedDate || "").slice(0, 4) || 0, syn: i.description || "", cover: (i.imageLinks?.thumbnail || "").replace(/^http:/, "https:").replace("&edge=curl", ""), idioma: i.language || "", editorial: i.publisher || "", src: "google" }; });
}

// ---------- Hardcover
async function hc(query: string, variables: any) {
  const t = clave("HARDCOVER_TOKEN").replace(/^Bearer\s+/i, "");
  const d = await pedir("https://api.hardcover.app/v1/graphql", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "ElRinconDelLector/1.0 (uso privado)", authorization: "Bearer " + t }, body: JSON.stringify({ query, variables }) });
  if (d.errors) throw new Error("Hardcover: " + d.errors[0]?.message); return d.data;
}
const autores = (x: any) => lista(x).filter((c) => !c.contribution || /author|autor/i.test(c.contribution)).map((c) => c.author?.name).filter(Boolean).slice(0, 3).join(", ");
const generos = (x: any) => lista(obj(x).Genre).map((t) => t.tag || t).slice(0, 8).join(" ");
const serie = (x: any) => { const f = obj(x), s = f.series || {}; return s.name ? { saga: s.name, n: +f.position || 0, serie: s.id || 0 } : {}; };
async function enEspanol(ids: number[]) { // título, ISBN y portada de la edición española más leída
  const m = new Map(); if (!ids.length) return m;
  try { const d = await hc(`query($ids:[Int!]!){editions(where:{book_id:{_in:$ids},language:{code2:{_eq:"es"}}},order_by:{users_count:desc},limit:200){book_id title isbn_13 pages cached_image}}`, { ids });
    for (const e of lista(d.editions)) { const y = m.get(e.book_id); if (!y) m.set(e.book_id, { ...e }); else for (const k of ["isbn_13", "pages"]) y[k] ||= e[k]; } } catch (e) { console.warn(String(e)); }
  return m;
}
const conEs = (b: any, e: any) => ({ ...b, title: e?.title || b.title, isbn: e?.isbn_13 || b.isbn || "", pages: e?.pages || b.pages || 0, cover: foto(e?.cached_image) || b.cover, idioma: e ? "es" : "" });
async function hcBuscar(q: string) {
  const d = await hc(`query($q:String!){search(query:$q,query_type:"Book",per_page:10,page:1){ids results}}`, { q });
  const docs = lista(obj(d.search?.results).hits).map((h) => h.document).filter(Boolean), es = await enEspanol(docs.map((b) => +b.id).filter(Boolean));
  return docs.map((b) => conEs({ title: b.title || "", author: lista(b.author_names).slice(0, 2).join(", "), generos: lista(b.genres).join(" "), pages: b.pages, year: b.release_year || 0, syn: b.description || "", cover: foto(b.image), ...serie({ ...obj(b.featured_series), position: obj(b.featured_series).position ?? b.featured_series_position }), src: "hardcover" }, es.get(+b.id)));
}
async function hcIsbn(i: string) {
  const d = await hc(`query($i:String!){editions(where:{isbn_13:{_eq:$i}},limit:1){title pages publisher{name} cached_image cached_contributors book{id title description release_year cached_contributors cached_tags cached_image cached_featured_series}}}`, { i });
  const e = lista(d.editions)[0]; if (!e) return []; const b = e.book || {};
  return [{ isbn: i, editorial: e.publisher?.name || "", title: e.title || b.title || "", author: autores(b.cached_contributors) || autores(e.cached_contributors), generos: generos(b.cached_tags), pages: e.pages || 0, year: b.release_year || 0, syn: b.description || "", cover: foto(e.cached_image) || foto(b.cached_image), ...serie(b.cached_featured_series), src: "hardcover" }];
}
async function hcEdiciones(q: string) { // todas las ediciones en español de un libro, con su editorial
  const s = await hc(`query($q:String!){search(query:$q,query_type:"Book",per_page:3,page:1){ids}}`, { q }), ids = lista(s.search?.ids).map(Number).filter(Boolean); if (!ids.length) return [];
  const d = await hc(`query($ids:[Int!]!){editions(where:{book_id:{_in:$ids},language:{code2:{_eq:"es"}}},order_by:{users_count:desc},limit:80){title isbn_13 pages release_year publisher{name} cached_image cached_contributors book{cached_contributors}}}`, { ids });
  return lista(d.editions).map((e) => ({ isbn: e.isbn_13 || "", title: e.title || "", author: autores(e.book?.cached_contributors) || autores(e.cached_contributors), editorial: e.publisher?.name || "", pages: e.pages || 0, year: e.release_year || 0, cover: foto(e.cached_image), idioma: "es", src: "hardcover" }));
}
async function hcSaga({ serie: id, isbn, titulo, autor, saga }: any) {
  id = +id || 0;
  if (!id && isbn) id = (await hcIsbn(isbn))[0]?.serie || 0;
  if (!id && titulo) id = (await hcBuscar(`${titulo} ${autor || ""}`.trim())).find((b: any) => b.serie)?.serie || 0;
  if (!id && saga) { const d = await hc(`query($q:String!){search(query:$q,query_type:"Series",per_page:3,page:1){ids}}`, { q: saga }); id = +lista(d.search?.ids)[0] || 0; }
  if (!id) return [];
  const d = await hc(`query($id:Int!){series_by_pk(id:$id){name book_series(order_by:{position:asc},limit:200){position book{id title release_year users_count compilation cached_image cached_contributors canonical{id title release_year users_count compilation cached_image cached_contributors}}}}}`, { id });
  const m = new Map(); // un libro por número entero, el más leído; fuera recopilaciones
  for (const x of lista(d.series_by_pk?.book_series)) { const b = x.book?.canonical || x.book, n = +x.position; if (!b || !(n > 0) || n % 1 || b.compilation) continue; if (!m.has(n) || m.get(n).users_count < b.users_count) m.set(n, b); }
  const v = [...m.entries()].slice(0, 80), es = await enEspanol(v.map(([, b]) => b.id));
  return v.map(([n, b]) => conEs({ title: b.title || "", author: autores(b.cached_contributors), year: b.release_year || 0, syn: "", generos: "", cover: foto(b.cached_image), saga: d.series_by_pk.name, n, serie: id, src: "hardcover" }, es.get(b.id)));
}

// ---------- Comic Vine: portadas de cómics de grapa (clave gratuita COMICVINE_KEY, opcional)
const llano = (t: any) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function comicVine(serie: string, nums: number[]) {
  const k = clave("COMICVINE_KEY"); if (!k) return null;
  const cv = (r: string, q: any) => pedir(`https://comicvine.gamespot.com/api/${r}/?` + new URLSearchParams({ api_key: k, format: "json", ...q }), { headers: { "User-Agent": "ElRinconDelLector/1.0 (uso privado)" } }).then((d) => { if (d.status_code !== 1) throw new Error("Comic Vine: " + d.error); return lista(d.results); });
  const max = Math.max(...nums), n = llano(serie), es = (v: any) => /espa[nñ]a|spain|ecc|planeta|norma/i.test(v.publisher?.name || "") ? 1 : 0;
  const vols = (await cv("search", { resources: "volume", query: serie, limit: "40", field_list: "id,name,start_year,publisher,count_of_issues" })).filter((v) => llano(v.name) === n)
    .sort((a, b) => (+(b.count_of_issues >= max) - +(a.count_of_issues >= max)) || es(b) - es(a) || (+b.start_year || 0) - (+a.start_year || 0)).slice(0, 2);
  const m = new Map();
  for (const v of vols) { if (nums.every((x) => m.has(x))) break;
    for (const i of await cv("issues", { filter: "volume:" + v.id, limit: "100", field_list: "issue_number,image,site_detail_url" })) { const x = +i.issue_number, c = i.image?.medium_url || i.image?.small_url || ""; if (nums.includes(x) && !m.has(x) && /^https:/.test(c)) m.set(x, { n: x, cover: c, url: i.site_detail_url || "" }); } }
  return [...m.values()];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const aut = req.headers.get("authorization") || "", ap = req.headers.get("apikey") || "";
    const u = await fetch(clave("SUPABASE_URL") + "/auth/v1/user", { headers: { authorization: aut, apikey: ap } });
    if (!u.ok || !(await u.json())?.id) return json({ error: "Hace falta una cuenta" }, 401);
    const p = await req.json(), corto = (x: any, n = 200) => String(x || "").slice(0, n), tengoHc = !!clave("HARDCOVER_TOKEN"), fuentes: any = {};
    const usar = async (n: string, f: () => Promise<any>) => { try { const r = await f(); fuentes[n] = r === null ? "sin clave" : "bien"; return r || []; } catch (e) { console.error(n, String(e)); fuentes[n] = "error"; return []; } };
    const h = (f: () => Promise<any>) => usar("hardcover", () => tengoHc ? f() : Promise.resolve(null));
    if (p.tipo === "saga") return json({ hardcover: await h(() => hcSaga({ serie: p.serie, isbn: corto(p.isbn, 13), titulo: corto(p.titulo), autor: corto(p.autor), saga: corto(p.saga) })), google: [], fuentes });
    if (p.tipo === "comic") { const s = corto(p.serie, 120), nums = lista(p.numeros).map(Number).filter((x) => x > 0 && x < 10000).slice(0, 100); return json({ comic: s.length > 1 && nums.length ? await usar("comicvine", () => comicVine(s, nums)) : [], google: [], hardcover: [], fuentes, v: 3 }); }
    if (p.tipo === "ediciones") { const t = corto(p.titulo).replace(/"/g, ""), a = corto(p.autor, 80).replace(/"/g, ""); if (t.length < 2) return json({ google: [], hardcover: [], fuentes, v: 2 });
      const [g, c] = await Promise.all([usar("google", () => google(`intitle:"${t}"` + (a ? ` inauthor:"${a}"` : ""), "&langRestrict=es", 40)), h(() => hcEdiciones(`${t} ${a}`.trim()))]); return json({ google: g, hardcover: c, fuentes, v: 2 }); }
    const i = corto(p.isbn, 13), q = corto(p.q).trim();
    if (/^97[89]\d{10}$/.test(i)) { const [g, c] = await Promise.all([usar("google", () => google("isbn:" + i)), h(() => hcIsbn(i))]); return json({ google: g.slice(0, 1), hardcover: c, fuentes }); }
    if (q.length < 2) return json({ google: [], hardcover: [], fuentes });
    const [g, c] = await Promise.all([usar("google", async () => { const r = await google(q, "&langRestrict=es"); return r && r.length < 4 ? [...r, ...(await google(q))!] : r; }), h(() => hcBuscar(q))]);
    return json({ google: g, hardcover: c, fuentes });
  } catch (e) { console.error(String(e)); return json({ error: "No se ha podido buscar" }, 500); }
});
