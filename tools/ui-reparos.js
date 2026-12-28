// Pruebas de los reparos de la revisión final:
// tipear un programa completo, «Deshacer» con un toque y la barra de buscar en celular.
// uso: node tools/ui-reparos.js   (necesita playwright; termina con código distinto de cero si algo falla)
const { chromium } = require('playwright');
const path = require('path');
const url = process.env.EDITOR_URL || 'file://' + path.join(__dirname, '..', 'index.html');
let ok = 0, fallas = 0;
const check = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fallas++; console.log('  FALLA ' + m); } };

(async () => {
  const br = await chromium.launch();

  // 1) tipear un programa completo con teclado real, con el cierre automático apagado (por defecto) y encendido
  for (const cierre of [false, true]) {
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } });
    if (cierre) await cx.addInitScript(() => { try { localStorage.setItem('editorc.autocierre', '1'); } catch (e) { /* nada */ } });
    const pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.click('#code'); await pg.keyboard.press('Control+A'); await pg.keyboard.press('Backspace');
    await pg.keyboard.type('#include <stdio.h>'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('int main() {'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('printf("hola\\n");'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('return 0;'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('}');
    const v = await pg.$eval('#code', (t) => t.value);
    check((v.match(/\}/g) || []).length === 1 && (v.match(/\{/g) || []).length === 1, 'tipear un programa completo deja una sola llave de cierre (cierre automático ' + (cierre ? 'encendido' : 'apagado') + ')');
    await pg.keyboard.press('F5'); await pg.waitForTimeout(1200);
    const out = await pg.$eval('#out', (o) => o.textContent);
    check(/hola/.test(out), 'el programa tipeado compila y ejecuta');
    // una llave de más en un programa con una llave sin cerrar sigue permitida
    await pg.click('#code'); await pg.keyboard.press('Control+A'); await pg.keyboard.press('Backspace');
    await pg.keyboard.type('int main() {'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('if (1) {'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('}'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('}');
    const v2 = await pg.$eval('#code', (t) => t.value);
    check((v2.match(/\}/g) || []).length === 2 && (v2.match(/\{/g) || []).length === 2, 'dos bloques anidados tipeados dejan dos llaves de cierre (cierre automático ' + (cierre ? 'encendido' : 'apagado') + ')');
    await cx.close();
  }

  // 2) «Deshacer» tras borrar un programa: un solo toque
  {
    const pg = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.click('#pname');
    await pg.waitForSelector('#dProgs[open]');
    // crear otro programa si hace falta (menú de la lista)
    let n0 = await pg.$$eval('#plist li', (l) => l.length);
    if (n0 < 2) {
      const nuevo = await pg.$('#dProgs button:has-text("Nuevo")');
      if (nuevo) { await nuevo.click(); await pg.waitForTimeout(200); if (!(await pg.$('#dProgs[open]'))) { await pg.click('#pname'); await pg.waitForSelector('#dProgs[open]'); } }
      n0 = await pg.$$eval('#plist li', (l) => l.length);
    }
    await pg.click('#plist li:last-child button[aria-label^="Borrar"]');
    const n1 = await pg.$$eval('#plist li', (l) => l.length);
    await pg.click('#toast button');
    await pg.waitForTimeout(250);
    const abierto = await pg.$('#dProgs[open]');
    const n2 = await pg.$$eval('#plist li', (l) => l.length);
    check(n1 === n0 - 1, 'borrar quita un programa de la lista (' + n0 + ' → ' + n1 + ')');
    check(!!abierto && n2 === n0, '«Deshacer» restaura el programa con un solo toque (' + n1 + ' → ' + n2 + ')');
    await pg.close();
  }

  // 3) barra de buscar y reemplazar en celular
  for (const w of [390, 360, 320]) {
    const pg = await (await br.newContext({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true })).newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.evaluate(() => { document.getElementById('find').hidden = false; });
    const r = await pg.evaluate(() => {
      const f = document.getElementById('find'); let max = 0;
      f.querySelectorAll('button,input').forEach((e) => { const x = e.getBoundingClientRect(); if (x.width && x.right > max) max = x.right; });
      return { ancho: innerWidth, max, scroll: document.documentElement.scrollWidth };
    });
    check(r.max <= r.ancho + 1 && r.scroll <= r.ancho + 1, 'la barra de buscar entra en ' + w + ' px (borde derecho en ' + Math.round(r.max) + ')');
    await pg.close();
  }

  // 4) barra de símbolos: solo en pantallas táctiles, un toque escribe un solo símbolo (y cuenta como tipeado) y el código conserva el foco
  {
    const pc = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await pc.goto(url); await pc.waitForSelector('#code'); await pc.focus('#code');
    check(!(await pc.isVisible('#symbar')), 'barra de símbolos: no aparece en escritorio');
    const pm = await (await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await pm.goto(url); await pm.waitForSelector('#code');
    await pm.evaluate(() => { const t = document.getElementById('code'); t.value = ''; t.dispatchEvent(new Event('input')); });
    check(!(await pm.isVisible('#symbar')), 'barra de símbolos: oculta mientras el código no tiene el foco');
    await pm.focus('#code');
    check(await pm.isVisible('#symbar'), 'barra de símbolos: aparece en el celular al tocar el código');
    await pm.click('#symbar button[aria-label="Símbolo {"]'); await pm.click('#symbar button[aria-label="Símbolo ;"]');
    check((await pm.inputValue('#code')) === '{;', 'barra de símbolos: cada toque escribe un solo símbolo, sin completar nada');
    check((await pm.evaluate(() => document.activeElement.id)) === 'code', 'barra de símbolos: el código no pierde el foco (el teclado sigue abierto)');
    const r = await pm.evaluate(() => ({ p: document.documentElement.scrollWidth, w: innerWidth }));
    check(r.p <= r.w + 1, 'barra de símbolos: no ensancha la página en celular');
  }

  // 5) captura: el alumno le pone el nombre a la imagen (por ejemplo «Ejercicio 20 b, prueba 2») y ese nombre es el del archivo
  {
    const cx5 = await br.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const p5 = await cx5.newPage(); await p5.goto(url); await p5.waitForSelector('#code');
    await p5.click('#shot'); await p5.waitForSelector('#dShot[open]');
    check((await p5.inputValue('#shotName')) === (await p5.textContent('#pnameTxt')), 'captura: el nombre de la imagen arranca con el del programa');
    await p5.fill('#shotName', 'Ejercicio 20 b: "prueba" 2/3'); await p5.waitForTimeout(700);
    const [dl] = await Promise.all([p5.waitForEvent('download'), p5.click('#shotDl')]);
    check(dl.suggestedFilename() === 'Ejercicio 20 b prueba 2 3.png', 'captura: el archivo se llama como lo escribió el alumno, sin los caracteres que no se aceptan (' + dl.suggestedFilename() + ')');
    await cx5.close();
  }

  // 6) captura con muchos valores: la entrada se compacta, la salida larga se recorta (principio y final) y la imagen no se vuelve gigante
  {
    const p6 = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p6.goto(url); await p6.waitForSelector('#code');
    const vals = ['150']; for (let i = 1; i <= 150; i++) vals.push(String((i * 7) % 100));
    await p6.evaluate(([c, inp]) => { const t = document.getElementById('code'); t.value = c; t.dispatchEvent(new Event('input')); const i = document.getElementById('inTxt'); i.value = inp; i.dispatchEvent(new Event('input')); },
      ['#include <stdio.h>\nint main() {\n  int N, I, V, S = 0;\n  scanf("%d", &N);\n  for (I = 0; I < N; I++) { scanf("%d", &V); S = S + V; }\n  printf("Suma de %d valores: %d\\n", N, S);\n  return 0;\n}\n', vals.join('\n') + '\n']);
    await p6.keyboard.press('F5'); await p6.waitForTimeout(1500);
    await p6.click('#shot'); await p6.waitForSelector('#dShot[open]'); await p6.selectOption('#shotLay', 'abajo'); await p6.waitForTimeout(900);
    const h6 = +(await p6.getAttribute('#shotImg', 'data-h'));
    check(h6 > 0 && h6 < 3400, 'captura con 150 valores: la imagen no se vuelve gigante (' + h6 + ' px de alto)');
  }

  // 7) tiempo de ejecución: se muestra en segundos al terminar y no cuenta lo que se tarda en tipear los datos
  {
    const p7 = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p7.goto(url); await p7.waitForSelector('#code');
    await p7.evaluate(() => { const t = document.getElementById('code'); t.value = '#include <stdio.h>\nint main() {\n  int A;\n  scanf("%d", &A);\n  printf("%d\\n", A * 2);\n  return 0;\n}\n'; t.dispatchEvent(new Event('input')); });
    await p7.keyboard.press('F5'); await p7.waitForSelector('.stdin input'); await p7.waitForTimeout(2500);
    await p7.keyboard.type('21'); await p7.keyboard.press('Enter'); await p7.waitForTimeout(900);
    const o7 = await p7.$eval('#out', (o) => o.textContent);
    const m7 = /código de salida 0 · (menos de 0,01 s|(\d+),(\d+) s) —/.exec(o7);
    check(!!m7, 'tiempo de ejecución: la consola lo muestra en segundos (' + (m7 ? m7[1] : 'no aparece') + ')');
    check(!m7 || m7[1].startsWith('menos') || +(m7[2] + '.' + m7[3]) < 2, 'tiempo de ejecución: no cuenta los 2,5 s que se tardó en tipear el dato');
    check(/Terminó \(código 0\) · /.test(await p7.textContent('#status')), 'tiempo de ejecución: también figura en el estado');
  }

  // 8) DNI opcional en Ajustes: se guarda en el dispositivo y no se agrega a la cabecera del código
  {
    const p8 = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p8.goto(url); await p8.waitForSelector('#code');
    await p8.click('#settings').catch(() => {}); await p8.waitForSelector('#dSet[open]');
    await p8.fill('#uDni', '12345678'); await p8.waitForTimeout(200);
    await p8.reload(); await p8.waitForSelector('#code'); await p8.click('#settings'); await p8.waitForSelector('#dSet[open]');
    check((await p8.inputValue('#uDni')) === '12345678', 'DNI: queda guardado en el dispositivo');
    check(!(await p8.inputValue('#code')).includes('12345678'), 'DNI: no se agrega a la cabecera del código');
  }

  // 9) Ejemplos: botón + diálogo por temas; al elegir uno se abre el programa con su entrada de muestra, en escritorio y en celular
  for (const [lab, o] of [['escritorio', { viewport: { width: 1280, height: 800 } }], ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const p9 = await (await br.newContext(o)).newPage();
    await p9.goto(url); await p9.waitForSelector('#code');
    if (lab === 'celular') await p9.click('#more summary');
    await p9.click('#exBtn'); await p9.waitForSelector('#dEj[open]');
    check((await p9.$$('#exList h3')).length >= 4, 'ejemplos (' + lab + '): se listan los niveles');
    await p9.click('.chipbtn:has-text("Medio")');
    check((await p9.$$('#exList h3')).length === 1, 'ejemplos (' + lab + '): filtrar por nivel muestra solo ese nivel');
    await p9.click('.exrow:has-text("Suma de los dígitos")'); await p9.waitForTimeout(300);
    check(!(await p9.$('#dEj[open]')), 'ejemplos (' + lab + '): el diálogo se cierra al elegir');
    check((await p9.inputValue('#inTxt')) === '4825\n', 'ejemplos (' + lab + '): la entrada de muestra queda cargada');
  }

  // 10) aviso del cierre automático: una sola vez, a la tercera ejecución, y no cambia el valor por defecto
  {
    const p10 = await (await br.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p10.goto(url); await p10.waitForSelector('#code');
    for (let i = 0; i < 3; i++) { await p10.click('#run'); await p10.waitForTimeout(700); }
    await p10.waitForTimeout(3200);
    check(/se cierren solas/.test(await p10.evaluate(() => (document.getElementById('toast') || {}).textContent || '')), 'aviso del cierre automático: aparece a la tercera ejecución');
    await p10.click('#toast .btn'); await p10.waitForSelector('#dSet[open]');
    check(!(await p10.isChecked('#autoCierre')), 'aviso del cierre automático: sigue apagado por defecto');
    await p10.reload(); await p10.waitForSelector('#code');
    for (let i = 0; i < 3; i++) { await p10.click('#run'); await p10.waitForTimeout(700); }
    await p10.waitForTimeout(3200);
    check(!/se cierren solas/.test(await p10.evaluate(() => (document.getElementById('toast') || {}).textContent || '')), 'aviso del cierre automático: no se repite');
  }

  // 11) «¿Qué es esto?» con un nombre propio: explica qué papel cumple la variable leyendo el código
  {
    const p11 = await (await br.newContext({ viewport: { width: 1100, height: 720 } })).newPage();
    await p11.goto(url); await p11.waitForSelector('#code');
    const prog = '#include <stdio.h>\nint main() {\n    int CP = 0, NOTA;\n    scanf("%d", &NOTA);\n    while (NOTA != 0) {\n        CP++;\n        scanf("%d", &NOTA);\n    }\n    return 0;\n}\n';
    await p11.evaluate((sx) => { const t = document.getElementById('code'); t.value = sx; t.dispatchEvent(new Event('input', { bubbles: true })); }, prog);
    await p11.evaluate((off) => { const t = document.getElementById('code'); t.focus(); t.setSelectionRange(off, off); }, prog.indexOf('CP++') + 1);
    await p11.keyboard.press('F1'); await p11.waitForTimeout(300);
    const tx = await p11.textContent('#bubble');
    check(/Contador CP/.test(tx) && /línea 3/.test(tx), 'nombre propio: explica que CP es un contador y dónde se declara');
    check(!/\{[A-Z_]+\}/.test(tx), 'nombre propio: no quedan marcadores sin completar');
    await p11.click('#bubble button:has-text("Ver más")');
    check(await p11.isVisible('#bubble .nbmas'), 'nombre propio: «Ver más» muestra el detalle');
  }

  // 12) «¿Qué es esto?» con un signo y un número: «Ver más» trae el uso que corresponde al lugar tocado
  {
    const p12 = await (await br.newContext({ viewport: { width: 1100, height: 720 } })).newPage();
    await p12.goto(url); await p12.waitForSelector('#code');
    const prog = 'int main() {\n    int A, B = 10;\n    for (A = 1; A < B; A++) {\n        B = B - 1;\n    }\n    return 0;\n}\n';
    await p12.evaluate((sx) => { const t = document.getElementById('code'); t.value = sx; t.dispatchEvent(new Event('input', { bubbles: true })); }, prog);
    const tocar = async (off) => { await p12.evaluate((o) => { const t = document.getElementById('code'); t.focus(); t.setSelectionRange(o, o); }, off); await p12.keyboard.press('F1'); await p12.waitForTimeout(300); return p12.textContent('#bubble'); };
    const t1 = await tocar(prog.indexOf('; A <'));
    check(/En este lugar/.test(t1) && /for/i.test(t1), 'signo ; dentro de un for: dice «En este lugar» y habla del for');
    await p12.click('#bubble button:has-text("Ver más")');
    check(await p12.isVisible('#bubble .nbmas') && (await p12.$$('#bubble .nbocas')).length >= 2, 'signo ;: «Ver más» lista los demás usos');
    const t2 = await tocar(prog.indexOf('10;'));
    check(/10/.test(t2) && /entero|número/i.test(t2), 'número 10: se explica como un literal entero');
  }

  // 13) tanda 1 de la revisión: familia del error, aviso de la coma, enlace dañado, captura sin texto viejo
  {
    const p13 = await (await br.newContext({ viewport: { width: 1100, height: 720 } })).newPage();
    await p13.goto(url); await p13.waitForSelector('#code');
    const prog = '#include <stdio.h>\nint main() {\n    int A = 5;\n    B = A + 1;\n    printf("%d\\n", B);\n}\n';
    await p13.evaluate((sx) => { const t = document.getElementById('code'); t.value = sx; t.dispatchEvent(new Event('input', { bubbles: true })); }, prog);
    await p13.click('#run'); await p13.waitForTimeout(600);
    const cons = await p13.textContent('#out');
    check(/error de declaración/i.test(cons) && !/sintaxis/i.test(cons), 'variable sin declarar: se dice «error de declaración» y no «sintaxis»');
    await p13.click('#shot'); await p13.waitForSelector('#dShot[open]');
    check(!/dentro del archivo PNG/.test(await p13.textContent('#dShot')), 'captura: ya no queda el texto viejo sobre datos dentro del PNG');
    check(await p13.isVisible('#shotFalta'), 'captura: avisa que faltan el nombre y el curso');
    await p13.keyboard.press('Escape');
    const prog2 = '#include <stdio.h>\nint main() {\n    float N;\n    scanf("%f", &N);\n    printf("%.1f\\n", N);\n}\n';
    await p13.evaluate((sx) => { const t = document.getElementById('code'); t.value = sx; t.dispatchEvent(new Event('input', { bubbles: true })); const i = document.getElementById('inTxt'); if (i) { i.value = '8,5\\n'; i.dispatchEvent(new Event('input', { bubbles: true })); } }, prog2);
    await p13.click('#run'); await p13.waitForTimeout(700);
    check(/decimales llevan punto/.test(await p13.evaluate(() => (document.getElementById('toast') || {}).textContent || '')), 'coma decimal: el editor avisa que van con punto');
    const p14 = await (await br.newContext({ viewport: { width: 1100, height: 720 } })).newPage();
    await p14.goto(url + '#p=z.@@@@'); await p14.waitForSelector('#code'); await p14.waitForTimeout(800);
    check(/dañado o incompleto/.test(await p14.evaluate(() => (document.getElementById('toast') || {}).textContent || '')), 'enlace dañado: se avisa en vez de no hacer nada');
  }

  // 3) «Mostrar cómo lo diría gcc»: apagado no muestra nada; encendido y con ayuda en «Línea» muestra el texto de gcc (comprobado con gcc 13)
  {
    const mal = '#include <stdio.h>\nint main() {\n    int A = 5\n    printf("x");\n}\n';
    for (const on of [false, true]) {
      const cx = await br.newContext({ viewport: { width: 1100, height: 720 } });
      await cx.addInitScript((o) => { try { localStorage.setItem('editorc.gccingles', o ? '1' : '0'); } catch (e) { /* nada */ } }, on);
      const pg = await cx.newPage();
      await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
      await pg.fill('#code', mal); await pg.keyboard.press('F5'); await pg.waitForTimeout(1200);
      const o = await pg.$eval('#out', (x) => x.textContent);
      check(on ? /gcc: error: expected ',' or ';' before 'printf'/.test(o) : !/gcc:/.test(o), 'texto de gcc en inglés ' + (on ? 'encendido: aparece' : 'apagado: no aparece'));
      await cx.close();
    }
  }

  // 4) Pruebas guardadas: varias entradas con el programa, «Ejecutar todas», captura con todas y persistencia
  {
    const prog = '#include <stdio.h>\nint main() {\n    int N;\n    scanf("%d", &N);\n    printf("doble: %d\\n", N * 2);\n}\n';
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await cx.newPage();
    const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.evaluate((c) => { const t = document.getElementById('code'); t.value = c; t.dispatchEvent(new Event('input', { bubbles: true })); }, prog);
    await pg.click('#inBtn'); await pg.fill('#inTxt', '4\n');
    await pg.click('#pruebas'); await pg.waitForSelector('#dPru[open]');
    await pg.click('#pruAdd'); await pg.click('#pruAdd');
    await pg.getByLabel('Entrada de la prueba 2', { exact: true }).fill('-7');
    const nms = await pg.$$('#pruList input'); await nms[1].fill('negativo');
    await pg.click('#pruRun'); await pg.waitForFunction(() => /terminaron/.test(document.getElementById('pruEstado').textContent), null, { timeout: 20000 });
    const outs = await pg.$$eval('#pruList .pruout', (n) => n.map((x) => x.textContent));
    check(outs.length === 2 && /doble: 8/.test(outs[0]) && /doble: -14/.test(outs[1]), 'pruebas: «Ejecutar todas» muestra la salida de cada entrada (' + outs.map((o) => o.trim().replace(/\n/g, ' ')).join(' | ') + ')');
    await pg.click('#pruShot'); await pg.waitForSelector('#dShot[open]');
    await pg.waitForFunction(() => document.getElementById('shotImg').src && document.getElementById('shotImg').naturalWidth > 0, null, { timeout: 15000 });
    check(await pg.isHidden('#shotInRow'), 'pruebas: la captura de las pruebas arma una sola imagen con todas');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await pg.reload(); await pg.waitForSelector('#code'); await pg.click('#pruebas'); await pg.waitForSelector('#dPru[open]');
    check((await pg.$$('#pruList li')).length === 2 && (await (await pg.$$('#pruList input'))[1].inputValue()) === 'negativo', 'pruebas: se guardan con el programa y siguen al recargar');
    await (await pg.$$('#pruList textarea'))[0].fill('2');
    check((await pg.$$('#pruList .pruout')).length === 0, 'pruebas: al cambiar una entrada, los resultados viejos desaparecen');
    await pg.keyboard.press('Escape');
    await pg.evaluate(() => { const t = document.getElementById('code'); t.value = 'int main() { int A = 1 printf("x"); }'; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await pg.click('#pruebas'); await pg.waitForSelector('#dPru[open]'); await pg.click('#pruRun');
    await pg.waitForFunction(() => /terminaron|revisa/.test(document.getElementById('pruEstado').textContent), null, { timeout: 20000 });
    check(/No compiló/.test((await pg.$$eval('#pruList .pruout', (n) => n.map((x) => x.textContent)))[0] || ''), 'pruebas: un programa que no compila lo avisa en cada prueba');
    check(errs.length === 0, 'pruebas: consola limpia' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await cx.close();
  }

  // 5) «Ordenar código»: acomoda la sangría sin cambiar el programa, avisa si ya estaba ordenado y se deshace con Ctrl+Z
  {
    const feo = '#include <stdio.h>\nint main() {\nint A = 3;\nif(A>1){\nprintf("%d\\n",A);\n}\n}\n';
    const lindo = '#include <stdio.h>\nint main() {\n    int A = 3;\n    if (A>1){\n        printf("%d\\n",A);\n    }\n}\n';
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await cx.newPage();
    const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.evaluate((c) => { const t = document.getElementById('code'); t.value = c; t.dispatchEvent(new Event('input', { bubbles: true })); }, feo);
    await pg.click('#ordenar'); await pg.waitForTimeout(300);
    check((await pg.inputValue('#code')) === lindo, 'ordenar: acomoda la sangría y el espacio de if');
    await pg.click('#code'); await pg.keyboard.press('Control+Z'); await pg.waitForTimeout(200);
    check((await pg.inputValue('#code')) === feo, 'ordenar: Ctrl+Z vuelve al código de antes');
    await pg.click('#ordenar'); await pg.waitForTimeout(200); await pg.click('#ordenar'); await pg.waitForTimeout(200);
    check(/ya estaba ordenado/.test(await pg.evaluate(() => (document.getElementById('toast') || {}).textContent || '')), 'ordenar: si ya estaba ordenado, lo dice');
    await pg.keyboard.press('F5'); await pg.waitForTimeout(1200);
    check(/3/.test(await pg.$eval('#out', (o) => o.textContent)), 'ordenar: el programa ordenado sigue ejecutando igual');
    check(errs.length === 0, 'ordenar: consola limpia' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await cx.close();
  }

  // 6) Privacidad: aviso en la captura cuando hay datos personales y diálogo «qué se guarda y qué no» en Ajustes
  {
    for (const conDatos of [true, false]) {
      const cx = await br.newContext({ viewport: { width: 1280, height: 800 } });
      if (conDatos) await cx.addInitScript(() => { try { localStorage.setItem('editorc.user', JSON.stringify({ name: 'Perez, Ana', curso: '5to 2da' })); } catch (e) { /* nada */ } });
      const pg = await cx.newPage();
      const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
      await pg.goto(url); await pg.waitForSelector('#code');
      await pg.click('#shot'); await pg.waitForSelector('#dShot[open]');
      check((await pg.isVisible('#shotAviso')) === conDatos, 'privacidad: el aviso de la captura ' + (conDatos ? 'aparece cuando hay datos cargados' : 'no aparece sin datos'));
      await pg.keyboard.press('Escape');
      if (conDatos) {
        await pg.click('#settings'); await pg.waitForSelector('#dSet[open]'); await pg.click('#privBtn'); await pg.waitForSelector('#dPriv[open]');
        const t = await pg.textContent('#dPriv');
        check(/no se env[ií]a a ning[uú]n servidor/.test(t) && /Qu[eé] sale del dispositivo/.test(t) && /direcci[oó]n IP/.test(t), 'privacidad: el diálogo explica qué se guarda, qué sale y lo del alojamiento');
        check(errs.length === 0, 'privacidad: consola limpia' + (errs.length ? ': ' + errs.join(' | ') : ''));
      }
      await cx.close();
    }
  }

  // 8) Consola: «Programa terminado» abajo de todo y salida con desplazamiento lateral
  {
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const pg = await cx.newPage();
    await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
    await pg.fill('#code', '#include <stdio.h>\nint main() {\n    int I;\n    float X = 3;\n    printf("%d\\n", X);\n    for (I = 1; I <= 3; I++) printf("%5d %200d\\n", I, I);\n}\n');
    await pg.keyboard.press('F5'); await pg.waitForSelector('#runEnd:not([hidden])', { timeout: 8000 });
    const g = await pg.evaluate(() => { const e = document.getElementById('runEnd').getBoundingClientRect(), o = document.getElementById('out').getBoundingClientRect(), d = document.getElementById('diag'), c = document.getElementById('console'); const dr = d.hidden ? null : d.getBoundingClientRect(); return { eTop: e.top, oBottom: o.bottom, dBottom: dr && dr.bottom, sw: c.scrollWidth, cw: c.clientWidth, vis: getComputedStyle(document.querySelector('#out .fin')).display }; });
    check(/Programa terminado/.test(await pg.textContent('#runEnd')), 'consola: la línea «Programa terminado» se muestra abajo');
    check(g.dBottom === null || g.eTop >= g.dBottom - 1, 'consola: la línea final queda debajo del panel de problemas');
    check(g.vis === 'none', 'consola: no se repite dentro de la salida');
    check(g.sw > g.cw, 'consola: las líneas largas se deslizan de costado');
    await pg.click('#clear');
    check(await pg.isHidden('#runEnd'), 'consola: Limpiar oculta la línea final');
    await cx.close();
  }

  // 9) Capas del editor (pares de paréntesis, guías, subrayados) alineadas con el texto cuando hay desplazamiento
  {
    const cx = await br.newContext({ viewport: { width: 1356, height: 606 } });
    const pg = await cx.newPage();
    await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
    let cod = ''; for (let i = 0; i < 30; i++) cod += '//linea ' + i + '\n';
    cod += 'int main() {\n    printf ("hola")\n}\n';
    await pg.fill('#code', cod);
    await pg.evaluate(() => { const t = document.getElementById('code'); const i = t.value.indexOf('("hola")') + 8; t.focus(); t.setSelectionRange(i, i); t.scrollTop = t.scrollHeight; t.dispatchEvent(new Event('scroll')); t.dispatchEvent(new Event('keyup')); t.dispatchEvent(new Event('click')); });
    await pg.waitForTimeout(400);
    const d = await pg.evaluate(() => { const t = document.getElementById('code'); return ['gd', 'br', 'hl'].map((id) => [id, document.getElementById(id).scrollTop - t.scrollTop]); });
    check(d.every(([, x]) => Math.abs(x) <= 1), 'editor: todas las capas quedan alineadas con el texto al desplazar (' + d.map((a) => a[0] + ':' + a[1]).join(' ') + ')');
    await cx.close();
  }

  // 7) Navegador no compatible: avisa en vez de dejar la pantalla rota; con un navegador normal no aparece
  {
    const casos = [
      ['normal', null, false],
      ['sin BigInt', () => { delete window.BigInt; }, true],
      ['sin ventanas <dialog>', () => { HTMLDialogElement.prototype.showModal = undefined; }, true]
    ];
    for (const [nombre, preparar, debeAvisar] of casos) {
      const cx = await br.newContext({ viewport: { width: 1280, height: 800 } });
      if (preparar) await cx.addInitScript(preparar);
      const pg = await cx.newPage();
      await pg.goto(url); await pg.waitForTimeout(800);
      const hay = !!(await pg.$('#compat'));
      check(hay === debeAvisar, 'compatibilidad (' + nombre + '): ' + (debeAvisar ? 'muestra el aviso de navegador viejo' : 'no muestra ningún aviso'));
      if (debeAvisar) check(/navegador es muy viejo/.test(await pg.textContent('#compat')) && /celular/.test(await pg.textContent('#compat')), 'compatibilidad (' + nombre + '): el aviso dice qué hacer');
      await cx.close();
    }
  }

  // 10) Ventana a mitad de pantalla (960 px): el estado de la consola se lee completo y la plantilla no trae return 0
  {
    const cx = await br.newContext({ viewport: { width: 960, height: 1040 } });
    const pg = await cx.newPage();
    await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
    await pg.keyboard.press('F5'); await pg.waitForSelector('#runEnd:not([hidden])', { timeout: 8000 });
    const t = await pg.evaluate(() => { const e = document.getElementById('status'); return { cut: e.scrollWidth > e.clientWidth + 1, txt: e.textContent }; });
    check(!t.cut, 'ventana chica: el estado de la consola no queda cortado («' + t.txt + '»)');
    check(!/return 0/.test(await pg.inputValue('#code')), 'el programa nuevo no trae «return 0» (la materia no lo usa)');
    await cx.close();
  }

  // 11) Ajustes: ninguna fila queda cortada (ni en 1024 px ni en 1366 px) y la sección «Versión» responde en una copia suelta
  {
    for (const w of [1024, 1366]) {
      const cx = await br.newContext({ viewport: { width: w, height: 700 } });
      const pg = await cx.newPage();
      await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
      if (w < 1100 && await pg.evaluate(() => !document.getElementById('more').open)) await pg.click('#more summary'); await pg.click('#settings'); await pg.waitForSelector('#dSet[open]');
      const cortadas = await pg.evaluate(() => [...document.querySelectorAll('#dSet label, #dSet .srow span, #dSet .foot')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1)).map((e) => e.textContent.trim().slice(0, 40)));
      check(cortadas.length === 0, 'ajustes (' + w + ' px): ningún texto queda cortado' + (cortadas.length ? ': ' + cortadas.join(' | ') : ''));
      check(/Versi[oó]n [0-9a-f]{8}/.test(await pg.textContent('#verTxt')), 'ajustes: muestra la versión instalada');
      if (w === 1366 && url.startsWith('file:')) { await pg.click('#updBtn'); await pg.waitForTimeout(300); check(/archivo suelto/.test(await pg.textContent('#updMsg')), 'ajustes: en un archivo suelto explica que no se actualiza sola'); }
      await cx.close();
    }
  }

  // 12) Instalar la app: con file:// se explica; con http el botón aparece cuando el navegador avisa y llama a prompt()
  {
    const http = require('http'); const fs = require('fs'); const pathm = require('path'); const raiz = pathm.join(__dirname, '..');
    const web = http.createServer((rq, rs) => { const u = decodeURIComponent(rq.url.split('?')[0]); const f = u === '/' ? 'index.html' : u.slice(1); const p2 = pathm.join(raiz, f); if (!p2.startsWith(raiz) || !fs.existsSync(p2) || fs.statSync(p2).isDirectory()) { rs.statusCode = 404; rs.end('no'); return; } rs.end(fs.readFileSync(p2)); });
    await new Promise((r) => web.listen(0, '127.0.0.1', r));
    let cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); let pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code'); await pg.click('#settings');
    if (url.startsWith('file:')) check(/p[aá]gina de internet/.test(await pg.textContent('#instMsg')) && await pg.isHidden('#instBtn'), 'instalar: con archivo suelto explica que hay que abrir la página');
    await cx.close();
    cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); pg = await cx.newPage();
    await pg.goto('http://127.0.0.1:' + web.address().port + '/'); await pg.waitForSelector('#code'); await pg.click('#settings'); await pg.waitForSelector('#dSet[open]');
    check(await pg.isHidden('#instBtn') && /Instalar Editor C/.test(await pg.textContent('#instMsg')), 'instalar: sin aviso del navegador muestra los pasos a mano');
    await pg.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompt = 1; }; window.dispatchEvent(e); });
    check(await pg.isVisible('#instBtn'), 'instalar: cuando el navegador avisa aparece el botón');
    await pg.click('#instBtn');
    check(await pg.evaluate(() => window.__prompt === 1), 'instalar: el botón abre el cuadro de instalación del navegador');
    await cx.close(); web.close();
  }

  // 13) Ejemplos: con mouse las categorías bajan de renglón (no quedan cortadas a la derecha sin forma de deslizar)
  {
    for (const w of [1024, 1366]) {
      const cx = await br.newContext({ viewport: { width: w, height: w === 1024 ? 600 : 700 } });
      const pg = await cx.newPage();
      await pg.goto(url); await pg.waitForSelector('#code');
      if (w < 1100 && await pg.evaluate(() => !document.getElementById('more').open)) await pg.click('#more summary'); await pg.click('#exBtn'); await pg.waitForSelector('#dEx[open], dialog[open]');
      const d = await pg.evaluate(() => { const e = document.getElementById('exChips'); return { cut: e.scrollWidth > e.clientWidth + 1, n: e.children.length }; });
      check(!d.cut && d.n >= 4, 'ejemplos (' + w + ' px): las ' + d.n + ' categorías se ven completas');
      const dentro = await pg.evaluate(() => { const r = document.querySelector('dialog[open]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
      check(dentro, 'ejemplos (' + w + ' px): el diálogo entra en la pantalla (el botón Cerrar se ve)');
      await cx.close();
    }
  }

  // 14) Descargar la app para Windows: enlace a la última versión publicada en GitHub; no hace pedidos al cargar la página
  {
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await cx.newPage();
    const pedidos = []; pg.on('request', (rq) => { if (/^https?:/.test(rq.url()) && new URL(rq.url()).origin !== new URL(url).origin) pedidos.push(rq.url()); });
    await pg.goto(url); await pg.waitForSelector('#code'); await pg.click('#settings'); await pg.waitForSelector('#dSet[open]');
    const href = await pg.getAttribute('#descApp', 'href');
    check(/^https:\/\/github\.com\/Diego-20000\/editor-c\/releases\/latest\/download\/Editor-C-Setup\.exe$/.test(href) && await pg.isVisible('#descApp'), 'descarga: el botón apunta al instalador de la última versión');
    check((await pg.getAttribute('#descApp', 'rel')) === 'noopener' && pedidos.length === 0, 'descarga: abre aparte y no hace pedidos externos al cargar');
    await cx.close();
  }

  // 15) Nombre automático: el primer printf que dice «Ejercicio …» le pone el nombre al programa, y cambia cuando cambia ese texto
  {
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    const nombre = async () => (await pg.textContent('#pnameTxt')).trim();
    const poner = async (cod) => { await pg.fill('#code', cod); await pg.waitForTimeout(700); };
    check((await nombre()) === 'Programa 1', 'nombre: arranca como «Programa 1»');
    await poner('#include <stdio.h>\nint main() {\n    printf("\\n Ejercicio 20-a \\n");\n}\n');
    check((await nombre()) === 'Ejercicio 20-a', 'nombre: el primer printf con «Ejercicio 20-a» le pone el nombre (' + (await nombre()) + ')');
    await poner('#include <stdio.h>\nint main() {\n    printf("\\ Ejercicio 21: promedio \\n");\n}\n');
    check((await nombre()) === 'Ejercicio 21: promedio', 'nombre: cambia cuando cambia el texto del printf (' + (await nombre()) + ')');
    await poner('#include <stdio.h>\nint main() {\n    printf("Hola\\n");\n}\n');
    check((await nombre()) === 'Ejercicio 21: promedio', 'nombre: si el printf ya no dice «Ejercicio», conserva el nombre');
    await poner('#include <stdio.h>\nint main() {\n    // printf("Ejercicio 99");\n    printf("Ejemplo 3");\n}\n');
    check((await nombre()) === 'Ejemplo 3', 'nombre: ignora los comentarios y entiende «Ejemplo» (' + (await nombre()) + ')');
    // un nombre puesto a mano ya no cambia solo
    await pg.click('#pname'); await pg.waitForSelector('#dProgs[open]'); await pg.click('#plist .btn[title="Cambiar nombre"]');
    await pg.fill('#plist input', 'Mi tarea'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Escape');
    await poner('#include <stdio.h>\nint main() {\n    printf("Ejercicio 30");\n}\n');
    check((await nombre()) === 'Mi tarea', 'nombre: si lo cambió a mano, ya no cambia solo (' + (await nombre()) + ')');
    // un programa nuevo repite el título de otro: se distingue
    await pg.click('#pname'); await pg.waitForSelector('#dProgs[open]'); await pg.click('#pnew');
    await poner('#include <stdio.h>\nint main() {\n    printf("Ejercicio 30");\n}\n');
    check((await nombre()) === 'Ejercicio 30', 'nombre: un programa nuevo toma el título (' + (await nombre()) + ')');
    await pg.click('#pname'); await pg.waitForSelector('#dProgs[open]'); await pg.click('#pnew');
    await poner('#include <stdio.h>\nint main() {\n    printf("Ejercicio 30");\n}\n');
    check((await nombre()) === 'Ejercicio 30 (2)', 'nombre: si ya existe uno igual, agrega (2) (' + (await nombre()) + ')');
    await cx.close();
  }

  // 16) Una captura por prueba: vista previa con ✓/✗, nombre editable y descarga de todas juntas en un .zip
  {
    const cx = await br.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, timezoneId: 'America/Argentina/Buenos_Aires' });
    const cod = '#include <stdio.h>\nint main() {\n    int A;\n    printf("\\nEjercicio 5\\n");\n    scanf("%d", &A);\n    printf("doble: %d\\n", A * 2);\n}\n';
    const prog = { id: 'p1', name: 'Ejercicio 5', code: cod, input: '', t: Date.now(), auto: false, tests: [{ n: 'Prueba 1', i: '21' }, { n: 'Negativo', i: '-4' }, { n: 'Sin datos', i: '' }] };
    await cx.addInitScript((p) => { try { localStorage.setItem('editorc.progs', JSON.stringify([p])); localStorage.setItem('editorc.cur', p.id); } catch (e) { /* nada */ } }, prog);
    const pg = await cx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(url + '?ayuda=2'); await pg.waitForSelector('#code');
    await pg.click('#pruebas'); await pg.waitForSelector('#dPru[open]'); await pg.click('#pruCaps');
    await pg.waitForSelector('#dPruCap[open]'); await pg.waitForFunction(() => document.querySelectorAll('#pcList .pc').length === 3 && !document.getElementById('pcZip').disabled, null, { timeout: 20000 });
    const filas = await pg.evaluate(() => [...document.querySelectorAll('#pcList .pc')].map((l) => ({ w: l.querySelector('img').naturalWidth, chip: l.querySelector('.pcchip').textContent, nombre: l.querySelector('input').value })));
    check(filas.every((f) => f.w > 300), 'capturas por prueba: las 3 vistas previas se arman');
    check(/✓/.test(filas[0].chip) && /✓/.test(filas[1].chip) && /Ejercicio 5 - Negativo/.test(filas[1].nombre), 'capturas por prueba: marca ✓ y el nombre por defecto trae el programa y la prueba (' + filas[1].nombre + ')');
    await pg.fill('#pcList .pc:nth-child(1) input', 'Mi captura 1'); await pg.waitForTimeout(900);
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#pcZip')]);
    const dst = require('path').join(require('os').tmpdir(), 'pc-' + Date.now() + '.zip'); await dl.saveAs(dst);
    const r = require('child_process').execFileSync('python3', ['-I', '-c', "import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1]); print(z.testzip() is None); print('|'.join(z.namelist())); print(all(z.read(n)[:8]==b'\\x89PNG\\r\\n\\x1a\\n' for n in z.namelist()))", dst]).toString().trim().split('\n');
    require('fs').unlinkSync(dst);
    check(r[0] === 'True' && r[2] === 'True', 'capturas por prueba: el .zip es válido y todos los archivos son PNG');
    check(r[1] === 'Mi captura 1.png|Ejercicio 5 - Negativo.png|Ejercicio 5 - Sin datos.png', 'capturas por prueba: el .zip lleva los nombres elegidos (' + r[1] + ')');
    check(/Ejercicio 5 - pruebas\.zip$/.test(dl.suggestedFilename()), 'capturas por prueba: el .zip se llama como el programa (' + dl.suggestedFilename() + ')');
    check(errs.length === 0, 'capturas por prueba: consola limpia' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await cx.close();
  }

  // 17) Revisión: nombre automático más estricto, varias pestañas sin pisarse y capturas por prueba con el programa correcto
  {
    const cx = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const pg = await cx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(url); await pg.waitForSelector('#code');
    const nombre = async () => (await pg.textContent('#pnameTxt')).trim();
    const poner = async (cod) => { await pg.fill('#code', cod); await pg.waitForTimeout(700); };
    for (const txt of ['Ejecutando suma', 'Ejemplo de uso', 'Problema al leer', 'Actividad finalizada', 'Ejercito', 'Ej']) {
      await poner('#include <stdio.h>\nint main() {\n    printf("' + txt + '\\n");\n}\n');
      check((await nombre()) === 'Programa 1', 'nombre: «' + txt + '» no es un título de ejercicio (' + (await nombre()) + ')');
    }
    for (const [txt, esp] of [['Ej. 3', 'Ej. 3'], ['TP 9', 'TP 9'], ['Ejercicio N°5', 'Ejercicio N°5'], ['Problema B', 'Problema B']]) {
      await pg.evaluate(() => { document.getElementById('pnameTxt').textContent = 'Programa 1'; });
      await poner('#include <stdio.h>\nint main() {\n    printf("\\n ' + txt + ' \\n");\n}\n' + ' ');
      check((await nombre()) === esp, 'nombre: «' + txt + '» sí es un título (' + (await nombre()) + ')');
    }
    await cx.close();
    // dos pestañas: la que quedó vieja no pisa lo que guardó la otra
    const c2 = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await c2.newPage(), B = await c2.newPage();
    await A.goto(url); await A.waitForSelector('#code'); await B.goto(url); await B.waitForSelector('#code');
    await A.evaluate(() => { document.getElementById('pname').click(); }); await A.waitForSelector('#dProgs[open]'); await A.click('#pnew');
    await A.fill('#code', '#include <stdio.h>\nint main() {\n    printf("TRABAJO DE A");\n}\n'); await A.waitForTimeout(800);
    await B.evaluate(() => window.__editorc.setCode('int main() {\n}\n')); await B.waitForTimeout(800);
    await B.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await B.waitForTimeout(300);
    const guardado = await A.evaluate(() => JSON.parse(localStorage.getItem('editorc.progs')).map((p) => p.code));
    check(guardado.some((c) => /TRABAJO DE A/.test(c)) && guardado.some((c) => c === 'int main() {\n}\n'), 'varias pestañas: lo que guardó A sigue ahí después de que B escribió (' + guardado.length + ' programas)');
    // la pestaña vieja que no tocó nada no pisa el programa que la otra editó
    await A.fill('#code', '//A editó esto\n'); await A.waitForTimeout(800);
    await B.evaluate(() => { window.dispatchEvent(new Event('pagehide')); }); await B.waitForTimeout(300);
    const aun = await A.evaluate(() => JSON.parse(localStorage.getItem('editorc.progs')).some((p) => p.code === '//A editó esto\n'));
    check(aun, 'varias pestañas: una pestaña que no escribió nada no pisa lo que editó la otra');
    await c2.close();
    // capturas por prueba: si se cambia de programa mientras corren, no se abre con resultados ajenos
    const c3 = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const mk = (id, nombre, n) => ({ id, name: nombre, code: '#include <stdio.h>\nint main() {\n    printf("x");\n}\n', input: '', t: Date.now() + (id === 'a' ? 1 : 0), auto: false, tests: Array.from({ length: n }, (_, i) => ({ n: 'P' + (i + 1), i: '' })) });
    await c3.addInitScript((p) => { try { localStorage.setItem('editorc.progs', JSON.stringify(p)); localStorage.setItem('editorc.cur', 'a'); } catch (e) { /* nada */ } }, [mk('a', 'Uno', 12), mk('b', 'Dos', 2)]);
    const P = await c3.newPage(); const e3 = []; P.on('pageerror', (e) => e3.push(e.message));
    await P.goto(url); await P.waitForSelector('#code');
    await P.click('#pruebas'); await P.waitForSelector('#dPru[open]');
    // todo en el mismo instante: se pide la captura, se cierra y se abre el otro programa antes de que terminen de correr las pruebas
    await P.evaluate(() => { document.getElementById('pruCaps').click(); document.getElementById('dPru').close(); document.getElementById('pname').click(); document.querySelector('#plist li:nth-child(2) .open').click(); });
    await P.waitForTimeout(6000);
    check(!(await P.isVisible('#dPruCap[open]')) && e3.length === 0, 'capturas por prueba: al cambiar de programa a mitad no se abre con resultados de otro' + (e3.length ? ': ' + e3.join(' | ') : ''));
    // Mismo código y cantidad de pruebas, pero con otras entradas.
    const c4 = await br.newContext({ viewport: { width: 1280, height: 800 } });
    const a = mk('a', 'Uno', 1), b = mk('b', 'Dos', 1);
    a.code = b.code = '#include <stdio.h>\nint main() { int N; scanf("%d", &N); printf("%d", 2*N); }';
    a.tests[0].i = '5'; b.tests[0].i = '10';
    await c4.addInitScript((l) => { localStorage.setItem('editorc.progs', JSON.stringify(l)); localStorage.setItem('editorc.cur', 'a'); }, [a, b]);
    const Q = await c4.newPage();
    await Q.goto(url); await Q.click('#pruebas'); await Q.click('#pruRun'); await Q.waitForSelector('.pruout');
    await Q.click('#dPru [data-close]'); await Q.click('#pname'); await Q.click('#plist li:nth-child(2) .open'); await Q.click('#pruebas');
    check(await Q.inputValue('#pruList textarea') === '10' && !(await Q.$('.pruout')), 'pruebas: cambiar de programa descarta la salida del anterior');
    await Q.click('#pruRun'); await Q.waitForSelector('.pruout');
    check((await Q.textContent('.pruout')).endsWith('20'), 'pruebas: se usa la entrada del segundo programa');
    // Una respuesta tardía tampoco sirve si cambió la entrada durante la ejecución.
    await Q.evaluate(() => {
      document.getElementById('pruRun').click();
      const entrada = document.querySelector('#pruList textarea');
      entrada.value = '12'; entrada.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await Q.waitForTimeout(500);
    check(!(await Q.$('.pruout')) && await Q.isEnabled('#pruRun'), 'pruebas: una salida anterior no vuelve tras editar la entrada');
    await c4.close();
    await c3.close();
  }

  // 18) Revisión visual: la barra no desaparece al tocar «Pasar a otro dispositivo» (archivo suelto), botones de los diálogos a la vista en 1024x600 y filas de Ajustes sin cortar en el celular
  {
    let cx = await br.newContext({ viewport: { width: 1366, height: 768 } }); let pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code'); await pg.click('#enlace'); await pg.waitForTimeout(400);
    if (!url.startsWith('file:')) { await pg.waitForSelector('#dEnlace[open]'); await pg.keyboard.press('Escape'); }
    check(await pg.isVisible('#pname') && await pg.isVisible('#settings'), 'barra: sigue visible después de tocar «Pasar a otro dispositivo»');
    await pg.click('#avisar'); await pg.waitForSelector('dialog[open]'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    check(await pg.isVisible('#pname'), 'barra: sigue visible después de «Avisar a Diego»');
    await cx.close();
    cx = await br.newContext({ viewport: { width: 1024, height: 600 } }); pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    for (const [id, nombre] of [['#shot', 'Captura'], ['#avisar', 'Avisar a Diego'], ['#exBtn', 'Ejemplos'], ['#pruebas', 'Pruebas']]) {
      if (await pg.evaluate(() => !document.getElementById('more').open)) await pg.click('#more summary');
      await pg.click(id); await pg.waitForSelector('dialog[open]'); await pg.waitForTimeout(600);
      const ok2 = await pg.evaluate(() => { const b = document.querySelector('dialog[open] > .drow:last-of-type .btn'); if (!b) return false; const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; });
      check(ok2, 'diálogo ' + nombre + ' (1024x600): los botones de abajo se ven sin desplazar');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(250);
    }
    await cx.close();
    cx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code'); await pg.click('#more summary'); await pg.click('#settings'); await pg.waitForSelector('#dSet[open]');
    const cortadas = await pg.evaluate(() => [...document.querySelectorAll('#dSet label.chk')].filter((l) => l.offsetParent).filter((l) => { const rg = document.createRange(); rg.selectNodeContents(l); const t = [...rg.getClientRects()].some((r) => r.left < l.getBoundingClientRect().left - 1 || r.right > l.getBoundingClientRect().right + 1); return t; }).map((l) => l.textContent.trim().slice(0, 30)));
    check(cortadas.length === 0, 'ajustes (celular): ninguna fila con interruptor queda cortada' + (cortadas.length ? ': ' + cortadas.join(' | ') : ''));
    await cx.close();
  }

  // 17) accesibilidad: el teclado no queda atrapado en el editor (Esc y luego Tab sale; Tab solo inserta espacios)
  {
    const cx = await br.newContext({ viewport: { width: 1366, height: 768 } }); const pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.click('#code'); await pg.keyboard.press('Control+End');
    const antes = (await pg.inputValue('#code')).length;
    await pg.keyboard.press('Tab');
    check((await pg.evaluate(() => document.activeElement.id)) === 'code' && (await pg.inputValue('#code')).length > antes, 'teclado: Tab dentro del editor inserta espacios y el foco se queda');
    await pg.keyboard.press('Escape'); await pg.keyboard.press('Tab');
    check((await pg.evaluate(() => document.activeElement.id)) !== 'code', 'teclado: Esc y luego Tab saca el foco del editor');
    await pg.click('#code'); await pg.keyboard.press('Escape'); await pg.keyboard.press('a'); await pg.keyboard.press('Tab');
    check((await pg.evaluate(() => document.activeElement.id)) === 'code', 'teclado: si después de Esc se escribe otra tecla, Tab vuelve a insertar espacios');
    await cx.close();
  }

  // 18) «Avisar a Diego» sigue sirviendo si el navegador no deja guardar (poco espacio, modo privado)
  {
    const cx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const pg = await cx.newPage();
    await pg.addInitScript(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'editor-c-casos') throw new Error('QuotaExceededError'); return s.call(this, k, v); }; });
    await pg.goto(url); await pg.waitForSelector('#code');
    await pg.fill('#code', '#include <stdio.h>\nint main() {\n    int A;\n    printf("hola");\n}\n');
    await pg.evaluate(() => { document.getElementById('more').open = true; document.getElementById('avisar').click(); }); await pg.waitForSelector('#dCasos[open]');
    check(await pg.isVisible('#cMail') && (await pg.evaluate(() => document.querySelectorAll('#cList li').length)) === 1, 'avisar: sin poder guardar en el navegador, el caso igual se puede enviar');
    check(/no dejó guardar/.test(await pg.textContent('#cNota')), 'avisar: explica que el caso no quedó guardado');
    await pg.fill('#cNota2', 'prueba'); check(/prueba/.test(await pg.textContent('#cPrev')), 'avisar: la nota escrita aparece en la vista previa');
    await cx.close();
  }

  // 19) Un bloqueador de anuncios (Brave) frenaba assets/compartir.js por el nombre: «Avisar a Diego» quedaba vacío y sin botón.
  //     Ahora el archivo se llama casos.js y, si igual falta una parte, el editor lo dice.
  {
    const cx = await br.newContext({ viewport: { width: 1366, height: 768 } }); const pg = await cx.newPage();
    check(!/assets\/compartir/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8')), 'bloqueador: el sitio ya no carga un archivo llamado compartir.js');
    await pg.route(/casos\.js/, (r) => r.abort());
    await pg.goto(url); await pg.waitForSelector('#code'); await pg.waitForTimeout(300);
    check(/no se cargó \(«Avisar a Diego»\)/.test(await pg.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; })), 'bloqueador: avisa qué parte del editor no se cargó');
    await pg.click('#avisar'); await pg.waitForSelector('#dCasos[open]');
    check(/bloqueador de anuncios/.test(await pg.textContent('#cVacio')) && await pg.isVisible('#cVacio'), 'bloqueador: «Avisar a Diego» explica por qué no puede armar el caso');
    await cx.close();
  }

  // 19) aviso visible de que el editor es para aprender lo básico de C (escritorio y celular, sin desbordar)
  for (const [lab, opt] of [['escritorio', { viewport: { width: 1366, height: 768 } }], ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const cx = await br.newContext(opt); const pg = await cx.newPage();
    await pg.goto(url); await pg.waitForSelector('#code');
    const r = await pg.evaluate(() => { const n = document.querySelector('.nivel'); return { vis: !!n && n.offsetParent !== null, txt: n ? n.innerText : '', sw: document.documentElement.scrollWidth, iw: innerWidth }; });
    check(r.vis && /básico/i.test(r.txt), 'aviso «C básico» visible arriba (' + lab + '): «' + r.txt + '»');
    check(r.sw <= r.iw, 'aviso «C básico» no desborda la pantalla (' + lab + ')');
    await cx.close();
  }

  await br.close();
  console.log(ok + ' ok, ' + fallas + ' fallas');
  process.exit(fallas ? 1 : 0);
})();
