import json,re
from playwright.sync_api import sync_playwright
mal=0
def ok(n,c):
    global mal; print('bien ' if c else 'MAL  ',n); mal+=not c
OL={'docs':[{'key':'/works/A','title':'Harry Potter y la cámara secreta','author_name':['J. K. Rowling'],'first_publish_year':1998,'number_of_pages_median':288,'cover_i':5,'subject':['Magic','Fantasy fiction'],'editions':{'docs':[{'title':'Harry Potter y la cámara secreta (Harry Potter, 2)','isbn':['9788498382679']}]}},{'key':'/works/B','title':'Harry Potter y el cáliz de fuego','author_name':['J. K. Rowling'],'first_publish_year':2000,'subject':['Fantasy']}]}
def ruta(r):
    u=r.request.url
    if '/api/books' in u: r.fulfill(json={'ISBN:9788498381443':{'title':'Libro escaneado <b>x</b>','authors':[{'name':'Autora'}],'number_of_pages':321,'publish_date':'mayo de 2010'}} if '9788498381443' in u else {},headers={'access-control-allow-origin':'*'})
    elif 'covers' in u: r.abort()
    elif '/works/' in u: r.fulfill(json={'description':{'value':'Una sinopsis.'}},headers={'access-control-allow-origin':'*'})
    else: r.fulfill(json=OL,headers={'access-control-allow-origin':'*'})
def movil(b,**k):
    c=b.new_context(viewport={'width':390,'height':844},**k); c.route(re.compile('openlibrary'),ruta); c.route(re.compile('fonts.g'),lambda r:r.abort()); g=c.new_page(); g.on('pageerror',lambda e:(ok('sin errores: '+str(e),False))); g.on('console',lambda m:print('   consola:',m.text[:200]) if m.type in('warning','error') and 'ERR_FAILED' not in m.text else 0); g.goto('http://localhost:8123/'); g.wait_for_selector('#pform:not([hidden])'); return c,g
def alta(g,n,cod):
    g.click('[data-pm=nueva]'); g.fill('#p-nombre',n); g.fill('#p-correo',n.lower()+'@prueba.es'); g.fill('#p-clave','contrasena-de-prueba'); g.fill('#p-codigo',cod); g.click('#pok')
