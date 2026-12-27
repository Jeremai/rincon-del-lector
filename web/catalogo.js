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
  async function saga(p) { const { h } = await nube({ tipo: 'saga', ...p }); return h.map(b => ({ ...b, saga: p.saga || b.saga })); }
  // averigua de qué saga es un libro: { serie, saga, n } o null
  async function deQueSaga(b) { if (serie(b)) return { serie: serie(b), saga: b.saga, n: b.n }; let x;
    if (b.isbn) x = (await nube({ isbn: b.isbn })).h.find(serie);
    if (!x) x = (await nube({ q: `${b.title} ${b.author.split(',')[0]}`.slice(0, 190) })).h.find(y => serie(y) && clave(y) === clave(b));
    return x ? { serie: serie(x), saga: x.saga, n: x.n } : null; }
  async function sinopsis(b) { if (b.syn || !b.obra) return ''; try { const d = (await pedir(`https://openlibrary.org${b.obra}.json`)).description; return texto(typeof d === 'string' ? d : d?.value); } catch { return ''; } }

  // ---------- lector de códigos
  let flujo, marcha = 0, lectores;
  const parar = () => { marcha++; flujo?.getTracks().forEach(t => t.stop()); flujo = null; };
  const memo = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  // ZBar aguanta mucho mejor el desenfoque; si el móvil trae lector propio, se usa también
  const cargar = () => lectores ||= (async () => {
    if (!window.zbarWasm) await new Promise((k, m) => { const s = document.createElement('script'); s.src = 'lib/zbar.js'; s.onload = k; s.onerror = () => m(new Error('lector')); document.head.append(s); });
    const l = [async c => (await zbarWasm.scanImageData(c.getContext('2d').getImageData(0, 0, c.width, c.height))).filter(z => /EAN13|ISBN13/.test(z.typeName)).map(z => z.decode())];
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
          for (const x of await leer(l)) { if (yo !== marcha) return; const n = isbn(x); const v = visto[x] = (visto[x] || 0) + 1; if (v < 2) continue; if (n) { parar(); navigator.vibrate?.(60); return al.leido(n); } if (v > 4) al.otro(x); } } } catch (e) { console.warn('lector', e?.message); }
      setTimeout(paso, 90); }; paso(); }
  async function deFoto(archivo) { const i = await createImageBitmap(archivo), w = i.width, h = i.height, prueba = [[0, 0, w, h, 1600], [0, 0, w, h, 2600], [0, 0, w, h, 900], [w * .15, h * .15, w * .7, h * .7, 1800], [0, h * .5, w, h * .5, 1800], [0, 0, w, h * .5, 1800]];
    let otro = ''; for (const p of prueba) for (const x of await leer(pintar(i, ...p))) { const n = isbn(x); if (n) return { isbn: n }; otro ||= x; } return { isbn: '', otro }; }
  return { buscar, saga, deQueSaga, serie, get fuentes() { return fuentes; }, sinopsis, escanear, deFoto, parar, isbn, clave, genero };
})();
