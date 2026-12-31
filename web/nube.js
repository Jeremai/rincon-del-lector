// Cuentas y guardado. La app trabaja con una copia en el móvil y la sincroniza con Supabase.
window.NUBE = (() => {
  const sb = supabase.createClient(CONFIG.url, CONFIG.clave);
  const uuid = () => crypto.randomUUID();
  let leer = () => null, poner = () => {}, avisar = () => {};
  let uid = '', correo = '', nombre = '', sombra = null, sucio = false, enCurso = null, t1, t2, estado = 'ok';

  // --- copia en el móvil (IndexedDB)
  // el iPhone cierra esta conexión cuando quiere (al pasar a segundo plano, sobre todo): se vuelve a abrir y se repite.
  // Si aun así no hay manera, se sigue en memoria: los datos están en la nube. Tras una lectura fallida ya no se escribe
  // en el disco, para no pisar cambios que pudieran quedar allí sin enviar.
  let base = null, soloMem = false; const mem = new Map(), memoria = { get: k => ({ result: mem.get(k) }), put: (v, k) => { mem.set(k, v); return {}; }, delete: k => { mem.delete(k); return {}; }, clear: () => { mem.clear(); return {}; } };
  const abrir = () => base ||= new Promise((ok, mal) => { const t = setTimeout(() => { base = null; mal(new Error('sin respuesta')); }, 4000); let r; try { r = indexedDB.open('rincon', 1); } catch (e) { clearTimeout(t); base = null; return mal(e); }
    r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => { clearTimeout(t); r.result.onclose = r.result.onversionchange = () => { base = null; }; ok(r.result); }; r.onerror = () => { clearTimeout(t); base = null; mal(r.error); }; });
  const enDisco = async (modo, f) => { const db = await abrir(); return new Promise((ok, mal) => { const tx = db.transaction('d', modo), r = f(tx.objectStore('d')); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => mal(tx.error || new Error('interrumpido')); }); };
  const idb = async (modo, f) => { if (!soloMem) for (let i = 0; i < 3; i++) { try { return await enDisco(modo, f); } catch (e) { const db = base; base = null; try { (await db)?.close(); } catch {} console.warn('copia local', e?.message); await new Promise(k => setTimeout(k, 150 * (i + 1))); } }
    if (modo === 'readonly') soloMem = true; return f(memoria).result; };
  const guardarLocal = () => { clearTimeout(t1); const S = leer(); return S && uid ? idb('readwrite', o => o.put({ uid, correo, nombre, sombra, sucio, S }, 'todo')) : null; };

  // --- de la app a la base de datos
  const vacio = () => ({ est: {}, ml: {}, lib: {}, aj: '' });
  const limpio = u => u.own || u.wish || u.read || u.prev?.length || u.now || u.rate || u.note || u.ch;
  function filas(S) {
    const f = { est: {}, ml: {}, aj: null }, hay = new Set(S.cases.map(c => c.id)), libros = new Set(S.custom.map(b => b.id));
    S.cases.forEach((c, i) => f.est[c.id] = { id: c.id, usuario: uid, nombre: c.name.slice(0, 60), ordenar_por: c.by, posicion: i, orden: c.ord || {} });
    for (const id in S.u) { const u = S.u[id]; if (!libros.has(id) || (!limpio(u) && !sombra.ml[id])) continue;
      f.ml[id] = { usuario: uid, libro: id, tengo: !!u.own, deseado: !!u.wish, estanteria: u.own && hay.has(u.shelf) ? u.shelf : null, conseguido: u.got || null, lecturas: [u.read, ...(u.prev || [])].filter(Boolean),
        leyendo: u.now || null, valoracion: u.rate || 0, notas: (u.note || '').slice(0, 10000), prestado_a: u.loan ? u.loan.slice(0, 60) + (u.ld ? '|' + u.ld : '') : '', edicion: u.ed === 'mia' ? 'mia' : 'col', foto: u.fp || null, cambios: { ...(u.pp && { paginas: u.pp }), ...(u.ch && { ficha: u.ch }), ...(u.fx && { fija: 1 }) } }; }
    const { room, wood, gh, deco, pzOff, ads, goal, fp, noSaga, oculto, pared, mueble, pz, logros, amigos, premio, auto, cats, autos, gfij, mueblet, comed, claves, sinh } = S; f.aj = { usuario: uid, datos: { room, wood, gh, deco, pzOff, ads, goal, fp, noSaga, oculto, pared, mueble, pz, logros, amigos, premio, auto, cats, autos, gfij, mueblet, comed, claves, sinh } };
    return f;
  }
  const aLibro = b => ({ id: b.id, isbn: b.isbn || null, titulo: b.title.slice(0, 300), autor: (b.author || '').slice(0, 200), saga: (b.saga || '').slice(0, 150), numero: b.saga && b.n ? b.n : null, genero: b.genre || '', paginas: b.pages || null, anio: +b.year || null, sinopsis: (b.syn || '').slice(0, 6000), portada: b.cover || null, fuente: (b.src || 'manual').slice(0, 40), creado_por: uid });
  const deLibro = r => ({ id: r.id, isbn: r.isbn || '', title: r.titulo, author: r.autor, saga: r.saga, n: +r.numero || 0, genre: r.genero && r.genero !== 'Infantil' ? r.genero : 'Varios', pages: r.paginas || 250, year: r.anio || '', syn: r.sinopsis, cover: r.portada || '', src: r.fuente || '', mio: r.creado_por === uid });
  const va = async p => { const { data, error } = await p; if (error) throw error; return data; };
  const cambiar = (S, de, a) => { if (S.u[de]) { S.u[a] = { ...S.u[a], ...S.u[de] }; delete S.u[de]; } for (const c of S.cases) for (const k in c.ord || {}) c.ord[k] = [...new Set(c.ord[k].map(x => x === de ? a : x))]; S.custom = S.custom.filter(b => b.id !== de); };

  async function fotos(S) { // sube las fotos nuevas a la carpeta privada
    const subir = async (o, campo, base) => { if (!o[campo]?.startsWith('data:') || o.fp) return; const b = await (await fetch(o[campo])).blob(), ruta = `${uid}/${base}-${Date.now()}.jpg`; await va(sb.storage.from('fotos').upload(ruta, b, { contentType: b.type || 'image/jpeg' })); o.fp = ruta; };
    for (const id in S.u) await subir(S.u[id], 'photo', id);
    await subir(S, 'foto', 'cuadro');
  }
  async function enviar() {
    const S = leer(); sucio = false;
    for (const b of [...S.custom]) { const r = aLibro(b), j = JSON.stringify(r); if (sombra.lib[b.id] === undefined) {
        const { error } = await sb.from('libros').insert(r);
        if (error?.code === '23505' && /libros_pkey/.test(error.message)) { sombra.lib[b.id] = j; b.mio = false; }
        else if (error?.code === '23505' && r.isbn) { const y = await va(sb.from('libros').select('*').eq('isbn', r.isbn).maybeSingle()); if (!y) throw error; if (/^wikidata\|/.test(y.fuente || '')) { b.isbn = ''; await va(sb.from('libros').insert({ ...r, isbn: null })); sombra.lib[b.id] = JSON.stringify(aLibro(b)); b.mio = true; continue; } cambiar(S, b.id, y.id); if (!S.custom.some(x => x.id === y.id)) S.custom.push(deLibro(y)); sombra.lib[y.id] = ''; poner(S); }
        else if (error && error.code !== '23505') throw error; else { sombra.lib[b.id] = j; b.mio = true; } }
      else if (b.mio && sombra.lib[b.id] && sombra.lib[b.id] !== j) { const { id, creado_por, ...resto } = r; let { error } = await sb.from('libros').update(resto).eq('id', id); if (error?.code === '23505') { b.isbn = ''; ({ error } = await sb.from('libros').update({ ...resto, isbn: null }).eq('id', id)); } if (error) throw error; sombra.lib[b.id] = JSON.stringify(aLibro(b)); } }
    await fotos(S);
    const f = filas(S);
    for (const [k, tabla, clave] of [['est', 'estanterias', 'id'], ['ml', 'mis_libros', 'usuario,libro']]) {
      const c = Object.entries(f[k]).filter(([id, r]) => sombra[k][id] !== JSON.stringify(r));
      for (let i = 0; i < c.length; i += 200) { const lote = c.slice(i, i + 200); await va(sb.from(tabla).upsert(lote.map(x => x[1]), { onConflict: clave })); for (const [id, r] of lote) sombra[k][id] = JSON.stringify(r); } }
    const fuera = Object.keys(sombra.est).filter(id => !f.est[id]);
    if (fuera.length) { await va(sb.from('estanterias').delete().in('id', fuera)); fuera.forEach(id => delete sombra.est[id]); }
    const aj = JSON.stringify(f.aj); if (aj !== sombra.aj) { await va(sb.from('ajustes').upsert(f.aj, { onConflict: 'usuario' })); sombra.aj = aj; }
  }

  // --- de la base de datos a la app
  const todo = async (tabla, orden) => { const o = []; for (let i = 0; ; i += 1000) { const d = await va(sb.from(tabla).select('*').order(orden).range(i, i + 999)); o.push(...d); if (d.length < 1000) return o; } };
  async function traer() {
    const [lib, est, ml, aj, yo] = await Promise.all([todo('libros', 'id'), todo('estanterias', 'posicion'), todo('mis_libros', 'libro'), todo('ajustes', 'usuario'), va(sb.from('perfiles').select('nombre').eq('id', uid).maybeSingle())]);
    if (yo) nombre = yo.nombre;
    if (sucio) return false; // se ha tocado algo mientras tanto: primero se manda y luego se vuelve a traer
    const S = leer() || {}, viejo = S.u || {}, N = { ...S, v: S.v || 'lib', cur: S.cur || 0, custom: lib.map(deLibro), u: {}, cases: est.map(e => ({ id: e.id, name: e.nombre, by: e.ordenar_por, ord: e.orden })), v6: 1 };
    const d = aj[0]?.datos || {}; Object.assign(N, { room: d.room || 'rincon', wood: d.wood || 'oak', gh: d.gh ?? true, deco: d.deco || null, pzOff: d.pzOff || [], ads: d.ads, goal: d.goal || {}, noSaga: d.noSaga, oculto: d.oculto || [], pared: d.pared, mueble: d.mueble || {}, pz: d.pz, logros: d.logros, amigos: d.amigos, premio: d.premio, auto: d.auto, cats: d.cats, autos: d.autos, gfij: d.gfij, mueblet: d.mueblet, comed: d.comed, claves: d.claves, sinh: d.sinh, foto: d.fp && d.fp === S.fp ? S.foto : '', fp: d.fp });
    for (const r of ml) { const o = viejo[r.libro]; N.u[r.libro] = { own: r.tengo ? 1 : 0, wish: r.deseado ? 1 : 0, shelf: r.estanteria || undefined, got: r.conseguido || '', read: r.lecturas[0] || '', prev: r.lecturas.slice(1), now: r.leyendo, rate: r.valoracion, note: r.notas, loan: r.prestado_a.replace(/\|\d{4}-\d\d-\d\d$/, ''), ld: (r.prestado_a.match(/\|(\d{4}-\d\d-\d\d)$/) || [])[1] || '', ed: r.edicion, fp: r.foto, pp: r.cambios.paginas, ch: r.cambios.ficha, fx: r.cambios.fija, photo: r.foto && o?.fp === r.foto ? o.photo : '' }; }
    if (!N.cases.length) { N.cases = [{ id: uuid(), name: 'Mi primera estantería', by: 'saga' }]; sucio = true; }
    for (const id in N.u) if (N.u[id].own && !N.u[id].shelf) { N.u[id].shelf = N.cases[0].id; sucio = true; }
    N.cur = Math.min(N.cur, N.cases.length - 1);
    sombra = vacio(); sombra.lib = Object.fromEntries(N.custom.map(b => [b.id, JSON.stringify(aLibro(b))])); 
    const f = filas(N); est.forEach(e => sombra.est[e.id] = JSON.stringify(f.est[e.id])); ml.forEach(r => { sombra.ml[r.libro] = sucio ? '' : JSON.stringify(f.ml[r.libro]); }); if (aj[0]) sombra.aj = JSON.stringify(f.aj);
    poner(N); bajarFotos(N);
  }
  async function bajarFotos(S) { let n = 0; const una = async (o, campo) => { if (!o.fp || o[campo]) return; const { data } = await sb.storage.from('fotos').download(o.fp); if (data) { o[campo] = await new Promise(k => { const r = new FileReader(); r.onload = () => k(r.result); r.readAsDataURL(data); }); n++; } };
    try { for (const id in S.u) await una(S.u[id], 'photo'); await una(S, 'foto'); } catch {} if (n && S === leer()) { poner(S); guardarLocal(); } }

  const decir = e => { estado = e; avisar(e); };
  const red = e => !navigator.onLine || /fetch|network|load failed/i.test(e?.message || '') || e?.name === 'AuthRetryableFetchError';
  function sincronizar(conTraer) {
    if (!uid) return; clearTimeout(t2);
    enCurso = (enCurso || Promise.resolve()).then(async () => { if (!uid) return; try { decir('guardando'); if (!sombra) sombra = vacio(); for (let i = 0; i < 3; i++) { if (sucio) await enviar(); if (!conTraer || await traer() !== false) break; } if (sucio) await enviar(); decir('ok'); } catch (e) { sucio = true; console.warn(e); decir(red(e) ? 'sinred' : 'error'); } await guardarLocal(); });
    return enCurso;
  }
  addEventListener('online', () => sincronizar(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { guardarLocal(); if (sucio) sincronizar(); } else sincronizar(true); });

  const claro = e => { const m = e?.message || ''; return /Invalid login/i.test(m) ? 'El correo o la contraseña no son correctos.' : /already registered|already exists/i.test(m) ? 'Ya hay una cuenta con ese correo. Prueba a entrar.' : /codigo_invitacion|Database error/i.test(m) ? 'El código de invitación no es correcto.' : /password/i.test(m) ? 'La contraseña es demasiado corta o fácil. Usa al menos 8 caracteres.' : /valid.*email|email.*invalid/i.test(m) ? 'Revisa el correo, parece que está mal escrito.' : /not confirmed/i.test(m) ? 'La cuenta está pendiente de confirmar. Hay que quitar «Confirm email» en Supabase.' : /rate|too many/i.test(m) ? 'Demasiados intentos. Espera unos minutos.' : red(e) ? 'No hay conexión a internet.' : 'No se ha podido. Inténtalo otra vez.'; };

  return {
    uuid, get estado() { return estado; }, get nombre() { return nombre; }, get correo() { return correo; },
    // devuelve la copia del móvil si hay sesión, o null si hay que entrar
    async iniciar(fn) { ({ leer, poner, avisar } = fn);
      let l = null; try { l = await idb('readonly', o => o.get('todo')); } catch {}
      let s = null, error; try { ({ data: { session: s }, error } = await sb.auth.getSession()); } catch (e) { error = e; }
      if (s) { uid = s.user.id; correo = s.user.email; } else if (l && (error ? red(error) : !navigator.onLine)) { uid = l.uid; correo = l.correo; } else return null;
      if (l?.uid === uid) { nombre = l.nombre; sombra = l.sombra; sucio = l.sucio; poner(l.S); sincronizar(true); return true; }
      await sincronizar(true); if (!leer()) throw new Error(estado); return true; },
    async entrar(email, password) { const { data, error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(claro(error)); return this.dentro(data); },
    async registrar(email, password, nom, codigo) { const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nombre: nom, codigo } } }); if (error) throw new Error(claro(error)); if (!data.session) throw new Error('La cuenta se ha creado, pero falta quitar «Confirm email» en Supabase.'); return this.dentro(data); },
    async dentro({ user }) { uid = user.id; correo = user.email; sombra = null; sucio = false; await sincronizar(true); if (!leer()) { throw new Error(estado === 'sinred' ? 'No hay conexión a internet.' : 'Has entrado, pero no se puede leer la base de datos. ¿Se ha ejecutado esquema.sql?'); } },
    guardar() { if (!uid) return; sucio = true; clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(guardarLocal, 200); t2 = setTimeout(() => sincronizar(), 1500); },
    sincronizar,
    circulo: () => va(sb.rpc('mi_circulo')),
    async agregar(c) { const { data, error } = await sb.rpc('agregar_lector', { su_codigo: c }); if (error) throw new Error(/propio/.test(error.message) ? 'Ese es tu propio código. Necesitas el de la otra persona.' : /incorrecto/.test(error.message) ? 'Ese código no es de nadie. Revisa que esté bien escrito.' : 'No se ha podido. Comprueba la conexión.'); return data; },
    quitar: id => va(sb.rpc('quitar_lector', { persona: id })),
    codigoNuevo: () => va(sb.rpc('cambiar_codigo')),
    async visitar(id) { const d = await va(sb.rpc('visitar', { persona: id })); if (!d) return null; const a = d.ajustes || {}, S = { v: 'lib', cur: 0, custom: d.libros.map(deLibro), cases: d.estanterias.map(e => ({ id: e.id, name: e.nombre, by: e.ordenar_por, ord: e.orden })), u: {}, room: a.room || 'rincon', wood: a.wood || 'oak', gh: a.gh ?? true, deco: a.deco || null, pzOff: a.pzOff || [], ads: a.ads, goal: a.goal || {}, oculto: a.oculto || [], sinh: a.sinh || [], pared: a.pared, mueble: a.mueble || {}, mueblet: a.mueblet, pz: a.pz, amigos: a.amigos, premio: a.premio, foto: '' };
      for (const r of d.mios) S.u[r.libro] = { own: r.tengo ? 1 : 0, wish: r.deseado ? 1 : 0, shelf: r.estanteria || S.cases[0]?.id, got: r.conseguido || '', read: r.lecturas[0] || '', prev: r.lecturas.slice(1), now: r.leyendo, rate: r.valoracion, ed: r.edicion, pp: r.cambios?.paginas, ch: r.cambios?.ficha };
      if (!S.cases.length) S.cases = [{ id: 'x', name: 'Estantería', by: 'saga' }]; return { nombre: d.nombre, S }; },
    async catalogo(body) { const { data, error } = await sb.functions.invoke('catalogo', { body }); if (error) throw error; return data; },
    async salir(forzar) { if (sucio) await sincronizar(); if (sucio && !forzar) return false; clearTimeout(t1); clearTimeout(t2); uid = ''; soloMem = false; mem.clear(); await idb('readwrite', o => o.clear()); await sb.auth.signOut({ scope: 'local' }); location.reload(); return true; },
    async cambiarClave(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw new Error(claro(error)); },
    async borrarCuenta() { const { data } = await sb.storage.from('fotos').list(uid, { limit: 1000 }); if (data?.length) await sb.storage.from('fotos').remove(data.map(f => `${uid}/${f.name}`)); await va(sb.rpc('borrar_mi_cuenta')); sucio = false; return this.salir(true); }
  };
})();
