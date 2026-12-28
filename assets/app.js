/* Editor C, de Diego Segurotti (ArtPrograms Studio). Uso libre dentro de este sitio, sin fines comerciales. Prohibido copiar, redistribuir o vender sin permiso. PolyForm Strict License 1.0.0. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // íconos propios (sprite inline en la página, docs/identidad/iconos.svg): <svg class="i"><use href="#i-nombre"/></svg>
  const NS = 'http://www.w3.org/2000/svg';
  function ico(nombre) {
    const sv = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    sv.setAttribute('class', 'i'); sv.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + nombre); sv.appendChild(u); return sv;
  }
  const ta = $('code'), hl = $('hl'), ul = $('ul'), fm = $('fm'), gut = $('gut'), out = $('out'), cons = $('console'),
    diag = $('diag'), diagList = $('diagList'), statusEl = $('status'), runBtn = $('run'), stopBtn = $('stop'),
    inTxt = $('inTxt'), layers = [hl, ul, fm];
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  /* ---------- almacenamiento local (todo queda en este dispositivo) ---------- */
  let storeWarned = 0;   // momento del último aviso: si sigue sin poder guardar, se vuelve a avisar cada minuto (antes avisaba una sola vez y después se perdía todo en silencio)
  const store = {
    get(k, d) { try { const v = localStorage.getItem('editorc.' + k); return v === null ? d : v; } catch (e) { return d; } },
    // devuelve true si quedó guardado; callado = sin el aviso general (quien llama avisa con sus palabras)
    set(k, v, callado) {
      try { localStorage.setItem('editorc.' + k, v); storeWarned = 0; return true; }
      catch (e) {
        if (!callado && Date.now() - storeWarned > 60000) { storeWarned = Date.now(); toast('No se pudo guardar en este dispositivo (¿navegación privada o sin espacio?). Descarga el .c para no perder el trabajo.'); }
        return false;
      }
    },
    json(k, d) { try { const v = JSON.parse(store.get(k, '')); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  };
  // Para armar HTML con texto del alumno (capas del editor). Hoy solo se usa como contenido de un elemento, donde alcanza con & < >;
  // las comillas también se escapan por si algún día se usa dentro de un atributo.
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  /* Todo lo que no escribió el alumno en esta sesión (lo guardado en el navegador, un enlace, un archivo importado, un .c) se revisa antes de usarlo:
     tipo, largo y caracteres. Un nombre no lleva caracteres de control ni marcas de dirección (las que hacen que «exe.jpg» se lea al revés). */
  const RARO = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g;
  const texto = (v, max) => (typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : '').slice(0, max);
  const nombreLimpio = (v, max) => texto(v, 400).replace(RARO, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 60).trim();

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(msg, label, fn, sticky) {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    const dlgAbierto = document.querySelector('dialog[open]');
    const anfitrion = dlgAbierto || document.body;
    if (t.parentNode !== anfitrion) anfitrion.appendChild(t);
    t.textContent = msg + ' ';
    if (label) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mini'; b.textContent = label;
      b.addEventListener('click', () => { fn(); t.hidden = true; });
      t.appendChild(b);
    }
    if (sticky) {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'btn mini'; c.textContent = 'Después';
      c.addEventListener('click', () => { t.hidden = true; });
      t.appendChild(c);
    }
    t.hidden = false;
    clearTimeout(toastTimer); if (!sticky) toastTimer = setTimeout(() => { t.hidden = true; }, label ? 9000 : 4500);
  }

  // un aviso escrito dentro de una ventana no se pierde cuando la ventana se cierra («Deshacer» incluido): pasa a la página
  function soltarToast(d) { const t = $('toast'); if (t && !t.hidden && t.parentNode === d) (document.querySelector('dialog[open]') || document.body).appendChild(t); }
  // al rearmar una lista se pierde el botón que tenía el foco: con el teclado habría que empezar desde arriba
  function enfocar(e) { if (e && !e.disabled) e.focus({ preventScroll: true }); }

  /* ---------- datos del alumno y cabecera ---------- */
  let user = (function () {
    const g = store.json('user', {}), u = { name: '', dni: '', curso: '', mat: '', ciclo: '' };
    if (g && typeof g === 'object' && !Array.isArray(g)) for (const k of Object.keys(u)) if (Object.prototype.hasOwnProperty.call(g, k)) u[k] = nombreLimpio(g[k], 120);
    return u;
  })();
  function headerText() {
    const c = user.ciclo || String(new Date().getFullYear());
    return ['// ' + (user.name || 'Apellido/s, Nombre/s'), '// ' + (user.curso || 'Curso'), '// ' + (user.mat || 'Materia'),
      '// ' + (/ciclo/i.test(c) ? c : 'Ciclo ' + c)].join('\n');
  }
  function template() { return headerText() + '\n\n#include <stdio.h>\n\nint main() {\n    \n}\n'; }

  /* ---------- programas guardados ---------- */
  const MAX_PRUEBAS = 30;
  // pruebas guardadas con un programa: [{ n: nombre, i: entrada, e: lo que debería mostrar (si el alumno lo escribió) }]
  // las de un ejercicio del libro llevan además ej (se comparan con revisaEjercicio), o, x, libre, ult y todo (ver src/ejercicios.js)
  function pruLimpiar(t) {
    if (!Array.isArray(t)) return undefined;
    const l = t.filter((x) => x && typeof x === 'object' && typeof x.i === 'string').slice(0, MAX_PRUEBAS).map((x) => Object.assign({ n: nombreLimpio(x.n, 40), i: x.i.slice(0, 5000) }, typeof x.e === 'string' && x.e.trim() ? { e: x.e.slice(0, 2000) } : {},
      x.ej && typeof x.e === 'string' && x.e.trim() ? { ej: 1 } : {}, x.ej && Array.isArray(x.x) ? { x: x.x.filter((v) => typeof v === 'string' && v.trim()).slice(0, 10).map((v) => v.slice(0, 60)) } : {}, x.ej && Array.isArray(x.o) ? { o: x.o.filter((v) => typeof v === 'string' && v.trim()).slice(0, 4).map((v) => v.slice(0, 2000)) } : {},
      x.ej && x.libre ? { libre: 1 } : {}, x.ej && x.ult ? { ult: 1 } : {}, x.ej && x.todo ? { todo: 1 } : {}));
    return l.length ? l : undefined;
  }
  // un programa guardado: solo los campos conocidos, cada uno con su tipo (lo demás se descarta)
  function progLimpio(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.code !== 'string' || !(typeof p.id === 'string' || typeof p.id === 'number') || p.id === '') return null;
    return { id: String(p.id).slice(0, 40), name: nombreLimpio(p.name) || 'Programa', code: p.code, input: typeof p.input === 'string' ? p.input : '', t: typeof p.t === 'number' && isFinite(p.t) ? p.t : Date.now(), tests: pruLimpiar(p.tests) , auto: p.auto === true || (p.auto === undefined && /^Programa( \d+)?$/.test(nombreLimpio(p.name))) };
  }
  let progs = store.json('progs', []);
  if (!Array.isArray(progs)) progs = [];
  progs = progs.map(progLimpio).filter(Boolean);
  let cur = null;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function nextName(base) {
    base = base || 'Programa';
    const names = new Set(progs.map((p) => p.name));
    if (!names.has(base)) return base;
    for (let i = 2; ; i++) if (!names.has(base + ' ' + i)) return base + ' ' + i;
  }

  // Nombre automático: si el primer printf del programa dice «Ejercicio 20-a», «Ejemplo 3», «TP 9»… el programa se llama así,
  // y cambia cuando cambia ese texto. Si el alumno le pone un nombre a mano, deja de cambiar solo.
  // «Ejercicio 20-a», «Ej. 3», «TP 9», «Problema B»: la palabra, y enseguida un número o una letra mayúscula suelta (así «Ejecutando suma» o «Ejemplo de uso» no cuentan)
  const RE_TIT = /^(?:ejercicio|ejemplo|actividad|problema|trabajo pr[aá]ctico|tp|ej)\b[\s.:\-]*(?:n[º°.]?\s*)?(.*)$/i;
  const esTitulo = (t) => { const m = RE_TIT.exec(t); return !!m && /^(\d|[A-Z](?![A-Za-zÁÉÍÓÚáéíóúñÑ]))/.test(m[1]); };
  function tituloDelPrimerPrintf(code) {
    const sin = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'])\/\/.*$/gm, '$1');
    const m = /\bprintf\s*\(\s*"((?:[^"\\\n]|\\.)*)"/.exec(sin);
    if (!m) return '';
    let t = m[1].replace(/\\[nrt]/g, ' ').replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim().replace(/^[^A-Za-zÁÉÍÓÚáéíóú]+/, '').replace(/[\s:*\-–—=_.]+$/, '');
    return esTitulo(t) ? nombreLimpio(t, 40) : '';
  }
  function aplicarNombre(v) {
    cur.name = v; $('pnameTxt').textContent = v; $('pname').setAttribute('aria-label', 'Programa actual: ' + v + '. Abrir lista de programas');
  }
  function autoNombre() {
    if (!cur || !cur.auto) return;
    const t = tituloDelPrimerPrintf(cur.code);
    if (!t || t === cur.name) return;
    const otros = new Set(progs.filter((x) => x !== cur).map((x) => x.name));
    let v = t; for (let i = 2; otros.has(v); i++) v = t + ' (' + i + ')';
    if (v !== cur.name) aplicarNombre(v);
  }
  let guardadoOk = true;   // ¿entró el último guardado? (si el navegador se quedó sin espacio, no)
  // Dos pestañas o ventanas (por ejemplo el sitio y la app instalada) comparten lo guardado: antes de escribir se suman los programas
  // que la otra guardó y, de los que están en las dos, se queda la versión más nueva. Lo borrado acá no se vuelve a sumar.
  // Lo borrado se anota (id y cuándo) también en el almacenamiento: así la otra ventana, que todavía tiene el programa, no lo vuelve a guardar.
  function leerBorrados() { const b = store.json('borrados', {}), r = {}; if (b && typeof b === 'object' && !Array.isArray(b)) Object.keys(b).forEach((k) => { if (typeof b[k] === 'number' && isFinite(b[k])) r[k] = b[k]; }); return r; }
  function anotarBorrado(id, cuando) {
    const b = leerBorrados(); if (cuando) b[id] = cuando; else delete b[id];
    const ks = Object.keys(b).sort((x, y) => b[y] - b[x]).slice(0, 300), r = {}; ks.forEach((k) => { r[k] = b[k]; });
    store.set('borrados', JSON.stringify(r), true);
  }
  // Nombre y pruebas también son cambios: si no se les pone fecha, la ventana que tiene la copia vieja la escribe encima
  const firmas = new Map(), firma = (p) => p.name + '\n' + JSON.stringify(p.tests || []);
  progs.forEach((p) => firmas.set(p.id, firma(p)));
  function fecharCambios() { progs.forEach((p) => { const f = firma(p); if (firmas.has(p.id) && firmas.get(p.id) !== f) p.t = Date.now(); firmas.set(p.id, f); }); }
  function fusionarGuardado() {
    fecharCambios();
    let g; try { g = store.json('progs', []); } catch (e) { return; }
    if (!Array.isArray(g)) return;
    const borr = leerBorrados(), seFue = (p) => borr[p.id] >= p.t;
    for (let i = progs.length - 1; i >= 0; i--) if (progs[i] !== cur && seFue(progs[i])) progs.splice(i, 1);
    const sinCambios = !!cur && ta.value === cur.code && inTxt.value === cur.input;
    g.map(progLimpio).filter(Boolean).forEach((q) => {
      if (seFue(q)) return;
      const mio = progs.find((x) => x.id === q.id);
      if (!mio) progs.push(q);
      else if (q.t > mio.t && (mio !== cur || sinCambios)) Object.assign(mio, q);
    });
    progs.forEach((p) => firmas.set(p.id, firma(p)));
  }
  // al volver a una pestaña, o cuando otra guarda: si acá no se había escrito nada, se muestra lo más nuevo
  function sincronizarOtraVentana() {
    if (!cur) return;
    const sinCambios = ta.value === cur.code && inTxt.value === cur.input;
    fusionarGuardado();
    if ($('pnameTxt').textContent !== cur.name) { $('pnameTxt').textContent = cur.name; $('pname').setAttribute('aria-label', 'Programa actual: ' + cur.name + '. Abrir lista de programas'); }
    if (sinCambios && (ta.value !== cur.code || inTxt.value !== cur.input)) {
      ta.value = cur.code; inTxt.value = cur.input; refresh(); updateInDot(); $('pnameTxt').textContent = cur.name;
    }
  }
  window.addEventListener('storage', (e) => { if (e.key === 'editorc.progs') sincronizarOtraVentana(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizarOtraVentana(); });
  function persist(callado) { fusionarGuardado(); const borr = leerBorrados(); guardadoOk = store.set('progs', JSON.stringify(progs.filter((p) => !(borr[p.id] >= p.t))), callado); store.set('cur', cur ? cur.id : '', true); return guardadoOk; }
  let saveTimer = null;
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 350); }
  function flushSave() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!cur) return;
    if (cur.code !== ta.value || cur.input !== inTxt.value) { cur.code = ta.value; cur.input = inTxt.value; cur.t = Date.now(); autoNombre(); }   // si no se tocó nada, no se pisa lo que otra ventana pudo guardar
    persist();
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  window.addEventListener('beforeunload', flushSave);

  // origen: de dónde viene el texto ('c' archivo o ejemplo, 'a' plantilla, 'u' programa de antes); hoy no se usa
  function showProgram(p, origen) {
    cur = p; pruAlDia(p); pruInvalidar();
    stopRun(true);
    ta.value = p.code; inTxt.value = p.input || '';
    cerrarBurbuja();
    ta.scrollTop = 0; ta.scrollLeft = 0;
    clearProblems(); clearConsole(); setStatus('Listo');
    $('pnameTxt').textContent = p.name; $('pname').setAttribute('aria-label', 'Programa actual: ' + p.name + '. Abrir lista de programas');
    updateInDot(); refresh(); updatePos();
    if (fbar.open) updateFind(true);
    persist();
  }
  function newProgram(name, code, input) {
    if (cur) flushSave();
    const p = { id: uid(), name: nextName(name), code: code === undefined ? template() : code, input: input || '', t: Date.now(), auto: name === undefined };
    progs.push(p); showProgram(p, code === undefined ? 'a' : 'c');
    return p;
  }
  function isPristine(code) { return !code.trim() || EXAMPLES.some((x) => x.c === code) || code === template(); }

  /* ---------- vista del código: sangría y espacios (solo cambian cómo se ve) ---------- */
  let SANG = [2, 3, 4, 8].indexOf(parseInt(store.get('sang', '4'), 10)) >= 0 ? parseInt(store.get('sang', '4'), 10) : 4;
  let verEsp = store.get('ws', '') === '1';
  const SP = () => ' '.repeat(SANG);
  function aplicarVista() {
    const r = document.documentElement;
    r.style.setProperty('--tab', String(SANG));
  }
  aplicarVista();

  /* ---------- resaltado ---------- */
  const HL_RE = /(\/\*[\s\S]*?\*\/|\/\*[\s\S]*$|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"?)|('(?:\\.|[^'\\\n])*'?)|(^[ \t]*#[^\n]*)|(\b(?:int|float|double|char|void|long|short|unsigned|signed|const|static|bool)\b)|(\b(?:if|else|while|do|for|return|break|continue|switch|case|default|sizeof)\b)|(\b\d+\.?\d*(?:[eE][+-]?\d+)?[fFlLuU]*\b|\.\d+\b)|(\b[A-Za-z_]\w*(?=\s*\())/gm;
  const CLS = [null, 'c', 's', 's', 'p', 't', 'k', 'n', 'f'];
  function tokens(src) {
    const res = []; let last = 0, m;
    HL_RE.lastIndex = 0;
    while ((m = HL_RE.exec(src))) {
      if (m[0] === '') { HL_RE.lastIndex++; continue; }
      if (m.index > last) res.push([null, src.slice(last, m.index)]);
      let g = 1; while (g < 9 && m[g] === undefined) g++;
      res.push([CLS[g], m[0]]);
      last = m.index + m[0].length;
    }
    if (last < src.length) res.push([null, src.slice(last)]);
    return res;
  }
  function highlight(src) {
    return tokens(src).map((t) => t[0] ? '<span class="' + t[0] + '">' + esc(t[1]) + '</span>' : esc(t[1])).join('');
  }
  // pinta un texto transparente con rangos marcados {s,e,c} (para subrayados y coincidencias)
  function paint(el, text, ranges) {
    ranges.sort((a, b) => a.s - b.s);
    let res = '', last = 0;
    for (const r of ranges) {
      if (r.s < last || r.e <= r.s) continue;
      res += esc(text.slice(last, r.s)) + '<span class="' + r.c + '">' + esc(text.slice(r.s, r.e)) + '</span>';
      last = r.e;
    }
    el.innerHTML = res + esc(text.slice(last)) + '\n';
    // al vaciar la capa el navegador la manda arriba del todo: se vuelve a alinear con el texto
    if (el !== ta) { el.scrollTop = ta.scrollTop; el.scrollLeft = ta.scrollLeft; }
  }

  /* ---------- editor ---------- */
  let marks = new Map(), lastLines = 0;
  function renderGutter(force) {
    const n = ta.value.split('\n').length;
    if (!force && n === lastLines) return;
    lastLines = n;
    let h = '';
    for (let i = 1; i <= n; i++) { const m = marks.get(i); h += '<div' + (m ? ' class="' + m + '"' : '') + '>' + i + '</div>'; }
    gut.innerHTML = h;
    if (gut.children[curLn]) gut.children[curLn].classList.add('cur');
    gut.scrollTop = ta.scrollTop;
  }
  function refresh() {
    hl.innerHTML = highlight(ta.value) + '\n';
    gdEl.innerHTML = guias(ta.value);
    gdEl.scrollTop = ta.scrollTop; gdEl.scrollLeft = ta.scrollLeft;
    renderGutter(false);
    paintProblems();
    syncScroll();
    updatePos();
  }
  const gdEl = $('gd'), brEl = $('br'), curEl = $('curline'), codeBox = $('codeBox');
  layers.push(gdEl, brEl);
  // guías de sangría (y espacios visibles si se pidió): una capa transparente, solo para leer la estructura
  function guias(src) {
    if (src.length > 300000) return '\n';
    const ws = verEsp, dot = '<b class="sp">·</b>';
    return src.split('\n').map((ln) => {
      const m = /^[ \t]*/.exec(ln)[0];
      let h = '', k = 0;
      while (k < m.length) {
        if (m[k] === '\t') { h += '<i class="ig' + (ws ? ' tb' : '') + '">\t</i>'; k++; }
        else {
          let j = k; while (j < m.length && m[j] === ' ') j++;
          let n = j - k;
          while (n >= SANG) { h += '<i class="ig">' + (ws ? dot.repeat(SANG) : SP()) + '</i>'; n -= SANG; }
          if (n) h += ws ? dot.repeat(n) : ' '.repeat(n);
          k = j;
        }
      }
      if (ws) h += esc(ln.slice(m.length)).replace(/ /g, dot).replace(/\t/g, '<i class="tb">\t</i>');
      return h;
    }).join('\n') + '\n';
  }
  let curLn = 0, lastSb = [-1, -1];
  function syncScroll() {
    layers.forEach((l) => { l.scrollTop = ta.scrollTop; l.scrollLeft = ta.scrollLeft; });
    gut.scrollTop = ta.scrollTop;
    codeBox.style.setProperty('--sy', ta.scrollTop + 'px');
    // con barras de desplazamiento clásicas (Windows) el área del texto es más baja que las capas y el número de línea:
    // se les suma ese alto para que lleguen hasta el final igual que el texto y no se corran
    const sbh = ta.offsetHeight - ta.clientHeight, sbw = ta.offsetWidth - ta.clientWidth;
    if (sbh !== lastSb[0] || sbw !== lastSb[1]) {
      lastSb = [sbh, sbw];
      ta.closest('.editor').style.setProperty('--sbh', sbh + 'px'); ta.closest('.editor').style.setProperty('--sbw', sbw + 'px');
      layers.forEach((l) => { l.scrollTop = ta.scrollTop; l.scrollLeft = ta.scrollLeft; }); gut.scrollTop = ta.scrollTop;
    }
    curEl.style.top = (12 + curLn * lineH() - ta.scrollTop) + 'px';
  }
  function lineH() { return (parseFloat(getComputedStyle(ta).fontSize) || 15) * 1.5; }
  function marcarActual(ln) {
    const k = gut.children;
    if (k[curLn]) k[curLn].classList.remove('cur');
    curLn = ln;
    if (k[ln]) k[ln].classList.add('cur');
    curEl.style.top = (12 + ln * lineH() - ta.scrollTop) + 'px';
  }
  // pareja del paréntesis, corchete o llave que toca el cursor (ignora lo que está en comentarios, textos y #líneas)
  function marcarPareja() {
    const v = ta.value, s = ta.selectionStart;
    if (ta.selectionEnd !== s || v.length > 60000) { brEl.innerHTML = ''; brEl.scrollTop = ta.scrollTop; brEl.scrollLeft = ta.scrollLeft; return; }
    const PAR = { '(': ')', '[': ']', '{': '}', ')': '(', ']': '[', '}': '{' };
    let pos = -1;
    if (s > 0 && PAR[v[s - 1]]) pos = s - 1; else if (s < v.length && PAR[v[s]]) pos = s;
    if (pos < 0) { brEl.innerHTML = ''; brEl.scrollTop = ta.scrollTop; brEl.scrollLeft = ta.scrollLeft; return; }
    const skip = new Uint8Array(v.length); let at = 0;
    tokens(v).forEach(([c, t]) => { if (c === 'c' || c === 's' || c === 'p') skip.fill(1, at, at + t.length); at += t.length; });
    if (skip[pos]) { brEl.innerHTML = ''; brEl.scrollTop = ta.scrollTop; brEl.scrollLeft = ta.scrollLeft; return; }
    const ch = v[pos], op = '([{'.indexOf(ch) >= 0, other = PAR[ch], dir = op ? 1 : -1;
    let depth = 0, m = -1;
    for (let i = pos; i >= 0 && i < v.length; i += dir) {
      if (skip[i]) continue;
      if (v[i] === ch) depth++; else if (v[i] === other) { depth--; if (!depth) { m = i; break; } }
    }
    paint(brEl, v, m < 0 ? [{ s: pos, e: pos + 1, c: 'bu' }] : [{ s: pos, e: pos + 1, c: 'bm' }, { s: m, e: m + 1, c: 'bm' }]);
  }
  const auto = (fn) => fn();   // las inserciones automáticas del editor pasan por acá
  /* cierre automático de llaves, paréntesis y comillas: apagado por defecto (que el alumno tipee todo) */
  let autoCierre = store.get('autocierre', '') === '1';
  let gccIngles = store.get('gccingles', '') === '1';
  let ajustar = store.get('ajustar', '') === '1';

  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('input', () => {
    if (problems.length && ta.value.split('\n').length !== problemLines) clearProblems();
    refresh(); scheduleSave();
    if (fbar.open) updateFind(false);
    updatePos();
  });

  /* ---------- barra de símbolos (solo celular): un toque escribe un símbolo, igual que tipearlo ---------- */
  const SIMBOLOS = ['{', '}', '(', ')', '[', ']', ';', '"', "'", '&', '*', '%', '#', '<', '>', '=', '!', '|', '\\', '/', '+', '-', ','];
  let simbolos = store.get('simbolos', '1') !== '0';
  function armarBarraSimbolos() {
    const bar = $('symbar'); if (!bar || bar.childNodes.length) return;
    const mk = (txt, aria, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', aria);
      b.addEventListener('pointerdown', (e) => e.preventDefault());   // no le saca el foco al código: el teclado se queda abierto
      b.addEventListener('click', fn); bar.appendChild(b); return b;
    };
    mk('←', 'Mover el cursor a la izquierda', () => { ta.focus({ preventScroll: true }); const p = Math.max(0, ta.selectionStart - 1); ta.setSelectionRange(p, p); });
    mk('→', 'Mover el cursor a la derecha', () => { ta.focus({ preventScroll: true }); const p = Math.min(ta.value.length, ta.selectionEnd + 1); ta.setSelectionRange(p, p); });
    mk('⇥', 'Sangría (Tab)', () => insert(' '.repeat(SANG)));
    SIMBOLOS.forEach((c) => mk(c, 'Símbolo ' + c, () => insert(c)));
  }
  function mostrarBarraSimbolos() { const bar = $('symbar'); if (!bar) return; bar.hidden = !(coarse && simbolos && document.activeElement === ta && !ta.readOnly); }
  armarBarraSimbolos();
  ta.addEventListener('focus', mostrarBarraSimbolos);
  ta.addEventListener('blur', () => { setTimeout(mostrarBarraSimbolos, 0); });
  function insert(text) {
    if (ta.readOnly) return;
    ta.focus({ preventScroll: true });
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok) {
      const s = ta.selectionStart, e = ta.selectionEnd;
      ta.setRangeText(text, s, e, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  }
  // reemplaza un tramo manteniendo el historial de deshacer; devuelve el foco a donde estaba
  function editRange(s, e, text) {
    const prev = document.activeElement;
    guard = true;
    try { auto(() => { ta.focus({ preventScroll: true }); ta.setSelectionRange(s, e); insert(text); }); } finally { guard = false; }
    if (prev && prev !== ta && prev.focus) prev.focus({ preventScroll: true });
  }
  function lineStart(v, pos) { return v.lastIndexOf('\n', pos - 1) + 1; }
  function lineIndexAt(v, pos) { let n = 0; for (let i = v.indexOf('\n'); i >= 0 && i < pos; i = v.indexOf('\n', i + 1)) n++; return n; }

  function toggleComment() {
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    const a = lineStart(v, s);
    const b = en > s && v[en - 1] === '\n' ? en - 1 : en;
    const eol = v.indexOf('\n', b), bb = eol < 0 ? v.length : eol;
    const lines = v.slice(a, bb).split('\n');
    const some = lines.filter((l) => l.trim());
    if (!some.length) return;
    let nl;
    if (some.every((l) => /^\s*\/\//.test(l))) nl = lines.map((l) => l.replace(/^(\s*)\/\/ ?/, '$1'));
    else {
      const ind = Math.min.apply(null, some.map((l) => /^[ \t]*/.exec(l)[0].length));
      nl = lines.map((l) => (l.trim() ? l.slice(0, ind) + '// ' + l.slice(ind) : l));
    }
    const text = nl.join('\n');
    guard = true; try { auto(() => { ta.setSelectionRange(a, bb); insert(text); ta.setSelectionRange(a, a + text.length); }); } finally { guard = false; }
  }

  let guard = false;
  // si el alumno tipea la '}' final y ya hay una '}' automática en la línea de abajo (programa balanceado), la pisa en vez de agregar otra
  function pisarLlave(v, s, en) {
    if (!autoCierre || s !== en) return false;
    const ls = lineStart(v, s);
    if (!/^[ \t]*$/.test(v.slice(ls, s))) return false;
    const m = /^[ \t]*\n([ \t]*)\}/.exec(v.slice(en));
    if (!m) return false;
    const ab = (v.match(/\{/g) || []).length, ce = (v.match(/\}/g) || []).length;
    if (ab !== ce) return false;
    const fin = en + m[0].length;
    guard = true; try { auto(() => { ta.setSelectionRange(ls, fin); insert(m[1] + '}'); const pos = ls + m[1].length + 1; ta.setSelectionRange(pos, pos); }); } finally { guard = false; }
    return true;
  }
  const OPEN = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
  const CLOSE = new Set([')', ']', '}', '"', "'"]);
  ta.addEventListener('beforeinput', (e) => {
    if (guard || e.isComposing || !autoCierre) return;
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    if (e.inputType === 'insertText' && e.data && e.data.length === 1) {
      const ch = e.data, nx = v[en], pv = v[s - 1];
      if (ch === '}' && pisarLlave(v, s, en)) { e.preventDefault(); return; }
      if (CLOSE.has(ch) && s === en && nx === ch) { e.preventDefault(); ta.setSelectionRange(s + 1, s + 1); return; }
      const close = OPEN[ch];
      if (!close) return;
      if (s !== en) { e.preventDefault(); guard = true; try { auto(() => { insert(ch + v.slice(s, en) + close); ta.setSelectionRange(s + 1, en + 1); }); } finally { guard = false; } return; }
      if (v.slice(lineStart(v, s), s).indexOf('//') >= 0) return;
      const quote = ch === '"' || ch === "'";
      if (quote && (/\w/.test(pv || '') || /\w/.test(nx || ''))) return;
      if (!quote && nx && !/[\s)\]};,]/.test(nx)) return;
      e.preventDefault(); guard = true; try { auto(() => { insert(ch + close); ta.setSelectionRange(s + 1, s + 1); }, { primerCaracterTipeado: true }); } finally { guard = false; }
    } else if (e.inputType === 'deleteContentBackward' && s === en && s > 0 && OPEN[v[s - 1]] === v[s]) {
      e.preventDefault(); guard = true; try { auto(() => { ta.setSelectionRange(s - 1, s + 1); document.execCommand('delete'); }); } finally { guard = false; }
    }
  });

  let tabLibre = false;
  ta.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === '/' || e.code === 'Slash' || (e.shiftKey && e.code === 'Digit7'))) { e.preventDefault(); toggleComment(); return; }
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    // sin trampa de teclado: Esc y después Tab saca el foco del editor (si no, Tab siempre inserta espacios)
    if (e.key === 'Escape') { tabLibre = true; return; }
    if (e.key === 'Tab' && tabLibre) { tabLibre = false; return; }
    if (e.key !== 'Shift') tabLibre = false;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (s === en && !e.shiftKey) { auto(() => insert(SP())); return; }
      const a = lineStart(v, s);
      const b = en > s && v[en - 1] === '\n' ? en - 1 : en;
      const block = v.slice(a, b).split('\n');
      const nb = block.map((l) => e.shiftKey ? l.replace(new RegExp('^( {1,' + SANG + '}|\\t)'), '') : SP() + l).join('\n');
      guard = true; try { auto(() => { ta.setSelectionRange(a, b); insert(nb); ta.setSelectionRange(a, a + nb.length); }); } finally { guard = false; }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !mod && !e.altKey) {
      e.preventDefault();
      const ls = lineStart(v, s);
      const ind = /^[ \t]*/.exec(v.slice(ls, s))[0];
      const before = v[s - 1], after = v[en];
      guard = true;
      try {
        auto(() => {
          if (before === '{' && after === '}') { insert('\n' + ind + SP() + '\n' + ind); const p = s + 1 + ind.length + SANG; ta.setSelectionRange(p, p); }
          else insert('\n' + ind + (before === '{' ? SP() : ''));
        }, { primerCaracterTipeado: true });
      } finally { guard = false; }
      return;
    }
    if (e.key === '}' && !mod) {
      if (pisarLlave(v, s, en)) { e.preventDefault(); return; }
      const ls = lineStart(v, s);
      if (s === en && /^ +$/.test(v.slice(ls, s)) && s - ls >= SANG) { e.preventDefault(); guard = true; try { auto(() => { ta.setSelectionRange(s - SANG, s); insert('}'); }, { primerCaracterTipeado: true }); } finally { guard = false; } }
    }
  });

  function updatePos() {
    const v = ta.value, s = ta.selectionStart, ln = lineIndexAt(v, s);
    $('pos').textContent = 'Lín ' + (ln + 1) + ', Col ' + (s - lineStart(v, s) + 1);
    marcarActual(ln); marcarPareja();
  }
  document.addEventListener('selectionchange', () => { if (document.activeElement === ta) updatePos(); });

  function scrollToPos(pos, center) {
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    const ln = lineIndexAt(ta.value, pos), top = 12 + ln * lh;
    if (center || top < ta.scrollTop + lh || top > ta.scrollTop + ta.clientHeight - 3 * lh) ta.scrollTop = Math.max(0, top - ta.clientHeight / 3);
    syncScroll();
  }
  function goLine(n) {
    if (typeof setTab === 'function' && tabMode()) setTab('ed', true);
    const lines = ta.value.split('\n');
    let pos = 0; for (let i = 0; i < n - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    if (!coarse) ta.focus({ preventScroll: true });
    ta.setSelectionRange(pos, pos + (lines[n - 1] || '').length);
    scrollToPos(pos, true);
    if (coarse) ta.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- buscar y reemplazar ---------- */
  const fbar = { open: false, matches: [], idx: -1, cs: false };
  const fq = $('fq'), fr = $('fr'), fcount = $('fcount');
  function findOpen(replace) {
    fbar.open = true; $('find').hidden = false;
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (sel && sel.indexOf('\n') < 0) fq.value = sel;
    updateFind(true);
    (replace ? fr : fq).focus(); (replace ? fr : fq).select();
  }
  function findClose() { fbar.open = false; $('find').hidden = true; fm.innerHTML = ''; ta.focus({ preventScroll: true }); }
  function updateFind(jump) {
    const q = fq.value, v = ta.value;
    fbar.matches = [];
    if (q) {
      const hay = fbar.cs ? v : v.toLowerCase(), nd = fbar.cs ? q : q.toLowerCase();
      for (let i = hay.indexOf(nd); i >= 0 && fbar.matches.length < 5000; i = hay.indexOf(nd, i + nd.length)) fbar.matches.push(i);
    }
    const n = fbar.matches.length;
    if (!n) fbar.idx = -1;
    else if (jump || fbar.idx < 0 || fbar.idx >= n) {
      let k = fbar.matches.findIndex((p) => p >= ta.selectionStart);
      fbar.idx = k < 0 ? 0 : k;
    }
    paintFind();
    if (jump && n && document.activeElement !== ta) selectMatch(false);
  }
  function paintFind() {
    const q = fq.value.length, n = fbar.matches.length;
    if (!fbar.open || !n) { fm.innerHTML = ''; }
    else paint(fm, ta.value, fbar.matches.map((p, i) => ({ s: p, e: p + q, c: i === fbar.idx ? 'cur' : 'm' })));
    fcount.textContent = !fq.value ? '' : n ? (fbar.idx + 1) + ' de ' + n : 'Sin resultados';
    syncScroll();
  }
  function selectMatch(focus) {
    const p = fbar.matches[fbar.idx]; if (p === undefined) return;
    ta.setSelectionRange(p, p + fq.value.length);
    scrollToPos(p, false); paintFind();
    if (focus) ta.focus({ preventScroll: true });
  }
  function findStep(dir) {
    const n = fbar.matches.length; if (!n) return;
    fbar.idx = (fbar.idx + dir + n) % n; selectMatch(false);
  }
  function replaceOne() {
    const p = fbar.matches[fbar.idx]; if (p === undefined) return;
    editRange(p, p + fq.value.length, fr.value);
    updateFind(false);
    const q = p + fr.value.length;
    const k = fbar.matches.findIndex((x) => x >= q);
    fbar.idx = k < 0 ? 0 : k; if (fbar.matches.length) selectMatch(false); else paintFind();
  }
  function replaceAll() {
    const n = fbar.matches.length; if (!n) return;
    const q = fq.value, v = ta.value;
    let res = '', last = 0;
    fbar.matches.forEach((p) => { res += v.slice(last, p) + fr.value; last = p + q.length; });
    res += v.slice(last);
    editRange(0, v.length, res);
    updateFind(false);
    toast(n === 1 ? 'Se reemplazó 1 coincidencia.' : 'Se reemplazaron ' + n + ' coincidencias.');
  }
  fq.addEventListener('input', () => updateFind(true));
  fq.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); } });
  fr.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } });
  $('find').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); findClose(); } });
  $('fnext').addEventListener('click', () => findStep(1));
  $('fprev').addEventListener('click', () => findStep(-1));
  $('frep').addEventListener('click', replaceOne);
  $('frepall').addEventListener('click', replaceAll);
  $('fclose').addEventListener('click', findClose);
  $('fcase').addEventListener('click', () => { fbar.cs = !fbar.cs; $('fcase').setAttribute('aria-pressed', String(fbar.cs)); updateFind(true); });
  $('findBtn').addEventListener('click', () => (fbar.open ? findClose() : findOpen(false)));

  /* ---------- problemas (errores y avisos) ---------- */
  let problems = [], problemLines = 0;
  function clearProblems() {
    problems = [];
    if (marks.size) { marks = new Map(); renderGutter(true); }
    diag.hidden = true; diagList.innerHTML = ''; pistasEstado.clear();
    paintProblems();
  }
  function paintProblems() {
    if (!problems.length) { ul.innerHTML = ''; return; }
    const v = ta.value, offs = [0];
    for (let i = v.indexOf('\n'); i >= 0; i = v.indexOf('\n', i + 1)) offs.push(i + 1);
    const ranges = [], seen = new Map();
    problems.forEach((p) => { if (p.line && !(seen.get(p.line) === 'e' && p.k !== 'e')) seen.set(p.line, p.k); });
    seen.forEach((k, line) => {
      if (line > offs.length) return;
      const a = offs[line - 1], b = line < offs.length ? offs[line] - 1 : v.length, txt = v.slice(a, b);
      const lead = /^\s*/.exec(txt)[0].length, trail = txt.length - txt.trimEnd().length;
      if (b - trail > a + lead) ranges.push({ s: a + lead, e: b - trail, c: k });
    });
    paint(ul, v, ranges);
  }
  $('diagHead').addEventListener('click', () => {
    const open = $('diagHead').getAttribute('aria-expanded') !== 'true';
    $('diagHead').setAttribute('aria-expanded', String(open)); diagList.hidden = !open;
  });
  /* avisos silenciados por código estable (si el motor lo informa); se guardan en este dispositivo */
  let muted = store.json('muted', []); if (!Array.isArray(muted)) muted = muted && typeof muted === 'object' ? Object.keys(muted) : [];
  muted = muted.filter((c) => typeof c === 'string' && /^[\w-]{1,60}$/.test(c)).slice(0, 200);
  function saveMuted() { store.set('muted', JSON.stringify(muted)); updateMutedRow(); }
  function updateMutedRow() {
    $('mutedRow').hidden = !muted.length;
    $('mutedTxt').textContent = 'Avisos silenciados: ' + muted.join(', ');
  }
  $('mutedReset').addEventListener('click', () => { muted = []; saveMuted(); if (lastRes) renderDiag(lastRes, lastRt, true); toast('Los avisos vuelven a mostrarse.'); });
  let lastRt = null;
  function showDiag(res, rtErr) { lastRt = rtErr || null; renderDiag(res, rtErr, false); }
  function renderDiag(res, rtErr, noScroll) {
    const lines = ta.value.split('\n');
    const items = [];
    let hidden = 0;
    (res.errors || []).forEach((e) => items.push({ k: 'e', line: e.line, msg: e.msg, code: typeof e.code === 'string' ? e.code : '', kb: typeof e.kb === 'string' ? e.kb : '' }));
    if (rtErr) items.push({ k: 'e', line: rtErr.line, msg: rtErr.msg, rt: true });
    (res.warnings || []).forEach((w) => {
      const code = typeof w.code === 'string' ? w.code : '';
      if (code && muted.indexOf(code) >= 0) { hidden++; return; }
      items.push({ k: 'w', line: w.line, msg: w.msg, code, kb: typeof w.kb === 'string' ? w.kb : '' });
    });
    problems = items; problemLines = lines.length;
    // Ayuda 1 (apagada, la predeterminada): no se dice dónde está el error ni qué dice el compilador; solo de qué tipo general es.
    // Ayuda 2 (línea): se indica el número de línea y nada más (sin mensaje, sin sugerencias, sin pistas).
    const conLinea = nivelAyuda >= 2;
    marks = new Map();
    if (conLinea) items.forEach((it) => { if (it.line && marks.get(it.line) !== 'e') marks.set(it.line, it.k); });
    if (!conLinea) problems = [];
    renderGutter(true); paintProblems();
    if (!conLinea) problems = items;
    diagList.innerHTML = '';
    items.forEach((it) => {
      const wrap = document.createElement('div'); wrap.className = 'it ' + it.k;
      if (conLinea && it.line) { wrap.dataset.line = String(it.line); wrap.dataset.txt = lines[it.line - 1] || ''; }
      ayudaItem(it);   // los casos que el editor no supo explicar se guardan en el dispositivo (no se muestran acá)
      const b = document.createElement('button'); b.type = 'button';
      const tag = document.createElement('span'); tag.className = 'tag';
      tag.appendChild(ico(it.k === 'e' ? 'error' : 'aviso'));
      tag.appendChild(document.createTextNode(tipoGeneral(it) + (conLinea && it.line ? ' · línea ' + it.line : '')));
      b.appendChild(tag);
      if (conLinea && it.line) { b.title = 'Ir a la línea ' + it.line; b.addEventListener('click', () => goLine(it.line)); }
      else b.disabled = true;
      wrap.appendChild(b);
      diagList.appendChild(wrap);
    });
    const ne = items.filter((i) => i.k === 'e').length, nw = items.length - ne;
    $('diagTitle').textContent = 'Problemas' + (conLinea && items.length ? ' · ' + (ne ? ne + (ne === 1 ? ' error' : ' errores') : '') + (ne && nw ? ', ' : '') + (nw ? nw + (nw === 1 ? ' aviso' : ' avisos') : '') : '');
    diag.hidden = !items.length;
    diagList.hidden = $('diagHead').getAttribute('aria-expanded') !== 'true';
    const first = items.find((i) => i.k === 'e' && i.line) || items.find((i) => i.line);
    if (conLinea && first && !noScroll) scrollToPos(lineOffset(first.line), false);
  }
  // tipo general del problema, sin detalle (ayuda apagada) y como rótulo (ayuda con línea)
  // familia del error, sin decir cuál es el elemento (la ayuda apagada no entrega la solución, pero tampoco manda a buscar en el lugar equivocado)
  function familiaError(code) {
    const c = String(code || '').replace(/^[EW]-/, '');
    if (/^(sintaxis|falta-punto-coma|llave-sin-cerrar)$/.test(c)) return 'error de sintaxis';
    if (/^(no-declarada|redeclarada|const-modificada)$/.test(c)) return 'error de declaración';
    if (/^(prototipo|sin-prototipo|sin-tipo-retorno|preprocesador|funcion)$/.test(c)) return 'error de funciones o cabeceras';
    if (/^(scanf|printf)/.test(c)) return 'error en una llamada';
    if (/^(switch|break-fuera)$/.test(c)) return 'error de estructura';
    if (c === 'arreglo') return 'error en un arreglo';
    if (/no-soportado/.test(c)) return 'todavía no soportado por el editor';
    return 'error de compilación';
  }
  const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function tipoGeneral(it) { return it.k === 'w' ? 'Aviso' : it.rt ? 'Error al ejecutar' : mayus(familiaError(it.code)); }
  function lineOffset(n) { const l = ta.value.split('\n'); let p = 0; for (let i = 0; i < n - 1 && i < l.length; i++) p += l[i].length + 1; return p; }

  /* ---------- ayuda por niveles, panel «Ayuda», «¿Qué es esto?» y casos sin respuesta ----------
     Todo sale de la base fija (window.KB, datos en assets/kb-data.js): sin red y sin IA. Los scripts de la base
     se cargan después de este (defer), así que siempre se piden de forma perezosa. */
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined && txt !== null) n.textContent = txt; return n; };
  const btnEl = (txt, cls, fn, aria) => { const b = el('button', 'btn ' + (cls || ''), txt); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); if (fn) b.addEventListener('click', fn); return b; };
  const KBx = () => (window.KB && window.KB.cargado ? window.KB : null);
  const kbDatos = () => (window.KB_DATA && typeof window.KB_DATA === 'object' ? window.KB_DATA : { errores: [], ayuda: [], lecciones: [], nombres: [] });
  const asLista = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : typeof v === 'string' && v ? [v] : []);
  const NIVELES_TXT = { 1: 'Apagada: al ejecutar con un error solo se dice que no compiló y de qué tipo es. Encontrarlo es parte del ejercicio.', 2: 'Línea: además se marca el número de línea donde hay un problema. Nada más: sin mensaje, sin sugerencias y sin pistas.' };
  // nivel de ayuda: ?ayuda=1|2 en el enlace (se recuerda en el dispositivo) > lo guardado > 1 (apagada). Solo hay dos niveles.
  let nivelAyuda = (function () {
    let q = null; try { q = new URLSearchParams(location.search).get('ayuda'); } catch (e) { q = null; }
    if (q !== null && /^\s*[012]\s*$/.test(q)) { const n = q.trim() === '2' ? 2 : 1; store.set('ayuda', String(n)); return n; }
    return store.get('ayuda', '') === '2' ? 2 : 1;
  })();
  const almacen = { getItem(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, setItem(k, v) { localStorage.setItem(k, v); } };

  /* --- de un diagnóstico a una explicación --- */
  let ambCache = null;
  // Si muchos casos de la base comparten el mismo mensaje del editor no se sabe cuál es el del alumno: no se afirma nada
  function esAmbiguo(ex) {
    if (!ex || ex.via === 'kb') return false;
    if (!ambCache) { ambCache = {}; (kbDatos().errores || []).forEach((e) => { const k = (e.codigo_editor_actual || '') + '|' + (e.mensaje_editor_actual || ''); ambCache[k] = (ambCache[k] || 0) + 1; }); }
    const e = ex.entrada || {};
    return ambCache[(e.codigo_editor_actual || '') + '|' + (e.mensaje_editor_actual || '')] > 1;
  }
  function explicarDiag(d) {
    const K = KBx(); if (!K) return { estado: 'sinkb' };
    let ex = null;
    try { ex = K.explicar({ line: d.line, msg: d.msg, code: d.code, kb: d.kb }, nivelAyuda); } catch (e) { ex = null; }
    if (!ex || !ex.entrada) return { estado: 'sinexp' };
    if (esAmbiguo(ex)) return { estado: 'ambiguo' };
    return { estado: 'ok', entrada: ex.entrada };
  }
  // los textos de la base nombran las variables y la línea de un programa de ejemplo: se llevan a las del alumno
  function adaptador(d, e) {
    const mapa = {};
    const a = ((e && e.mensaje_editor_actual) || '').match(/'[^']*'/g) || [], b = ((d && d.msg) || '').match(/'[^']*'/g) || [];
    a.forEach((x, i) => {
      const u = (b[i] || '').slice(1, -1), v = x.slice(1, -1);
      if (u && v && u !== v && /^[A-Za-z_]\w*$/.test(u) && /^[A-Za-z_]\w*$/.test(v)) mapa[v] = u;
    });
    const claves = Object.keys(mapa);
    const re = claves.length ? new RegExp('(' + claves.map((k) => k.replace(/[^\w]/g, '\\$&')).join('|') + ')(?![\\p{L}\\d_])', 'gu') : null;
    return (t) => {
      if (typeof t !== 'string') return '';
      t = t.replace(/^L[ií]nea \d+:\s*/, '');
      if (re) t = t.replace(re, (m, g, off, all) => {
        if (/[\p{L}\d_]$/u.test(all.slice(0, off))) return m;   // es el final de otra palabra; (?<!…) no existe en Safari 15 y rompía el panel
        // una "A" de frase («A scanf le falta…») es la preposición, no la variable
        if (m.length === 1 && (off === 0 || /[.:]\s$/.test(all.slice(Math.max(0, off - 2), off))) && /^\s[a-záéíóú]/.test(all.slice(off + 1, off + 3))) return m;
        return mapa[g];
      });
      return t;
    };
  }

  /* --- pistas de a una --- */
  const pistasEstado = new Map();
  function pistasWidget(entrada, clave, adapt, extra) {
    const K = KBx(), box = el('div', 'pistasbox'), ol = el('ol', 'pistas'), act = el('div', 'hact');
    box.appendChild(ol); box.appendChild(act);
    const total = asLista(entrada.pistas).length;
    function pintar(confirmando) {
      const v = pistasEstado.get(clave) || 0;
      ol.innerHTML = ''; act.innerHTML = '';
      ol.hidden = !v;
      for (let n = 1; n <= v; n++) {
        const r = K && K.pista(entrada, n, { vistas: n - 1, confirmar: n === 3 });
        if (!r || r.bloqueada) continue;
        const li = el('li', r.esSolucion ? 'sol' : '', adapt(r.texto));
        if (r.esSolucion) li.insertBefore(el('b', '', 'Casi la solución: '), li.firstChild);
        ol.appendChild(li);
      }
      if (extra) act.appendChild(extra);
      if (v >= total) return;
      if (confirmando) {
        const c = el('div', 'conf');
        c.appendChild(el('span', '', 'Esta pista casi da la solución. ¿Quieres verla de todos modos?'));
        c.appendChild(btnEl('Sí, mostrarla', 'mini', () => { pistasEstado.set(clave, v + 1); pintar(false); }));
        const no = btnEl('Todavía no', 'mini', () => { pintar(false); act.querySelector('button').focus(); });
        c.appendChild(no); act.appendChild(c); no.focus();
        return;
      }
      const sol = v === 2 && total >= 3;
      const b = btnEl(sol ? 'Mostrar la solución' : v === 0 ? 'Pista' : 'Otra pista', 'mini', () => {
        if (sol) { pintar(true); return; }
        pistasEstado.set(clave, v + 1); pintar(false);
        const items = ol.querySelectorAll('li'); if (items.length) items[items.length - 1].scrollIntoView({ block: 'nearest' });
        const nb = act.querySelector('button'); if (nb) nb.focus();
      });
      b.setAttribute('aria-label', sol ? 'Mostrar la solución (pide confirmación)' : v === 0 ? 'Pedir una pista' : 'Pedir otra pista');
      act.insertBefore(b, act.firstChild);
    }
    pintar(false);
    return box;
  }

  /* --- casos sin respuesta: se guardan en el dispositivo; mandarlos es decisión del alumno --- */
  // si el navegador no deja guardar (poco espacio, modo privado), el caso queda en memoria mientras la página esté abierta: se puede enviar igual
  let casosMem = [];
  function guardarConRespaldo(caso) {
    const r = Compartir.guardar(caso, almacen), k = Compartir.clave(caso);
    if (!r || !r.ok) { if (!casosMem.some((c) => Compartir.clave(c) === k)) casosMem.push(caso); }
    return r;
  }
  function olvidarMem(k) { casosMem = casosMem.filter((c) => Compartir.clave(c) !== k); }
  function guardarCaso(it) {
    if (!window.Compartir) return null;
    try {
      const caso = Compartir.nuevoCaso({ codigo: ta.value, entrada: inTxt.value, diag: { nivel: it.k === 'w' ? 'aviso' : 'error', code: it.code, msg: it.msg, line: it.line }, nivelAyuda, version: (window.CONFIG && CONFIG.VERSION) || '' });
      guardarConRespaldo(caso);
      return Compartir.clave(caso);
    } catch (e) { return null; }
  }

  /* --- ayuda de un diagnóstico: { texto, orig, bloque } --- */
  function relacionDe(e) {
    const D = kbDatos(), id = e.id;
    const lec = (D.lecciones || []).find((l) => asLista(l.errores_ids).indexOf(id) >= 0);
    if (lec) return { tipo: 'leccion', entrada: lec };
    const ay = (D.ayuda || []).find((a) => asLista(a.errores_ids).indexOf(id) >= 0);
    if (ay) return { tipo: 'ayuda', entrada: ay };
    return { tipo: 'error', entrada: e };
  }
  function ayudaItem(it) {
    const r = explicarDiag(it);
    if (r.estado === 'sinexp') guardarCaso(it);   // sin cambios: el caso queda guardado en el dispositivo para que el alumno elija si lo manda
  }
  // al editar la línea marcada, la ayuda de ese problema se esconde sola (se vuelve a calcular al ejecutar)
  function revisarViejos() {
    if (!problems.length) return;
    const lines = ta.value.split('\n');
    diagList.querySelectorAll('.it').forEach((w) => {
      const ln = +w.dataset.line;
      if (!ln) return;
      w.classList.toggle('stale', (lines[ln - 1] || '') !== w.dataset.txt);
    });
  }
  ta.addEventListener('input', revisarViejos);

  /* ---------- panel «Ayuda»: buscador y detalle ---------- */
  const dA = $('dAyuda'), aQ = $('aQ'), aList = $('aList'), aDet = $('aDet'), aRes = $('aRes'), aLive = $('aLive'), aSug = $('aSug');
  const TIPO_TXT = { error: 'Error', ayuda: 'Ayuda', leccion: 'Lección' };
  const SUGERENCIAS = ['¿por qué 7/2 da 3?', 'scanf', '&', '%d', 'for', 'while', 'if y else', 'prototipo'];
  let aHist = [];
  function filaResultado(r) {
    const li = el('li'), b = el('button'); b.type = 'button';
    const t = el('span'); t.appendChild(el('span', 'tipo ' + r.tipo, TIPO_TXT[r.tipo] || r.tipo)); t.appendChild(document.createTextNode(' ')); t.appendChild(el('b', '', r.titulo));
    b.appendChild(t);
    if (r.resumen) b.appendChild(el('span', 'sub', r.resumen));
    b.addEventListener('click', () => mostrarDetalle({ tipo: r.tipo, entrada: r.entrada }));
    li.appendChild(b); return li;
  }
  function mostrarResultados(q) {
    aHist = []; aQ.value = q; aDet.hidden = true; aRes.hidden = false; aList.innerHTML = '';
    const K = KBx();
    if (!K) { aSug.hidden = true; aLive.textContent = 'La ayuda no está disponible en este momento.'; return; }
    if (!q.trim()) {
      aSug.hidden = false; aSug.innerHTML = '';
      SUGERENCIAS.forEach((s) => aSug.appendChild(btnEl(s, 'mini', () => { mostrarResultados(s); aQ.focus(); })));
      (kbDatos().lecciones || []).forEach((l) => aList.appendChild(filaResultado({ tipo: 'leccion', titulo: l.titulo, resumen: '', entrada: l })));
      aLive.textContent = 'Escribe una palabra o una pregunta, o elige una lección.';
      return;
    }
    aSug.hidden = true;
    let res = []; try { res = K.buscar(q, { max: 12 }); } catch (e) { res = []; }
    res.forEach((r) => aList.appendChild(filaResultado(r)));
    aLive.textContent = res.length ? res.length + (res.length === 1 ? ' resultado' : ' resultados') : 'No encontré nada para «' + q.trim().slice(0, 40) + '». Prueba con otra palabra.';
  }
  function abrirEnEditor(codigo, entrada, nombre, tostada) {
    cerrarBurbuja();
    newProgram(nombre, String(codigo).replace(/\r\n?/g, '\n'), entrada || '');
    if (dA.open) dA.close();
    if (tabMode()) setTab('ed', true);
    toast(tostada || 'Se abrió como programa nuevo; el anterior sigue en «Mis programas» (toca el nombre del programa).');
  }
  function bloqueCodigo(titulo, codigo, acciones) {
    const w = el('div');
    w.appendChild(el('div', 'lbl', titulo));
    w.appendChild(el('pre', 'ej', codigo));
    if (acciones) { const r = el('div', 'row'); acciones.forEach((a) => r.appendChild(a)); w.appendChild(r); }
    return w;
  }
  function relacionados(v) {
    const K = KBx(), D = kbDatos(), out2 = [], e = v.entrada;
    const ids = v.tipo === 'error' ? [e.id] : asLista(e.errores_ids);
    if (v.tipo === 'error') {
      (D.lecciones || []).filter((l) => asLista(l.errores_ids).indexOf(e.id) >= 0).forEach((l) => out2.push({ tipo: 'leccion', entrada: l }));
      (D.ayuda || []).filter((a) => asLista(a.errores_ids).indexOf(e.id) >= 0).forEach((a) => out2.push({ tipo: 'ayuda', entrada: a }));
    } else {
      ids.forEach((id) => { const x = K && K.entrada(id); if (x) out2.push({ tipo: 'error', entrada: x }); });
      (D.lecciones || []).filter((l) => l !== e && asLista(l.errores_ids).some((id) => ids.indexOf(id) >= 0)).forEach((l) => out2.push({ tipo: 'leccion', entrada: l }));
      if (v.tipo === 'leccion') (D.ayuda || []).filter((a) => asLista(a.errores_ids).some((id) => ids.indexOf(id) >= 0)).forEach((a) => out2.push({ tipo: 'ayuda', entrada: a }));
    }
    return out2.filter((x, i) => out2.findIndex((y) => y.entrada === x.entrada) === i && x.entrada !== e).slice(0, 8);
  }
  function tituloDe(v) { const e = v.entrada; return v.tipo === 'error' ? e.nombre_corto : v.tipo === 'ayuda' ? e.elemento : e.titulo; }
  function mostrarDetalle(v) {
    aHist.push(v);
    aRes.hidden = true; aDet.hidden = false; aDet.innerHTML = ''; aDet.scrollTop = 0;
    const e = v.entrada, K = KBx();
    const top = el('div', 'row');
    top.appendChild(btnEl('← Volver', 'mini', () => { aHist.pop(); const prev = aHist.pop(); if (prev) mostrarDetalle(prev); else { mostrarResultados(aQ.value); aQ.focus(); } }));
    aDet.appendChild(top);
    const h = el('h2', 'dt'); h.tabIndex = -1;
    h.appendChild(el('span', 'tipo ' + v.tipo, TIPO_TXT[v.tipo]));
    h.appendChild(document.createTextNode(' ' + (tituloDe(v) || '')));
    aDet.appendChild(h);
    const sec = (t, txt) => { if (!txt) return; aDet.appendChild(el('div', 'lbl', t)); asLista(txt).forEach((p) => aDet.appendChild(el('p', '', p))); };
    if (v.tipo === 'error') {
      sec('Lo que dice el editor', e.mensaje_editor);
      sec('Qué pasa', e.explicacion);
      sec('Cómo arreglarlo', e.como_arreglarlo);
      if (asLista(e.pistas).length) { aDet.appendChild(el('div', 'lbl', 'Pistas (de a una)')); aDet.appendChild(pistasWidget(e, 'panel|' + e.id, (t) => t.replace(/^L[ií]nea \d+:\s*/, ''))); }
      if (e.codigo_mal) aDet.appendChild(bloqueCodigo('Así falla', e.codigo_mal, [btnEl('Abrir en el editor', 'mini', () => abrirEnEditor(e.codigo_mal, e.entrada, 'Ejemplo: ' + e.nombre_corto.slice(0, 30)))]));
      if (e.codigo_bien) aDet.appendChild(bloqueCodigo('Así queda bien', e.codigo_bien, [btnEl('Abrir en el editor', 'mini', () => abrirEnEditor(e.codigo_bien, e.entrada, 'Ejemplo: ' + e.nombre_corto.slice(0, 30)))]));
    } else if (v.tipo === 'ayuda') {
      sec('Qué es', e.que_es);
      if (e.como_se_usa) aDet.appendChild(bloqueCodigo('Cómo se usa', e.como_se_usa));
      sec('Error típico', e.error_tipico);
      if (e.detalle) sec('Con más detalle', e.detalle);
      if (Array.isArray(e.ocasiones) && e.ocasiones.length) { aDet.appendChild(el('div', 'lbl', 'Según dónde aparece')); e.ocasiones.forEach((o) => { const bx = el('div', 'nbocas'); bx.appendChild(el('b', '', o.cuando)); bx.appendChild(el('p', '', o.que_es)); if (o.ejemplo) bx.appendChild(el('pre', '', o.ejemplo)); aDet.appendChild(bx); }); }
      if (e.en_la_materia) sec('En la materia', e.en_la_materia);
      aDet.appendChild(btnEl('Buscar más sobre «' + e.elemento.slice(0, 20) + '»', 'mini', () => { mostrarResultados(e.elemento); aQ.focus(); }));
    } else {
      sec('Explicación', e.explicacion);
      if (e.ejemplo) aDet.appendChild(bloqueCodigo('Ejemplo', e.ejemplo, [btnEl('Probar', 'mini primary', () => abrirEnEditor(e.ejemplo, e.entrada, 'Lección ' + (e.titulo || '').replace(/^\d+\.\s*/, '').slice(0, 28), 'Cargado como programa nuevo. Aprieta Ejecutar para probarlo.'))]));
      if (e.resultado) aDet.appendChild(bloqueCodigo('Resultado', e.resultado));
    }
    const rel = relacionados(v);
    if (rel.length) {
      aDet.appendChild(el('div', 'lbl', 'Relacionados'));
      const r = el('div', 'rel');
      rel.forEach((x) => r.appendChild(btnEl((TIPO_TXT[x.tipo] || '') + ': ' + (tituloDe(x) || '').slice(0, 40), 'mini', () => mostrarDetalle(x))));
      aDet.appendChild(r);
    }
    aLive.textContent = '';
    h.focus({ preventScroll: true });
  }
  function abrirAyuda(o) {
    o = o || {};
    cerrarBurbuja();
    if (!dA.open) dA.showModal();
    if (o.ver) { aHist = []; mostrarResultados(aQ.value); mostrarDetalle(o.ver); }
    else { mostrarResultados(o.q !== undefined ? String(o.q) : ''); aQ.focus(); aQ.select(); }
  }
  aQ.addEventListener('input', () => mostrarResultados(aQ.value));
  $('aForm').addEventListener('submit', (e) => e.preventDefault());
  aQ.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { const b = aList.querySelector('button'); if (b && !aRes.hidden) { e.preventDefault(); b.focus(); } }
    else if (e.key === 'Enter') { const b = aList.querySelector('button'); if (b && !aRes.hidden && aQ.value.trim()) { e.preventDefault(); b.click(); } }
  });
  aList.addEventListener('keydown', (e) => {
    const bs = Array.prototype.slice.call(aList.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (bs[i + 1]) bs[i + 1].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i === 0) aQ.focus(); else bs[i - 1].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); bs[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); bs[bs.length - 1].focus(); }
  });
  $('ayudaBtn').addEventListener('click', () => abrirAyuda());

  /* ---------- «¿Qué es esto?» sobre el código: no mueve el cursor ni toca el texto ---------- */
  const bubble = $('bubble'), whatLay = $('whatLay'), whatBtn = $('whatBtn');
  let whatOn = false;
  function cerrarBurbuja() {
    if (!bubble.hidden) { bubble.hidden = true; bubble.innerHTML = ''; if (coarse && whatOn) setWhat(false); }
  }
  function setWhat(on) {
    whatOn = !!on; whatBtn.setAttribute('aria-pressed', String(whatOn)); whatLay.hidden = !whatOn;
    if (!whatOn && !bubble.hidden) { bubble.hidden = true; bubble.innerHTML = ''; }
    if (whatOn) toast('Toca una palabra, un operador o un %d del código. Esc para salir.');
  }
  whatBtn.addEventListener('click', () => setWhat(!whatOn));
  // carácter del textarea bajo un punto de la pantalla (fuente monoespaciada, tabulador de 4); null si cae fuera del texto
  let cwCache = { f: '', w: 0 };
  function offsetEn(cx, cy) {
    const r = ta.getBoundingClientRect(), cs = getComputedStyle(ta);
    const f = cs.fontSize + ' ' + cs.fontFamily;
    if (cwCache.f !== f) { const c = document.createElement('canvas').getContext('2d'); c.font = f; cwCache = { f, w: c.measureText('M').width }; }
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5, cw = cwCache.w || 8;
    const x = cx - r.left - (parseFloat(cs.paddingLeft) || 0) + ta.scrollLeft, y = cy - r.top - (parseFloat(cs.paddingTop) || 0) + ta.scrollTop;
    if (x < 0 || y < 0) return null;
    const ln = Math.floor(y / lh), lines = ta.value.split('\n');
    if (ln >= lines.length) return null;
    const colV = Math.floor(x / cw), txt = lines[ln];
    let v = 0, idx = 0;
    for (; idx < txt.length; idx++) { const w = txt[idx] === '\t' ? SANG - (v % SANG) : 1; if (colV < v + w) break; v += w; }
    if (idx >= txt.length) return null;
    let off = 0; for (let i = 0; i < ln; i++) off += lines[i].length + 1;
    return off + idx;
  }
  function mostrarBurbuja(off, cx, cy) {
    const K = KBx();
    bubble.innerHTML = '';
    let clave = null, a = null, nb = null;
    if (K && off !== null) { try { clave = K.elementoEnPosicion(ta.value, off); a = clave ? K.ayudaDe(clave) : null; } catch (e) { a = null; } }
    if (!a && K && off !== null && window.Nombres) { try { nb = Nombres.explicar(ta.value, off, kbDatos().nombres || []); } catch (e) { nb = null; } }
    const cierre = btnEl('', 'mini ico', () => cerrarBurbuja(), 'Cerrar la explicación'); cierre.appendChild(ico('cerrar'));
    if (a) {
      const h = el('h4'); h.appendChild(el('code', '', a.elemento)); h.appendChild(cierre); bubble.appendChild(h);
      if (a.tipo) bubble.appendChild(el('div', 'muted', a.tipo));
      bubble.appendChild(el('p', '', a.que_es || ''));
      if (a.como_se_usa) bubble.appendChild(el('pre', '', a.como_se_usa));
      if (a.error_tipico) bubble.appendChild(el('p', 'muted', 'Error típico: ' + a.error_tipico));
      let aqui = null; try { aqui = window.Nombres && off !== null ? Nombres.ocasionAqui(a, ta.value, off) : null; } catch (e) { aqui = null; }
      if (aqui) { const q = el('p', 'nbaqui'); q.appendChild(el('b', '', 'En este lugar: ')); q.appendChild(document.createTextNode(aqui.que_es)); bubble.appendChild(q); }
      const masA = el('div', 'nbmas'); masA.hidden = true;
      if (a.detalle) masA.appendChild(el('p', 'nbdet', a.detalle));
      (a.ocasiones || []).forEach((o) => { const bx = el('div', 'nbocas'); bx.appendChild(el('b', '', o.cuando)); bx.appendChild(el('p', '', o.que_es)); if (o.ejemplo) bx.appendChild(el('pre', '', o.ejemplo)); masA.appendChild(bx); });
      const r = el('div', 'row');
      if (a.detalle || (a.ocasiones && a.ocasiones.length)) { const vm = btnEl('Ver más', 'mini', () => { masA.hidden = !masA.hidden; vm.textContent = masA.hidden ? 'Ver más' : 'Ver menos'; }); r.appendChild(vm); }
      r.appendChild(btnEl('Más ayuda', 'mini', () => abrirAyuda({ ver: { tipo: 'ayuda', entrada: a } }))); bubble.appendChild(r); bubble.appendChild(masA);
    } else if (nb) {
      const h = el('h4'); h.appendChild(el('code', '', nb.nombre)); h.appendChild(cierre); bubble.appendChild(h);
      bubble.appendChild(el('div', 'muted', nb.titulo));
      bubble.appendChild(el('p', '', nb.que_es));
      if (nb.como_se_usa) bubble.appendChild(el('p', '', nb.como_se_usa));
      if (nb.error_tipico) bubble.appendChild(el('p', 'muted', 'Error típico: ' + nb.error_tipico));
      const mas = el('div', 'nbmas'); mas.hidden = true;
      if (nb.detalle) mas.appendChild(el('p', 'nbdet', nb.detalle));
      if (nb.ejemplo) mas.appendChild(el('pre', '', nb.ejemplo));
      if (nb.detalle || nb.ejemplo) { const r = el('div', 'row'); const b = btnEl('Ver más', 'mini', () => { mas.hidden = !mas.hidden; b.textContent = mas.hidden ? 'Ver más' : 'Ver menos'; }); r.appendChild(b); bubble.appendChild(r); }
      bubble.appendChild(mas);
    } else {
      const h = el('h4'); h.appendChild(el('span', '', '¿Qué es esto?')); h.appendChild(cierre); bubble.appendChild(h);
      bubble.appendChild(el('p', 'muted', K ? 'No tengo una explicación para eso: puede ser un número o un comentario. Prueba tocando una palabra de C, un operador o un %d.' : 'La ayuda no está disponible en este momento.'));
    }
    bubble.hidden = false;
    if (!coarse && window.innerWidth >= 700) {
      const bw = Math.min(380, window.innerWidth - 16);
      bubble.style.left = Math.max(8, Math.min(window.innerWidth - bw - 8, cx + 8)) + 'px';
      const bh = bubble.offsetHeight;
      bubble.style.top = Math.max(8, cy + 16 + bh > window.innerHeight - 8 ? cy - bh - 12 : cy + 16) + 'px';
    }
  }
  function consultar(cx, cy) { mostrarBurbuja(offsetEn(cx, cy), cx, cy); }
  whatLay.addEventListener('click', (e) => consultar(e.clientX, e.clientY));
  // la capa tapa el texto: la rueda y el arrastre con el dedo siguen moviendo el editor
  whatLay.addEventListener('wheel', (e) => { e.preventDefault(); ta.scrollTop += e.deltaY; ta.scrollLeft += e.deltaX; syncScroll(); }, { passive: false });
  let wtx = 0, wty = 0;
  whatLay.addEventListener('touchstart', (e) => { const t = e.touches[0]; wtx = t.clientX; wty = t.clientY; }, { passive: true });
  whatLay.addEventListener('touchmove', (e) => { const t = e.touches[0]; ta.scrollTop -= t.clientY - wty; ta.scrollLeft -= t.clientX - wtx; wtx = t.clientX; wty = t.clientY; syncScroll(); }, { passive: true });
  ta.addEventListener('mousedown', (e) => { if (e.altKey && e.button === 0) { e.preventDefault(); consultar(e.clientX, e.clientY); } }, true);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'F1') { e.preventDefault(); const r = ta.getBoundingClientRect(); mostrarBurbuja(Math.min(ta.selectionStart, Math.max(0, ta.value.length - 1)), r.left + 48, r.top + 40); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!bubble.hidden) { e.preventDefault(); bubble.hidden = true; bubble.innerHTML = ''; if (coarse && whatOn) setWhat(false); }
    else if (whatOn && !document.querySelector('dialog[open]')) { e.preventDefault(); setWhat(false); }
  });

  /* ---------- casos para enviar ---------- */
  const dCasos = $('dCasos');
  let casosSel = new Set();
  const casosLista = () => {
    try {
      if (!window.Compartir) return [];
      const g = Compartir.listar(almacen), ks = new Set(g.map((c) => Compartir.clave(c)));
      return g.concat(casosMem.filter((c) => !ks.has(Compartir.clave(c))));
    } catch (e) { return []; }
  };
  function abrirCasos(claves) {
    const lista = casosLista();
    casosSel = new Set(claves && claves.length ? claves : lista.map((c) => Compartir.clave(c)));
    if ($('dSet').open) $('dSet').close();
    pintarCasos();
    if (!dCasos.open) dCasos.showModal();
  }
  function pintarCasos() {
    const lista = casosLista(), ul2 = $('cList');
    ul2.innerHTML = '';
    lista.forEach((c) => {
      const k = Compartir.clave(c), li = el('li'), lb = el('label'), cb = el('input');
      cb.type = 'checkbox'; cb.checked = casosSel.has(k); cb.setAttribute('aria-label', 'Incluir este caso en el envío');
      cb.addEventListener('change', () => { if (cb.checked) casosSel.add(k); else casosSel.delete(k); pintarVistaCasos(); });
      const cm = el('span', 'cm'); const d = c.diag || {};
      cm.appendChild(el('b', '', d.msg ? (d.line ? 'Línea ' + d.line + ': ' : '') + d.msg : 'Consulta del alumno (sin mensaje del compilador)'));
      cm.appendChild(el('small', '', (d.nivel === 'aviso' ? 'Aviso' : 'Error') + (c.fecha ? ' · ' + c.fecha : '') + ' · ' + (c.codigo || '').split('\n').length + ' líneas de código'));
      lb.appendChild(cb); lb.appendChild(cm); li.appendChild(lb);
      const del = btnEl('', 'mini ico', () => {
        Compartir.borrar(k, almacen); olvidarMem(k); casosSel.delete(k); pintarCasos(); enfocar(ul2.querySelector('button') || dCasos.querySelector('[data-close]'));
        toast('Caso borrado.', 'Deshacer', () => { guardarConRespaldo(c); casosSel.add(k); pintarCasos(); });
      }, 'Borrar este caso'); del.title = 'Borrar este caso'; del.appendChild(ico('borrar'));
      li.appendChild(del); ul2.appendChild(li);
    });
    $('cVacio').hidden = lista.length > 0; $('cAcc').hidden = !lista.length; $('cDelAll').hidden = !lista.length;
    $('cVacio').textContent = window.Compartir ? 'No hay casos guardados. Cuando el editor no sepa explicar algo, lo vas a poder mandar desde aquí.' : 'Esta parte del editor no se cargó, por eso no se puede armar el caso. ' + FALTA_MOD;
    pintarVistaCasos();
  }
  let casosTexto = '', casosSelLista = [];
  function pintarVistaCasos() {
    const sel = casosLista().filter((c) => casosSel.has(Compartir.clave(c)));
    casosSelLista = sel;
    const wa = $('cMail'), cfgCorreo = (window.CONFIG && CONFIG.CORREO) || '';
    { const lm = $('libroMail'); if (lm && cfgCorreo) lm.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(cfgCorreo) + '&su=' + encodeURIComponent('Consulta por el libro'); } // «Material de estudio» usa la misma dirección de config.js
    if (!sel.length) {
      casosTexto = ''; $('cPrev').textContent = '(elige al menos un caso)'; $('cNota').textContent = '';
      wa.setAttribute('aria-disabled', 'true'); wa.removeAttribute('href'); $('cCopy').disabled = true; $('cDl').disabled = true;
      return;
    }
    const nota = $('cNota2').value, texto = Compartir.mensajeWhatsApp(sel, nota), url = Compartir.urlCorreo(texto, cfgCorreo, 'Editor C: caso de un alumno');
    casosTexto = Compartir.textoCompleto || texto;
    let enviado = texto;
    if (Compartir.recortado) { try { enviado = decodeURIComponent(url.slice(url.indexOf('&body=') + 6)); } catch (e) { enviado = texto; } }
    $('cPrev').textContent = enviado;
    wa.setAttribute('href', url); wa.removeAttribute('aria-disabled'); $('cCopy').disabled = false; $('cDl').disabled = false;
    const notas = [];
    if (casosMem.length) notas.push('Este dispositivo no dejó guardar el caso (poco espacio o modo privado): sirve para enviarlo ahora, pero se pierde al cerrar la página.');
    if (!cfgCorreo) notas.push('Todavía no está configurado el correo de Diego: el redactor se abre sin destinatario y escribes tú a quién mandarlo.');
    if (Compartir.recortado) notas.push('El texto es largo y por correo va recortado (es lo que ves arriba). Usa «Copiar» para tener el texto completo.');
    $('cNota').textContent = notas.join(' ');
  }
  $('cNota2').addEventListener('input', () => pintarVistaCasos());
  // Un bloqueador de anuncios (por ejemplo, los escudos de Brave) puede frenar un archivo del sitio y dejar una parte del editor sin funcionar.
  // Antes no se notaba (en «Avisar a Diego» la lista quedaba vacía, sin botón para enviar): ahora se avisa qué falta y qué hacer.
  const FALTA_MOD = 'Suele pasar con un bloqueador de anuncios (por ejemplo, los escudos de Brave): desactívalo para este sitio y recarga la página.';
  window.addEventListener('load', () => setTimeout(() => {
    const f = [];
    if (!window.KB_DATA || !window.KB) f.push('la ayuda');
    if (!window.Compartir) f.push('«Avisar a Diego»');
    if (!window.Nombres) f.push('«¿Qué es esto?»');
    if (!window.Ordenar) f.push('«Ordenar»');
    if (f.length) toast('Una parte del editor no se cargó (' + f.join(', ') + '). ' + FALTA_MOD, '', null, true);
  }, 0));
  $('casosBtn').addEventListener('click', () => abrirCasos());
  // (en pantalla ancha la barra de botones es fija: «Más» no se cierra, porque ocultaría toda la barra)
  // «Avisar a Diego»: arma un caso con el programa actual y el último mensaje, lo deja elegido y abre la vista previa (nada se manda solo)
  $('avisar').addEventListener('click', () => {
    $('more').open = matchMedia('(min-width: 1100px)').matches;
    const it = (typeof problems !== 'undefined' && problems && problems[0]) || { k: 'e', code: '', msg: '', line: 0 };
    const clave = guardarCaso(it);
    abrirCasos(clave ? [clave] : undefined);
    setTimeout(() => $('cNota2').focus(), 50);
  });
  $('cCopy').addEventListener('click', () => {
    copyText(casosTexto, dCasos).then((ok) => {
      if (ok) { toast('Texto copiado. Pégalo donde quieras.'); return; }
      $('cNota').textContent = 'El navegador no dejó copiar. Toca el texto de la vista previa, cópialo a mano y pégalo donde quieras.';
      const r = document.createRange(); r.selectNodeContents($('cPrev')); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); $('cPrev').focus();
    });
  });
  $('cDl').addEventListener('click', () => {
    if (!casosSelLista.length) return;
    const d = new Date(), stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
    download(new Blob([Compartir.exportarJSON(casosSelLista, { nota: $('cNota2').value })], { type: 'application/json' }), 'casos-editor-c-' + stamp + '.json');
    toast('Archivo descargado. Envíalo tú si quieres.');
  });
  $('cDelAll').addEventListener('click', () => {
    const todos = casosLista();
    todos.forEach(() => Compartir.borrar(0, almacen)); casosMem = [];
    casosSel = new Set(); pintarCasos();
    toast('Se borraron ' + todos.length + (todos.length === 1 ? ' caso.' : ' casos.'), 'Deshacer', () => { todos.forEach((c) => guardarConRespaldo(c)); casosSel = new Set(todos.map((c) => Compartir.clave(c))); pintarCasos(); });
  });
  // un enlace de correo sin casos elegidos no debe abrirse
  $('cMail').addEventListener('click', (e) => { if ($('cMail').getAttribute('aria-disabled') === 'true') e.preventDefault(); });

  /* selector segmentado (role=radiogroup): el valor está en data-v de cada botón */
  function segSet(g, v) { g.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); }
  const segGet = (g) => { const b = g.querySelector('[aria-checked="true"]'); return b ? b.dataset.v : ''; };
  function segInit(g, fn) {
    const bs = Array.from(g.querySelectorAll('button'));
    const pick = (b) => { segSet(g, b.dataset.v); fn(b.dataset.v); };
    bs.forEach((b, i) => {
      b.addEventListener('click', () => pick(b));
      b.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (d) { e.preventDefault(); const n = bs[(i + d + bs.length) % bs.length]; n.focus(); pick(n); }
      });
    });
  }
  window.__seg = { get: segGet, set: segSet };

  /* ---------- ajustes: ayuda y escritura ---------- */
  function sincronizarAjustesNuevos() {
    segSet($('ayudaSel'), String(nivelAyuda)); $('ayudaDesc').textContent = NIVELES_TXT[nivelAyuda];
    $('autoCierre').checked = autoCierre; $('gccIngles').checked = gccIngles; $('ajustarLineas').checked = ajustar;
    $('tabSel').value = String(SANG); $('wsChk').checked = verEsp;
    const n = casosLista().length;
    $('casosBtn').textContent = 'Casos para enviar' + (n ? ' (' + n + ')' : '');
  }
  segInit($('ayudaSel'), (v) => {
    nivelAyuda = +v === 2 ? 2 : 1; store.set('ayuda', String(nivelAyuda)); $('ayudaDesc').textContent = NIVELES_TXT[nivelAyuda];
    if (lastRes && problems.length) renderDiag(lastRes, lastRt, true);
  });
  $('symChk').checked = simbolos;
  $('symChk').addEventListener('change', () => { simbolos = $('symChk').checked; store.set('simbolos', simbolos ? '1' : '0'); mostrarBarraSimbolos(); });
  const aplicarAjuste = () => { $('console').classList.toggle('wrap', ajustar); };
  aplicarAjuste();
  $('ajustarLineas').addEventListener('change', () => { ajustar = $('ajustarLineas').checked; store.set('ajustar', ajustar ? '1' : '0'); aplicarAjuste(); });
  $('gccIngles').addEventListener('change', () => { gccIngles = $('gccIngles').checked; store.set('gccingles', gccIngles ? '1' : '0'); });
  $('autoCierre').addEventListener('change', () => { autoCierre = $('autoCierre').checked; store.set('autocierre', autoCierre ? '1' : '0'); });
  $('tabSel').addEventListener('change', () => { SANG = +$('tabSel').value; store.set('sang', String(SANG)); aplicarVista(); refresh(); });
  $('wsChk').addEventListener('change', () => { verEsp = $('wsChk').checked; store.set('ws', verEsp ? '1' : '0'); refresh(); });
  /* modo lectura: solo el código, sin barra ni consola; el texto no se puede cambiar */
  function setLectura(on) {
    document.documentElement.classList.toggle('lectura', on);
    ta.readOnly = on;
    $('readBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('readTxt').textContent = on ? 'Salir' : 'Lectura';
    $('readBtn').setAttribute('aria-label', on ? 'Salir del modo lectura' : 'Modo lectura');
    if (on) { if (tabMode()) setTab('ed', true); findClose(); cerrarBurbuja(); }
    refresh();
  }
  $('readBtn').addEventListener('click', () => setLectura(!document.documentElement.classList.contains('lectura')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && document.documentElement.classList.contains('lectura') && $('bubble').hidden && !document.querySelector('dialog[open]')) { e.preventDefault(); setLectura(false); }
  });

  /* ---------- consola ---------- */
  let total = 0; const CAP = 400000;
  // La salida se junta y se vuelca a la página cada ~40 ms: un programa que escribe a toda velocidad no frena la interfaz
  let outBuf = '', outTimer = null;
  function flushOut() {
    clearTimeout(outTimer); outTimer = null;
    if (!outBuf) return;
    const t = outBuf; outBuf = '';
    const last = out.lastChild;
    if (last && last.nodeType === 3) last.appendData(t); else out.appendChild(document.createTextNode(t));
    cons.scrollTop = cons.scrollHeight;
    if (tabMode() && tab === 'ed') $('tabDot').hidden = false;
  }
  const runEnd = $('runEnd');
  function appendText(text, cls) {
    if (!text) return;
    total += text.length;
    if (!cls) { outBuf += text; if (!outTimer) outTimer = setTimeout(flushOut, 40); return; }
    flushOut();
    const sp = document.createElement('span'); sp.className = cls; sp.textContent = text; out.appendChild(sp);
    cons.scrollTop = cons.scrollHeight;
  }
  function consoleText() {
    flushOut();
    let s = '';
    out.childNodes.forEach((n) => { if (n.nodeType === 3 || !(n.classList.contains('stdin') || n.classList.contains('eofbtn'))) s += n.textContent; });
    return s;
  }
  function endsWithNewline() { const s = consoleText(); return !s || s.endsWith('\n'); }
  function setStatus(txt, cls) {
    statusEl.textContent = txt; statusEl.className = 'chip' + (cls ? ' ' + cls : '');
    // cartel bien visible mientras algo corre o espera datos (no depende solo del color)
    const rb = $('runBar'), on = cls === 'run' || cls === 'wait';
    rb.hidden = !on; rb.className = 'runbar' + (cls === 'wait' ? ' wait' : '');
    $('runBarTxt').textContent = cls === 'wait' ? 'Escribe en la consola y aprieta Enter' : txt === 'Compilando…' ? 'Compilando…' : 'Ejecutando… el programa está en marcha';
  }
  function clearConsole() { clearTimeout(outTimer); outTimer = null; outBuf = ''; out.textContent = ''; total = 0; runEnd.hidden = true; runEnd.textContent = ''; }
  $('clear').addEventListener('click', () => { removeInput(); clearConsole(); if ((worker || main) && waiting) showInput(); });
  function copyText(s, host) {
    const fallback = () => {
      const t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.opacity = '0'; (host || document.body).appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove(); return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(s).then(() => true, () => fallback());
    return Promise.resolve(fallback());
  }
  $('copy').addEventListener('click', () => {
    const s = consoleText().replace(/\n+$/, '');
    if (!s) { toast('No hay salida para copiar.'); return; }
    copyText(s).then((ok) => toast(ok ? 'Salida copiada.' : 'No se pudo copiar: selecciona el texto y cópialo a mano.'));
  });

  /* datos de entrada precargados */
  function updateInDot() { $('inDot').hidden = !inTxt.value.trim(); }
  $('inBtn').addEventListener('click', () => {
    const open = $('inbox').hidden;
    $('inbox').hidden = !open; $('inBtn').setAttribute('aria-expanded', String(open));
    if (open) inTxt.focus({ preventScroll: true });
  });
  inTxt.addEventListener('input', () => { updateInDot(); scheduleSave(); });
  let presetQ = [], presetI = 0;   // presetI: próxima línea (sacar del frente con shift() se vuelve lento con decenas de miles de líneas)
  function preparePreset() {
    const t = inTxt.value.replace(/\r\n?/g, '\n');
    presetQ = t.trim() ? t.replace(/\n$/, '').split('\n') : []; presetI = 0;
  }
  function nextPreset() {
    if (presetI >= presetQ.length) return null;
    const l = presetQ[presetI++];
    avisoComa(l);
    removeInput(); appendText(l + '\n', 'in');
    return l;
  }

  let worker = null, waiting = false;
  // tiempo de ejecución: desde que se aprieta Ejecutar hasta que termina, sin contar lo que el alumno tarda en tipear datos
  let tRun0 = 0, tEspera = 0, tEsperaIni = 0;
  const finEspera = () => { if (tEsperaIni) { tEspera += performance.now() - tEsperaIni; tEsperaIni = 0; } };
  const fmtSeg = (ms) => (ms < 10 ? 'menos de 0,01 s' : ((ms / 1000 < 10 ? (ms / 1000).toFixed(2) : (ms / 1000).toFixed(1)).replace('.', ',') + ' s'));
  function removeInput() { const w = out.querySelector('.stdin'); if (w) w.remove(); const b = out.querySelector('.eofbtn'); if (b) b.remove(); }
  function showInput() {
    flushOut(); removeInput(); waiting = true; tEsperaIni = performance.now();
    const wrap = document.createElement('span'); wrap.className = 'stdin';
    const inp = document.createElement('input');
    inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off');
    inp.setAttribute('aria-label', 'Entrada del programa (Enter para enviar)'); inp.enterKeyHint = 'send'; inp.inputMode = 'text';
    wrap.appendChild(inp); out.appendChild(wrap);
    const eof = document.createElement('button'); eof.type = 'button'; eof.className = 'eofbtn'; eof.textContent = 'Fin de entrada (Ctrl+D)';
    eof.addEventListener('click', () => sendEOF()); out.appendChild(eof);
    const fit = () => { inp.style.width = Math.max(1, inp.value.length + 1) + 'ch'; };
    inp.addEventListener('input', fit);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const s = inp.value; removeInput(); waiting = false; finEspera(); avisoComa(s); appendText(s + '\n', 'in'); setStatus('Ejecutando…', 'run'); send({ type: 'line', s }); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); sendEOF(); }
    });
    fit(); setStatus('Esperando datos…', 'wait');
    inp.focus({ preventScroll: true });
    ensureInputVisible();
  }
  // un número con coma (8,5) no es un decimal en C: scanf lee el 8 y se detiene en la coma
  let comaAvisada = false;
  function avisoComa(s) { if (!comaAvisada && /\d,\d/.test(String(s))) { comaAvisada = true; toast('En C los decimales llevan punto: se escribe 8.5, no 8,5.'); } }
  function sendEOF() { removeInput(); waiting = false; finEspera(); appendText('^D\n', 'dim'); setStatus('Ejecutando…', 'run'); send({ type: 'eof' }); }
  cons.addEventListener('click', () => { const i = out.querySelector('.stdin input'); if (i && !window.getSelection().toString()) i.focus({ preventScroll: true }); });

  /* ---------- ejecución ---------- */
  // El Worker recibe el código fuente, lo compila y lo ejecuta: la página solo recibe diagnósticos y salida.
  // Así un código patológico (compilación eterna, bucle infinito, arreglo gigante) nunca congela la página
  // y Detener siempre funciona (termina el Worker).
  const BOOT = `
// El programa del alumno no necesita red ni almacenamiento. Se quitan del Worker antes de ejecutar nada: si algún día un error del
// compilador dejara pasar código que no es el del programa, no tendría con qué sacar datos, traer otro script ni tocar la caché del sitio.
(function () {
  const QUITAR = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'caches', 'indexedDB', 'BroadcastChannel', 'Worker', 'SharedWorker', 'RTCPeerConnection', 'Notification'];
  for (const k of QUITAR) {
    for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) { try { delete o[k]; } catch (e) { /* no se deja borrar */ } }
    try { if (k in self) Object.defineProperty(self, k, { value: undefined, writable: false, configurable: false }); } catch (e) { /* no se deja tapar */ }
  }
})();
const CAP = ${CAP};
let pend = '', sent = 0, resolver = null, capped = false, envios = 0, tEnvio = 0;
function flush() { if (pend) { self.postMessage({ type: 'out', s: pend }); pend = ''; envios++; tEnvio = performance.now(); } }
// Como en una terminal, cada renglón terminado se ve enseguida: si después viene un lazo infinito, lo escrito antes ya está en la consola.
// Con mucha salida se junta de a tramos para no ahogar la página.
function tocaEnviar(s) { return pend.length > 2048 || (s.indexOf('\\n') >= 0 && (envios < 500 || performance.now() - tEnvio > 40)); }
self.onmessage = async (ev) => {
  const m = ev.data;
  if (m.type === 'run') {
    let res;
    try { res = CCompiler.compile(m.src); }
    catch (e) { res = { js: null, errors: [{ line: 0, msg: 'error interno del editor: ' + (e && e.message) }], warnings: [] }; }
    const diag = JSON.parse(JSON.stringify({ errors: res.errors || [], warnings: res.warnings || [] }));
    self.postMessage({ type: 'compiled', res: diag });
    if (!res.js || diag.errors.length) return;
    const io = {
      write(s) {
        if (capped) return;
        const room = CAP - sent;
        if (s.length > room) { pend += s.slice(0, Math.max(0, room)); sent = CAP; capped = true; flush(); self.postMessage({ type: 'cap' }); throw new CRT.ExitSignal(-999); }
        sent += s.length; pend += s; if (tocaEnviar(s)) flush();
      },
      noLeyo(d) { self.postMessage({ type: 'noleyo', d }); },
      readLine() { flush(); self.postMessage({ type: 'need' }); return new Promise((r) => { resolver = r; }); }
    };
    const r = await CRT.runProgram(res.js, io);
    if (capped) return;
    flush(); self.postMessage({ type: 'done', res: r });
  } else if (m.type === 'line') { if (resolver) { const r = resolver; resolver = null; r(m.s); } }
  else if (m.type === 'eof') { if (resolver) { const r = resolver; resolver = null; r(null); } }
};
self.postMessage({ type: 'ready' });`;
  let blobUrl = null;
  function makeWorker() {
    if (typeof CC_SRC === 'undefined' || typeof RT_SRC === 'undefined') throw new Error('sin texto del motor');
    if (!blobUrl) blobUrl = URL.createObjectURL(new Blob([CC_SRC + '\n' + RT_SRC + '\n' + BOOT], { type: 'text/javascript' }));
    return new Worker(blobUrl);
  }
  let workerBroken = false;   // si el navegador no deja usar Workers, se compila y ejecuta en la página
  let main = null;            // ejecución en la página: { cancel, send }
  const cfg = { slowMs: 5000 };

  /* aviso (no bloqueante) si lleva mucho sin pedir datos ni escribir: puede ser un bucle infinito */
  let lastAct = 0, slowTimer = null, slowShown = false, phase = '';
  const slowEl = $('slow');
  function hideSlow() { slowShown = false; slowEl.hidden = true; }
  function act() { lastAct = Date.now(); if (slowShown) hideSlow(); }
  function slowCheck() {
    if ((!worker && !main) || waiting || slowShown) return;
    if (Date.now() - lastAct < cfg.slowMs) return;
    slowShown = true;
    $('slowTxt').textContent = phase === 'compiling'
      ? 'Sigue compilando. Si tarda demasiado, aprieta Detener.'
      : malDato ? 'El programa esperaba un número y encontró «' + malDato.t + '»: puede estar intentando leerlo una y otra vez. Aprieta Detener.'
      : 'El programa sigue ejecutándose. Si no lo esperabas, puede haber un lazo infinito: aprieta Detener.';
    slowEl.hidden = false;
  }
  $('slowStop').addEventListener('click', () => stop());
  function resetRun() {
    if (worker) { worker.terminate(); worker = null; }
    if (main) { main.cancel(); main = null; }
    waiting = false; runBtn.disabled = false; stopBtn.disabled = true;
    clearInterval(slowTimer); slowTimer = null; hideSlow(); phase = '';
  }
  function beginRun(ph) {
    runBtn.disabled = true; stopBtn.disabled = false; phase = ph; act();
    setStatus(ph === 'compiling' ? 'Compilando…' : 'Ejecutando…', 'run');
    clearInterval(slowTimer); slowTimer = setInterval(slowCheck, 400);
  }
  function stopRun(silent) { resetRun(); if (silent) removeInput(); }
  function stop() {
    if (!worker && !main) return;
    if (main) { main.cancel(); return; }   // el aviso de "Detenido" lo pone el final de la ejecución
    const compiling = phase === 'compiling';
    resetRun(); removeInput();
    if (!endsWithNewline()) appendText('\n');
    appendText(compiling ? '— Compilación detenida por el usuario —\n' : '— Detenido por el usuario —\n', 'dim'); if (!compiling) decirMalDato(); setStatus('Detenido');
  }
  stopBtn.addEventListener('click', stop);
  function send(msg) { act(); if (main) { if (msg.type === 'line') main.send(msg.s); else main.send(null); } else if (worker) worker.postMessage(msg); }

  // el programa esperaba un número y le escribieron otra cosa: en C no pasa nada visible, y es la causa de muchos resultados raros y lazos sin fin
  let malDato = null;
  function decirMalDato() {
    if (!malDato) return;
    const d = malDato; malDato = null;
    appendText(d.entero && /^[.,]\d/.test(d.t) ? '— El programa esperaba un número entero: la parte «' + d.t + '» quedó sin leer —\n'
      : '— El programa esperaba un número y encontró «' + d.t + '»: no lo pudo leer y la variable quedó como estaba —\n', 'dim');
  }

  let lastRes = null;
  function finish(r) {
    resetRun(); removeInput();
    if (!endsWithNewline()) appendText('\n');
    if (r.stopped) { appendText('— Detenido por el usuario —\n', 'dim'); decirMalDato(); setStatus('Detenido'); return; }
    if (r.error) {
      appendText('Error al ejecutar: el programa falló' + (nivelAyuda >= 2 && r.line ? ' en la línea ' + r.line : '') + '.\n', 'er');
      showDiag(lastRes, { line: r.line, msg: r.error });
      decirMalDato(); setStatus('Error al ejecutar', 'err');
    } else {
      const c = r.code === undefined || r.code === null ? 0 : r.code;
      decirMalDato(); finEspera();
      const seg = fmtSeg(Math.max(0, performance.now() - tRun0 - tEspera));
      // la línea queda oculta dentro de la salida (para copiar y capturar) y se muestra abajo de todo
      const fin = '— Programa terminado · código de salida ' + c + ' · ' + seg + ' —';
      appendText(fin + '\n', 'fin ' + (c === 0 ? 'ok' : 'er'));
      runEnd.textContent = fin; runEnd.className = 'runend ' + (c === 0 ? 'ok' : 'er'); runEnd.hidden = false;
      setStatus('Terminó (código ' + c + ') · ' + seg, c === 0 ? '' : 'err');
    }
  }
  function capped() {
    resetRun(); removeInput();
    if (!endsWithNewline()) appendText('\n');
    appendText('— Salida cortada: demasiado texto (¿lazo infinito?) —\n', 'er'); decirMalDato(); setStatus('Detenido', 'err');
  }
  // ayuda 1: solo el tipo general; ayuda 2: además el número de línea
  function mensajeNoCompilo(errs) {
    const fam = errs.map((e) => familiaError(e.code)).filter((f, i, a) => a.indexOf(f) === i), tipo = fam.length === 1 ? fam[0] : 'error de compilación';
    if (nivelAyuda < 2) return 'No se pudo ejecutar: el programa no compiló (' + tipo + '). Revisa el código y vuelve a ejecutar.';
    const ls = errs.map((e) => e.line).filter((l, i, a) => l && a.indexOf(l) === i);
    return 'No se pudo ejecutar: el programa no compiló (' + tipo + ')' + (ls.length ? (ls.length === 1 ? ' en la línea ' + ls[0] : ' en las líneas ' + ls.join(', ')) : '') + '. Corrígelo y vuelve a ejecutar.';
  }
  // Cómo lo diría gcc 13 (en inglés), solo para los errores más comunes; los textos están comprobados con gcc. Los demás no muestran nada (no se inventa).
  function textoGcc(errs) {
    const src = ta.value.split('\n'), out = [];
    errs.forEach((e) => {
      const c = String(e.code || '').replace(/^[EW]-/, ''), m = e.msg || '', q = /'([^']+)'/.exec(m), id = q ? q[1] : '';
      let t = null, sig;
      if (c === 'no-declarada' && id) t = /^la función/.test(m) ? "warning: implicit declaration of function '" + id + "' [-Wimplicit-function-declaration]" : "error: '" + id + "' undeclared (first use in this function)";
      else if (c === 'redeclarada' && id) t = "error: redefinition of '" + id + "'";
      else if (c === 'const-modificada' && id) t = "error: assignment of read-only variable '" + id + "'";
      else if (c === 'sin-inicializar' && id) t = "warning: '" + id + "' is used uninitialized [-Wuninitialized]";
      else if (c === 'falta-punto-coma' && e.line && (sig = (/antes de '([^']+)'/.exec(m) || [])[1])) t = /^\s*(int|float|double|char|long|short|unsigned|const)\b/.test(src[e.line - 1] || '') ? "error: expected ',' or ';' before '" + sig + "'" : "error: expected ';' before '" + sig + "'";
      else if (c === 'llave-sin-cerrar') t = 'error: expected declaration or statement at end of input';
      else if (c === 'preprocesador' && /usas (\w+)/.test(m)) t = "warning: implicit declaration of function '" + /usas (\w+)/.exec(m)[1] + "' [-Wimplicit-function-declaration]";
      else if (c === 'break-fuera') t = 'error: break statement not within loop or switch';
      else if (c === 'sin-return') t = 'warning: control reaches end of non-void function [-Wreturn-type]';
      else if (c === 'division-cero') t = 'warning: division by zero [-Wdiv-by-zero]';
      if (t && out.indexOf(t) < 0 && out.length < 3) out.push(t);
    });
    return out;
  }
  // devuelve true si había errores (y ya los mostró)
  function reportCompile(res) {
    lastRes = res; showDiag(res);
    if (res.errors.length) {
      const n = res.errors.length;
      appendText(mensajeNoCompilo(res.errors) + '\n', 'er');
      if (gccIngles && nivelAyuda >= 2) textoGcc(res.errors).forEach((t) => appendText('  gcc: ' + t + '\n', 'er'));
      setStatus('No compiló', 'err');
      return true;
    }
    return false;
  }

  // Ejecución dentro de la página (solo si el navegador no deja crear el Worker): compila acá y los lazos ceden el control cada tanto
  function runInPage(src) {
    let res;
    try { res = CCompiler.compile(src, { yieldLoops: true }); }
    catch (e) { res = { js: null, errors: [{ line: 0, msg: 'error interno del editor: ' + e.message }], warnings: [] }; }
    if (reportCompile(res)) { resetRun(); return; }
    if (!res.js || typeof CRT === 'undefined') { appendText('No se pudo iniciar la ejecución en este navegador.\n', 'er'); setStatus('Error', 'err'); resetRun(); return; }
    let cancelled = false, resolver = null;
    const me = {
      cancel() { cancelled = true; if (resolver) { const r = resolver; resolver = null; r(null); } },
      send(line) { if (resolver) { const r = resolver; resolver = null; r(line); } }
    };
    main = me;
    beginRun('running');
    let pend = '', size = 0;
    const flush = () => { if (pend) { const t = pend; pend = ''; act(); appendText(t); } };
    const io = {
      cancelled: () => { flush(); return cancelled; },
      noLeyo(d) { malDato = d; },
      write(s) {
        if (cancelled) return;
        pend += s; size += s.length;
        if (size > CAP) { cancelled = true; flush(); appendText('\n— Salida cortada: demasiado texto (¿lazo infinito?) —\n', 'er'); decirMalDato(); }
      },
      readLine() { flush(); const l = nextPreset(); if (l !== null) { avisoComa(l); return Promise.resolve(l); } showInput(); return new Promise((r) => { resolver = r; }); }
    };
    CRT.runProgram(res.js, io).then((r) => { flush(); if (main === me) finish(r); });
  }

  /* aviso único: a la tercera ejecución se cuenta que el cierre automático de llaves se puede encender en Ajustes (sigue apagado por defecto) */
  function avisoCierre() {
    if (store.get('avisoCierre', '') === '1' || store.get('autocierre', '') !== '') return;
    const n = (+store.get('nEjec', '0') || 0) + 1; store.set('nEjec', String(n));
    if (n < 3) return;
    store.set('avisoCierre', '1');
    setTimeout(() => toast('¿Quieres que las llaves, paréntesis y comillas se cierren solas? Se enciende en Ajustes.', 'Ajustes', () => $('settings').click()), 2500);
  }
  let ejecutado = null;   // { code, input } con los que salió lo que muestra la consola
  const salidaVieja = () => !!ejecutado && out.childNodes.length > 0 && (ejecutado.code !== ta.value || ejecutado.input !== inTxt.value);
  function run() {
    comaAvisada = false; malDato = null; ejecutado = { code: ta.value, input: inTxt.value };
    tRun0 = performance.now(); tEspera = 0; tEsperaIni = 0;
    resetRun();
    removeInput(); clearConsole(); clearProblems();
    flushSave();
    avisoCierre();
    const src = ta.value;
    if (tabMode()) setTab('co');
    preparePreset();
    if (workerBroken) { beginRun('compiling'); runInPage(src); return; }
    let w;
    try { w = makeWorker(); } catch (e) { workerBroken = true; beginRun('compiling'); runInPage(src); return; }
    worker = w;
    beginRun('compiling');
    let ready = false;
    const giveUp = () => { if (ready || w !== worker) return; workerBroken = true; w.terminate(); worker = null; runInPage(src); };
    const timer = setTimeout(giveUp, 2500);
    w.onmessage = (ev) => {
      if (w !== worker) return;
      const m = ev.data;
      if (m.type === 'ready') { ready = true; clearTimeout(timer); w.postMessage({ type: 'run', src }); }
      else if (m.type === 'compiled') {
        if (reportCompile(m.res)) { resetRun(); return; }
        phase = 'running'; act(); setStatus('Ejecutando…', 'run');
      } else if (m.type === 'out') {
        act(); appendText(m.s);
        if (total > CAP) capped();
      } else if (m.type === 'cap') capped();
      else if (m.type === 'noleyo') malDato = m.d;
      else if (m.type === 'need') {
        act(); const l = nextPreset();
        if (l !== null) w.postMessage({ type: 'line', s: l }); else showInput();
      } else if (m.type === 'done') finish(m.res);
    };
    w.onerror = (e) => {
      if (w !== worker) return;
      if (!ready) { clearTimeout(timer); giveUp(); return; }
      resetRun(); removeInput(); appendText('\nError interno: ' + (e.message || 'desconocido') + '\n', 'er'); setStatus('Error', 'err');
    };
  }
  runBtn.addEventListener('click', run);

  /* ---------- archivos ---------- */
  // nombre de la imagen: lo elige el alumno (por ejemplo «Ejercicio 20 b, prueba 2»); se limpian solo los caracteres que los sistemas no aceptan
  const nombreCaptura = () => { const t = ($('shotName') ? $('shotName').value : '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); return t || (cur && cur.name) || 'Programa'; };
  const archivoCaptura = () => nombreCaptura().replace(/^[. ]+|[. ]+$/g, '') || 'captura';
  const slug = () => ((cur && cur.name) || 'programa').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'programa';
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function save() { download(new Blob([ta.value], { type: 'text/plain' }), slug() + '.c'); }
  $('save').addEventListener('click', save);
  const MAX_CODE = 1000000;   // tope de un programa que viene de afuera (archivo .c o importación)
  const avisoSinEspacio = () => toast('El programa se abrió, pero no se pudo guardar en este dispositivo: no queda espacio. Descarga el .c para no perderlo.');
  // Code::Blocks en Windows guarda en ANSI (Windows-1252): leído como UTF-8, la ñ y los acentos se perdían (quedaba «A\ufffdo»)
  function textoDeArchivo(buf) {
    const u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('windows-1252').decode(u); }
  }
  $('popen').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const inp = e.target;
    // un archivo enorme (o uno que no es de texto) congelaba la página varios segundos y llenaba el almacenamiento
    if (f.size > MAX_CODE) { toast('El archivo es demasiado grande para ser un programa en C (más de 1 MB).'); try { inp.value = ''; } catch (err) { /* nada */ } return; }
    const r = new FileReader();
    r.onerror = () => toast('No se pudo leer el archivo.');
    r.onload = () => { newProgram(nombreLimpio(String(f.name).replace(/\.[^.]*$/, '')) || 'Programa', textoDeArchivo(r.result).replace(/\r\n?/g, '\n')); $('dProgs').close(); if (!guardadoOk) avisoSinEspacio(); };
    r.onloadend = () => { try { inp.value = ''; } catch (err) { /* nada */ } };
    r.readAsArrayBuffer(f);
  });

  /* ---------- captura PNG (código + entrada + salida) ---------- */
  // palabras: una línea de código que no entra se corta en un espacio y no por la mitad de una palabra (la salida se corta como en la consola)
  function rowsOf(segs, cols, palabras) {
    const rows = []; let row = [], n = 0;
    const push = () => { rows.push(row); row = []; n = 0; };
    segs.forEach(([cls, text]) => {
      text.replace(/\t/g, SP()).split('\n').forEach((part, i) => {
        if (i > 0) push();
        while (part.length) {
          let take = part.slice(0, cols - n);
          if (palabras && take.length < part.length && n + take.length > cols / 2 && part[take.length] !== ' ') {
            const esp = take.lastIndexOf(' ');
            if (esp < 0 && n > cols / 2 && part.length <= cols) { push(); row.wrapped = true; continue; }
            if (esp >= 0 && n + esp > cols / 2) take = part.slice(0, esp + 1);
            if (take.length < cols - n) { row.push([cls, take]); part = part.slice(take.length); push(); row.wrapped = true; continue; }
          }
          row.push([cls, take]); n += take.length; part = part.slice(take.length);
          if (n >= cols) { push(); row.wrapped = true; }
        }
      });
    });
    if (row.length || !rows.length) rows.push(row);
    return rows;
  }
  function makePng(opts) {
    opts = opts || {};
    // Hoja neutra para entregar: fondo blanco, texto casi negro, filetes finos. Se lee en el celular y al imprimir en blanco y negro:
    // lo tipeado va en negrita, los títulos de sección en mayúscula con filete, y la marca se dibuja con el mismo trazo que el logo.
    const COL = { k: '#af00db', t: '#0000ff', s: '#a31515', n: '#08805a', c: '#008000', f: '#795e26', p: '#af00db', in: '#0a6e78', er: '#c2261b', dim: '#55565d', ok: '#1c7a3a' };
    const TXT = '#1c1c1e', SUB = '#4a4a50', HAIR = '#d4d4d9', GUT = '#6c6d74', ACC = '#0a7580', PANEL = '#f7f7f8';
    const MONO = '"Source Code Pro", "Liberation Mono", Menlo, Consolas, ui-monospace, monospace', UI = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const fs = 15, lh = 22, padX = 28, cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    ctx.font = fs + 'px ' + MONO; const cw = ctx.measureText('M').width;
    const codeLines = ta.value.replace(/\n$/, '').split('\n');
    const longest = Math.max.apply(null, codeLines.map((l) => l.replace(/\t/g, SP()).length));
    const cols = Math.max(52, Math.min(100, longest + 1));
    const gutW = Math.max(3, String(codeLines.length).length + 1) * cw + 16;
    const leftW = Math.ceil(gutW + cols * cw + 14), rightW = Math.ceil(46 * cw + 24), gapX = 30;
    const W = opts.lado ? padX * 2 + leftW + gapX + rightW : padX * 2 + leftW;
    const codeRows = [];
    let curSegs = [];
    const lineSegs = [];
    tokens(ta.value.replace(/\n$/, '')).forEach(([cls, text]) => {
      text.split('\n').forEach((part, i) => { if (i > 0) { lineSegs.push(curSegs); curSegs = []; } if (part) curSegs.push([cls, part]); });
    });
    lineSegs.push(curSegs);
    lineSegs.forEach((segs, i) => { rowsOf(segs, cols, true).forEach((r, j) => codeRows.push({ n: j === 0 ? i + 1 : '', r })); });
    // un programa larguísimo no cabe en una imagen: se muestran el principio y el final
    if (codeRows.length > 600) { const om = codeRows.length - 500; codeRows.splice(400, om, { n: '', r: [['dim', '… (' + om + ' líneas omitidas) …']] }); }
    const outSegs = [];
    out.childNodes.forEach((n) => {
      if (n.nodeType === 3) outSegs.push([null, n.textContent]);
      else if (!(n.classList.contains('stdin') || n.classList.contains('eofbtn')) && !/^—\s*Programa terminado · código de salida 0( · [^—]*)?\s*—\s*$/.test(n.textContent.trim())) outSegs.push([n.className, n.textContent]);
    });
    if (salidaVieja()) { outSegs.length = 0; outSegs.push(['dim', '(el programa o la entrada cambiaron: ejecuta de nuevo)']); }   // nunca se entrega un código con la salida de otro
    const pruebasImg = opts.pruebas && pruRes && pruRes.code === ta.value ? pruSegs() : null;
    if (pruebasImg) { outSegs.length = 0; pruebasImg.forEach((x) => outSegs.push(x)); }
    if (opts.segs) { outSegs.length = 0; opts.segs.forEach((x) => outSegs.push(x)); }   // una captura por prueba: la salida de esa prueba
    const colsR = opts.lado ? 46 : cols + 3;
    let outRows = rowsOf(outSegs, colsR);
    while (outRows.length > 1 && !outRows[outRows.length - 1].length) outRows.pop();
    // salidas muy largas (por ejemplo cuando se leen 150 valores y cada uno se repite en pantalla): se deja el principio y el final, que es donde está el resultado
    if (outRows.length > (pruebasImg ? 120 : 32)) { const lim = pruebasImg ? 120 : 32, om = outRows.length - (lim - 2); outRows = outRows.slice(0, lim - 12).concat([[['dim', '… (' + om + ' líneas omitidas) …']]], outRows.slice(-10)); }
    // si la entrada son muchas líneas cortas (números), se muestra en pocas filas y no una por renglón; si es muy larga se recorta
    const entradaImg = typeof opts.entrada === 'string' ? opts.entrada : inTxt.value;
    let inTxtImg = entradaImg.replace(/\n+$/, '');
    { const ls = inTxtImg.split('\n'); if (ls.length > 4 && ls.every((l) => l.length <= 14)) inTxtImg = ls.join('   '); }
    let inRows = opts.input !== false && !pruebasImg && entradaImg.trim() ? rowsOf([['in', inTxtImg]], colsR) : [];
    if (inRows.length > 8) { const mas = inRows.length - 7; inRows = inRows.slice(0, 7); inRows.push([['dim', '… (' + mas + ' filas más de entrada)']]); }
    // la segunda línea de la cabecera (DNI, curso, materia, ciclo) pasa a dos líneas si no entra junto a la fecha
    const datosPartes = [user.dni && 'DNI ' + user.dni, user.curso, user.mat, user.ciclo && (/ciclo/i.test(user.ciclo) ? user.ciclo : 'Ciclo lectivo ' + user.ciclo)].filter(Boolean);
    const stampTxt = (() => { const q = new Date(); return pad2(q.getDate()) + '/' + pad2(q.getMonth() + 1) + '/' + q.getFullYear() + ' ' + pad2(q.getHours()) + ':' + pad2(q.getMinutes()); })();
    ctx.font = '13px ' + UI;
    const maxDatos = W - 2 * padX - (user.name ? ctx.measureText(stampTxt).width + 24 : 0);
    const datosLin = []; { let ln = ''; datosPartes.forEach((t) => { const c = ln ? ln + '  ·  ' + t : t; if (ln && ctx.measureText(c).width > maxDatos) { datosLin.push(ln); ln = t; } else ln = c; }); if (ln) datosLin.push(ln); }
    const secH = 24, headH = 50 + Math.max(1, datosLin.length) * 18, gap = 6, footH = 24, pad = 8;
    const blockH = (n) => n * lh + 2 * pad;
    const hCode = secH + blockH(codeRows.length), hIn = inRows.length ? secH + blockH(inRows.length) + gap : 0, hOut = secH + blockH(Math.max(1, outRows.length));
    const bodyH = opts.lado ? Math.max(hCode, hIn + hOut) : hCode + gap + hIn + hOut;
    const H = headH + gap + bodyH + footH;
    let S = 2; while (W * S * H * S > 14e6 && S > 1) S -= 0.5;
    cv.width = Math.round(W * S); cv.height = Math.round(H * S); ctx.scale(S, S);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'middle';
    // cabecera: quién es y qué entrega; solo lo necesario, un filete fino abajo
    const nombre = (opts.nombre || (cur ? cur.name : '') || 'Programa');
    const d = new Date(), stamp = pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    ctx.fillStyle = TXT; ctx.font = '700 19px ' + UI; ctx.fillText(user.name || nombre, padX, 22);
    ctx.font = '13px ' + UI; ctx.fillStyle = SUB; datosLin.forEach((t, i) => ctx.fillText(t, padX, 44 + i * 18));
    ctx.font = '700 19px ' + UI; const lugarNom = W - 2 * padX - 20 - ctx.measureText(user.name || '').width;
    let nomImg = user.name ? nombre : stamp, tamNom = 14;   // un nombre largo se achica, y si ni así entra se corta: antes pisaba el del alumno
    ctx.font = '700 14px ' + UI;
    while (tamNom > 11 && ctx.measureText(nomImg).width > lugarNom) { tamNom--; ctx.font = '700 ' + tamNom + 'px ' + UI; }
    while (nomImg.length > 8 && ctx.measureText(nomImg).width > lugarNom) nomImg = nomImg.replace(/…$/, '').slice(0, -1).trimEnd() + '…';
    ctx.textAlign = 'right';
    ctx.fillStyle = TXT; ctx.fillText(nomImg, W - padX, 22);
    if (user.name) { ctx.font = '12px ' + UI; ctx.fillStyle = SUB; ctx.fillText(stamp, W - padX, 44); }
    ctx.textAlign = 'left';
    ctx.fillStyle = TXT; ctx.fillRect(padX, headH - 10, W - 2 * padX, 1);
    let y = headH + gap;
    let xb = padX, wb = leftW;
    const section = (title) => {
      ctx.font = '700 11px ' + UI; ctx.fillStyle = SUB;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
      ctx.fillText(title.toUpperCase(), xb, y + secH / 2 + 2);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      y += secH;
    };
    const drawRows = (rows, x0, numbers) => {
      const h = blockH(rows.length);
      if (numbers) { ctx.fillStyle = HAIR; ctx.fillRect(xb + gutW - 6, y, 1, h); }
      else { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(xb, y, wb, h, 8) : ctx.rect(xb, y, wb, h); ctx.fillStyle = PANEL; ctx.fill(); }
      rows.forEach((row, i) => {
        const r = numbers ? row.r : row, yy = y + pad + i * lh + lh / 2;
        if (numbers) { ctx.font = (fs - 1) + 'px ' + MONO; ctx.fillStyle = GUT; ctx.textAlign = 'right'; ctx.fillText(String(row.n), xb + gutW - 14, yy); ctx.textAlign = 'left'; }
        let x = x0;
        r.forEach(([cls, text]) => {
          const bold = cls === 'in' || cls === 't' || cls === 'er';
          ctx.font = (bold ? '700 ' : cls === 'c' ? 'italic ' : '') + fs + 'px ' + MONO;
          ctx.fillStyle = (cls && COL[cls]) || TXT; ctx.fillText(text, x, yy);
          x += ctx.measureText(text).width;
        });
      });
      y += h;
    };
    const y0 = y;
    section('Código');
    drawRows(codeRows, xb + gutW, true);
    if (opts.lado) { y = y0; xb = padX + leftW + gapX; wb = rightW; } else y += gap;
    if (inRows.length) { section('Entrada'); drawRows(inRows, xb + 12, false); y += gap; }
    section(pruebasImg ? 'Pruebas' : 'Salida');
    drawRows(outRows.length && (outRows.length > 1 || outRows[0].length) ? outRows : [[['dim', '(sin salida: ejecuta primero)']]], xb + 12, false);
    if (opts.lado) { y = y0 + bodyH; xb = padX; wb = leftW; }
    // pie: cómo se escribió (si se incluye) y la marca, en letra chica
    ctx.font = '12px ' + UI; ctx.fillStyle = SUB;
    ctx.textAlign = 'right'; ctx.font = '600 11px ' + UI; ctx.fillText('Editor C', W - padX, y + 12); ctx.textAlign = 'left';
    return cv;
  }
  // Vista previa antes de descargar: se puede incluir u omitir la entrada
  const dShot = $('dShot');
  let shotBlob = null, shotUrl = '', shotSeq = 0, shotPru = false;
  function shotRender() {
    const seq = ++shotSeq;
    $('shotBox').classList.add('cargando');
    let cv;
    try { cv = makePng({ input: $('shotIn').checked, lado: $('shotLay').value === 'lado', nombre: nombreCaptura(), pruebas: shotPru }); } catch (e) { toast('No se pudo armar la imagen: ' + e.message); dShot.close(); return; }
    cv.toBlob((blob) => {
      if (seq !== shotSeq) return;
      if (!blob) { toast('No se pudo generar la imagen.'); dShot.close(); return; }
      const listo = (b) => {
        if (seq !== shotSeq) return;
        shotBlob = b; $('shotBox').classList.remove('cargando');
        if (shotUrl) URL.revokeObjectURL(shotUrl);
        shotUrl = URL.createObjectURL(b); $('shotImg').src = shotUrl;
        $('shotImg').dataset.w = cv.width; $('shotImg').dataset.h = cv.height;
      };
      listo(blob);
    }, 'image/png');
  }
  function abrirShot(pruebas) {
    shotPru = !!pruebas;
    const hasIn = !!inTxt.value.trim() && !shotPru;
    $('shotFalta').hidden = !!(user.name && user.curso);
    $('shotAviso').hidden = !(user.name || user.dni || user.curso || user.mat || user.ciclo);
    $('shotInRow').hidden = !hasIn; $('shotIn').checked = hasIn;
    const canShare = !!(coarse && typeof File === 'function' && navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 'a.png', { type: 'image/png' })] }));
    $('shotShare').hidden = !canShare;
    $('shotName').value = (cur && cur.name) || '';
    $('shotLay').value = !coarse && window.innerWidth >= 1000 ? 'lado' : 'abajo';
    shotBlob = null; $('shotImg').removeAttribute('src');
    dShot.showModal(); $('shotBox').classList.add('cargando'); setTimeout(shotRender, 40);   // primero se ve el cuadro, después se arma la imagen
  }
  $('shot').addEventListener('click', () => { if (salidaVieja()) toast('Cambiaste el programa o la entrada después de ejecutar. Ejecuta de nuevo para que la salida sea la de este código.'); abrirShot(false); });

  /* ---------- imprimir (Ctrl+P o el botón de la captura): una hoja con el código, la entrada y la salida, sin la interfaz ---------- */
  function armarHoja() {
    const h = $('hoja'); h.textContent = '';
    h.appendChild(el('h1', '', (cur && cur.name) || 'Programa'));
    const d = new Date(), quien = [user.name, user.dni, user.curso, user.mat, user.ciclo].filter(Boolean).join(' · ');
    h.appendChild(el('p', 'hdat', (quien ? quien + ' · ' : '') + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear()));
    h.appendChild(el('h2', '', 'Código'));
    const ol = el('ol'), src = ta.value.replace(/\n+$/, ''); let li = el('li');
    ol.style.setProperty('--dig', String(src.split('\n').length).length);
    tokens(src).forEach(([cls, t]) => t.split('\n').forEach((parte, i) => { if (i > 0) { ol.appendChild(li); li = el('li'); } if (parte) li.appendChild(el('span', cls || '', parte)); }));
    ol.appendChild(li); h.appendChild(ol);
    if (inTxt.value.trim()) { h.appendChild(el('h2', '', 'Entrada')); h.appendChild(el('pre', '', inTxt.value.replace(/\n+$/, ''))); }
    if (salidaVieja()) { h.appendChild(el('h2', '', 'Salida')); h.appendChild(el('p', '', '(el programa o la entrada cambiaron: ejecuta de nuevo)')); }
    else if (ejecutado && out.childNodes.length) {
      const pre = el('pre');
      out.childNodes.forEach((n) => { if (n.nodeType === 3) pre.appendChild(document.createTextNode(n.textContent)); else if (!n.classList.contains('stdin') && !n.classList.contains('eofbtn')) pre.appendChild(el('span', n.className, n.textContent)); });
      h.appendChild(el('h2', '', 'Salida')); h.appendChild(pre);
    }
  }
  window.addEventListener('beforeprint', armarHoja);
  window.addEventListener('afterprint', () => { $('hoja').textContent = ''; });
  $('shotPrint').addEventListener('click', () => { armarHoja(); window.print(); });

  /* ---------- pruebas: varias entradas guardadas con el programa y «Ejecutar todas» ---------- */
  const dPru = $('dPru');
  let pruRes = null;   // { code, items: [{ estado, out, ... }] } de la última vez que se ejecutaron todas con este código
  // Dos programas con el mismo código pueden tener otras entradas. Descartar también las respuestas en vuelo.
  let pruSerie = 0;
  function pruInvalidar() {
    pruSerie++;
    pruRes = null;
    $('pruEstado').textContent = '';
    $('pruRun').disabled = $('pruShot').disabled = $('pruCaps').disabled = !(cur && cur.tests && cur.tests.length);
  }
  const pruTests = () => { if (!cur) return []; if (!Array.isArray(cur.tests)) cur.tests = []; return cur.tests; };
  /* Resultado esperado: el alumno escribe qué debería mostrar el programa y acá se mira si aparece en la salida. No hace falta copiar
     toda la pantalla: alcanza con lo importante, un renglón por cada cosa y en orden. No importan los espacios de más. Un número tiene que
     estar entero (esperar 5 no se cumple con 15, 5.2 ni -5). Devuelve null si está todo, o el primer renglón que no apareció. */
  function loQueFalta(esperado, salida) {
    const junta = (t) => t.replace(/\s+/g, ' ').trim(), donde = junta(salida);
    let desde = 0;
    for (const ren of String(esperado).split('\n').map(junta).filter(Boolean)) {
      let p = donde.indexOf(ren, desde);
      const suelto = (i) => {
        const a = donde.slice(0, i), d = donde.slice(i + ren.length);
        if (/^[\p{L}\p{N}_]/u.test(ren) && (/[\p{L}\p{N}_]$/u.test(a) || (/^\d/.test(ren) && (/\d[.,]$/.test(a) || /(^|[^\p{L}\p{N}_)\s])-$|(^|\s)-$/u.test(a))))) return false;
        return !(/[\p{L}\p{N}_]$/u.test(ren) && (/^[\p{L}\p{N}_]/u.test(d) || (/\d$/.test(ren) && /^[.,]\d/.test(d))));
      };
      while (p >= 0 && !suelto(p)) p = donde.indexOf(ren, p + 1);
      if (p < 0) return ren;
      desde = p + ren.length;
    }
    return null;
  }
  /* Ejercicios del libro: se mira lo que el programa escribe después del último dato (o toda la salida, si la prueba lo dice), sin
     distinguir mayúsculas ni tildes, y los números por su valor: 2048, 2048.0 y 2048.00 valen igual; 13.43 acepta 13.428571 y 13.4.
     p.o son otras formas válidas de mostrar lo mismo; p.x es lo que no puede aparecer (el otro mensaje).
     Devuelve null si está bien, { falta }, { sobra } o { orden: true } (está todo, pero en otro orden). */
  function revisaEjercicio(p, salida) {
    const llano = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ \t\r]+/g, ' ').trim();
    const esNum = (t) => /^-?\d+(\.\d+)?$/.test(t);
    const numeros = (s) => {
      const re = /-?\d+(\.\d+)?/g, l = []; let m;
      while ((m = re.exec(s))) {
        let i = m.index, t = m[0];
        if (t[0] === '-' && /[\p{L}\p{N}_)]$/u.test(s.slice(0, i))) { i++; t = t.slice(1); }
        const antes = s.slice(0, i);
        // la coma separa («14,21»): printf nunca escribe decimales con coma
        if (!/[\p{L}_]$/u.test(antes) && !/\d\.$/.test(antes)) l.push({ v: Number(t), dec: (t.split('.')[1] || '').length, i, j: i + t.length });
      }
      return l;
    };
    // ¿el número mostrado vale por el esperado? Se acepta el redondeo del que muestra menos decimales (pero no sin ninguno) y el error de los float
    const vale = (n, t) => {
      const d = (t.split('.')[1] || '').length, e = Number(t), dif = Math.abs(n.v - e);
      return dif <= (d ? 0.5 * Math.pow(10, -d) : 0) + (n.dec && n.dec < d ? 0.5 * Math.pow(10, -n.dec) : 0) + (n.dec > 2 ? Math.abs(e) * 1e-6 : 0) + 1e-9;
    };
    const texto = (s, t, desde) => {
      for (let k = s.indexOf(t, desde); k >= 0; k = s.indexOf(t, k + 1)) {
        if (!(/^[\p{L}\p{N}]/u.test(t) && /[\p{L}\p{N}]$/u.test(s.slice(0, k))) && !(/[\p{L}\p{N}]$/u.test(t) && /^[\p{L}\p{N}]/u.test(s.slice(k + t.length)))) return k;
      }
      return -1;
    };
    // sin el \n los mensajes quedan pegados («BAJOEstado: MEDIO», «28 diasTiene 29 dias», «BIENALTA»): se separan para leerlos como lo que son
    let todo = String(salida).normalize('NFC').replace(/([\p{Ll}\d.!;])(?=\p{Lu}\p{L})|(\p{Lu}{2})(?=\p{Lu}\p{Ll})/gu, '$&\n').split('\n').map(llano).join('\n');
    const mensajes = [p.e].concat(p.x || []).join('\n').split('\n').map(llano).filter((t) => /^\p{L}{3}/u.test(t));
    mensajes.forEach((q) => mensajes.forEach((z) => { todo = todo.split(q + z).join(q + '\n' + z); }));
    const nums = numeros(todo);
    const renglones = (e) => String(e).split('\n').map((l) => l.trim()).filter(Boolean);
    const mira = (e, suelto) => {
      const usados = [], libre = (i, j) => usados.every((u) => j <= u[0] || i >= u[1]);
      let desde = 0;
      for (const ren of renglones(e)) {
        const t = llano(ren); let hay = null;
        if (esNum(t)) hay = nums.find((n) => n.i >= desde && libre(n.i, n.j) && vale(n, t));
        else {
          let k = texto(todo, t, desde); while (k >= 0 && !libre(k, k + t.length)) k = texto(todo, t, k + 1);
          if (k >= 0) hay = { i: k, j: k + t.length };
        }
        if (!hay) return { falta: ren };
        usados.push([hay.i, hay.j]); if (!suelto) desde = hay.j;
      }
      return { usados };
    };
    let r = mira(p.e, p.libre);
    if (r.falta !== undefined) {
      const otra = (p.o || []).map((e) => mira(e, false)).find((q) => q.usados);
      if (otra) r = otra; else return mira(p.e, true).usados ? { orden: true } : { falta: r.falta };
    }
    const usados = r.usados;
    // si antes se repiten los datos («Ingresaste 500 y 300»), lo que cuenta son los últimos números
    let alFinal = false;
    if (p.ult) {
      const es = renglones(p.e).map(llano), fin = nums.slice(-es.length), igual = (a, b) => a.length === b.length && a.every((n, i) => vale(n, b[i]));
      if (igual(fin, es)) alFinal = true;
      else if (es.length > 1 && igual(fin.slice().reverse(), es)) return { orden: true };
      else if (es.length === 1 && fin.length && /(=|:|\bes) ?\$?$/.test(todo.slice(0, fin[0].i))) { const no = (p.x || []).find((x) => esNum(llano(x)) && fin[0].v === Number(x)); if (no) return { sobra: no }; }
    }
    // lo que no va en este caso, sin contar lo que está dentro de algo que ya coincidió
    const fuera = (i, j) => usados.every((u) => i < u[0] || j > u[1]);
    const renglon = (i) => { const a = todo.lastIndexOf('\n', i - 1) + 1, b = todo.indexOf('\n', i); return { a, t: todo.slice(a, b < 0 ? todo.length : b) }; };
    // la forma de los renglones de los resultados («multiplo de 7: #»), para reconocer otro resultado de más con la misma forma
    const forma = (r, n) => r.t.slice(0, n.i - r.a) + '#' + r.t.slice(n.j - r.a);
    const formas = usados.map((u) => forma(renglon(u[0]), { i: u[0], j: u[1] }));
    for (const no of p.x || []) {
      const t = llano(no);
      if (esNum(t)) {   // un número de más cuenta si está solo, en un renglón sin palabras o con la forma de un resultado (un título con los datos no)
        const mal = !alFinal && nums.some((n) => {
          if (n.v !== Number(t) || !fuera(n.i, n.j)) return false;
          const r = renglon(n.i);
          return numeros(r.t).length === 1 || !/\p{L}/u.test(r.t) || formas.indexOf(forma(r, n)) >= 0;
        });
        if (mal) return { sobra: no };
      } else for (let k = texto(todo, t, 0); k >= 0; k = texto(todo, t, k + 1)) if (fuera(k, k + t.length)) return { sobra: no };
    }
    return null;
  }
  // { ok, txt } de una prueba con resultado esperado; null si el alumno no escribió ninguno
  function pruVeredicto(p, r) {
    if (!p.e || !p.e.trim()) return null;
    if (r.estado !== 'ok') return { ok: false, txt: 'No se puede comparar: la prueba no terminó.' };
    if (p.ej) {
      // si pidió un dato de más, vale lo que ya había mostrado (una pausa final con getchar no molesta)
      const f = r.fin || r, m = revisaEjercicio(p, (p.todo ? f.sal : f.cola) || '');
      if (r.fin && m) return { ok: false, txt: 'No coincide: el programa pidió más datos de los que tiene la prueba.' };
      if (r.quedan) return { ok: false, txt: 'No coincide: el programa terminó sin leer todos los datos de la prueba.' };
      if (!m) return { ok: true, txt: 'Coincide: apareció lo que pide el ejercicio.' };
      return { ok: false, txt: 'No coincide: ' + (m.orden ? 'están los resultados, pero en otro orden.' : m.falta !== undefined ? 'no apareció «' + m.falta + '».' : 'apareció «' + m.sobra + '», que no va en este caso.') };
    }
    const f = loQueFalta(p.e, r.sal || '');
    return f === null ? { ok: true, txt: 'Coincide: apareció lo que esperabas.' } : { ok: false, txt: 'No coincide: no apareció «' + (f.length > 60 ? f.slice(0, 60) + '…' : f) + '».' };
  }
  function correrCaso(src, entrada) {
    return new Promise((resolve) => {
      let w; try { w = makeWorker(); } catch (e) { resolve({ estado: 'sin', out: '' }); return; }
      const q = String(entrada).replace(/\r\n?/g, '\n'), lineas = q.trim() ? q.replace(/\n$/, '').split('\n') : [];
      let out = '', sal = '', cola = '', pidio = null, fin = false, t = null;   // out: como se ve en la consola, con lo tecleado; sal: solo lo que escribió el programa; cola: desde el último dato leído; pidio: lo que había mostrado cuando pidió un dato y ya no quedaban
      const cerrar = (r) => { if (fin) return; fin = true; r.sal = sal; r.cola = cola; r.fin = pidio; r.quedan = lineas.length; clearTimeout(t); w.terminate(); resolve(r); };
      t = setTimeout(() => cerrar({ estado: 'tiempo', out }), 8000);
      w.onerror = () => cerrar({ estado: 'sin', out });
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === 'ready') w.postMessage({ type: 'run', src });
        else if (m.type === 'compiled') { if (m.res.errors.length) cerrar({ estado: 'compila', out: '', errs: m.res.errors }); }
        else if (m.type === 'out') { out += m.s; sal += m.s; cola += m.s; if (out.length > 20000) cerrar({ estado: 'larga', out: out.slice(0, 20000) }); }
        else if (m.type === 'cap') cerrar({ estado: 'larga', out });
        else if (m.type === 'need') { 
          sal += '\n';
          if (lineas.length) { cola = ''; const l = lineas.shift(); out += l + '\n'; w.postMessage({ type: 'line', s: l }); }
          else {   // no quedan datos: si sigue dando vueltas esperando otro, no hace falta esperarlo tanto
            if (!pidio) { pidio = { sal, cola }; clearTimeout(t); t = setTimeout(() => cerrar({ estado: 'tiempo', out }), 2000); }
            cola += '\n'; w.postMessage({ type: 'eof' });
          }
        }
        else if (m.type === 'done') { const r = m.res || {}; cerrar(r.error ? { estado: 'falla', out, linea: r.line } : { estado: 'ok', out, code: r.code === undefined || r.code === null ? 0 : r.code }); }
      };
    });
  }
  function pruEstadoTxt(r) {
    if (r.estado === 'ok') return r.code === 0 ? '' : 'Terminó con código de salida ' + r.code + '.';
    if (r.estado === 'compila') { const ls = (r.errs || []).map((e) => e.line).filter((l, i, a) => l && a.indexOf(l) === i); return 'No compiló' + (nivelAyuda >= 2 && ls.length ? ' (línea ' + ls.join(', ') + ')' : '') + '.'; }
    if (r.estado === 'falla') return 'El programa falló al ejecutarse' + (nivelAyuda >= 2 && r.linea ? ' (línea ' + r.linea + ')' : '') + '.';
    if (r.fin && (r.estado === 'tiempo' || r.estado === 'larga')) return 'Se detuvo: el programa siguió esperando datos y la prueba ya no tenía más.';
    if (r.estado === 'tiempo') return 'Se detuvo: tardó más de 8 segundos (¿lazo infinito?).';
    if (r.estado === 'larga') return 'Se cortó: demasiada salida.';
    return 'Este navegador no permite ejecutar las pruebas juntas.';
  }
  // en la captura: lo esperado y si coincidió
  function pruVerSegs(p, r) { const v = pruVeredicto(p, r); return v ? [['dim', 'Esperado: ' + p.e.trim().split('\n').map((l) => l.trim()).filter(Boolean).join(' / ') + '\n'], [v.ok ? 'ok' : 'er', (v.ok ? '✓ ' : '✗ ') + v.txt + '\n']] : []; }
  function pruSegs() {
    const segs = [], T = pruTests();
    pruRes.items.forEach((r, i) => {
      const p = T[i]; if (!p) return;
      segs.push(['dim', '── Prueba ' + (i + 1) + (p.n && p.n !== 'Prueba ' + (i + 1) ? ': ' + p.n : '') + ' ──\n']);
      const ent = p.i.replace(/\n+$/, '');
      if (ent) segs.push(['dim', 'Entrada: '], ['in', ent.split('\n').join('  ') + '\n']);
      if (r.out) segs.push([null, r.out.replace(/\n?$/, '\n')]);
      const e = pruEstadoTxt(r); if (e) segs.push([r.estado === 'ok' ? 'dim' : 'er', e + '\n']);
      pruVerSegs(p, r).forEach((x) => segs.push(x));
      if (i < pruRes.items.length - 1) segs.push([null, '\n']);
    });
    return segs;
  }
  function pruRender() {
    const ls = $('pruList'); ls.textContent = '';
    const T = pruTests(), fresca = !!(pruRes && pruRes.code === ta.value && pruRes.items.length === T.length);
    $('pruVacio').hidden = T.length > 0;
    $('pruEj').hidden = !T.some((p) => p.ej);
    $('pruRun').disabled = $('pruShot').disabled = $('pruCaps').disabled = !T.length;
    T.forEach((p, i) => {
      const li = el('li', 'pru');
      const cab = el('div', 'prucab');
      const nm = el('input'); nm.type = 'text'; nm.value = p.n; nm.maxLength = 40; nm.placeholder = 'Nombre de la prueba'; nm.setAttribute('aria-label', 'Nombre de la prueba ' + (i + 1));
      nm.addEventListener('input', () => { p.n = nm.value; pruRes = fresca ? pruRes : null; persist(); });
      cab.appendChild(nm);
      cab.appendChild(btnEl('Usar', 'mini', () => { inTxt.value = p.i; inTxt.dispatchEvent(new Event('input', { bubbles: true })); dPru.close(); toast('La prueba quedó en «Entrada». Aprieta Ejecutar.'); }, 'Poner la prueba ' + (i + 1) + ' en el cuadro de entrada'));
      cab.appendChild(btnEl('Borrar', 'mini danger', () => {
        const prog = cur; T.splice(i, 1); pruInvalidar(); persist(); pruRender();
        enfocar(ls.children.length ? ls.children[Math.min(i, ls.children.length - 1)].querySelector('.danger') : $('pruAdd'));
        toast('Prueba borrada.', 'Deshacer', () => {
          if (progs.indexOf(prog) < 0 || (prog.tests || []).length >= MAX_PRUEBAS) return;
          if (!prog.tests) prog.tests = []; prog.tests.splice(Math.min(i, prog.tests.length), 0, p); if (prog === cur) pruInvalidar(); persist();
          if (dPru.open && prog === cur) { pruRender(); enfocar(ls.children[Math.min(i, ls.children.length - 1)].querySelector('.danger')); }
        });
      }, 'Borrar la prueba ' + (i + 1)));
      li.appendChild(cab);
      const en = el('textarea'); en.rows = Math.min(6, Math.max(2, p.i.split('\n').length)); en.value = p.i; en.spellcheck = false; en.setAttribute('aria-label', 'Entrada de la prueba ' + (i + 1));
      en.addEventListener('input', () => { p.i = en.value; pruInvalidar(); $('pruList').querySelectorAll('.pruout').forEach((n) => n.remove()); $('pruList').querySelectorAll('.pruver').forEach((n) => { n.hidden = true; }); persist(); });
      const es = el('textarea'); es.rows = Math.min(6, Math.max(2, (p.e || '').split('\n').length)); es.value = p.e || ''; es.maxLength = 2000; es.spellcheck = false; es.placeholder = 'Por ejemplo: El promedio es 7.50'; es.setAttribute('aria-label', 'Qué debería mostrar la prueba ' + (i + 1));
      const chip = el('p', 'pruver'); chip.setAttribute('role', 'status');
      if (p.ej) { en.readOnly = true; es.readOnly = true; }
      const ver = () => { const v = fresca && pruRes ? pruVeredicto(p, pruRes.items[i]) : null; chip.hidden = !v; if (v) { chip.className = 'pruver ' + (v.ok ? 'ok' : 'er'); chip.textContent = (v.ok ? '✓ ' : '✗ ') + v.txt; } };
      es.addEventListener('input', () => { if (es.value.trim()) p.e = es.value; else delete p.e; ver(); if (pruRes) $('pruEstado').textContent = pruResumen(); persist(); });
      const dos = el('div', 'prudos'), lE = el('label'), lS = el('label');
      lE.appendChild(el('span', '', 'Entrada')); lE.appendChild(en); lS.appendChild(el('span', '', p.ej ? 'Debería mostrar' : 'Debería mostrar (opcional)')); lS.appendChild(es);
      dos.appendChild(lE); dos.appendChild(lS); li.appendChild(dos); li.appendChild(chip); ver();
      if (fresca) {
        const r = pruRes.items[i], pre = el('pre', 'pruout' + (r.estado === 'ok' ? '' : ' er'));
        pre.textContent = (r.out || '') + (pruEstadoTxt(r) ? (r.out && !/\n$/.test(r.out) ? '\n' : '') + pruEstadoTxt(r) : '');
        li.appendChild(pre);
      }
      ls.appendChild(li);
    });
  }
  function pruResumen() {
    const T = pruTests(), items = pruRes.items, bien = items.filter((r) => r.estado === 'ok').length, n = items.length;
    let t = bien === n ? (n === 1 ? 'La prueba terminó.' : 'Las ' + n + ' pruebas terminaron.') : bien + ' de ' + n + ' pruebas terminaron; revisa las demás.';
    const v = items.map((r, i) => (T[i] ? pruVeredicto(T[i], r) : null)).filter(Boolean), si = v.filter((x) => x.ok).length;
    if (v.length) t += ' Con resultado esperado: ' + si + ' de ' + v.length + (v.length === 1 ? ' coincide.' : ' coinciden.');
    return t;
  }
  async function pruEjecutarTodas() {
    const T = pruTests(); if (!T.length) return false;
    flushSave(); const src = ta.value, items = [], prog = cur, foco = document.activeElement;
    const serie = ++pruSerie;
    $('pruRun').disabled = $('pruShot').disabled = $('pruCaps').disabled = true;
    for (let k = 0; k < T.length; k++) {
      $('pruEstado').textContent = 'Ejecutando ' + (k + 1) + ' de ' + T.length + '…';
      items.push(await correrCaso(src, T[k].i));
      if (serie !== pruSerie || cur !== prog) return false;
      if (src !== ta.value) { pruInvalidar(); return false; }
    }
    pruRes = { code: src, items };
    const ej = ejDe(prog), propias = T.map((p, i) => (p.ej ? pruVeredicto(p, items[i]) : null)).filter(Boolean);
    const listo = !!ej && propias.length >= ej.p.length && propias.every((v) => v.ok);
    if (listo) { const h = ejResueltos(); if (!h[ej.t]) { h[ej.t] = 1; store.set('ejok', JSON.stringify(h)); } }
    $('pruEstado').textContent = pruResumen() + (listo ? ' ¡' + ej.t + (ej.t.startsWith('Práctica') ? ' resuelta!' : ' resuelto!') : '');
    pruRender(); if (dPru.open && foco && dPru.contains(foco) && document.activeElement !== foco && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName)) enfocar(foco);
    return true;
  }

  /* ---------- una captura por prueba: vista previa, nombre y descarga de todas juntas (.zip) ---------- */
  const dPC = $('dPruCap');
  let pcItems = [];
  const limpiaNombre = (t) => String(t).replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const pcArchivo = (n) => (limpiaNombre(n).replace(/^[. ]+|[. ]+$/g, '') || 'captura');
  const TABLA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = TABLA_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  // .zip sin compresión (las imágenes PNG ya vienen comprimidas): se arma aquí, sin librerías
  function armarZip(archivos) {
    const enc = new TextEncoder(), partes = [], central = []; let off = 0;
    const d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    archivos.forEach((a) => {
      const nm = enc.encode(a.nombre), crc = crc32(a.datos), sz = a.datos.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, hora, true); lh.setUint16(12, fecha, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      partes.push(new Uint8Array(lh.buffer), nm, a.datos);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, hora, true); ch.setUint16(14, fecha, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + sz;
    });
    const tam = central.reduce((s, p) => s + p.length, 0), fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true); fin.setUint32(12, tam, true); fin.setUint32(16, off, true);
    return new Blob(partes.concat(central, [new Uint8Array(fin.buffer)]), { type: 'application/zip' });
  }
  let pcSeq = 0;   // cada vez que se abre o se cierra el diálogo cambia: lo que quedó armándose a medias se descarta
  function pcLiberar() { pcSeq++; pcItems.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); }); pcItems = []; }
  function pcRender(it) {
    const seq = pcSeq;
    return new Promise((resolve) => {
      let cv;
      try {
        const segs = []; if (it.r.out) segs.push([null, it.r.out]);
        const e = pruEstadoTxt(it.r); if (e) segs.push([it.r.estado === 'ok' ? 'dim' : 'er', (it.r.out && !/\n$/.test(it.r.out) ? '\n' : '') + e + '\n']);
        if (it.ver.length) { const ult = segs.length ? segs[segs.length - 1][1] : '\n'; if (!/\n$/.test(ult)) segs.push([null, '\n']); it.ver.forEach((x) => segs.push(x)); }
        cv = makePng({ input: true, lado: $('pcLay').value === 'lado', nombre: it.nombre || 'Prueba', segs, entrada: it.entrada });
      } catch (e) { it.chip.textContent = '✗ No se pudo armar la imagen'; resolve(); return; }
      cv.toBlob((b) => {
        if (seq !== pcSeq) { resolve(); return; }
        if (!b) { it.chip.textContent = '✗ No se pudo armar la imagen'; resolve(); return; }
        if (it.url) URL.revokeObjectURL(it.url);
        it.blob = b; it.url = URL.createObjectURL(b); it.img.src = it.url; it.dl.disabled = false; resolve();
      }, 'image/png');
    });
  }
  function pcFila(it, k) {
    const li = el('li', 'pc');
    it.img = el('img'); it.img.alt = 'Vista previa de la captura de la prueba ' + (k + 1);
    const der = el('div', 'pcder');
    it.inp = el('input'); it.inp.type = 'text'; it.inp.maxLength = 60; it.inp.value = it.nombre; it.inp.setAttribute('aria-label', 'Nombre de la captura de la prueba ' + (k + 1));
    let tm = null;
    it.inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { it.nombre = limpiaNombre(it.inp.value) || it.nombre; pcRender(it); }, 350); });
    const v = it.ver.length ? it.ver[1] : null, bien = it.r.estado === 'ok' && it.r.code === 0, ok = bien && (!v || v[0] === 'ok');
    it.chip = el('span', 'pcchip' + (ok ? ' ok' : ' er')); it.chip.textContent = (v && bien ? v[1].trim() : ok ? '✓ Terminó bien' : '✗ ' + (pruEstadoTxt(it.r) || 'Revisa esta prueba'));
    const ent = el('small'); ent.textContent = 'Entrada: ' + (it.entrada.trim() ? it.entrada.replace(/\n+$/, '').split('\n').join('  ') : '(ninguna)');
    it.dl = btnEl('Descargar', 'mini', () => { if (it.blob) download(it.blob, pcArchivo(it.nombre) + '.png'); }, 'Descargar la captura ' + (k + 1)); it.dl.disabled = true;
    der.appendChild(it.inp); der.appendChild(it.chip); der.appendChild(ent); der.appendChild(it.dl);
    li.appendChild(it.img); li.appendChild(der); $('pcList').appendChild(li);
  }
  async function pcAbrir() {
    pcLiberar(); const seq = pcSeq, res = pruRes; $('pcList').textContent = ''; $('pcZip').disabled = true; $('pcEstado').textContent = 'Armando las imágenes…';
    $('pcLay').value = !coarse && window.innerWidth >= 1000 ? 'lado' : 'abajo';
    const T = pruTests(), prog = (cur && cur.name) || 'Programa';
    pcItems = T.map((p, i) => ({ nombre: limpiaNombre(prog + ' - ' + (p.n && p.n.trim() ? p.n.trim() : 'Prueba ' + (i + 1))), r: res.items[i] || { estado: 'sin', out: '' }, entrada: p.i, ver: pruVerSegs(p, res.items[i] || { estado: 'sin' }) }));
    dPC.showModal();
    for (let k = 0; k < pcItems.length; k++) { if (seq !== pcSeq) return; pcFila(pcItems[k], k); await pcRender(pcItems[k]); await new Promise((r) => setTimeout(r, 0)); }
    if (seq !== pcSeq) return;
    const bien = pcItems.filter((it) => it.r.estado === 'ok' && it.r.code === 0).length;
    $('pcEstado').textContent = pcItems.length + (pcItems.length === 1 ? ' imagen lista' : ' imágenes listas') + (bien === pcItems.length ? '. Todas las pruebas terminaron bien.' : ': ' + bien + ' terminaron bien; revisa las marcadas con ✗.');
    $('pcZip').disabled = false;
  }
  $('pruCaps').addEventListener('click', async () => {
    const prog0 = cur;
    if (!(pruRes && pruRes.code === ta.value && pruRes.items.length === pruTests().length)) { if (!(await pruEjecutarTodas())) return; }
    if (cur !== prog0 || !(pruRes && pruRes.code === ta.value && pruRes.items.length === pruTests().length)) return;   // mientras corrían se cambió de programa o de pruebas
    dPru.close(); pcAbrir();
  });
  $('pcLay').addEventListener('change', async () => { $('pcZip').disabled = true; for (const it of pcItems) await pcRender(it); $('pcZip').disabled = false; });
  $('pcZip').addEventListener('click', async () => {
    const usados = new Set(), archivos = [];
    for (const it of pcItems) {
      if (!it.blob) continue;
      let base = pcArchivo(it.nombre), n = base, k = 2; while (usados.has(n.toLowerCase())) n = base + ' (' + k++ + ')';
      usados.add(n.toLowerCase()); archivos.push({ nombre: n + '.png', datos: new Uint8Array(await it.blob.arrayBuffer()) });
    }
    if (!archivos.length) return;
    const zn = pcArchivo(((cur && cur.name) || 'Programa') + ' - pruebas') + '.zip';
    download(armarZip(archivos), zn); toast('Descargado: ' + zn + ' (' + archivos.length + (archivos.length === 1 ? ' imagen)' : ' imágenes)'));
  });
  dPC.addEventListener('close', pcLiberar);

  function pruAbrir() { flushSave(); $('pruEstado').textContent = ''; pruRender(); dPru.showModal(); }
  /* ---------- ordenar código: solo la forma (sangría y espacios); se puede deshacer con Ctrl+Z ---------- */
  $('ordenar').addEventListener('click', () => {
    if (!window.Ordenar) { toast('Todavía se está cargando. Prueba de nuevo en un momento.'); return; }
    if (ta.readOnly) return;
    const antes = ta.value, despues = window.Ordenar.ordenar(antes, SP());
    $('more').open = matchMedia('(min-width: 1100px)').matches;
    if (despues === antes) { toast('El código ya estaba ordenado.'); return; }
    const linea = antes.slice(0, ta.selectionStart).split('\n').length - 1, col = ta.selectionStart - (antes.lastIndexOf('\n', ta.selectionStart - 1) + 1);
    ta.focus({ preventScroll: true }); ta.setSelectionRange(0, antes.length);
    guard = true; try { insert(despues); } finally { guard = false; }
    const ls = despues.split('\n'); let pos = 0; for (let i = 0; i < Math.min(linea, ls.length - 1); i++) pos += ls[i].length + 1;
    const l = ls[Math.min(linea, ls.length - 1)] || '', sang = l.length - l.replace(/^ +/, '').length;
    pos += Math.min(l.length, Math.max(sang, col)); ta.setSelectionRange(pos, pos);
    toast('Código ordenado. Si no te gusta, Ctrl+Z lo deshace.');
  });
  /* ---------- Paso a paso: graba la ejecución con la opción trace del compilador y la reproduce (línea, memoria y cuenta de cada paso) ---------- */
  (function () {
    const dlg = $('dPaso'), TOPE = 3000;
    let pasos = [], pos = 0, timer = null, lineas = [], fuente = '', pasan = new Set();   // pasan: líneas por las que pasó el programa
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const ficha = (t, c) => '<span class="paso-fi' + (c ? ' ' + c : '') + '">' + esc(t) + '</span>';
    const flecha = '<span class="paso-fl" aria-hidden="true">→</span>';
    // el valor como lo escribiría el alumno: un float con los decimales justos (0.1) y un char como letra ('a')
    function valorVisible(v, tipo) {
      if (typeof v !== 'number') return typeof v === 'bigint' ? String(v) : v;
      if (tipo === 'char' || tipo === 'uchar') return v >= 32 && v < 127 ? "'" + String.fromCharCode(v) + "'" : v === 10 ? "'\\n'" : v === 0 ? '0' : String(v);
      // un float o un double entero lleva «.0»: así se ve por qué 7.0 / 2 da 3.5 y 7 / 2 da 3
      if ((tipo === 'float' || tipo === 'double') && Number.isInteger(v) && Math.abs(v) < 1e15) return (Object.is(v, -0) ? '-0' : v) + '.0';
      if (tipo === 'float' && isFinite(v)) { for (let p = 1; p <= 9; p++) { const t = Number(v.toPrecision(p)); if (Math.fround(t) === v) return t; } }
      return v;
    }
    const clv = (x) => (x && x.filas ? x.t : x);
    const cambio = (p, k) => p.profAntes === p.prof && p.idA[k] === p.idD[k] && Object.prototype.hasOwnProperty.call(p.antes, k) && clv(p.antes[k]) !== clv(p.despues[k]);
    const parar = () => { if (timer) { clearInterval(timer); timer = null; $('pasoRep').textContent = 'Reproducir'; } };
    // la línea sin sus comentarios (lo que está entre comillas no se toca)
    const sinComentarios = (t) => t.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\/.*$|\/\*.*?(?:\*\/|$)/g, (m, c) => c || '').trim();
    // «for (…) resto», «while (…) resto», «else if (…) resto» → { que, dentro, resto }
    function cabecera(t) {
      const m = /^(?:\}\s*)?(?:else\s+)?(for|while|if)\s*\(/.exec(t); if (!m) return null;
      let n = 1, i = m[0].length;
      for (; i < t.length && n; i++) { if (t[i] === '"' || t[i] === "'") { const c = t[i]; for (i++; i < t.length && t[i] !== c; i++) if (t[i] === '\\') i++; } else if (t[i] === '(') n++; else if (t[i] === ')') n--; }
      return { que: m[1], dentro: t.slice(m[0].length, n ? t.length : i - 1).trim(), resto: n ? '' : t.slice(i).replace(/^\s*\{\s*/, '').trim() };
    }
    // el texto de lo que se está ejecutando: solo esa instrucción o esa condición, aunque en el renglón haya otras o siga abajo
    const tramo = (p) => { if (!p.r) return ''; const [x, y] = p.r.split(',').map(Number); return sinComentarios(fuente.slice(x, y).split('\n').map((l) => l.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\/.*$/g, (m, c) => c || '')).join(' ')).replace(/\s+/g, ' '); };
    const pie = (t) => '<p class="paso-pie">' + esc(t) + '</p>', fila = (...f) => '<div class="paso-fila">' + f.filter(Boolean).join(flecha) + '</div>';
    function cuenta(p) {
      const exacto = tramo(p), a = p.antes, d = p.despues; let txt = exacto ? exacto + ';' : sinComentarios(lineas[p.l - 1] || ''), m;
      const cab = exacto ? null : cabecera(txt), partes = cab ? (cab.que === 'for' ? cab.dentro.split(';').map((x) => x.trim()) : ['', cab.dentro, '']) : null;
      const tiene = (o, n) => Object.prototype.hasOwnProperty.call(o, n);
      // el lugar de un arreglo escrito como V[I], V[I + 1] o M[F][C], con los valores de o; '' si no se puede saber
      const lugar = (o, n, i1, i2) => {
        const x = tiene(o, n) ? o[n] : null; if (!x || !x.filas || !!i2 !== x.mat) return null;
        const num = (t) => { const m = /^\s*(\w+)\s*(?:([-+])\s*(\w+)\s*)?$/.exec(t); if (!m) return NaN; const val = (w) => (/^\d+$/.test(w) ? +w : tiene(o, w) && typeof o[w] === 'number' ? o[w] : NaN); return m[2] ? (m[2] === '+' ? val(m[1]) + val(m[3]) : val(m[1]) - val(m[3])) : val(m[1]); };
        const f = x.mat ? num(i1) : 0, c = num(x.mat ? i2 : i1), v = x.filas[f] && x.filas[f][c];
        return v === undefined ? null : { v, nombre: n + (x.mat ? '[' + f + ']' : '') + '[' + c + ']' };
      };
      // cada variable por su valor; un negativo después de un signo va entre paréntesis: 5 - (-3). En X++ vale lo de antes, y en ++X lo de después.
      const sust = (e) => e.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b([A-Za-z_]\w*)\s*\[([^\[\]]*)\](?:\s*\[([^\[\]]*)\])?|(\+\+|--)\s*([A-Za-z_]\w*)\b(?!\s*\[)|\b([A-Za-z_]\w*)\s*(?:\+\+|--)|\b[A-Za-z_]\w*\b/g, (n, ar, i1, i2, pre, xp, xq, i) => {
        const con = (v) => (v[0] === '-' && /[-+*\/%]\s*$/.test(e.slice(0, i)) ? '(' + v + ')' : v);
        if (ar) { const q = lugar(a, ar, i1, i2); return q ? con(String(q.v)) : n; }
        if (n[0] === "'" || n[0] === '"') return n;
        const x = xp || xq || n;
        if (!tiene(a, x) || (a[x] && a[x].filas) || ((xp || xq) && typeof a[x] !== 'number') || /^\s*\(/.test(e.slice(i + n.length))) return n;
        return con(String(xp ? a[x] + (pre === '++' ? 1 : -1) : a[x]));
      });
      const pregunta = (t) => (t.match(/\?/g) || []).length;
      const pieDe = (val, e) => (pregunta(val) > pregunta(e) ? pie('Hay una variable sin valor («?»): en C tendría basura, un número cualquiera.') : '');
      const cond = (cnd) => { const val = /&|(?:^|[^=!<>])=(?!=)/.test(cnd.replace(/&&/g, '').replace(/'(?:\\.|[^'\\])*'/g, '')) ? cnd : sust(cnd); return { val, fichas: [ficha('¿' + cnd + '?'), val !== cnd ? ficha(val, 'val') : ''], basura: pieDe(val, cnd) }; };
      const parametros = () => (p.par || []).filter((n) => tiene(d, n)).map((n) => (d[n] && d[n].filas ? n + ' (el arreglo)' : n + ' = ' + d[n])).join(', ');
      const entra = 'Entra a la función ' + p.fn + (parametros() ? ' con ' + parametros() : '') + '. La memoria que se ve es la de esa función.';

      if (p.k === 0 || p.k === 1 || p.k === 4 || p.k === 5) {
        const lazo = p.k < 2, si = p.k === 1 || p.k === 5, q = cond(exacto || (partes ? partes[1] : txt)), es = p.ex && p.ex[1];
        return fila(...q.fichas, ficha(si ? '✔ verdadera' : '✘ falsa', si ? 'res' : 'dest')) + pie(lazo ? (si ? (es ? 'Se cumple: vuelve a repetir el lazo.' : 'Se cumple: entra a repetir el lazo.') : 'No se cumple: el lazo termina y sigue lo de abajo.')
          : (si ? 'Se cumple: hace lo que está dentro del if.' : 'No se cumple: no entra al if. Si hay un else, sigue por ahí.')) + q.basura;
      }
      if (p.k === 12) return fila(ficha('do')) + pie('Empieza el lazo: la primera vuelta se hace sin preguntar nada. La condición está al final.');
      if (p.k === 7) { const q = cond(exacto || txt); return fila(...q.fichas) + pie('Busca el case que tiene ese valor y sigue desde ahí. Si no hay ninguno, va al default.') + q.basura; }
      if (p.k === 8) return fila(ficha('break')) + pie('Corta el lazo: no se hacen más vueltas y sigue lo de abajo.');
      if (p.k === 9) return fila(ficha('break')) + pie('Sale del switch: sigue lo que está después de su llave.');
      if (p.k === 10) return fila(ficha('continue')) + pie('Salta lo que falta de esta vuelta y pasa a la siguiente.');
      if (p.k === 6) {   // volvió de una función: cuánto devolvió y cómo sigue la instrucción que la había llamado
        const [nom, , val] = p.ex, vacia = p.ex[1] === 'void', cu = (exacto || txt.replace(/;.*$/, '')).trim();
        let h = vacia ? fila(ficha(nom + '(…)')) + pie('Terminó la función ' + nom + '. Sigue lo que está después de esa llamada.') : fila(ficha(nom + '(…)'), ficha(val, 'res'));
        if (!vacia) {
          const q = /^([A-Za-z_]\w*)\s*(?:[-+*\/%])?=(?!=)/.exec(cu);
          if (p.prof > p.profAntes) h += pie('La función ' + nom + ' devolvió ' + val + '.') + pie(entra);
          else if (p.prof < p.profAntes) h += pie('La función ' + nom + ' devolvió ' + val + '. Con eso, ' + p.fnAntes + ' devuelve ' + p.dev + ' y termina.');
          else h += pie('La función ' + nom + ' devolvió ' + val + ', y con ese valor sigue: ' + cu + (q && tiene(d, q[1]) && !(d[q[1]] && d[q[1]].filas) ? '. Queda ' + q[1] + ' = ' + d[q[1]] + '.' : ''));
        }
        return h;
      }
      if (p.prof > p.profAntes) return fila(ficha(p.k === 11 ? 'return ' + exacto : txt)) + pie(entra);
      if (p.k === 11) {
        const q = exacto ? cond(exacto) : null;
        const v = q && q.val !== exacto ? ficha(q.val, 'val') : '', r = exacto && p.dev !== undefined && String(p.dev) !== exacto && String(p.dev) !== q.val ? ficha(p.dev, 'res') : '';
        return fila(ficha(exacto ? 'return ' + exacto : 'return'), v, r) + pie('Termina la función ' + p.fnAntes + (exacto && p.dev !== undefined ? ', devuelve ' + p.dev : '') + (p.prof < p.profAntes ? ' y vuelve a ' + (p.fn === p.fnAntes ? 'la llamada anterior de ' + p.fn : p.fn) : '') + '.') + (q ? q.basura : '');
      }
      if (p.k === 3) { if (!exacto && !(partes && partes[0])) return fila(ficha('for')) + pie('Empieza el lazo.'); txt = (exacto || partes[0]).replace(/^(?:(?:unsigned|signed|long|short|int|float|double|char)\s+)+/, '') + ';'; }
      else if (p.k === 2) txt = (exacto || (partes ? partes[2] : '')) + ';';
      else if (cab && cab.resto) txt = cab.resto;   // lo que está en el mismo renglón que el for o el if
      const fin = p.k === 2 ? 'Termina la vuelta: se actualiza el contador y se vuelve a preguntar la condición.' : '';
      // X++ y X += 5 son cuentas: se muestran como X + 1 y X + 5
      let cu = txt;
      if ((m = /^(?:(\+\+|--)\s*)?([A-Za-z_]\w*(?:\s*\[[^\[\]]*\]){0,2})\s*(\+\+|--)?\s*;$/.exec(txt)) && !!m[1] !== !!m[3]) cu = m[2] + ' = ' + m[2] + ' ' + (m[1] || m[3])[0] + ' 1;';
      else if ((m = /^([A-Za-z_]\w*(?:\s*\[[^\[\]]*\]){0,2})\s*([-+*\/%])=\s*([^=;]+);$/.exec(txt))) cu = m[1] + ' = ' + m[1] + ' ' + m[2] + ' ' + (/[-+*\/%?]/.test(m[3].trim().slice(1)) ? '(' + m[3].trim() + ')' : m[3].trim()) + ';';
      let dst = null;   // la caja donde se guarda: { v: valor, nombre }
      if ((m = /^([A-Za-z_]\w*)\s*(?:\[([^\[\]]*)\]\s*(?:\[([^\[\]]*)\]\s*)?)?=\s*([^=;][^;]*);$/.exec(cu)) && (/^[\w\s+\-*\/%().\[\]]+$/.test(m[4]) || /^'(?:\\.|[^'\\])'$/.test(m[4].trim()))) dst = m[2] !== undefined ? lugar(d, m[1], m[2], m[3]) : tiene(d, m[1]) && !(d[m[1]] && d[m[1]].filas) ? { v: d[m[1]], nombre: m[1] } : null;
      if (dst) {
        const expr = m[4].trim(), sustx = sust(expr);
        if (/^(?:-?\d+(\.\d+)?|'.*')$/.test(expr)) return fila(ficha(expr, 'val'), String(dst.v) !== expr && Number(dst.v) !== Number(expr) ? ficha(dst.v, 'res') : '', ficha(dst.nombre, 'dest')) + pie(fin || 'Se guarda el valor en la caja.');
        return fila(ficha(cu === txt ? expr : txt.slice(0, -1)), cu === txt ? '' : ficha(expr), sustx !== expr ? ficha(sustx, 'val') : '', String(dst.v) !== sustx ? ficha(dst.v, 'res') : '', ficha(dst.nombre, 'dest')) + (pieDe(sustx, expr) || pie(fin || 'Primero se resuelve la cuenta con los valores de ahora y después se guarda.'));
      }
      if (fin) return fila(ficha(txt.slice(0, -1))) + pie(fin);
      if (/^scanf\s*\(/.test(txt)) {
        const vs = []; txt.slice(0, (txt + ';').indexOf(';')).replace(/"(?:\\.|[^"\\])*"/g, '').replace(/&\s*([A-Za-z_]\w*)(?:\s*\[([^\[\]]*)\](?:\s*\[([^\[\]]*)\])?)?/g, (x, n, i1, i2) => { const q = i1 !== undefined ? lugar(d, n, i1, i2) : tiene(d, n) && !(d[n] && d[n].filas) ? { v: d[n], nombre: n } : null; if (q) vs.push(q); return x; });
        if (vs.length) return vs.map((q, i) => fila(ficha(i ? 'y después' : 'teclado'), ficha(q.v, 'val'), ficha(q.nombre, 'dest'))).join('') + pie(vs.length > 1 ? 'El programa espera los datos y los guarda, uno en cada variable.' : 'El programa espera un dato y lo guarda.');
      }
      if (/^(?:printf|puts|putchar)\s*\(/.test(txt)) { const nuevo = p.salidaDespues.slice(p.salidaAntes.length); return fila(ficha(nuevo.replace(/\n/g, '↵') || '(nada)', 'val'), ficha('pantalla')) + pie('Se escribe en la pantalla.'); }
      const cam = Object.keys(d).filter((k) => cambio(p, k));
      return fila(ficha(txt)) + pie(cam.length ? 'Cambió: ' + cam.join(', ') + '.' : 'No cambió ninguna variable.');
    }
    // Solo el ejemplo original. Las entradas se pueden cambiar para ensayar otros casos.
    const guia = $('guiaSuma');
    function pintarGuia() {
      if (guia.hidden || !guia.open) return;
      const filas = $('guiaFilas');
      filas.textContent = '';
      const acciones = (p) => {
        const linea = lineas[p.l - 1].trim();
        if (linea.startsWith('scanf')) return ['leer V', '¿Se cumple V != 0? Decide si toca sumar o salir del lazo.'];
        if (linea.startsWith('while')) return p.k === 1
          ? ['V != 0 → V', 'La condición es verdadera. ¿Cuánto dará SUMA + V?']
          : ['V != 0 → F', 'El 0 marca el final. ¿Qué valor queda para mostrar?'];
        if (linea.startsWith('SUMA = 0')) return ['SUMA = 0', '¿Por qué conviene empezar en cero? ¿Qué pasaría si empezaras en 1?'];
        if (linea.startsWith('SUMA = SUMA')) return ['SUMA = SUMA + V', 'Compara el total con tu tabla. ¿Qué dato se debe leer ahora?'];
        if (linea.includes('Suma total')) return ['mostrar SUMA', 'Comprueba el total en Pantalla. Prueba otra vez con un único 0 en Entrada. ¿Cuántas vueltas habrá?'];
        return ['mostrar mensaje', 'El mensaje pide un número. V cambia cuando se ejecuta scanf.'];
      };
      $('guiaPregunta').textContent = acciones(pasos[pos])[1];
      // Mantener visibles los pasos recientes sin adelantar los resultados.
      for (let i = Math.max(0, pos - 4); i <= pos; i++) {
        const p = pasos[i], fila = filas.insertRow();
        for (const valor of [i + 1, acciones(p)[0], p.despues.V, p.despues.SUMA])
          fila.insertCell().textContent = valor == null ? '?' : valor;
      }
    }
    guia.addEventListener('toggle', pintarGuia);
    let reto = null, aciertos = 0, intentos = 0;
    function cancelarReto() {
      reto = null;
      $('retoForm').hidden = true;
      $('retoEstado').textContent = '';
    }
    $('retoBtn').onclick = () => {
      parar();
      if (reto) { $('prediccion').focus(); return; }
      for (let i = pos + 1; i < pasos.length; i++) {
        const p = pasos[i];
        if (/\b(scanf|getchar|fgets)\s*\(/.test(lineas[p.l - 1])) continue;
        const nombre = Object.keys(p.despues).find(k => cambio(p, k) && /^-?\d+(\.\d+)?$/.test(String(p.despues[k])));
        if (!nombre) continue;
        pos = i - 1; pinta();
        reto = { nombre, valor: String(p.despues[nombre]) };
        $('retoTexto').textContent = 'Línea ' + p.l + ' · ' + lineas[p.l - 1].trim() + '  →  ¿Qué valor tendrá ' + nombre + '?';
        $('retoForm').hidden = false;
        $('prediccion').value = '';
        $('prediccion').focus();
        return;
      }
      $('retoEstado').textContent = 'No quedan cambios numéricos para anticipar. Reinicia o prueba otro programa con asignaciones.';
    };
    $('retoForm').onsubmit = e => {
      e.preventDefault();
      if (!reto) return;
      const dato = $('prediccion').value.trim().replace(',', '.');
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(dato)) {
        $('retoEstado').textContent = 'Escribe un número.'; return;
      }
      const normal = s => s.replace(/^\+/, '').replace(/^(-?)\./, '$10.').replace(/^(-?)0+(?=\d)/, '$1').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace(/^-0$/, '0');
      const bien = normal(dato) === normal(reto.valor);
      const {nombre, valor} = reto;
      intentos++; if (bien) aciertos++;
      pos++; pinta();
      $('retoEstado').textContent = (bien ? '¡Correcto! ' : 'Predijiste ' + dato + '. ') + nombre + ' vale ' + valor + '. Aciertos: ' + aciertos + ' de ' + intentos + '.';
      $('retoBtn').focus();
    };
    function pinta() {
      cancelarReto();
      pintarGuia();
      const p = pasos[pos]; if (!p) return;
      let h = '';
      const foco = document.activeElement && document.activeElement.classList.contains('paso-ln') ? document.activeElement.dataset.l : '';   // al volver a dibujar se perdería
      lineas.forEach((l, i) => { h += '<div class="paso-ln' + (i + 1 === p.l ? ' on' : '') + (pasan.has(i + 1) ? ' ir" role="button" tabindex="0" title="Saltar a la próxima vez que pasa por aquí' : '') + '" data-l="' + (i + 1) + '"><i>' + (i + 1) + '</i><span>' + esc(l) + '</span></div>'; });
      $('pasoCod').innerHTML = h;
      if (foco) { const f = $('pasoCod').querySelector('[data-l="' + foco + '"]'); if (f) f.focus({ preventScroll: true }); }
      const on = $('pasoCod').querySelector('.paso-ln.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      $('pasoNum').textContent = 'paso ' + (pos + 1) + ' de ' + pasos.length;
      let m = '';
      Object.keys(p.despues).forEach((k) => {
        const cam = cambio(p, k), x = p.despues[k];
        if (x && x.filas) {
          const an = p.antes[k], nueva = (f, c, v) => cam && an && an.filas && an.filas[f] && an.filas[f][c] !== v;
          m += '<div class="paso-arr"><b>' + esc(k) + '</b>' + x.filas.map((fila, f) => '<div class="paso-celdas">' + (x.mat ? '<i>[' + f + ']</i>' : '') + fila.map((v, c) => '<span class="' + (nueva(f, c, v) ? 'cambio' : v === '?' ? 'nada' : '') + '"><small>' + c + '</small>' + esc(v) + '</span>').join('') + '</div>').join('') + (x.mas ? '<small>… (se muestra el comienzo)</small>' : '') + '</div>';
          return;
        }
        m += '<div class="paso-caja' + (cam ? ' cambio' : '') + '"><b>' + esc(k) + '</b><span>' + esc(p.despues[k]) + '</span><small>' + (cam ? 'antes: ' + esc(p.antes[k]) : '') + '</small></div>';
      });
      const mem = $('pasoMem'), nv = Object.keys(p.despues).length;
      mem.innerHTML = m;
      mem.classList.toggle('muchas', nv > 8);
      $('pasoMemN').textContent = (p.fn && p.fn !== 'main' ? 'función ' + p.fn : '') + (nv > 8 ? (p.fn && p.fn !== 'main' ? ' · ' : '') + nv + ' variables' : '');
      // si la caja que cambió quedó fuera de la vista del panel, se lo desplaza (solo el panel, no la ventana)
      const cajaCam = mem.querySelector('.paso-caja.cambio, .paso-celdas .cambio');
      if (cajaCam) { const arr = cajaCam.offsetTop - mem.offsetTop, ab = arr + cajaCam.offsetHeight; if (arr < mem.scrollTop) mem.scrollTop = arr - 8; else if (ab > mem.scrollTop + mem.clientHeight) mem.scrollTop = ab - mem.clientHeight + 8; }
      $('pasoCuenta').innerHTML = cuenta(p);
      // al entrar a un lazo se cuentan sus vueltas; en las demás instrucciones, cuántas veces se hicieron
      const enLazo = p.k === 0 || p.k === 1, igual = enLazo ? (q) => q.k === 1 && q.lazo === p.lazo : (q) => q.l === p.l && q.r === p.r && (q.k === 5 ? 4 : q.k) === (p.k === 5 ? 4 : p.k);
      const veces = pasos.filter(igual).length, vez = pasos.slice(0, pos + 1).filter(igual).length;
      $('pasoVuelta').textContent = !enLazo ? (veces > 1 ? 'vez ' + vez + ' de ' + veces : '') : p.k === 0 ? '↻ hizo ' + (veces + p.ex[1] === 1 ? '1 vuelta' : veces + p.ex[1] + ' vueltas') : p.ex[1] ? '↻ terminó la vuelta ' + vez : '↻ vuelta ' + vez + ' de ' + veces;
      $('pasoPant').textContent = p.salidaDespues || '(todavía no se mostró nada)';
      const conFoco = document.activeElement;
      $('pasoAtr').disabled = pos === 0; $('pasoSig').disabled = $('pasoFin').disabled = pos === pasos.length - 1;
      if (conFoco && conFoco.disabled && dlg.contains(conFoco)) enfocar(pos ? $('pasoAtr') : $('pasoSig'));   // un botón apagado no recibe teclas: en el último paso las flechas dejaban de andar
    }
    function iniciar() {
      parar();
      const src = ta.value; lineas = src.split('\n'); fuente = src;
      let res; try { res = CCompiler.compile(src, { trace: true, yieldLoops: true }); } catch (e) { res = null; }
      if (!res || res.errors.length || !res.js || typeof CRT === 'undefined') { toast('El programa tiene errores: ejecútalo y corrígelos primero.'); return; }
      const q = inTxt.value.replace(/\r\n?/g, '\n'), ent = q.trim() ? q.replace(/\n$/, '').split('\n') : [];
      const recs = [], sinValor = new Map();   // sinValor: «cuántas funciones hay abiertas:variable» → true, o un Set con los lugares del arreglo que ya se cargaron
      const foto = (v, tipo, clave) => {
        const sin = sinValor.get(clave);
        if (!Array.isArray(v)) return sin ? '?' : valorVisible(v, tipo);
        // arreglo: hasta 100 lugares (o 10 x 10); los que todavía no se cargaron van con «?»
        const cel = (x, i) => (sin && !sin.has(i) ? '?' : String(valorVisible(x, tipo)));
        const filas = Array.isArray(v[0]) ? v.slice(0, 10).map((f, i) => (Array.isArray(f) ? f.slice(0, 10).map((x, j) => cel(x, i + ',' + j)) : [])) : [v.slice(0, 100).map((x, i) => cel(x, String(i)))];
        return { filas, mat: Array.isArray(v[0]), mas: Array.isArray(v[0]) ? v.length > 10 || v[0].length > 10 : v.length > 100, t: JSON.stringify(filas) };
      };
      let out = '', cancelado = false, falto = false, tope = false, prof = 0, nlazo = 0;   // prof: cuántas funciones hay abiertas
      const pars = [], lazos = new Map(), previa = [];
      const io = {
        cancelled: () => cancelado,
        write(s) { out += s; if (out.length > 20000) cancelado = true; },
        readLine() { if (ent.length) return Promise.resolve(ent.shift()); falto = true; return Promise.resolve(null); },
        trace(l, v, k, fn, tipos, r, ex, val) {
          if (l === -3) { prof++; pars[prof] = v[1]; for (const c of [...sinValor.keys()]) if (c.startsWith(prof + ':')) sinValor.delete(c); return; }
          if (l === -5) { lazos.set(prof + ':' + v, ++nlazo); return; }
          if (l < 0) {
            v.forEach((x) => {
              const c = prof + ':' + x[0] + '#' + (x[2] || '');
              if (l === -2) sinValor.set(c, new Set()); else if (!x[1]) sinValor.delete(c); else if (sinValor.has(c)) sinValor.get(c).add(x[1].join(','));
            });
            return;
          }
          if (k === 6) prof--;
          if (recs.length >= TOPE) { tope = true; cancelado = true; return; }
          const w = {}, ids = {}; Object.keys(v).forEach((n) => { ids[n] = (tipos && tipos[n + '#']) || ''; w[n] = foto(v[n], tipos && tipos[n], prof + ':' + n.replace(' (de afuera)', '') + '#' + ids[n]); });
          if (k === 13) previa[prof] = { r, w };
          const pv = previa[prof], antes = (k === 0 || k === 1 || k === 4 || k === 5) && pv && pv.r === r ? pv.w : null; if (antes) previa[prof] = null;
          recs.push({ l: l, k: k, ids, v: w, antes, out: out, fn: fn || '', prof, r: r || '', par: pars[prof], ex: k === 6 ? [ex[0], ex[1], valorVisible(val, ex[1])] : ex, lazo: k === 0 || k === 1 ? lazos.get(prof + ':' + ex[0]) : 0 });
        }
      };
      let tardo = false;
      const reloj = setTimeout(() => { tardo = true; cancelado = true; }, 6000);   // un lazo sin fin que no pasa por ninguna instrucción (for (;;) {}) no se cortaba nunca
      CRT.runProgram(res.js, io).then((r) => {
        clearTimeout(reloj);
        pasos = [];
        for (let i = 0; i + 1 < recs.length; i++) if (recs[i].l) pasos.push({ l: recs[i].l, k: recs[i].k, antes: recs[i].antes || recs[i].v, despues: recs[i + 1].v, idA: recs[i].ids, idD: recs[i + 1].ids, fnAntes: recs[i].fn, fn: recs[i + 1].fn, salidaAntes: recs[i].out, salidaDespues: recs[i + 1].out,
          r: recs[i].r, ex: recs[i].ex, lazo: recs[i].lazo, profAntes: recs[i].prof, prof: recs[i + 1].prof, par: recs[i + 1].par, dev: recs[i + 1].k === 6 && recs[i + 1].prof < recs[i].prof ? recs[i + 1].ex[2] : undefined });
        if (!pasos.length && tardo) { toast('El programa no termina: revisa si algún lazo se repite para siempre.'); return; }
        if (!pasos.length) { toast('No hay pasos que mostrar en este programa.'); return; }
        const av = [];
        if (falto) av.push('El programa pidió más datos de los que hay en «Entrada».');
        if (tardo && !tope) av.push('El programa no terminaba y se detuvo: revisa si algún lazo se repite para siempre.');
        if (tope) av.push('Se muestran solo los primeros ' + TOPE + ' pasos.');
        if (r && r.error) av.push('El programa terminó con un error en la línea ' + (r.line || '?') + '.');
        $('pasoAviso').textContent = av.length ? av.join(' ') : 'Los datos se toman de «Entrada». Usa Siguiente o Reproducir, o toca una línea para saltar hasta ahí.';
        aciertos = intentos = 0;
        guia.hidden = typeof EXAMPLES === 'undefined' || !EXAMPLES.some(e => e.t === 'Sumar hasta el cero' && e.c.trim() === src.trim()) || !!av.length;
        guia.open = !guia.hidden;
        pasan = new Set(pasos.map((p) => p.l)); pos = 0; dlg.showModal(); pinta();
      });
    }
    $('pasoBtn').addEventListener('click', () => { $('more').open = matchMedia('(min-width: 1100px)').matches; iniciar(); });
    $('pasoRei').addEventListener('click', () => { parar(); pos = 0; pinta(); });
    $('pasoAtr').addEventListener('click', () => { parar(); if (pos > 0) { pos--; pinta(); } });
    $('pasoSig').addEventListener('click', () => { parar(); if (pos < pasos.length - 1) { pos++; pinta(); } });
    $('pasoRep').addEventListener('click', () => {
      if (timer) { parar(); return; }
      if (pos >= pasos.length - 1) pos = 0;
      $('pasoRep').textContent = 'Pausa';
      timer = setInterval(() => { if (pos < pasos.length - 1) { pos++; pinta(); } else parar(); }, 900);
      pinta();
    });
    $('pasoFin').addEventListener('click', () => { parar(); pos = pasos.length - 1; pinta(); });
    // saltar: la próxima vez que el programa pasa por esa línea; si no vuelve a pasar, la primera
    function saltar(l) {
      if (!pasan.has(l)) return;
      parar(); let n = pasos.findIndex((p, i) => i > pos && p.l === l);
      if (n < 0) n = pasos.findIndex((p) => p.l === l);
      pos = n; pinta();
    }
    $('pasoCod').addEventListener('click', (e) => { const f = e.target.closest('.paso-ln.ir'); if (f) saltar(+f.dataset.l); });
    dlg.addEventListener('keydown', (e) => {
      if (e.target === $('prediccion') || e.ctrlKey || e.metaKey || e.altKey) return;
      const f = e.target.closest && e.target.closest('.paso-ln.ir');
      if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); saltar(+f.dataset.l); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); $('pasoSig').click(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); $('pasoAtr').click(); }
    });
    dlg.addEventListener('close', parar);
  })();

  $('pruebas').addEventListener('click', () => { $('more').open = matchMedia('(min-width: 1100px)').matches; pruAbrir(); });
  $('pruAdd').addEventListener('click', () => {
    const T = pruTests(); if (!cur) return;
    if (T.length >= MAX_PRUEBAS) { toast('Hay un máximo de ' + MAX_PRUEBAS + ' pruebas por programa.'); return; }
    T.push({ n: 'Prueba ' + (T.length + 1), i: inTxt.value.replace(/\n+$/, '') }); pruInvalidar(); persist(); pruRender();
    $('pruList').lastElementChild.querySelector('input').focus({ preventScroll: false });
  });
  $('pruRun').addEventListener('click', pruEjecutarTodas);
  $('pruShot').addEventListener('click', async () => {
    if (!(pruRes && pruRes.code === ta.value && pruRes.items.length === pruTests().length)) { if (!(await pruEjecutarTodas())) return; }
    dPru.close(); abrirShot(true);
  });

  $('shotIn').addEventListener('change', shotRender);
  $('shotLay').addEventListener('change', shotRender);
  { let tN = 0; $('shotName').addEventListener('input', () => { clearTimeout(tN); tN = setTimeout(shotRender, 250); }); }
  dShot.addEventListener('close', () => { shotPru = false; shotSeq++; shotBlob = null; if (shotUrl) { URL.revokeObjectURL(shotUrl); shotUrl = ''; } $('shotImg').removeAttribute('src'); });
  $('shotDl').addEventListener('click', () => {
    if (!shotBlob) { toast('La imagen todavía se está preparando.'); return; }
    const name = archivoCaptura() + '.png'; download(shotBlob, name); toast('Imagen descargada: ' + name); dShot.close();
  });
  $('shotShare').addEventListener('click', () => {
    if (!shotBlob) return;
    const name = archivoCaptura() + '.png', file = new File([shotBlob], name, { type: 'image/png' });
    navigator.share({ files: [file], title: name }).then(() => dShot.close(), (err) => { if (err && err.name !== 'AbortError') { download(shotBlob, name); toast('Imagen descargada.'); dShot.close(); } });
  });

  /* ---------- ejemplos ---------- */
  const dEj = $('dEj');
  let exTema = 'Todos';
  function pintarEjemplos() {
    const temas = []; EXAMPLES.forEach((e) => { if (temas.indexOf(e.g) < 0) temas.push(e.g); });
    const ORDEN = ['Básico', 'Medio', 'Completo', 'Práctica · errores']; // orden fijo: de lo más simple a lo más largo, y la práctica al final
    temas.sort((x, y) => { const i = ORDEN.indexOf(x), j = ORDEN.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    const chips = $('exChips'); chips.textContent = '';
    ['Todos'].concat(temas).forEach((t) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chipbtn'; b.textContent = t; b.setAttribute('aria-pressed', t === exTema ? 'true' : 'false');
      b.addEventListener('click', () => { exTema = t; pintarEjemplos(); enfocar(chips.querySelector('[aria-pressed="true"]')); });
      chips.appendChild(b);
    });
    const lista = $('exList'); lista.textContent = '';
    temas.forEach((t) => {
      if (exTema !== 'Todos' && exTema !== t) return;
      const h = document.createElement('h3'); h.textContent = t; lista.appendChild(h);
      EXAMPLES.forEach((e, i) => {
        if (e.g !== t) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'exrow';
        const a = document.createElement('b'); a.textContent = e.t; const s = document.createElement('span'); s.textContent = e.d || '';
        b.appendChild(a); b.appendChild(s); b.addEventListener('click', () => abrirEjemplo(i)); lista.appendChild(b);
      });
    });
  }
  function abrirEjemplo(i) {
    const ex = EXAMPLES[i]; if (!ex) return;
    if (isPristine(ta.value)) { cur.name = nextName(ex.t); cur.code = ex.c; cur.input = ex.e || ''; cur.tests = []; cur.t = Date.now(); pruRes = null; showProgram(cur, 'c'); }
    else { newProgram(ex.t, ex.c, ex.e || ''); toast('Ejemplo abierto como programa nuevo; el anterior sigue en «Mis programas» (toca el nombre del programa).'); }
    dEj.close();
  }
  $('exBtn').addEventListener('click', () => { $('more').open = matchMedia('(min-width: 1100px)').matches; pintarEjemplos(); dEj.showModal(); });

  /* ---------- ejercicios del libro: enunciado en un comentario y sus pruebas cargadas (src/ejercicios.js) ---------- */
  const dEjer = $('dEjer');
  let ejTema = 'Todos';
  // ejercicios que alguna vez pasaron todas sus pruebas: { 'Problema 1': 1 }
  function ejResueltos() { const g = store.json('ejok', {}), h = {}; if (g && typeof g === 'object' && !Array.isArray(g)) EJERCICIOS.forEach((e) => { if (Object.prototype.hasOwnProperty.call(g, e.t) && g[e.t]) h[e.t] = 1; }); return h; }
  // a qué ejercicio pertenece un programa: el que tiene más pruebas en común (el nombre lo puede cambiar el alumno)
  function ejDe(p) {
    const T = ((p && p.tests) || []).filter((t) => t.ej); let mejor = null, max = 0;
    if (T.length) EJERCICIOS.forEach((e) => { const n = T.filter((t) => e.p.some((q) => q.i === t.i && q.e === t.e)).length + (p.name === e.t ? 0.5 : 0); if (n >= 1 && n > max) { max = n; mejor = e; } });
    return mejor;
  }
  // si las pruebas de un ejercicio cambiaron desde que se abrió, se ponen las de ahora; las que agregó el alumno quedan
  function pruAlDia(p) {
    const e = ejDe(p); if (!e) return;
    const van = pruLimpiar(e.p), sinNombre = (l) => JSON.stringify(l.map((t) => Object.assign({}, t, { n: '' })));
    if (sinNombre(p.tests.filter((t) => t.ej)) === sinNombre(van)) return;
    const propias = p.tests.filter((t) => !t.ej);
    // Si la nueva edición agrega casos, nunca se borra una prueba del alumno para hacerles lugar.
    if (van.length + propias.length > MAX_PRUEBAS) {
      toast('Se conservaron tus pruebas. Para actualizar las del ejercicio, deja espacio y vuelve a abrir el programa.');
      return;
    }
    p.tests = van.concat(propias);
  }
  // parte un renglón largo en varios, sin cortar palabras
  function enRenglones(t, ancho) {
    return String(t).split('\n').map((l) => {
      const s = []; let r = '';
      l.split(' ').forEach((w) => { if (r && (r + ' ' + w).length > ancho) { s.push(r); r = w; } else r = r ? r + ' ' + w : w; });
      s.push(r); return s.join('\n');
    }).join('\n');
  }
  // Simulacro independiente de los ejercicios del libro y del programa abierto.
  const consignas = [
    ['Secuencia', 'Un taller compra R rollos de 25 metros y utiliza M metros. Lee R y M, enteros no negativos, con M hasta 25 veces R. Muestra los metros restantes.', [['2 7',43],['1 25',0],['0 0',0],['8 0',200]]],
    ['Decisión', 'Lee el peso de un envío en gramos, entero positivo. Hasta 500 g se pagan 80 pesos. Por encima de 500 g se suman 2 pesos por cada gramo adicional. Muestra el precio total.', [['1',80],['500',80],['501',82],['620',320]]],
    ['Lazo repetitivo', 'Lee seis temperaturas enteras. Cuenta cuántas están fuera del intervalo de 2 a 8 grados, incluidos ambos límites. Muestra la cantidad.', [['2 3 4 5 6 8',0],['1 2 9 8 0 5',3],['-1 -2 10 20 9 0',6],['8 8 8 8 8 9',1]]],
    ['Lazo condicional', 'Lee cantidades enteras positivas de botellas hasta recibir 0. Suma las cantidades y muestra cuántas cajas completas de 6 botellas se llenan en total. El primer dato puede ser 0.', [['0',0],['5 1 0',1],['12 7 0',3],['1 1 1 0',0]]]
  ];
  const sim = $('dSim'), codigoSim = $('simCodigo');
  let actual = 0, serieSim = 0;
  const claves = consignas.map((_, i) => 'sim1-' + i);
  function mostrarSim(i) {
    actual = i;
    $('simPregunta').textContent = consignas[i][1];
    codigoSim.value = store.get(claves[i], '#include <stdio.h>\n\nint main() {\n    \n}\n');
    $('simInforme').textContent = '';
  }
  consignas.forEach(([tema], i) => $('simNivel').add(new Option((i+1) + ' · ' + tema, i)));
  $('simNivel').onchange = () => mostrarSim(+$('simNivel').value);
  codigoSim.oninput = () => {
    store.set(claves[actual], codigoSim.value);
    $('simInforme').textContent = '';
  };
  $('simAbrir').onclick = () => {
    dEjer.close(); mostrarSim(actual); sim.showModal();
  };
  function bloquearSim(b) {
    codigoSim.readOnly = b;
    $('simNivel').disabled = $('simCorregir').disabled = b;
  }
  sim.addEventListener('close', () => { serieSim++; bloquearSim(false); });
  $('simCorregir').onclick = async () => {
    const turno = ++serieSim, informe = $('simInforme');
    const fuentes = claves.map((key,i) => i === actual ? codigoSim.value : store.get(key, ''));
    bloquearSim(true);
    let total = 0;
    const resumen = [];
    try {
      for (const [i,[tema,,casos]] of consignas.entries()) {
        let puntos = 0, detalle = '';
        if (!fuentes[i].trim()) detalle = 'Sin entregar';
        else for (const [entrada, esperado] of casos) {
          informe.textContent = 'Evaluando ' + tema.toLowerCase() + '…';
          const r = await correrCaso(fuentes[i], entrada.split(' ').join('\n'));
          if (turno !== serieSim) return;
          if (r.estado !== 'ok') { detalle = pruEstadoTxt(r); break; }
          const s = r.sal.trim();
          if (!r.fin && !r.quedan && !r.code && /^[+-]?\d+$/.test(s) && Number(s) === esperado) puntos++;
          else if (!detalle) detalle = r.fin ? 'Pidió datos de más.' : r.quedan ? 'Quedaron datos sin leer.' :
            'Entrada ' + entrada + ' → se esperaba ' + esperado + '. Salida: ' + (s.slice(0,60) || 'vacía') + (r.code ? ' (código de salida ' + r.code + ')' : '');
        }
        total += puntos;
        resumen.push(tema + ' · ' + puntos + '/' + casos.length + '  ' + detalle);
      }
      informe.textContent = 'Resultado de ejecución · ' + total + '/16\n' + resumen.join('\n');
    } finally { if (turno === serieSim) bloquearSim(false); }
  };

  function pintarEjercicios() {
    const temas = []; EJERCICIOS.forEach((e) => { if (temas.indexOf(e.g) < 0) temas.push(e.g); });
    const chips = $('ejChips'); chips.textContent = '';
    ['Todos'].concat(temas).forEach((t) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chipbtn'; b.textContent = t; b.setAttribute('aria-pressed', t === ejTema ? 'true' : 'false');
      b.addEventListener('click', () => { ejTema = t; pintarEjercicios(); enfocar(chips.querySelector('[aria-pressed="true"]')); });
      chips.appendChild(b);
    });
    const lista = $('ejList'); lista.textContent = ''; lista.scrollTop = 0;
    let sub = '';
    const hechos = ejResueltos(), empezados = new Set(progs.filter((p) => !/\{\s*\}\s*$/.test(p === cur ? ta.value : p.code)).map(ejDe).filter(Boolean)), n = Object.keys(hechos).length;
    $('ejAvance').textContent = n ? 'Resueltos: ' + n + ' de ' + EJERCICIOS.length + '.' : ''; $('ejAvance').hidden = !n;
    EJERCICIOS.forEach((e, i) => {
      if (ejTema !== 'Todos' && ejTema !== e.g) return;
      if (e.s !== sub) { sub = e.s; const h = document.createElement('h3'); h.textContent = sub; lista.appendChild(h); }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'exrow';
      const a = document.createElement('b'); a.textContent = e.t + ' · ' + e.d; b.dataset.ej = e.t;
      const est = hechos[e.t] ? (e.t.startsWith('Práctica') ? '✓ Resuelta' : '✓ Resuelto') : empezados.has(e) ? 'Empezado' : '';
      if (est) { const c = document.createElement('i'); c.className = 'ejst' + (hechos[e.t] ? ' ok' : ''); c.textContent = est; a.appendChild(document.createTextNode(' ')); a.appendChild(c); }
      const s = document.createElement('span'); s.textContent = e.q.replace(/\s+/g, ' ');
      b.appendChild(a); b.appendChild(s); b.addEventListener('click', () => abrirEjercicio(i)); lista.appendChild(b);
    });
  }
  function abrirEjercicio(i) {
    const ej = EJERCICIOS[i]; if (!ej) return;
    flushSave(); pruRes = null; dEjer.close();
    // si ya lo había empezado, se abre ese programa con lo que escribió (aunque le haya cambiado el nombre)
    const ya = ejDe(cur) === ej ? cur : progs.filter((p) => ejDe(p) === ej).sort((a, b) => b.t - a.t)[0];
    if (ya) { if (ya !== cur) showProgram(ya, 'c'); toast('Ya lo habías empezado: se abrió tu programa.'); return; }
    const code = headerText() + '\n\n/* ' + ej.t + ': ' + ej.d + '\n\n' + enRenglones(ej.q, 72) + '\n*/\n\n#include <stdio.h>\n\nint main() {\n    \n}\n';
    const tests = pruLimpiar(ej.p.map((p) => Object.assign({}, p)));
    if (isPristine(ta.value)) { cur.name = nextName(ej.t); cur.code = code; cur.input = ''; cur.tests = tests; cur.auto = false; cur.t = Date.now(); showProgram(cur, 'c'); }
    else { const p = newProgram(ej.t, code, ''); p.tests = tests; persist(); }
    toast('Cuando el programa esté listo: «Pruebas» → «Ejecutar todas».');
  }
  $('ejBtn').addEventListener('click', () => { $('more').open = matchMedia('(min-width: 1100px)').matches; pintarEjercicios(); dEjer.showModal();
    // la lista se abre en el ejercicio en el que se está trabajando, no siempre desde el primero
    const e = ejDe(cur), f = e && [...$('ejList').querySelectorAll('.exrow')].find((x) => x.dataset.ej === e.t);
    if (f) { f.setAttribute('aria-current', 'true'); $('ejList').scrollTop = Math.max(0, f.offsetTop - $('ejList').offsetTop - 60); }
  });

  /* ---------- lista de programas ---------- */
  const dProgs = $('dProgs');
  function ago(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'hace un momento'; if (m < 60) return 'hace ' + m + ' min';
    const h = Math.round(m / 60); if (h < 24) return 'hace ' + h + ' h';
    const d = Math.round(h / 24); return d === 1 ? 'ayer' : 'hace ' + d + ' días';
  }
  function renderProgs() {
    const ul2 = $('plist'); ul2.innerHTML = '';
    progs.slice().sort((a, b) => b.t - a.t).forEach((p) => {
      const li = document.createElement('li'); if (p === cur) li.className = 'cur';
      const ob = document.createElement('button'); ob.type = 'button'; ob.className = 'open';
      const nm = document.createElement('b'); nm.textContent = p.name;
      const sm = document.createElement('small'); sm.textContent = p.code.split('\n').length + ' líneas · ' + ago(p.t) + (p === cur ? ' · abierto' : '');
      ob.appendChild(nm); ob.appendChild(sm);
      ob.addEventListener('click', () => { if (p !== cur) { flushSave(); showProgram(p); } dProgs.close(); });
      const rn = document.createElement('button'); rn.type = 'button'; rn.className = 'btn mini ico'; rn.appendChild(ico('editar')); rn.title = 'Cambiar nombre'; rn.setAttribute('aria-label', 'Cambiar nombre de ' + p.name);
      rn.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.value = p.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Nombre del programa');
        li.replaceChild(inp, ob); rn.hidden = true; inp.focus(); inp.select();
        let done = false;
        const commit = (ok) => {
          if (done) return; done = true;
          const v = inp.value.trim();
          const teclado = document.activeElement === inp;
          if (ok && v && v !== p.name) { p.name = v; p.auto = false; if (p === cur) { $('pnameTxt').textContent = v; $('pname').setAttribute('aria-label', 'Programa actual: ' + v + '. Abrir lista de programas'); } persist(); }
          // se cambia solo esta fila: al rearmar la lista entera se perdía el clic que la persona estaba haciendo en otro botón
          nm.textContent = p.name; rn.setAttribute('aria-label', 'Cambiar nombre de ' + p.name); del.setAttribute('aria-label', 'Borrar ' + p.name);
          rn.hidden = false; if (inp.parentNode) inp.parentNode.replaceChild(ob, inp); if (teclado) enfocar(rn);
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); commit(false); } });
        inp.addEventListener('blur', () => commit(true));
      });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'btn mini ico'; del.appendChild(ico('borrar')); del.title = 'Borrar'; del.setAttribute('aria-label', 'Borrar ' + p.name);
      del.addEventListener('click', () => {
        const idx = progs.indexOf(p); if (p === cur) flushSave();
        progs.splice(idx, 1); anotarBorrado(p.id, Math.max(Date.now(), p.t));
        if (p === cur) { if (progs.length) showProgram(progs.slice().sort((a, b) => b.t - a.t)[0]); else newProgram(); }
        const fila = [...ul2.children].indexOf(li);
        persist(); renderProgs(); enfocar((ul2.children[Math.min(fila, ul2.children.length - 1)] || ul2).querySelector('button:last-child'));
        toast('Programa borrado.', 'Deshacer', () => { anotarBorrado(p.id, 0); p.t = Date.now(); progs.splice(Math.min(idx, progs.length), 0, p); persist(); if (dProgs.open) { renderProgs(); enfocar(ul2.querySelector('.open')); } });
      });
      li.appendChild(ob); li.appendChild(rn); li.appendChild(del); ul2.appendChild(li);
    });
  }
  function openProgs() { flushSave(); renderProgs(); dProgs.showModal(); }
  $('pname').addEventListener('click', openProgs);
  $('pnew').addEventListener('click', () => { newProgram(); dProgs.close(); if (!coarse) { const p = ta.value.indexOf('{\n') + 6; ta.focus(); ta.setSelectionRange(p, p); } });

  /* ---------- ajustes, tema, letra ---------- */
  document.querySelectorAll('dialog').forEach((d) => {
    // en pantallas táctiles, al abrir una hoja no se enfoca ningún campo: el teclado no tiene que taparla
    const abrir = d.showModal.bind(d);
    d.showModal = function () { abrir(); if (coarse) { const a = document.activeElement; if (a && a !== d && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur(); } };
    d.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('[data-close]')) { d.close(); return; }
      if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); }
    });
    d.addEventListener('close', () => { soltarToast(d); $('more').open = matchMedia('(min-width: 1100px)').matches; });
  });
  $('settings').addEventListener('click', () => {
    $('uName').value = user.name; $('uDni').value = user.dni; $('uCurso').value = user.curso; $('uMat').value = user.mat; $('uCiclo').value = user.ciclo;
    segSet($('theme'), store.get('theme', 'auto')); sincronizarAjustesNuevos(); $('dSet').showModal();
  });
  let lastHeader = headerText();
  [['uName', 'name'], ['uDni', 'dni'], ['uCurso', 'curso'], ['uMat', 'mat'], ['uCiclo', 'ciclo']].forEach(([id, key]) => {
    $(id).addEventListener('input', () => {
      user[key] = $(id).value.trim(); store.set('user', JSON.stringify(user));
      const nh = headerText();
      if (nh !== lastHeader && ta.value.startsWith(lastHeader)) { const p = ta.selectionStart; auto(() => { ta.value = nh + ta.value.slice(lastHeader.length); }); ta.setSelectionRange(Math.max(p + nh.length - lastHeader.length, 0), Math.max(p + nh.length - lastHeader.length, 0)); refresh(); scheduleSave(); }
      lastHeader = nh;
    });
  });
  $('privBtn').addEventListener('click', () => { $('dSet').close(); $('dPriv').showModal(); });
  $('helpBtn').addEventListener('click', () => { $('dSet').close(); $('dlg').showModal(); });
  // color de la barra del sistema (<meta name="theme-color">): con tema automático siguen las dos metas con media; con uno elegido, ambas toman su color
  const TEMA_BARRA = { light: '#f2f2f4', dark: '#141517' };
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      if (m.dataset.auto === undefined) m.dataset.auto = m.getAttribute('content');
      m.setAttribute('content', TEMA_BARRA[t] || m.dataset.auto);
    });
  }
  segInit($('theme'), (v) => { store.set('theme', v); applyTheme(v); });
  applyTheme(store.get('theme', 'auto'));
  let fs = parseInt(store.get('fs', '15'), 10) || 15;
  function setFs(n) { fs = Math.max(11, Math.min(26, n)); document.documentElement.style.setProperty('--fs', fs + 'px'); $('fsv').textContent = fs + ' px'; store.set('fs', String(fs)); refresh(); }
  $('fsp').addEventListener('click', () => setFs(fs + 1));
  $('fsm').addEventListener('click', () => setFs(fs - 1));
  setFs(fs);

  const more = $('more');
  if (window.matchMedia) {
    const mq = window.matchMedia('(min-width: 1100px)');
    const sync = () => { more.open = mq.matches; };
    sync(); (mq.addEventListener ? mq.addEventListener('change', sync) : mq.addListener(sync));
    document.addEventListener('click', (e) => { if (!mq.matches && more.open && !more.contains(e.target)) more.open = false; });
    $('more').querySelector('.menu').addEventListener('click', (e) => { if (!mq.matches && e.target.closest('button')) more.open = false; });
  } else more.open = true;

  /* ---------- atajos globales ---------- */
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const conDialogo = !!document.querySelector('dialog[open]');
    if ((mod && e.key === 'Enter') || e.key === 'F5') { e.preventDefault(); if (!conDialogo) { if (ta.readOnly) setLectura(false); run(); } return; }   // con una ventana abierta no se ejecuta por detrás; en modo lectura se sale para que se vea la consola
    if (mod && !e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); save(); return; }   // único lugar que atiende Ctrl+S: con otro más se descargaba el archivo dos veces
    const inEditor = document.activeElement === ta || $('find').contains(document.activeElement);
    if (mod && !e.shiftKey && !e.altKey && inEditor && !ta.readOnly) {   // en modo lectura no hay barra de búsqueda: Ctrl+F queda para el buscador del navegador
      if (k === 'f') { e.preventDefault(); findOpen(false); }
      else if (k === 'h') { e.preventDefault(); findOpen(true); }
    }
  });

  /* ---------- pasar un programa a otro dispositivo por enlace: los datos van en la parte # y no llegan a ningún servidor ---------- */
  const MAX_ENLACE = 8000, MAX_ENTRADA_ENLACE = 2000, MAX_PRUEBAS_ENLACE = 8000, MAX_HASH = 100000, MAX_DESCOMPRIMIDO = 512 * 1024;
  const b64u = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (t) => { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function empaquetar(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'function') { try { return 'z.' + b64u(new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())); } catch (e) { /* sin compresión */ } }
    return 'r.' + b64u(raw);
  }
  async function desempaquetar(s) {
    if (s.length > MAX_HASH) throw new Error('tamaño');
    let u = unb64u(s.slice(2));
    if (s.slice(0, 2) === 'z.') {
      // Se descomprime de a poco y se corta al pasar el tope: un enlace chico no puede llenar la memoria.
      // El comprimido entra en tramos de 1 KB y solo cuando se pide: entregado de una vez, el navegador descomprimía todo
      // (cientos de MB con un enlace de 300 KB) antes de que el tope pudiera cortar.
      let desde = 0;
      const fuente = new ReadableStream({ pull(c) { if (desde >= u.length) c.close(); else { c.enqueue(u.subarray(desde, desde + 1024)); desde += 1024; } } }, { highWaterMark: 0 });
      const lector = fuente.pipeThrough(new DecompressionStream('deflate-raw')).getReader(), partes = []; let total = 0;
      for (;;) { const r = await lector.read(); if (r.done) break; total += r.value.length; if (total > MAX_DESCOMPRIMIDO) { lector.cancel().catch(() => {}); throw new Error('tamaño'); } partes.push(r.value); }
      u = new Uint8Array(total); let pos = 0; partes.forEach((x) => { u.set(x, pos); pos += x.length; });
    }
    else if (s.slice(0, 2) !== 'r.') throw new Error('formato');
    const o = JSON.parse(new TextDecoder().decode(u));
    if (!o || typeof o !== 'object' || typeof o.c !== 'string' || o.c.length > MAX_ENLACE * 4) throw new Error('datos');
    return { name: nombreLimpio(o.n) || 'Programa recibido', code: o.c.replace(/\r\n?/g, '\n'), input: typeof o.i === 'string' ? o.i.slice(0, MAX_ENTRADA_ENLACE) : '', tests: pruLimpiar(o.t) };
  }
  $('enlace').addEventListener('click', async () => {
    $('more').open = matchMedia('(min-width: 1100px)').matches; flushSave();
    if (!/^https?:$/.test(location.protocol)) { toast('El enlace funciona desde la página publicada. Desde un archivo usa «Guardar .c».'); return; }
    if (cur.code.length > MAX_ENLACE) { toast('El programa es demasiado largo para un enlace. Usa «Guardar .c».'); return; }
    let url;
    // la entrada viaja hasta el mismo tope con el que se recibe: una entrada enorme no arma un enlace enorme
    const ent = (cur.input || '').slice(0, MAX_ENTRADA_ENLACE);
    // las pruebas (entrada y resultado esperado) viajan con el programa si no son demasiadas: sirve para dar un ejercicio con sus casos
    const pru = pruLimpiar(cur.tests), van = !!pru && JSON.stringify(pru).length <= MAX_PRUEBAS_ENLACE;
    try { url = location.origin + location.pathname + '#p=' + await empaquetar(Object.assign({ v: 1, n: cur.name, c: cur.code, i: ent }, van ? { t: pru } : {})); } catch (e) { toast('No se pudo armar el enlace.'); return; }
    if (url.length - url.indexOf('#') > MAX_HASH) { toast('El programa es demasiado largo para un enlace. Usa «Guardar .c».'); return; }
    $('enlUrl').value = url;
    $('enlTxt').textContent = 'Abre este enlace en el otro dispositivo para traer «' + cur.name + '». Envíatelo a ti mismo, por ejemplo por WhatsApp.'
      + ((cur.input || '').length > MAX_ENTRADA_ENLACE ? ' La Entrada es muy larga: viajan solo los primeros ' + MAX_ENTRADA_ENLACE + ' caracteres.' : '')
      + (van ? ' Lleva también ' + (pru.length === 1 ? 'la prueba guardada.' : 'las ' + pru.length + ' pruebas guardadas.') : pru ? ' Las pruebas guardadas son muchas y no viajan en el enlace: para llevarlas usa «Exportar todo» en la lista de programas.' : '');
    $('enlShare').hidden = !navigator.share;
    $('dEnlace').showModal(); $('enlUrl').select();
  });
  $('enlCopy').addEventListener('click', () => {
    copyText($('enlUrl').value, $('dEnlace')).then((ok) => { if (ok) toast('Enlace copiado.'); else { $('enlUrl').focus(); $('enlUrl').select(); toast('Toca el enlace, cópialo a mano y pégalo donde quieras.'); } });
  });
  $('enlShare').addEventListener('click', () => { navigator.share({ title: 'Programa de Editor C', url: $('enlUrl').value }).catch(() => {}); });
  let recibido = null, enlacePend = '';   // enlacePend: el enlace que se está mostrando; si la página se recarga para actualizarse, vuelve a aparecer
  async function recibirEnlace() {
    const m = location.hash.length <= MAX_HASH ? /^#p=([zr]\.[A-Za-z0-9_-]+)$/.exec(location.hash) : null;
    if (!m) {
      if (/^#p=/.test(location.hash)) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* nada */ } toast('El enlace del programa está dañado o incompleto. Pide que te lo manden de nuevo.'); }
      return;
    }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* nada */ }
    try {
      recibido = await desempaquetar(m[1]);
      const lineas = recibido.code.split('\n').length;
      $('recTxt').textContent = '«' + recibido.name + '» (' + lineas + (lineas === 1 ? ' línea' : ' líneas') + (recibido.tests ? ', con ' + recibido.tests.length + (recibido.tests.length === 1 ? ' prueba' : ' pruebas') : '') + '). Revisa que lo esperabas antes de abrirlo.';
      $('recPrev').textContent = recibido.code.split('\n').slice(0, 15).join('\n') + (lineas > 15 ? '\n…' : '');
      $('dRecibido').showModal(); enlacePend = location.pathname + location.search + '#p=' + m[1];
    } catch (e) {
      // un navegador viejo (Firefox 112, Edge 102, Safari 16.3 o anteriores) no sabe descomprimir: pedir el enlace otra vez no lo arregla
      let puede = m[1][0] === 'r'; try { puede = puede || !!new DecompressionStream('deflate-raw'); } catch (e2) { /* no puede */ }
      toast(puede ? 'El enlace del programa no se pudo leer. Pide que te lo manden de nuevo.' : 'Este navegador es viejo y no puede abrir el enlace. Actualízalo o ábrelo en otro navegador.');
    }
  }
  $('dRecibido').addEventListener('close', () => { enlacePend = ''; });
  window.addEventListener('hashchange', recibirEnlace);   // el enlace pegado en una pestaña que ya tiene el editor solo cambia lo que va después del #
  $('recOk').addEventListener('click', () => { if (!recibido) return; const np = newProgram(recibido.name, recibido.code, recibido.input); if (recibido.tests) { np.tests = recibido.tests; persist(); } recibido = null; $('dRecibido').close(); if (guardadoOk) toast('Programa abierto.'); else avisoSinEspacio(); });

  /* ---------- exportar e importar todos los programas (.json) ---------- */
  const EXP_APP = 'editor-c', MAX_PROGS = 1000, MAX_FILE = 25e6;
  $('pexp').addEventListener('click', () => {
    flushSave();
    const d = new Date(), stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
    const data = { app: EXP_APP, version: 1, exported: d.toISOString(), programs: progs.map((p) => ({ name: p.name, code: p.code, input: p.input || '', t: p.t, tests: (p.tests || []).length ? p.tests : undefined })) };
    download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), 'editor-c-programas-' + stamp + '.json');
    toast('Se exportaron ' + progs.length + (progs.length === 1 ? ' programa.' : ' programas.'));
  });
  $('pimp').addEventListener('click', () => $('fileJson').click());
  function parseImport(txt) {
    let d; try { d = JSON.parse(txt); } catch (e) { return { error: 'El archivo no es un JSON válido.' }; }
    if (!d || typeof d !== 'object' || d.app !== EXP_APP) return { error: 'Este archivo no es una exportación de Editor C.' };
    if (d.version !== 1) return { error: 'Es de una versión de exportación que este editor no conoce.' };
    if (!Array.isArray(d.programs)) return { error: 'El archivo no trae la lista de programas.' };
    if (d.programs.length > MAX_PROGS) return { error: 'El archivo trae demasiados programas (más de ' + MAX_PROGS + ').' };
    const list = []; let invalid = 0;
    d.programs.forEach((p) => {
      if (!p || typeof p !== 'object' || typeof p.code !== 'string' || p.code.length > MAX_CODE || typeof p.name !== 'string') { invalid++; return; }
      const name = nombreLimpio(p.name);
      if (!name) { invalid++; return; }
      list.push({ name, code: p.code.replace(/\r\n?/g, '\n'), input: typeof p.input === 'string' && p.input.length <= MAX_CODE ? p.input : '', t: typeof p.t === 'number' && isFinite(p.t) ? p.t : Date.now(), tests: pruLimpiar(p.tests) });
    });
    if (!list.length) return { error: invalid ? 'Ningún programa del archivo es válido.' : 'El archivo no trae programas.' };
    return { list, invalid };
  }
  // simula (o aplica) la importación sin pisar nada: repetidos se omiten, mismo nombre con otro contenido se agrega con otro nombre
  function planImport(list, commit) {
    const sim = progs.map((p) => ({ name: p.name, code: p.code }));
    const res = { add: 0, dup: 0, renamed: 0 };
    const nm = (base) => { const names = new Set(sim.map((x) => x.name)); if (!names.has(base)) return base; for (let i = 2; ; i++) if (!names.has(base + ' ' + i)) return base + ' ' + i; };
    list.forEach((p) => {
      if (sim.some((x) => x.name === p.name && x.code === p.code)) { res.dup++; return; }
      let name = p.name;
      if (sim.some((x) => x.name === name)) { name = nm(p.name + ' (importado)'); res.renamed++; } else res.add++;
      sim.push({ name, code: p.code });
      if (commit) {
        progs.push({ id: uid(), name, code: p.code, input: p.input, t: p.t, tests: p.tests });
      }
    });
    return res;
  }
  let impPending = null;
  $('fileJson').addEventListener('change', (e) => {
    const inp = e.target, f = inp.files[0]; if (!f) return;   // el campo se vacía recién después de leer: en algunos celulares vaciarlo antes deja el archivo sin poder leerse
    if (f.size > MAX_FILE) { toast('El archivo es demasiado grande para ser una exportación de Editor C.'); return; }
    const r = new FileReader();
    r.onerror = () => toast('No se pudo leer el archivo.');
    r.onloadend = () => { try { inp.value = ''; } catch (err) { /* nada */ } };
    r.onload = () => {
      const pr = parseImport(String(r.result).replace(/^\uFEFF/, ''));
      if (pr.error) { toast('No se importó nada. ' + pr.error); return; }
      const plan = planImport(pr.list, false);
      impPending = pr.list;
      $('impTxt').textContent = 'El archivo "' + f.name.slice(0, 60) + '" trae ' + pr.list.length + (pr.list.length === 1 ? ' programa.' : ' programas.');
      const ul2 = $('impList'); ul2.innerHTML = '';
      const li = (t) => { const x = document.createElement('li'); x.textContent = t; ul2.appendChild(x); };
      if (plan.add) li(plan.add + (plan.add === 1 ? ' programa nuevo se agrega.' : ' programas nuevos se agregan.'));
      if (plan.renamed) li(plan.renamed + (plan.renamed === 1 ? ' tiene el mismo nombre que uno tuyo pero otro contenido: se agrega con otro nombre ("… (importado)").' : ' tienen el mismo nombre que otros tuyos pero distinto contenido: se agregan con otro nombre ("… (importado)").'));
      if (plan.dup) li(plan.dup + (plan.dup === 1 ? ' ya lo tienes igual: se omite.' : ' ya los tienes iguales: se omiten.'));
      if (pr.invalid) li(pr.invalid + (pr.invalid === 1 ? ' entrada inválida se ignora.' : ' entradas inválidas se ignoran.'));
      $('impOk').hidden = !(plan.add + plan.renamed);
      if ($('impOk').hidden) $('impTxt').textContent += ' No hay nada para agregar.';
      $('dImp').showModal();
    };
    r.readAsText(f);
  });
  $('impOk').addEventListener('click', () => {
    if (!impPending) return;
    flushSave();
    const antes = progs.length;
    const plan = planImport(impPending, true); impPending = null;
    // si lo importado no entra en el almacenamiento del navegador se vuelve atrás: antes quedaba «importado» en pantalla,
    // no se guardaba nada y, desde ahí, tampoco lo que el alumno escribía después
    if (!persist(true)) { progs.length = antes; persist(true); if (dProgs.open) renderProgs(); $('dImp').close(); toast('No se importó nada: no queda espacio en este dispositivo para esos programas. Borra los que no uses o importa un archivo más chico.'); return; }
    if (dProgs.open) renderProgs();
    $('dImp').close();
    const n = plan.add + plan.renamed;
    toast('Se importaron ' + n + (n === 1 ? ' programa.' : ' programas.') + (plan.dup ? ' (' + plan.dup + ' repetidos omitidos)' : ''));
  });

  /* ---------- diseño: pestañas (celular), divisor arrastrable y teclado virtual ---------- */
  const mq = (q) => (window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener() {}, addListener() {} });
  const tabMQ = mq('(max-width: 699px), (max-height: 480px)'), rowMQ = mq('(min-width: 900px)');
  const onMQ = (m, f) => (m.addEventListener ? m.addEventListener('change', f) : m.addListener(f));
  function tabMode() { return tabMQ.matches; }
  let tab = 'ed', edHadFocus = false;
  // se recuerda si el foco estaba en el editor aunque el toque en la pestaña lo haya movido al botón
  ta.addEventListener('focus', () => { edHadFocus = true; });
  ta.addEventListener('blur', (e) => { if (!(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#tabs'))) edHadFocus = false; });
  function setTab(t, quiet) {
    const prev = tab;
    tab = t;
    $('paneEd').classList.toggle('on', t === 'ed'); $('paneCo').classList.toggle('on', t === 'co');
    [['tabEd', 'ed'], ['tabCo', 'co']].forEach(([id, k]) => { $(id).setAttribute('aria-selected', String(t === k)); $(id).tabIndex = t === k ? 0 : -1; });
    if (t === 'co') $('tabDot').hidden = true;
    if (quiet || !tabMode() || prev === t) return;
    if (t === 'co') { const i = out.querySelector('.stdin input'); if (i) { i.focus({ preventScroll: true }); ensureInputVisible(); } }
    else if (edHadFocus) ta.focus({ preventScroll: true });
  }
  $('tabEd').addEventListener('click', () => setTab('ed'));
  $('tabCo').addEventListener('click', () => setTab('co'));
  $('tabs').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); const t = e.key === 'ArrowLeft' || e.key === 'Home' ? 'ed' : 'co'; setTab(t); $(t === 'ed' ? 'tabEd' : 'tabCo').focus();
    }
  });
  onMQ(tabMQ, () => setTab(tab, true));

  const split = $('split'), divider = $('divider'), DEF_SPLIT = 55;
  let pct = DEF_SPLIT, dragging = false;
  const splitKey = () => (rowMQ.matches ? 'split.row' : 'split.col');
  const clampPct = (p) => Math.max(20, Math.min(80, Math.round(p * 10) / 10));
  function applySplit() {
    const row = rowMQ.matches, r = Math.round(pct);
    split.style.setProperty('--split', String(pct));
    divider.setAttribute('aria-valuenow', String(r));
    divider.setAttribute('aria-valuetext', 'Editor ' + r + ' %, consola ' + (100 - r) + ' %');
    divider.setAttribute('aria-orientation', row ? 'vertical' : 'horizontal');
  }
  function setPct(p, save) { pct = clampPct(p); applySplit(); if (save) store.set(splitKey(), String(pct)); }
  function loadSplit() { const v = parseFloat(store.get(splitKey(), '')); pct = isFinite(v) ? clampPct(v) : DEF_SPLIT; applySplit(); }
  onMQ(rowMQ, loadSplit);
  divider.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); dragging = true; split.classList.add('dragging');
    try { divider.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ }
    divider.dataset.pointer = '1'; divider.focus({ preventScroll: true });
  });
  divider.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const row = rowMQ.matches, r = split.getBoundingClientRect(), cs = getComputedStyle(split);
    const a = parseFloat(row ? cs.paddingLeft : cs.paddingTop) || 0, b = parseFloat(row ? cs.paddingRight : cs.paddingBottom) || 0;
    const size = (row ? r.width : r.height) - a - b - 10;
    if (size <= 0) return;
    setPct(((row ? e.clientX - r.left : e.clientY - r.top) - a - 5) / size * 100, false);
  });
  const endDrag = () => { if (!dragging) return; dragging = false; split.classList.remove('dragging'); store.set(splitKey(), String(pct)); };
  divider.addEventListener('pointerup', endDrag); divider.addEventListener('pointercancel', endDrag); divider.addEventListener('lostpointercapture', endDrag);
  divider.addEventListener('keydown', (e) => {
    delete divider.dataset.pointer;
    const step = e.shiftKey ? 10 : 2; let n = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = pct - step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = pct + step;
    else if (e.key === 'Home') n = 20; else if (e.key === 'End') n = 80;
    else if (e.key === 'Enter') n = DEF_SPLIT;
    if (n === null) return;
    e.preventDefault(); setPct(n, true);
  });
  divider.addEventListener('dblclick', () => setPct(DEF_SPLIT, true));

  // Teclado virtual: el alto de la app sigue al área realmente visible (visualViewport) y la línea de entrada se mantiene a la vista
  const vv = window.visualViewport;
  let baseH = 0, baseW = 0;
  function ensureInputVisible() {
    const i = out.querySelector('.stdin input');
    if (!i) return;
    cons.scrollTop = cons.scrollHeight;
    try { i.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* sin scrollIntoView */ }
  }
  function onViewport() {
    const h = vv ? vv.height : window.innerHeight, w = vv ? vv.width : window.innerWidth, top = vv ? vv.offsetTop : 0;
    if (vv && vv.scale > 1.01) return;                   // con zoom de pellizco no se toca el diseño
    if (Math.abs(w - baseW) > 40) baseH = 0;             // giro de pantalla: se vuelve a medir
    baseW = w; baseH = Math.max(baseH, h);
    const root = document.documentElement;
    root.style.setProperty('--app-h', Math.round(h) + 'px'); root.style.setProperty('--app-top', Math.round(top) + 'px');
    root.classList.add('vv');
    root.classList.toggle('kb', h < baseH - 120);
    if (top) window.scrollTo(0, 0);
    requestAnimationFrame(ensureInputVisible);
  }
  if (vv) { vv.addEventListener('resize', onViewport); vv.addEventListener('scroll', onViewport); }
  else window.addEventListener('resize', onViewport);
  window.addEventListener('orientationchange', () => { baseH = 0; setTimeout(onViewport, 250); });
  onViewport();
  loadSplit(); setTab('ed', true); updateMutedRow();

  /* ---------- sin conexión (solo http/https; con file:// y en el archivo único no se registra nada) ---------- */
  (function () {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || !document.querySelector('link[rel="manifest"]')) return;
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    let tocado = false;   // si todavía no escribió nada, la versión nueva se aplica sola al abrir; si ya escribió, se le pregunta
    document.addEventListener('input', () => { tocado = true; }, true);
    // tampoco se recarga sola si ya ejecutó algo o tiene otra ventana abierta: perdería la salida o lo que estaba haciendo
    const enUso = () => tocado || !!ejecutado || !!document.querySelector('dialog[open]:not(#dRecibido)');
    const offer = (sw) => { if (!enUso()) { flushSave(); sw.postMessage({ type: 'SKIP_WAITING' }); return; } toast('Hay una versión nueva del editor.', 'Recargar', () => { flushSave(); sw.postMessage({ type: 'SKIP_WAITING' }); }, true); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloading) return; reloading = true; flushSave(); if (enlacePend) { try { history.replaceState(null, '', enlacePend); } catch (e) { /* nada */ } } location.reload(); });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) offer(nw);
          else if (nw.state === 'activated' && !hadController && !store.get('offlineSeen', '')) {
            store.set('offlineSeen', '1');
            // No tapar un aviso más importante, por ejemplo el de un enlace dañado.
            if (!$('toast') || $('toast').hidden) toast('Listo: el editor ya funciona sin conexión.');
          }
        });
      });
      const check = () => { try { reg.update().catch(() => {}); } catch (e) { /* sin red */ } };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 3600000);
    }).catch(() => { /* sin service worker: todo sigue funcionando en línea */ });
  })();

  /* ---------- arranque ---------- */
  (function init() {
    const id = store.get('cur', '');
    let p = progs.find((x) => x.id === id) || progs.slice().sort((a, b) => b.t - a.t)[0];
    if (!p) {
      const old = store.get('code', '');           // versión anterior: un solo programa
      p = { id: uid(), name: 'Programa 1', code: old && old.trim() ? old : template(), input: '', t: Date.now(), auto: true };
      progs.push(p);
      showProgram(p, old && old.trim() ? 'u' : 'a');
    } else showProgram(p);
    if (!store.get('seen', '')) { store.set('seen', '1'); }
  })();
  recibirEnlace();


  // gcc real (solo en la app de escritorio: el servidor local pone la marca en el index.html y trae un gcc dentro).
  // En el sitio publicado y con file:// no se hace ningún pedido: nada de esto aparece.
  (function () {
    if (!document.querySelector('meta[name="editorc-local"]')) return;
    if (!/^https?:$/.test(location.protocol) || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return;
    let tk = '', ver = '', so = '', hay = false;
    const btn = $('gccBtn'), chk = $('gccRealChk');
    const pinta = () => { btn.hidden = !(hay && chk.checked); };
    // el interruptor vive en el servidor local (apagado en cada inicio de la app): la página solo lo pide y lo refleja
    chk.checked = false;
    chk.addEventListener('change', () => {
      const quiere = chk.checked; chk.disabled = true;
      fetch('/api/gcc-activar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': tk }, body: JSON.stringify({ on: quiere }) })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('http')))).then((j) => { chk.checked = !!j.activo; })
        .catch(() => { chk.checked = false; }).then(() => { chk.disabled = false; pinta(); });
    });
    fetch('/api/info', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || !j.gcc || typeof j.token !== 'string') return;
      tk = j.token; ver = String(j.version || '').slice(0, 20); so = j.so === 'windows' ? 'Windows' : 'Linux';
      hay = true; chk.checked = j.activo === true; $('gccSet').hidden = false; pinta();
    }).catch(() => { /* sin gcc: nada que mostrar */ });
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.disabled = true;
      if (phase) stopRun(true);
      clearConsole(); clearProblems();   // igual que Ejecutar: no se mezcla con la salida anterior
      let entrada = inTxt.value; if (entrada && !entrada.endsWith('\n')) entrada += '\n';
      fetch('/api/gcc', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': tk }, body: JSON.stringify({ code: ta.value, input: entrada }) })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('http'))))
        .then((j) => {
          appendText('— gcc real ' + ver + ' (' + so + ') —\n', 'dim');
          if (!j.compiled) {
            appendText(nivelAyuda >= 2 ? String(j.messages || '') + '\n' : 'gcc no pudo compilar el programa.\n', 'er');
            return;
          }
          if (nivelAyuda >= 2 && j.messages) appendText(String(j.messages) + '\n', 'dim');
          appendText(String(j.output || ''));
          if (!endsWithNewline()) appendText('\n');
          if (j.truncated) appendText('(salida cortada: demasiado texto)\n', 'er');
          if (j.timeout) appendText('— se detuvo: tardó más de 5 segundos —\n', 'er');
          else appendText('— gcc: código de salida ' + (j.exit | 0) + ' —\n', j.exit ? 'er' : 'ok');
        })
        .catch(() => { appendText('No se pudo usar gcc. Cierra y vuelve a abrir la app.\n', 'er'); })
        .then(() => { btn.disabled = false; });
    });
  })();

  // Ajustes → Versión: comprobar si hay una versión más nueva y pasarse a ella (no se manda nada del alumno: solo se pide un archivo público)
  (function () {
    const btn = $('updBtn'), msg = $('updMsg');
    const verAhora = () => (window.CONFIG && CONFIG.VERSION) || '';   // config.js se carga después de este archivo: se lee al usarse
    const pintaVer = () => { const v = verAhora(); $('verTxt').textContent = 'Versión ' + (v ? v.slice(0, 8) : '—'); };
    $('settings').addEventListener('click', pintaVer); pintaVer();
    let nueva = '';
    const dichoWeb = 'https://diego-20000.github.io/editor-c/';
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      const enApp = !!document.querySelector('meta[name="editorc-local"]');
      if (!enApp && !/^https?:$/.test(location.protocol)) { msg.textContent = 'Esta copia es un archivo suelto y no se actualiza sola. Abre ' + dichoWeb + ' para usar siempre la última versión.'; return; }
      btn.disabled = true;
      try {
        if (enApp) {
          msg.textContent = 'Buscando…';
          const inf = await (await fetch('/api/info', { cache: 'no-store' })).json();
          const j = await (await fetch('/api/actualizar', { method: 'POST', headers: { 'X-Token': inf.token } })).json();
          if (j.error) msg.textContent = 'No se pudo comprobar. ¿Hay conexión a internet?';
          else if (j.changed) { msg.textContent = 'Actualizado a la versión ' + String(j.version).slice(0, 8) + '. Recargando…'; flushSave(); setTimeout(() => location.reload(), 800); }
          else msg.textContent = 'Ya tienes la última versión (' + String(j.version).slice(0, 8) + ').';
        } else if (nueva) {
          msg.textContent = 'Instalando…'; flushSave();
          const prueba = await fetch('sw.js', { cache: 'no-store' }); if (!prueba.ok) throw new Error('sin conexión');   // antes de borrar la copia guardada, se comprueba que haya conexión (sw.js nunca está en esa copia; index.html sí, y contestaba aunque no hubiera internet)
          const ks = window.caches ? await caches.keys() : [];
          await Promise.all(ks.filter((k) => /^editor-c-/.test(k)).map((k) => caches.delete(k)));
          const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : [];
          await Promise.all(regs.map((g) => g.unregister()));
          location.reload();
        } else {
          msg.textContent = 'Buscando…';
          const r = await fetch('sw.js', { cache: 'no-store' });
          const m = r.ok ? /const VERSION = '([0-9a-f]{12})'/.exec(await r.text()) : null;
          if (!m) msg.textContent = 'No se pudo comprobar. ¿Hay conexión a internet?';
          else if (m[1] === verAhora()) msg.textContent = 'Ya tienes la última versión.';
          else { nueva = m[1]; msg.textContent = 'Hay una versión nueva (' + nueva.slice(0, 8) + '). Aprieta el botón otra vez para instalarla; tus programas se conservan.'; btn.textContent = 'Instalar la nueva'; }
        }
      } catch (e) { msg.textContent = 'No se pudo comprobar. ¿Hay conexión a internet?'; }
      btn.disabled = false;
    });
  })();


  // Instalar la app (PWA): el navegador avisa con «beforeinstallprompt» cuando se puede; si no, se explica a mano
  (function () {
    const btn = $('instBtn'), msg = $('instMsg');
    const instalada = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    let ev = null;
    if (document.querySelector('meta[name="editorc-local"]')) { const fila = btn.closest('.group'); if (fila) fila.hidden = true; msg.hidden = true; $('descGrp').hidden = true; $('descMsg').hidden = true; return; }   // dentro de la app de escritorio no hay nada que instalar ni que descargar
    if (instalada()) { msg.textContent = 'Ya estás usando la app instalada.'; btn.hidden = true; return; }
    if (!/^https?:$/.test(location.protocol)) { btn.hidden = true; msg.textContent = 'Para instalarla, abre el editor desde su página de internet.'; return; }
    msg.textContent = 'En Edge o Chrome: menú ⋯ → Aplicaciones → Instalar Editor C. Queda con ícono, se abre sin barra del navegador y se actualiza sola.';
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ev = e; btn.hidden = false; msg.textContent = 'Se instala como un programa más, funciona sin internet y se actualiza sola. No tiene acceso a tus archivos.'; });
    window.addEventListener('appinstalled', () => { ev = null; btn.hidden = true; msg.textContent = 'Instalada. Ábrela desde el menú Inicio o el escritorio.'; });
    btn.addEventListener('click', () => { if (!ev) return; const e = ev; ev = null; try { e.prompt(); } catch (x) { /* nada */ } });
  })();

  window.__editorc = { run, cfg, nivelAyuda: () => nivelAyuda, setNivel: (n) => { nivelAyuda = +n === 2 ? 2 : 1; store.set('ayuda', String(nivelAyuda)); segSet($('ayudaSel'), String(nivelAyuda)); $('ayudaDesc').textContent = NIVELES_TXT[nivelAyuda]; }, setCode: (s) => { ta.value = s; refresh(); scheduleSave(); }, compile: (s) => CCompiler.compile(s), showDiag: (r) => { lastRes = r; showDiag(r); } };
})();
