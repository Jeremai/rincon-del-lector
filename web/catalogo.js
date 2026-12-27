// Búsqueda de libros (Google Books y Hardcover a través de la función «catalogo» de Supabase, y Open Library) y lector de códigos
window.CATALOGO = (() => {
  const GEN = [[/fantas|magic|wizard|dragon/i, 'Fantasía'], [/science fiction|ciencia ficci|dystop|distop/i, 'Ciencia ficción'], [/myster|detective|crime|thriller|misterio|policia|suspens/i, 'Misterio'], [/horror|terror|ghost/i, 'Terror'], [/romance|love stories|romántic/i, 'Romance'], [/comic|graphic novel|manga|cómic/i, 'Cómic'], [/adventure|aventura|sea stories/i, 'Aventuras'], [/juvenile|children|infantil/i, 'Infantil'], [/history|biograph|philosoph|psycholog|self-help|essays|science|historia|ensayo|filosof/i, 'Ensayo']];
  const genero = t => (GEN.find(g => g[0].test(t || '')) || [0, 'Narrativa'])[1];
  const isbn = s => { s = String(s).replace(/[\s-]/g, '').toUpperCase(); if (/^\d{9}[\dX]$/.test(s)) { const b = '978' + s.slice(0, 9); return b + (10 - [...b].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10) % 10; } return /^97[89]\d{10}$/.test(s) && [...s].reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10 === 0 ? s : ''; };
  const pedir = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } };
  const texto = h => { const d = new DOMParser().parseFromString(String(h || ''), 'text/html'); return d.body.textContent.trim().slice(0, 6000); };
  const libro = o => ({ id: NUBE.uuid(), isbn: '', title: '', author: '', saga: '', n: 0, genre: 'Narrativa', pages: 250, year: '', syn: '', cover: '', src: '', ...o });
  // «Título (Saga, 3)» o «Título (Saga 3)»
  const partir = t => { const m = String(t || '').match(/^(.*?)\s*\((.+?)[\s,#:nº.-]*(\d{1,2})\)\s*$/i); return m ? { title: m[1].trim(), saga: m[2].replace(/^(serie|saga|colección)\s+/i, '').trim(), n: +m[3] } : { title: String(t || '').trim() }; };
  let fuentes = {};
  const deNube = b => { const p = b.saga ? { title: String(b.title).replace(/\s*\([^)]*\d+\)\s*$/, '').trim() } : partir(b.title); return libro({ ...p, isbn: isbn(b.isbn || ''), author: b.author || '', saga: b.saga || p.saga || '', n: b.saga ? +b.n || 0 : p.n || 0, genre: genero(b.generos), pages: b.pages || 250, year: b.year || '', syn: texto(b.syn), cover: /^https:/.test(b.cover || '') ? b.cover : '', src: b.src + (b.serie ? '|serie:' + b.serie : ''), p0: !b.pages }); };
  const nube = async p => { const d = await NUBE.catalogo(p); fuentes = d.fuentes || {}; return { g: (d.google || []).map(deNube), h: (d.hardcover || []).map(deNube) }; };
  const serie = b => +(String(b.src || '').match(/serie:(\d+)/) || [])[1] || 0;
  const tapa = i => `https://covers.openlibrary.org/b/id/${i}-L.jpg`;
  const deOL = d => { const e = d.editions?.docs?.[0] || {}; return libro({ ...partir(e.title || d.title), isbn: (e.isbn || []).map(isbn).find(Boolean) || '', author: (d.author_name || []).slice(0, 2).join(', '), genre: genero((d.subject || []).slice(0, 25).join(' ')), pages: d.number_of_pages_median || 250, year: d.first_publish_year || '', cover: e.cover_i || d.cover_i ? tapa(e.cover_i || d.cover_i) : '', src: 'openlibrary', obra: d.key }); };
  const ol = async q => ((await pedir(`https://openlibrary.org/search.json?lang=es&limit=15&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,editions,editions.title,editions.isbn,editions.cover_i&q=${encodeURIComponent(q)}`)).docs || []).map(deOL);
  const olIsbn = async n => { const d = (await pedir(`https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:${n}`))['ISBN:' + n]; return d ? [libro({ ...partir(d.title), isbn: n, author: (d.authors || []).map(a => a.name).join(', '), genre: genero((d.subjects || []).map(s => s.name).join(' ')), pages: d.number_of_pages || 250, year: +(String(d.publish_date || '').match(/\d{4}/) || [''])[0] || '', cover: d.cover?.large ? d.cover.large.replace(/^http:/, 'https:') : '', src: 'openlibrary' })] : []; };
  const clave = b => (b.title + '|' + b.author.split(',')[0]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9|]/g, '');
  // junta la misma obra de varias fuentes: manda la primera y las demás rellenan lo que falte
  const sumar = (a, b) => { for (const k of ['isbn', 'cover', 'author', 'year', 'obra']) if (!a[k]) a[k] = b[k]; if (a.syn.length < 80 && b.syn.length > a.syn.length) a.syn = b.syn; if (!a.saga && b.saga) { a.saga = b.saga; a.n = b.n; } if (!serie(a) && serie(b)) a.src += '|serie:' + serie(b); if (a.genre === 'Narrativa') a.genre = b.genre; if (a.p0 && !b.p0) { a.pages = b.pages; a.p0 = false; } };
  const juntar = l => { const o = [], ci = new Map(), cc = new Map(); for (const b of l) { if (!b.title) continue; const y = (b.isbn && ci.get(b.isbn)) || cc.get(clave(b)), a = y || b; if (y) sumar(y, b); else o.push(b); if (b.isbn) ci.set(b.isbn, a); cc.set(clave(b), a); } return o; };
  async function buscar(q) { const n = isbn(q), [c, o] = await Promise.allSettled([nube(n ? { isbn: n } : { q }), n ? olIsbn(n) : ol(q)]); if (c.status === 'rejected') console.warn('catalogo', c.reason?.message);
    if (c.status === 'rejected' && o.status === 'rejected') throw o.reason;
    const { g, h } = c.value || { g: [], h: [] }, l = o.value || [];
    if (n) { const v = [...g, ...h, ...l].filter(b => b.title); if (!v.length) return []; v.slice(1).forEach(b => sumar(v[0], b)); v[0].isbn = n; return [v[0]]; }
    return juntar([...g, ...h, ...l]).slice(0, 30); }
  async function saga(p) { const { h } = await nube({ tipo: 'saga', ...p }); return h.map(b => ({ ...b, saga: p.saga })); }
  async function sinopsis(b) { if (b.syn || !b.obra) return ''; try { const d = (await pedir(`https://openlibrary.org${b.obra}.json`)).description; return texto(typeof d === 'string' ? d : d?.value); } catch { return ''; } }

  let flujo, marcha = 0;
  const parar = () => { marcha++; flujo?.getTracks().forEach(t => t.stop()); flujo = null; };
  async function escanear(video, alLeer) { parar(); const yo = ++marcha;
    if (!window.BarcodeDetectionAPI) { await new Promise((k, m) => { const s = document.createElement('script'); s.src = 'lib/barcode.js'; s.onload = k; s.onerror = m; document.head.append(s); }); BarcodeDetectionAPI.prepareZXingModule({ overrides: { locateFile: (p, x) => p.endsWith('.wasm') ? new URL('lib/zxing_reader.wasm', location.href).href : x + p } }); }
    const nativo = window.BarcodeDetector && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).includes('ean_13'), D = new (nativo ? window.BarcodeDetector : BarcodeDetectionAPI.BarcodeDetector)({ formats: ['ean_13'] });
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 } } }); if (yo !== marcha) { f.getTracks().forEach(t => t.stop()); return; } flujo = f; video.srcObject = f; await video.play();
    let antes = ''; const paso = async () => { if (yo !== marcha) return; if (!video.isConnected) return parar(); try { if (video.readyState > 1) for (const c of await D.detect(video)) { const n = isbn(c.rawValue); if (n && n === antes) { parar(); navigator.vibrate?.(60); return alLeer(n); } antes = n || antes; } } catch {} setTimeout(paso, 160); }; paso(); }
  return { buscar, saga, serie, get fuentes() { return fuentes; }, sinopsis, escanear, parar, isbn, clave, genero };
})();
