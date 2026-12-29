// Búsqueda de libros (Google Books y Hardcover a través de la función «catalogo» de Supabase, y Open Library) y lector de códigos
window.CATALOGO = (() => {
  // «juvenile fiction» no dice nada: Google llama así a casi toda la fantasía para jóvenes. Lo que no tiene categoría clara va a Varios
  const GEN = [[/\bmanga\b|sh[oō]nen|sh[oō]jo|seinen|josei/i, 'Manga'], [/\bcomics\b|comic (book|strip)|graphic novel|novelas? gr[aá]fica|cómics?(?![a-z])|historieta/i, 'Cómic'], [/fantas|magic|wizard|dragon|vampir/i, 'Fantasía'], [/science fiction|ciencia ficci|dystop|distop/i, 'Ciencia ficción'], [/myster|detective|crime|thriller|misterio|polic[ií]a|suspens/i, 'Misterio'], [/horror|terror|ghost/i, 'Terror'], [/romance|love stories|romántic|novela rosa/i, 'Romance'], [/adventure|aventura|sea stories/i, 'Aventuras'], [/\bhistory\b|biograph|philosoph|psycholog|self-help|essays|\bscience\b(?! fiction)|\bhistoria\b|ensayo|filosof|biograf/i, 'Ensayo'], [/\bfiction\b|\bficci[oó]n\b|literary|narrativa/i, 'Narrativa']];
  const sinJuv = t => String(t || '').replace(/(juvenile|young adult|children'?s) *(non)?fiction|ficci[oó]n juvenil/ig, ' ');
  const genero = t => (GEN.find(g => g[0].test(sinJuv(t))) || [0, 'Varios'])[1];
  const generos = t => GEN.map(([r, n]) => [sinJuv(t).search(r), n]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const isbn = s => { s = String(s).replace(/[\s-]/g, '').toUpperCase(); if (/^\d{9}[\dX]$/.test(s)) { const b = '978' + s.slice(0, 9); return b + (10 - [...b].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10) % 10; } return /^97[89]\d{10}$/.test(s) && [...s].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10 === 0 ? s : ''; };
  const pedir = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } };
  const texto = h => { const d = new DOMParser().parseFromString(String(h || ''), 'text/html'); return d.body.textContent.trim().slice(0, 6000); };
  // «Temor a la luz / Fear of Light» → «Temor a la luz»; «Black Bird Academy 2: Temor a la luz» → «Temor a la luz»
  const limpios = new Map();
  const limpio = (t, saga = '') => { const k = t + '|' + saga; if (limpios.has(k)) return limpios.get(k); let x = String(t || '').trim(); const p = x.split(/\s+\/\s+/).filter(Boolean);
    if (p.length === 2) { const i = p.findIndex(y => enEspanol(y)), otro = p[1 - i]; if (i >= 0 && !enEspanol(otro) && cuenta(otro, ING)) x = p[i]; } // dos obras en un tomo se quedan como están
    if (saga) { const m = x.match(/^(.+?)[\s,]+(?:n[º.°]\s*|vol\.?\s*|libro\s+)?\d{1,2}\s*[:.–-]\s*(.{3,})$/i); if (m && plano(m[1]) === plano(saga)) x = m[2]; }
    limpios.set(k, x); return x; };
  const libro = o => { const b = { id: NUBE.uuid(), isbn: '', title: '', author: '', saga: '', n: 0, genre: 'Varios', pages: 250, year: '', syn: '', cover: '', src: '', ...o }; b.title = limpio(b.title, b.saga); return b; };
  // «Título (Saga, 3)» o «Título (Saga 3)»
  const partir = t => { const m = String(t || '').match(/^(.*?)\s*\((.+?)[\s,#:nº.-]*(\d{1,2})\)\s*$/i); return m && /[a-zà-ÿ]{2}/i.test(m[2]) ? { title: m[1].trim(), saga: m[2].replace(/^(serie|saga|colección)\s+/i, '').trim(), n: +m[3] } : { title: String(t || '').trim() }; };
  let fuentes = {};
  // «Fairy Tail 11», «Fairy Tail nº 01/63», «Fairy Tail, Vol. 3»: la serie y el número salen del propio título
  const tomos = new Map(), tomo = t => { t = String(t || '').trim(); if (tomos.has(t)) return tomos.get(t);
    const m = t.match(/^(.*?[a-zà-ÿ\u3040-\u9fff!?].*?)(?:[\s,.:;–-]+|(?=\())\(?((?:n[º°]|n\.[º°]?|no\.|n[uú]m(?:ero)?\.?|vol(?:umen|ume)?\.?|tomo|t\.?(?=\d)|#)\s*)?0*(\d{1,3})\)?(?:\s*(?:\/|de)\s*\d{1,3})?(?:\s*\([^)]*\))?(?:\s*[:–-]\s+(.+))?$/i);
    const o = m && +m[3] > 0 ? { saga: m[1].replace(/[\s,.:;–-]+$/, ''), n: +m[3], claro: !!m[2] || /\/\s*\d+/.test(t) } : null; tomos.set(t, o); return o; };
  const deNube = b => { const p = b.saga ? { title: String(b.title).replace(/\s*\([^)]*\d+\)\s*$/, '').trim() } : partir(b.title); return libro({ ...p, ed: b.editorial || '', gen: b.generos || '', isbn: isbn(b.isbn || ''), author: b.author || '', saga: b.saga || p.saga || '', n: b.saga ? +b.n || 0 : p.n || 0, genre: genero(b.generos), pages: b.pages || 250, year: b.year || '', syn: texto(b.syn), cover: /^https:/.test(b.cover || '') ? b.cover : '', src: b.src + (b.serie ? '|serie:' + b.serie : ''), p0: !b.pages, es: b.idioma === 'es' }); };
  const nube = async p => { const d = await NUBE.catalogo(p); fuentes = d.fuentes || {}; return { g: (d.google || []).map(deNube), h: (d.hardcover || []).map(deNube), v: d.v || 1 }; };
  const serie = b => (String(b.src || '').match(/serie:(Q?\d+)/) || [])[1] || 0, mano = b => /\|mano/.test(b.src || '');
  const tapa = i => `https://covers.openlibrary.org/b/id/${i}-L.jpg`;
  const deOL = d => { const e = d.editions?.docs?.[0] || {}; return libro({ ...partir(e.title || d.title), isbn: (e.isbn || []).map(isbn).find(Boolean) || '', author: (d.author_name || []).slice(0, 2).join(', '), genre: genero((d.subject || []).slice(0, 25).join(' ')), pages: d.number_of_pages_median || 250, year: d.first_publish_year || '', cover: e.cover_i || d.cover_i ? tapa(e.cover_i || d.cover_i) : '', src: 'openlibrary', obra: d.key, es: !!e.language?.includes('spa') }); };
  const ol = async q => ((await pedir(`https://openlibrary.org/search.json?lang=es&limit=15&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,editions,editions.title,editions.isbn,editions.cover_i,editions.language&q=${encodeURIComponent(q)}`)).docs || []).map(deOL);
  const olIsbn = async n => { const d = (await pedir(`https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:${n}`))['ISBN:' + n]; return d ? [libro({ ...partir(d.title), isbn: n, author: (d.authors || []).map(a => a.name).join(', '), genre: genero((d.subjects || []).map(s => s.name).join(' ')), pages: d.number_of_pages || 250, year: +(String(d.publish_date || '').match(/\d{4}/) || [''])[0] || '', cover: d.cover?.large ? d.cover.large.replace(/^http:/, 'https:') : '', src: 'openlibrary' })] : []; };
  const clave = b => (b.title + '|' + b.author.split(',')[0]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9|]/g, '');
  // cómics y revistas de grapa: 977 + ISSN de la serie, y al lado dos o cinco cifras con el número
  // y mangas y cómics antiguos: un código de producto cualquiera (84…) que solo vale si trae al lado las cifras del número
  const issn = s => { const m = String(s).replace(/[\s+-]/g, '').match(/^(\d{13})(\d{5}|\d{2})?$/); if (!m || /^97[89]/.test(m[1]) || [...m[1]].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10) return null; const rev = m[1].startsWith('977'), clave = rev ? m[1].slice(3, 10) : m[1]; return rev || m[2] || SERIES[clave] ? { ean: m[1], clave, n: +m[2] || 0 } : null; };
  const SERIES = { 3081286: ['Absolute Batman', 'Scott Snyder, Nick Dragotta', 'Cómic'], 8480002185189: ['One Piece', 'Eiichiro Oda', 'Manga'], 3081289: ['Absolute Wonder Woman', 'Kelly Thompson, Hayden Sherman', 'Cómic'] };
  // qué es según Wikidata (manga, cómic o libro) y de qué género; solo si coincide el autor
  const sinEdicion = t => String(t || '').split(/[:(]/)[0].replace(/\b(kanzenban|tankobon|bunko|omnibus|integral|deluxe|maximum|ultimate|perfect|big|box ?set|cofre|pack|tomo|libro|edici[oó]n|ed\.?|coleccionista|definitiva|especial|aniversario|\d+ en \d+|vol(umen)?\.?|n[º.°]|n[uú]m(ero)?\.?|#)(?=\s|\d|$)/gi, ' ').replace(/[\s,.-]*\d+\s*$/, '').replace(/\s+/g, ' ').trim();
  async function queEs(b) { if (/kanzenban|tankobon/i.test(b.title + ' ' + b.saga)) return { tipo: 'Manga', generos: [] };
    const ap = plano((b.author || '').split(',')[0]).split(' ').filter(x => x.length > 2), pr = [...new Set([b.saga, sinEdicion(b.saga), sinEdicion(b.title)].filter(x => x && x.length > 1))], p = sinEdicion(b.saga || b.title).split(' '); for (let k = p.length - 1; k > 1 && k > p.length - 4; k--) pr.push(p.slice(0, k).join(' '));
    for (const t of new Set(pr)) { const o = await queEsUno(t, ap); if (o) return o; } return null; }
  async function queEsUno(t, ap) { const cand = new Map(), igual = new Set();
    for (const x of (await wd({ action: 'wbsearchentities', type: 'item', language: 'es', uselang: 'es', limit: '10', search: t })).search || []) { const d = x.description || ''; if (/pel[ií]cula|film|televisi|anime|videojuego|video game|personaje|character|[aá]lbum|canci[oó]n/i.test(d) && !/\bmanga (creado|escrito|de)\b|serie de manga/i.test(d)) continue; cand.set(x.id, d); if (plano(x.match?.text || x.label) === plano(t)) igual.add(x.id); }
    const ids = [...cand.keys()]; if (!ids.length) return null; const f = await fichas(ids, 'claims'), quien = i => [...refs(f[i], 'P50'), ...refs(f[i], 'P170')], au = await fichas([...new Set(ids.flatMap(quien))].slice(0, 50), 'labels');
    const tipo = i => { const d = cand.get(i), c = refs(f[i], 'P31'), es = (r, q) => r.test(d) || c.some(x => q.includes(x)); return es(/\bmanga\b/i, ['Q21198342', 'Q8274', 'Q21202185']) ? 'Manga' : es(/c[oó]mic|historieta|novela gr[aá]fica|graphic novel/i, ['Q1004', 'Q14406742', 'Q725377', 'Q838795']) ? 'Cómic' : es(/novela|\bnovels?\b|\blibros?\b|\bbooks?\b|trilog/i, ['Q7725634', 'Q47461344', 'Q8261', 'Q1667921', 'Q277759', 'Q747381', 'Q104213567']) ? 'libro' : ''; };
    const suyo = i => { const n = (plano(cand.get(i)) + ' ' + quien(i).map(a => plano(nombre(au[a]) + ' ' + nombreI(au[a]))).join(' ')).split(' '); return ap.length && n.includes(ap.at(-1)) || ap.length > 1 && ap.every(x => n.includes(x)) || ap.length > 1 && n.includes(ap[0]) && igual.has(i); };
    let l = ids.filter(i => suyo(i) && tipo(i)); // manda la primera obra que coincide en autor; sin autor claro, un manga o cómic que se llame igual y sea el único
    if (!l.length) { const y = ids.filter(i => igual.has(i) && tipo(i)); if (y.length && y.every(i => tipo(i) !== 'libro') && (!ap.length || t.includes(' '))) l = y; } if (!l.length) return null;
    const gs = [...new Set(l.flatMap(i => refs(f[i], 'P136')))].slice(0, 20), gn = gs.length ? await fichas(gs, 'labels') : {}; l.sort((a, c) => igual.has(c) - igual.has(a)); return { tipo: tipo(l[0]), generos: gs.flatMap(g => generos(nombre(gn[g]) + ' ' + nombreI(gn[g])).slice(0, 1)) }; }
  // la categoría se decide entre todas las fuentes, sin mezclar una novela con su adaptación al cómic
  async function generoDe(b) { const ap = plano((b.author || '').split(',')[0]).split(' ').at(-1), adapta = t => /novela gr[aá]fica|graphic novel|\bmanga\b|c[oó]mic|colorear|coloring/i.test(t), sg = plano(b.saga || '');
    const [w, i, q] = await Promise.all([queEs(b).catch(() => null), b.isbn ? nube({ isbn: b.isbn }).catch(() => null) : null, nube({ q: `${b.title} ${(b.author || '').split(',')[0]}`.slice(0, 190) })]);
    const v = [...(i ? [...i.h, ...i.g].map(y => [y, 3]) : []), ...[...q.h, ...q.g].filter(y => (!ap || plano(y.author).split(' ').includes(ap)) && (mismoTitulo(y.title, b.title, b.saga) || (sg && plano(y.title).startsWith(sg))) && adapta(y.title) === adapta(b.title)).slice(0, 6).map(y => [y, 1])].map(([y, p]) => [generos(y.gen), p, y]).filter(x => x[0].length);
    const dib = x => x[0].some(g => g === 'Manga' || g === 'Cómic'), suma = l => l.reduce((a, x) => a + x[1], 0), sd = suma(v.filter(dib));
    if (w?.tipo === 'Manga' || w?.tipo === 'Cómic') return w.tipo;
    if (w?.tipo !== 'libro' && sd && sd >= suma(v) / 2) return v.some(x => x[0].includes('Manga') || /manga|ivrea|milky way|kamite|arechi|tomodomo/i.test(x[2].ed)) ? 'Manga' : 'Cómic';
    const m = {}, mas = (g, p) => { if (g !== 'Manga' && g !== 'Cómic') m[g] = (m[g] || 0) + p * (g === 'Narrativa' ? .02 : 1); };
    for (const [l, p] of v) l.filter(g => g !== 'Manga' && g !== 'Cómic').forEach((g, k) => mas(g, p / (1 + k * .6))); for (const g of w?.generos || []) mas(g, 2); return Object.entries(m).sort((a, c) => c[1] - a[1])[0]?.[0] || 'Varios'; }
  // junta la misma obra de varias fuentes: manda la primera y las demás rellenan lo que falte
  const sumar = (a, b) => { for (const k of ['isbn', 'cover', 'author', 'year', 'obra']) if (!a[k]) a[k] = b[k]; if (b.syn && ((!sinopsisEs(a.syn) && sinopsisEs(b.syn)) || (a.syn.length < 80 && b.syn.length > a.syn.length && sinopsisEs(b.syn) >= sinopsisEs(a.syn)))) a.syn = b.syn; a.es ||= b.es; if (!a.saga && b.saga) { a.saga = b.saga; a.n = b.n; } if (!serie(a) && serie(b)) a.src += '|serie:' + serie(b); if (b.genre === 'Manga' || a.genre === 'Varios' || (a.genre === 'Narrativa' && b.genre !== 'Varios')) a.genre = b.genre; if (a.p0 && !b.p0) { a.pages = b.pages; a.p0 = false; } };
  const juntar = l => { const o = [], ci = new Map(), cc = new Map(); for (const b of l) { if (!b.title) continue; const y = (b.isbn && ci.get(b.isbn)) || cc.get(clave(b)), a = y || b; if (y) sumar(y, b); else o.push(b); if (b.isbn) ci.set(b.isbn, a); cc.set(clave(b), a); } return o; };
  async function buscar(q) { const n = isbn(q), [c, o] = await Promise.allSettled([nube(n ? { isbn: n } : { q }), n ? olIsbn(n) : ol(q)]); if (c.status === 'rejected') console.warn('catalogo', c.reason?.message);
    if (c.status === 'rejected' && o.status === 'rejected') throw o.reason;
    const { g, h } = c.value || { g: [], h: [] }, l = o.value || [];
    if (n) { const v = [...g, ...h, ...l].filter(b => b.title); if (!v.length) return []; v.slice(1).forEach(b => sumar(v[0], b)); v[0].isbn = n; return [v[0]]; }
    return juntar([...g, ...h, ...l]).slice(0, 30); }
  // ---------- todo en español
  const cuenta = (t, l) => plano(t).split(' ').filter(x => l.includes(x)).length, ESP = 'el la los las de del que y en un una con por para su se no es al como'.split(' '), ING = 'the of and to in a is his her with for that on as he she from'.split(' ');
  const sinopsisEs = t => !t || cuenta(t, ESP) >= cuenta(t, ING);
  const espanol = b => !!b.es || /^978(84|950|987|956|958|968|970|607|612|9974|980|9942|9978)/.test(b.isbn || '') || (enEspanol(b.title) && sinopsisEs(b.syn));

  // ---------- sagas en Wikidata, con nombres y títulos en español
  const wd = p => pedir('https://www.wikidata.org/w/api.php?format=json&origin=*&' + new URLSearchParams(p));
  const fichas = async (ids, props) => { const o = {}; for (let i = 0; i < ids.length; i += 50) Object.assign(o, (await wd({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props, languages: 'es|en|mul' })).entities); return o; };
  const valor = c => c?.mainsnak?.datavalue?.value, refs = (e, p) => (e?.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(c => valor(c)?.id).filter(Boolean), nombre = e => e?.labels?.es?.value || '', nombreI = e => e?.labels?.en?.value || e?.labels?.mul?.value || '';
  const ordinal = (e, s) => { const c = (e.claims?.P179 || []).find(x => valor(x)?.id === s), q = c?.qualifiers?.P1545?.[0]?.datavalue?.value; return /^\d+$/.test(q || '') ? +q : 0; };
  const sagasWd = new Map();
  async function librosWd(s, nom) { if (sagasWd.has(s)) return sagasWd.get(s);
    const l = (await wd({ action: 'query', list: 'search', srlimit: '50', srsearch: 'haswbstatement:P179=' + s })).query?.search || [], f = await fichas(l.map(x => x.title), 'labels|claims'), m = new Map();
    for (const e of Object.values(f)) { const n = ordinal(e, s); if (!n || !refs(e, 'P50').length || refs(e, 'P31').some(x => ['Q3331189', 'Q11424', 'Q7889'].includes(x))) continue; const t = nombre(e) || nombreI(e); if (!t) continue; const y = m.get(n); if (!y || (!y.es && nombre(e))) m.set(n, { n, title: t, en: nombreI(e), es: !!nombre(e) || enEspanol(t), year: +(valor(e.claims.P577?.[0])?.time || '').slice(1, 5) || '', aut: refs(e, 'P50')[0] }); }
    const v = [...m.values()].sort((a, b) => a.n - b.n), na = await fichas([...new Set([s, ...v.map(x => x.aut)])], 'labels'); for (const x of v) x.author = nombre(na[x.aut]) || nombreI(na[x.aut]);
    const o = { serie: s, es: !!(nombre(na[s]) || na[s]?.labels?.mul), saga: (nombre(na[s]) || nom || nombreI(na[s])).replace(/\s*\((serie|saga|novelas?|libros?).*\)$/i, ''), l: v }; sagasWd.set(s, o); return o; }
  async function sagaWd(b) { const s0 = serie(b); if (/^Q/.test(s0)) { const o = await librosWd(s0); return { ...o, n: b.n }; }
    const t = b.title.split(/[:(]/)[0].trim(), ap = plano((b.author || '').split(',')[0]).split(' ').at(-1); if (!t || !ap) return null;
    for (const x of [[t, 'es'], [t, 'en'], [t.replace(/^.{2,40}? y (?=(el|la|los|las) )/i, ''), 'es']].filter((x, i) => i < 2 || x[0] !== t)) {
      const ids = ((await wd({ action: 'wbsearchentities', type: 'item', language: x[1], uselang: 'es', limit: '6', search: x[0] })).search || []).map(y => y.id); if (!ids.length) continue;
      const f = await fichas(ids, 'claims'), c = ids.map(i => f[i]).filter(e => refs(e, 'P179').length && refs(e, 'P50').length); if (!c.length) continue; const na = await fichas([...new Set(c.flatMap(e => refs(e, 'P50')))], 'labels');
      const e = c.find(e => refs(e, 'P50').some(a => plano(nombre(na[a]) + ' ' + nombreI(na[a])).split(' ').includes(ap))); if (!e) continue;
      const ss = refs(e, 'P179'), s = ss.find(i => ordinal(e, i)) || ss[0], o = await librosWd(s); if (o.l.length > 1 && o.saga) return { ...o, n: ordinal(e, s) }; } return null; }
  const mismoTitulo = (a, b, saga) => { const s = plano(saga), f = t => plano(String(t).split(/[:(]/)[0]).replace(/^(the|a|an|el|la|los|las|un|una) /, ''), corto = t => s && t.startsWith(s + ' ') ? t.slice(s.length + 1).replace(/^(y|and) /, '').replace(/^(the|el|la|los|las) /, '') : t; const x = f(a), y = f(b); return !!x && !!y && (x === y || corto(x) === corto(y)); };
  const comoLibro = (x, s) => libro({ title: x.title, author: x.author, saga: s.saga, n: x.n, year: x.year, src: 'wikidata2|serie:' + s.serie, es: x.es, p0: true });
  // manda Wikidata, que está en español, y Hardcover rellena portadas y números que falten
  async function saga(p) { const [w, h] = await Promise.all([sagaWd({ title: p.titulo || '', author: p.autor || '', src: /^Q/.test(p.serie || '') ? 'x|serie:' + p.serie : '', n: 0 }).catch(() => null), nube({ tipo: 'saga', ...p, serie: /^Q/.test(p.serie || '') ? 0 : +p.serie || 0 }).then(x => x.h).catch(() => [])]);
    // cada fuente numera a su manera (los relatos cuentan o no): portada, ISBN y páginas se emparejan por título, nunca solo por número
    const m = new Map(), usados = new Set(); if (!w) for (const b of h) m.set(b.n, b); else {
      const pares = new Map(); for (const x of w.l) { const y = h.find(b => !usados.has(b) && mismoTitulo(b.title, x.title, p.saga || w.saga)) || h.find(b => !usados.has(b) && x.en && mismoTitulo(b.title, x.en, p.saga || w.saga)); if (y) { pares.set(x, y); usados.add(y); } }
      const l = [...pares], igual = l.every(([x, y]) => x.n === y.n); // solo si las dos cuentan igual vale también el número
      for (const x of w.l) { const y = pares.get(x) || (igual && l.length > 1 ? h.find(b => !usados.has(b) && b.n === x.n) : null), z = comoLibro(x, w); if (y) { usados.add(y); if (!x.es && (y.es || enEspanol(y.title))) z.title = y.title; z.es = x.es || y.es; for (const k of ['isbn', 'cover', 'year']) z[k] ||= y[k]; if (!y.p0) { z.pages = y.pages; z.p0 = false; } if (sinopsisEs(y.syn)) z.syn = y.syn; } m.set(x.n, z); }
      if (igual) for (const b of h) if (!usados.has(b) && !m.has(b.n)) m.set(b.n, b); }
    // los tomos de un manga se llaman como la serie y su número, sin traducir nada
    const nom = p.saga || w?.saga || '', num = b => { const t = tomo(b.title); return t && t.n === b.n && nom && [plano(nom), plano(b.saga)].includes(plano(t.saga)); };
    return [...m.values()].sort((a, b) => a.n - b.n).map(b => ({ ...b, ...(num(b) && { title: `${nom} ${b.n}`, es: true }), saga: nom || b.saga })); }
  // completa portada, sinopsis en español, páginas e ISBN de un libro que ha llegado con pocos datos
  async function completar(b) { if (/issn:/.test(b.src || '')) return false; if (b.cover && b.syn && sinopsisEs(b.syn) && !b.p0) return false; let c = false;
    try { const t = plano(b.title), x = (await nube({ q: `${b.title} ${b.author.split(',')[0]}`.slice(0, 190) })).g.filter(y => espanol(y) && (!y.author || plano(y.author).includes(plano(b.author.split(',')[0]).split(' ').at(-1))) && (plano(y.title) === t || plano(y.title).endsWith(' ' + t) || t.endsWith(' ' + plano(y.title)))).sort((a, d) => !!d.cover + !!d.syn - !!a.cover - !!a.syn)[0];
      if (x) { for (const k of ['cover', 'isbn', 'year']) if (!b[k] && x[k]) { b[k] = x[k]; c = true; } if (x.syn && (!b.syn || !sinopsisEs(b.syn))) { b.syn = x.syn; c = true; } if (b.p0 && !x.p0) { b.pages = x.pages; b.p0 = false; c = true; } } } catch {}
    if (!b.syn && b.obra) { const y = await sinopsis(b); if (y) { b.syn = y; c = true; } } return c; }
  // ---------- portada de la misma editorial
  // las primeras cifras del ISBN identifican a la editorial (tramos oficiales de España); si no es español, se comparan las ocho primeras
  const prefijo = i => { if (!/^97[89]\d{10}$/.test(i || '')) return ''; if (!i.startsWith('97884')) return i.slice(0, 8); const n = +i.slice(5, 12), t = [[1050000, 2], [1200000, 4], [1300000, 6], [1400000, 4], [1500000, 3], [2000000, 5], [7000000, 3], [8500000, 4], [9000000, 5], [9200000, 4], [9240000, 6], [9300000, 5], [9500000, 6], [9700000, 5], [1e7, 4]].find(x => n < x[0])[1]; return i.slice(0, 5 + t); };
  const sello = t => plano(t).split(' ').filter(x => !/^(editorial|ediciones|editores|edicion|libros|grupo|s|sl|sa|l|a|de|la|el|espana|comics?)$/.test(x)).join(' ');
  const mismoSello = (a, b) => { const x = sello(a || ''), y = sello(b || ''); return x.length > 2 && y.length > 2 && (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' ')); };
  const sellos = new Map();
  const editorialDe = async n => { if (!sellos.has(n)) { const x = await nube({ isbn: n }); sellos.set(n, x.g[0]?.ed || x.h[0]?.ed || ''); } return sellos.get(n); };
  // busca entre las ediciones en español la que comparte editorial con el libro que ya se tiene
  async function mismaEdicion(b, ref) { const a = (b.author || ref.author || '').split(',')[0].trim(), ap = plano(a).split(' ').at(-1), ed = await editorialDe(ref.isbn), x = await nube({ tipo: 'ediciones', titulo: b.title.split(/[:(]/)[0].trim(), autor: ap, q: `${b.title} ${a}`.slice(0, 190) }), pre = prefijo(ref.isbn);
    const l = [...x.h, ...x.g].filter(y => y.cover && (!ap || !y.author || plano(y.author).includes(ap)) && mismoTitulo(y.title, b.title, b.saga)).map(y => ({ y, p: (pre && prefijo(y.isbn) === pre ? 4 : 0) + (mismoSello(ed, y.ed) ? 3 : 0) + (y.isbn ? 1 : 0) })).filter(z => z.p >= 3).sort((m, n) => n.p - m.p);
    return { y: l[0]?.y || null, ed: ed || l[0]?.y.ed || '', v: x.v }; }
  // portadas de cómics sueltos: Comic Vine si está activado y, si no, los números sueltos que tengan Hardcover o Google
  async function comics(saga, autor, nums, manga) { const s = plano(saga), m = new Map(), d = await NUBE.catalogo({ tipo: 'comic', serie: saga, numeros: nums, q: `${saga} ${(autor || '').split(',')[0]}`.slice(0, 190) });
    for (const x of d.comic || []) if (/^https:/.test(x.cover)) m.set(x.n, x.cover);
    const mira = d => { for (const b of [...(d.hardcover || []), ...(d.google || [])].sort((a, c) => (c.idioma === 'es') - (a.idioma === 'es'))) { const t = plano(b.title); if (!t.startsWith(s + ' ') || !/^https:/.test(b.cover || '')) continue; const x = t.slice(s.length + 1).match(manga ? /^(?:n |no |num |numero |vol |volume |volumen |tomo )?(\d{1,3})(?: \D.*)?$/ : /^(?:(?:19|20)\d\d )?(?:n |no |num |numero |issue )?(\d{1,3})$/); if (x && nums.includes(+x[1]) && !m.has(+x[1])) m.set(+x[1], b.cover); } }; mira(d);
    return { m, cv: d.fuentes?.comicvine || '', uno: async n => { mira(await NUBE.catalogo({ q: manga ? `${saga} ${n} ${(autor || '').split(',')[0]}` : `${saga} #${n}`.slice(0, 190) })); return m.get(n) || ''; } }; }
  // traducción automática por trozos, para sinopsis
  async function traducir(t) { const p = t.slice(0, 2400).match(/[^.!?]+[.!?]*\s*/g) || [], tr = []; for (const x of p) { if (tr.length && (tr.at(-1) + x).length < 440) tr[tr.length - 1] += x; else tr.push(x.slice(0, 480)); } const o = []; for (const x of tr) { const y = await maquina(x, 480); if (!y) return ''; o.push(y.trim()); } return o.join(' '); }

  // ---------- títulos en español: primero el de la edición española (Wikidata, Open Library) y, si no hay, traducción automática
  const plano = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const enEspanol = t => /[ñáéíóúü¿¡]/i.test(t) || /^la (?!la )|(^| )(el|los|las|del|de|y|en|un|una|al|con|por|para|sin|su|sus|mi|que|se|no es)( |$)| [ao] la /i.test(t) || /(cion|dad|mente|ito|ita|illo|illa|ero|era)( |$)/i.test(plano(t)) && !/(^| )(the|of|and|in|to|for|with|a|an|on|at|from)( |$)/i.test(t);
  let hechos; const memoria = () => { if (!hechos) try { hechos = JSON.parse(memo('rincon-titulos') || '{}'); } catch { hechos = {}; } return hechos; };
  const guardaTitulo = (k, v) => { const m = memoria(); m[k] = v; const c = Object.keys(m); if (c.length > 1500) for (const x of c.slice(0, 300)) delete m[x]; memo('rincon-titulos', JSON.stringify(m)); return v; };
  async function wikidata(t, autor, saga) { const ap = plano(autor.split(',')[0]).split(' ').at(-1), d = await pedir(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&type=item&language=en&uselang=es&limit=8&search=${encodeURIComponent(t)}`);
    for (const x of d.search || []) { const e = x.display?.label, q = plano(x.display?.description?.value || x.description); if (e?.language !== 'es' || plano(x.match?.text) !== plano(t)) continue; if (ap && q.split(' ').includes(ap) || (saga ? /serie|saga|trilogia|tetralogia|pentalogia|ciclo|novelas|libros/ : /novela|libro|cuento|relato/).test(q) && !/pelicula|television|album|cancion|videojuego/.test(q)) return e.value; } return ''; }
  async function olEspanol(t, autor) { const d = await pedir(`https://openlibrary.org/search.json?lang=es&limit=3&fields=key,title,author_name,editions,editions.title,editions.language&q=${encodeURIComponent(`${t} ${autor.split(',')[0]} language:spa`)}`), ap = plano(autor.split(',')[0]).split(' ').at(-1);
    for (const x of d.docs || []) { const e = x.editions?.docs?.[0]; if (e?.title && e.language?.includes('spa') && plano(x.title) === plano(t) && (!ap || plano((x.author_name || []).join(' ')).includes(ap))) return partir(e.title).title; } return ''; }
  async function maquina(t, max = 200) { const d = await pedir(`https://api.mymemory.translated.net/get?langpair=en|es&q=${encodeURIComponent(t.slice(0, max))}`), v = d.responseData?.translatedText || ''; return +d.responseStatus === 200 && v && !/MYMEMORY|INVALID/i.test(v) ? texto(v) : ''; }
  // devuelve { t, auto } o null si ya está en español o no se ha encontrado nada
  async function titulo(t, autor = '', { saga, auto } = {}) { if (!t || enEspanol(t)) return null; const k = (saga ? 's|' : 'l|') + plano(t) + '|' + plano(autor.split(',')[0]), m = memoria()[k]; if (m && (!m.auto || auto)) return m;
    let v = await wikidata(t, autor, saga).catch(() => ''); if (!v && !saga) v = await olEspanol(t, autor).catch(() => ''); if (v) return guardaTitulo(k, { t: v });
    if (auto) { v = await maquina(t).catch(() => ''); if (v) return guardaTitulo(k, { t: v, auto: 1 }); } return null; }
  const extranjero = b => /^(hardcover|wikidata)/.test(b.src || '') && !b.es && !enEspanol(b.title) && !/^978[01]/.test(b.isbn || '');
  // cambia los títulos en la propia lista, de cuatro en cuatro; dice cuántos ha cambiado
  async function aEspanol(l, op) { const cola = l.filter(extranjero).slice(0, 60); let c = 0; await Promise.all([1, 2, 3, 4].map(async () => { for (let b; (b = cola.shift());) { const x = await titulo(b.title, b.author, op); if (x && x.t !== b.title) { b.title = x.t; b.auto = !!x.auto; c++; } } })); return c; }
  // averigua de qué saga es un libro: { serie, saga, n } o null
  async function deQueSaga(b) { if (serie(b)) return { serie: serie(b), saga: b.saga, n: b.n }; let x;
    const w = await sagaWd(b).catch(() => null); if (w) return { serie: w.serie, saga: w.saga, n: w.n, es: w.es };
    if (b.isbn) x = (await nube({ isbn: b.isbn })).h.find(serie);
    if (!x) x = (await nube({ q: `${b.title} ${b.author.split(',')[0]}`.slice(0, 190) })).h.find(y => serie(y) && clave(y) === clave(b));
    const m = tomo(b.title); if (!x && m) { const s = plano(b.saga || m.saga); x = (await nube({ q: `${m.saga} ${m.n} ${b.author.split(',')[0]}`.slice(0, 190) })).h.find(y => serie(y) && (plano(y.saga) === s || plano(tomo(y.title)?.saga || '') === s)); if (x) return { serie: serie(x), saga: b.saga || m.saga, n: b.n || m.n, es: true }; }
    return x ? { serie: serie(x), saga: x.saga, n: x.n } : null; }
  async function sinopsis(b) { if (b.syn || !b.obra) return ''; try { const d = (await pedir(`https://openlibrary.org${b.obra}.json`)).description; return texto(typeof d === 'string' ? d : d?.value); } catch { return ''; } }

  // ---------- lector de códigos
  let flujo, marcha = 0, lectores;
  const parar = () => { marcha++; flujo?.getTracks().forEach(t => t.stop()); flujo = null; };
  const memo = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  // ZBar aguanta mucho mejor el desenfoque; si el móvil trae lector propio, se usa también
  const cargar = () => lectores ||= (async () => {
    if (!window.zbarWasm) await new Promise((k, m) => { const s = document.createElement('script'); s.src = 'lib/zbar.js'; s.onload = k; s.onerror = () => m(new Error('lector')); document.head.append(s); });
    const Z = zbarWasm, sc = await Z.ZBarScanner.create(); for (const t of ['ZBAR_EAN5', 'ZBAR_EAN2']) sc.setConfig(Z.ZBarSymbolType[t], Z.ZBarConfigType.ZBAR_CFG_ENABLE, 1);
    const l = [async c => { const r = (await Z.scanImageData(c.getContext('2d').getImageData(0, 0, c.width, c.height), sc)).map(z => [z.typeName, z.decode()]), mas = r.find(x => /EAN5|EAN2/.test(x[0]))?.[1]; return r.filter(x => /EAN13|ISBN13/.test(x[0])).map(x => mas && !/^97[89]/.test(x[1]) ? x[1] + '+' + mas : x[1]); }];
    try { if ((await window.BarcodeDetector?.getSupportedFormats())?.includes('ean_13')) { const d = new window.BarcodeDetector({ formats: ['ean_13'] }); l.push(async c => (await d.detect(c)).map(z => z.rawValue)); } } catch {}
    return l; })().catch(e => { lectores = null; throw e; });
  const leer = async lienzo => { const r = await Promise.allSettled((await cargar()).map(f => f(lienzo))); return r.flatMap(x => x.value || []); };
  const lienzo = document.createElement('canvas'), pintar = (f, x, y, w, h, max, grande) => { const k = Math.min(grande ? 2 : 1, max / Math.max(w, h)); lienzo.width = Math.round(w * k); lienzo.height = Math.round(h * k); lienzo.getContext('2d', { willReadFrequently: true }).drawImage(f, x, y, w, h, 0, 0, lienzo.width, lienzo.height); return lienzo; };

  // al: { leido(isbn), otro(codigo), listo({ camaras, luz }) }
  async function escanear(video, al, camara = memo('rincon-camara')) { parar(); const yo = marcha; cargar().catch(() => {});
    const pide = v => navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...v } });
    let f; try { f = await pide(camara ? { deviceId: { exact: camara } } : { facingMode: { ideal: 'environment' } }); } catch (e) { if (!camara) throw e; f = await pide({ facingMode: { ideal: 'environment' } }); }
    if (yo !== marcha) { f.getTracks().forEach(t => t.stop()); return; }
    flujo = f; video.srcObject = f; await video.play().catch(() => {});
    const pista = f.getVideoTracks()[0], c = pista.getCapabilities?.() || {}, ajusta = o => pista.applyConstraints({ advanced: [o] }).catch(() => {});
    if (c.focusMode?.includes('continuous')) await ajusta({ focusMode: 'continuous' });
    if (c.zoom?.max >= 1.5) await ajusta({ zoom: Math.min(2, c.zoom.max) }); // permite alejar el móvil, que enfoca mejor
    const todas = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput'), tras = todas.filter(d => !/front|frontal|user|selfie/i.test(d.label)), actual = pista.getSettings?.().deviceId;
    al.listo({ camaras: tras.length, luz: c.torch ? on => ajusta({ torch: on }) : null, siguiente: () => { const i = tras.findIndex(d => d.deviceId === actual), n = tras[(i + 1) % tras.length]; memo('rincon-camara', n.deviceId); return escanear(video, al, n.deviceId); } });
    await cargar(); let vuelta = 0, visto = {};
    const paso = async () => { if (yo !== marcha) return; if (!video.isConnected) return parar();
      try { const w = video.videoWidth, h = video.videoHeight; if (w && video.readyState > 1) { const v = vuelta++ % 3, l = v === 0 ? pintar(video, w * .1, h * .2, w * .8, h * .6, 1600) : v === 1 ? pintar(video, 0, 0, w, h, 1280) : pintar(video, w * .2, h * .25, w * .6, h * .5, 1500, true);
          for (const x of await leer(l)) { if (yo !== marcha) return; const n = isbn(x); const v = visto[x] = (visto[x] || 0) + 1; if (v < 2) continue; if (n) { parar(); navigator.vibrate?.(60); return al.leido(n); } if (issn(x)) { if (!x.includes('+') && v < 14) { al.casi?.(); continue; } parar(); navigator.vibrate?.(60); return al.leido(x); } if (v > 4) al.otro(x); } } } catch (e) { console.warn('lector', e?.message); }
      setTimeout(paso, 90); }; paso(); }
  async function deFoto(archivo) { const i = await createImageBitmap(archivo), w = i.width, h = i.height, prueba = [[0, 0, w, h, 1600], [0, 0, w, h, 2600], [0, 0, w, h, 900], [w * .15, h * .15, w * .7, h * .7, 1800], [0, h * .5, w, h * .5, 1800], [0, 0, w, h * .5, 1800]];
    let otro = '', gr = ''; for (const p of prueba) for (const x of await leer(pintar(i, ...p))) { const n = isbn(x); if (n) return { isbn: n }; if (issn(x)) { if (x.includes('+')) return { isbn: x }; gr = x; } otro ||= x; } return { isbn: gr, otro }; }
  return { buscar, saga, deQueSaga, tomo, mano, espanol, limpio, sinopsisEs, completar, comics, mismaEdicion, prefijo, traducir, titulo, aEspanol, enEspanol, serie, get fuentes() { return fuentes; }, sinopsis, escanear, deFoto, parar, isbn, issn, SERIES, generoDe, clave, genero };
})();