def entra(g,n): g.fill('#p-correo',n.lower()+'@prueba.es'); g.fill('#p-clave','contrasena-de-prueba'); g.click('#pok'); g.wait_for_selector('#puerta',state='hidden')
sin=lambda g:(g.wait_for_timeout(2600),g.wait_for_function("NUBE.estado==='ok'"))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture=/tmp/video.mjpeg']); cod=open('/tmp/codigo').read()
    c1,a=movil(b); a.screenshot(path='/tmp/p0.png'); alta(a,'Ana','NOVALE'); a.wait_for_selector('#perr:not([hidden])'); ok('código malo: '+a.inner_text('#perr'),'código' in a.inner_text('#perr'))
    a.fill('#p-codigo',cod); a.click('#pok'); a.wait_for_selector('#puerta',state='hidden'); ok('Ana entra con biblioteca vacía',a.locator('.mini:not(.new)').count()==1); a.screenshot(path='/tmp/p1.png')
    a.click('[data-a=add]'); a.fill('#q','harry potter'); a.wait_for_selector('#res [data-q=own]'); a.wait_for_timeout(200); a.screenshot(path='/tmp/p2.png'); ok('encuentra 2 libros',a.locator('#res>div').count()==2)
    a.click('#res [data-q=own] >> nth=0'); ok('se coloca: '+a.inner_text('#toast'),'primera' in a.inner_text('#toast')); a.click('#res [data-b]'); a.wait_for_timeout(300); t=a.inner_text('#din'); ok('saga separada del título','Harry Potter, libro 2' in t); ok('llega la sinopsis','Una sinopsis.' in t); ok('portada que falla deja el título',a.locator('.face .t').count()>0)
    a.click('[data-a=completar]'); a.wait_for_selector('[data-a=todos]'); ok('saga completa: '+a.inner_text('#rest').replace(chr(10),' '),'Faltan estos 3' in a.inner_text('#rest')); a.screenshot(path='/tmp/p6.png'); a.click('[data-a=todos]'); a.wait_for_timeout(200); a.click('[data-a=close]')
    a.click('[data-a=add]'); a.fill('#q','978-84-9838-144-3'); a.wait_for_selector('#res [data-q=own]'); ok('por ISBN, sin colar HTML','<b>x</b>' in a.inner_text('#res')); a.click('#res [data-q=own]'); a.click('#res [data-b]'); a.click('[data-a=read]'); a.click('[data-star="4"]'); a.fill('#f-note','me gustó'); a.set_input_files('#f-photo','web/arte/gatito.webp'); a.wait_for_selector('.face img'); a.click('[data-a=close]'); sin(a)
    a.evaluate("document.querySelector('.mini').click()"); a.wait_for_timeout(900); ok('sin la saga completa va en Sueltos',a.locator('.balda').count()>=1); a.click('#back')
    c2,x=movil(b); entra(x,'Ana'); x.wait_for_timeout(1200); x.screenshot(path='/tmp/p3.png'); ok('en otro móvil: '+x.inner_text('#sub'),'2 libros' in x.inner_text('#sub'))
    u=x.evaluate("new Promise(k=>{const r=indexedDB.open('rincon',1);r.onsuccess=()=>{const q=r.result.transaction('d').objectStore('d').get('todo');q.onsuccess=()=>k(q.result)}})"); v=[z for z in u['S']['u'].values() if z.get('rate')==4][0]; ok('lectura, nota y foto llegan',bool(v['read']) and v['note']=='me gustó' and v['photo'].startswith('data:image'))
    ok('el hueco de la saga llega',len(u['S']['custom'])==5)
    c3,l=movil(b); alta(l,'Leo',cod); l.wait_for_selector('#puerta',state='hidden'); ok('Leo no ve los libros de Ana','vacía' in l.inner_text('#sub')); l.click('[data-a=add]'); l.fill('#q','camara'); l.wait_for_selector('#res [data-q=own]'); l.click('#res [data-q=own] >> nth=0'); l.click('#res [data-b] >> nth=0'); l.click('[data-a=corregir]'); l.fill('#e-title','Cambio de Leo'); l.click('#eform .hot'); ok('Leo corrige solo para él',l.inner_text('#dh')=='Cambio de Leo'); l.click('[data-a=close]'); sin(l)
    a.evaluate("NUBE.sincronizar(true)"); a.wait_for_timeout(800); ok('a Ana no le cambia el título','Cambio de Leo' not in json.dumps(a.evaluate("NUBE.nombre"))+a.content())
    c2.set_offline(True); x.click('[data-v=stats]'); x.click('[data-a=goal]'); x.fill('#g-n','20'); x.click('#gform .hot'); x.wait_for_timeout(2500); ok('sin conexión avisa',x.evaluate('NUBE.estado')=='sinred'); c2.set_offline(False); x.wait_for_timeout(1500); ok('al volver, guarda',x.evaluate('NUBE.estado')=='ok'); a.reload(); a.wait_for_selector('#puerta',state='hidden'); a.wait_for_timeout(900); a.click('[data-v=stats]'); ok('el objetivo llega al otro móvil','de 20' in a.inner_text('.goal')); 
    a.click('[data-v=lib]'); a.click('[data-a=add]'); a.click('[data-a=scan]'); a.wait_for_timeout(500); a.screenshot(path='/tmp/p7.png'); a.wait_for_function("document.querySelector('#q')?.value==='9788498381443'",timeout=15000); ok('la cámara en directo lee el código',True); a.click('[data-a=close]')
    a.click('[data-a=add]'); a.set_input_files('#s-foto','/tmp/foto.jpg'); a.wait_for_function("document.querySelector('#q')?.value==='9788498381443'",timeout=15000); ok('lee una foto torcida y borrosa',True); a.set_input_files('#s-foto','/tmp/nada.jpg') if a.locator('#s-foto').count() else (a.click('[data-a=close]'),a.click('[data-a=add]'),a.set_input_files('#s-foto','/tmp/nada.jpg')); a.wait_for_function("document.querySelector('#scan').textContent.includes('No veo')",timeout=20000); ok('avisa si la foto no tiene código',True); a.click('[data-a=close]')
    a.click('[data-a=cfg]'); a.locator('#cuenta').scroll_into_view_if_needed(); a.screenshot(path='/tmp/p4.png'); ok('cuenta: '+a.inner_text('#cuenta').replace('\n',' '),'Todo guardado' in a.inner_text('#cuenta')); a.click('[data-a=salir]'); a.wait_for_selector('#pform:not([hidden])'); ok('al salir pide entrar',True)
    l.click('[data-a=cfg]'); l.click('[data-a=borrar]'); l.fill('#x-1','BORRAR'); l.click('#xform .hot'); l.wait_for_selector('#pform:not([hidden])'); l.fill('#p-correo','leo@prueba.es'); l.fill('#p-clave','contrasena-de-prueba'); l.click('#pok'); l.wait_for_selector('#perr:not([hidden])'); ok('cuenta borrada: ya no entra',True)
print(f'{mal} FALLOS' if mal else 'TODO BIEN')
