// Arma docs/identidad/index.html: una sola página, sin red, con el logo en todas sus variantes, la construcción, la paleta (leída de
// src/app.css, así no puede quedar desactualizada), la tipografía, los íconos, ejemplos de uso y la guía.
const fs = require('fs'), path = require('path');
module.exports = function ({ OUT, COL, ICONOS, sprite, M, FONDO_APP }) {
  const ROOT = path.join(OUT, '..', '..');
  const rd = (f) => fs.readFileSync(path.join(OUT, f), 'utf8').replace(/<\?xml[^>]*>\s*/, '');
  const inline = (f, cls, extra) => rd(f).replace('<svg ', '<svg class="' + (cls || '') + '" ' + (extra || '')).trim();
  const css = fs.readFileSync(path.join(ROOT, 'src', 'app.css'), 'utf8');
  const tokens = (re) => { const m = css.match(re); const o = {}; (m ? m[1] : '').replace(/--([\w-]+):\s*([^;]+);/g, (x, k, v) => { o[k] = v.trim(); }); return o; };
  const L = tokens(/^:root \{([^}]*)\}/m), D = tokens(/:root\[data-theme="dark"\] \{([^}]*)\}/);
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const fmt = (n) => n.toFixed(1).replace('.', ',');
  const sync = (L.accent === COL.claro.acento && D.accent === COL.oscuro.acento && L.text === COL.claro.tinta && D.text === COL.oscuro.tinta);
  if (!sync) console.warn('aviso: los colores de la marca (tools/generar-identidad.js) no coinciden con --accent/--text de src/app.css');

  const filas = (T, etiqueta) => [
    ['text', 'Texto', 'panel'], ['muted', 'Texto secundario', 'panel'], ['accent', 'Acento', 'panel'], ['danger', 'Error', 'panel'], ['warn', 'Aviso', 'panel'], ['ok', 'Correcto', 'panel'],
    ['kw', 'Código: palabras de control', 'panel'], ['ty', 'Código: tipos', 'panel'], ['st', 'Código: cadenas', 'panel'], ['nu', 'Código: números', 'panel'], ['fn', 'Código: funciones', 'panel'], ['pp', 'Código: #include', 'panel'], ['co', 'Código: comentarios', 'panel'], ['gut', 'Números de línea', 'panel'], ['lineS', 'Borde de campos (mínimo 3:1)', 'panel']
  ].map(([k, n, bg]) => { const r = cr(T[k], T[bg]); const min = k === 'lineS' ? 3 : 4.5; return `<tr><td><i class="sw" style="background:${T[k]}"></i></td><td>${n}<br><code>--${k}</code></td><td><code>${T[k]}</code></td><td class="${r >= min ? 'okc' : 'malc'}">${fmt(r)} : 1</td></tr>`; }).join('');
  const sup = (T) => [['bg', 'Fondo de la página'], ['panel', 'Superficie (hojas, listas)'], ['panel2', 'Superficie secundaria']].map(([k, n]) => `<tr><td><i class="sw" style="background:${T[k]}"></i></td><td>${n}<br><code>--${k}</code></td><td><code>${T[k]}</code></td><td>—</td></tr>`).join('');
  const tabla = (T, t) => `<div class="tbl"><h4>${t}</h4><table><thead><tr><th></th><th>Uso</th><th>Valor</th><th>Contraste sobre la superficie</th></tr></thead><tbody>${sup(T)}${filas(T)}<tr><td><i class="sw" style="background:${T.accent}"></i></td><td>Texto del botón primario<br><code>--accent-ink</code> sobre <code>--accent</code></td><td><code>${T['accent-ink']}</code></td><td class="okc">${fmt(cr(T['accent-ink'], T.accent))} : 1</td></tr></tbody></table></div>`;

  const iconos = ICONOS.map(([id, n, uso]) => `<figure><svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg><figcaption><b>${n}</b><span>${uso}</span></figcaption></figure>`).join('');
  // construcción: símbolo sobre grilla de 8 con las cotas
  const grilla = (() => {
    let g = '';
    for (let x = 0; x <= 64; x += 8) g += `<path d="M${x} 0V64" stroke="#8a8a91" stroke-width=".25" opacity=".6"/>`;
    for (let y = 0; y <= 64; y += 8) g += `<path d="M0 ${y}H64" stroke="#8a8a91" stroke-width=".25" opacity=".6"/>`;
    const R = '#c2261b', l = (d) => `<path d="${d}" stroke="${R}" stroke-width=".35" stroke-dasharray="1 .8" fill="none"/>`;
    const cota = l('M4 13H60M4 51H60') + l('M12 4V60M52 4V60') + l('M20.2 20.8H43.8M20.2 43.2H43.8') + `<circle cx="32" cy="32" r=".9" fill="${R}"/>`;
    return `<svg viewBox="0 0 64 64" class="constr" role="img" aria-label="Construcción del símbolo sobre una grilla de 8 unidades"><rect width="64" height="64" fill="#fff"/>${g}<g opacity=".9">${M.simbolo('#0b0b0c', '#ffffff')}</g>${cota}</svg>`;
  })();
  const seguro = `<svg viewBox="0 0 512 512" class="app" role="img" aria-label="Ícono maskable con la zona segura"><image href="data:image/svg+xml;base64,${Buffer.from(rd('app-icono-maskable.svg')).toString('base64')}" width="512" height="512"/><circle cx="256" cy="256" r="204.8" fill="none" stroke="${COL.oscuro.acento}" stroke-width="3" stroke-dasharray="10 8"/></svg>`;
  const img = (f) => 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync(path.join(OUT, f))).toString('base64');
  const png = (f) => { try { return 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, 'app', f)).toString('base64'); } catch (e) { return ''; } };

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Identidad de Editor C</title>
<style>
:root{--bg:${L.bg};--panel:${L.panel};--panel2:${L.panel2};--text:${L.text};--muted:${L.muted};--accent:${L.accent};--line:${L.line};--lineS:${L.lineS};--danger:${L.danger};--warn:${L.warn};--ok:${L.ok};--fill:${L.fill};--mono:${L.mono};--ui:${L.ui};--accent-ink:${L['accent-ink']}}
@media (prefers-color-scheme:dark){:root{--bg:${D.bg};--panel:${D.panel};--panel2:${D.panel2};--text:${D.text};--muted:${D.muted};--accent:${D.accent};--line:${D.line};--lineS:${D.lineS};--danger:${D.danger};--warn:${D.warn};--ok:${D.ok};--fill:${D.fill};--accent-ink:${D['accent-ink']}}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.55 var(--ui)}
main{max-width:980px;margin:0 auto;padding:32px 16px 72px}
h1{font-size:40px;line-height:1.1;letter-spacing:-.02em;margin:24px 0 8px}h2{font-size:28px;letter-spacing:-.02em;margin:56px 0 6px}h3{font-size:18px;margin:28px 0 6px}h4{font-size:15px;margin:0 0 8px}
p{margin:8px 0;max-width:68ch}.mut{color:var(--muted)}code{font:13px var(--mono);background:var(--fill);padding:1px 6px;border-radius:6px}
.hero{display:flex;gap:24px;align-items:center;flex-wrap:wrap}.hero svg{height:96px;width:auto}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.cell{border-radius:14px;padding:24px;display:grid;place-items:center;min-height:150px;box-shadow:0 0 0 1px var(--line)}.cell svg{max-width:100%;height:auto}.cell small{display:block;margin-top:10px;font-size:13px;opacity:.8;text-align:center}
.cl{background:#fff;color:#1c1c1e}.os{background:#141517;color:#f2f2f4}.ac{background:${L.accent};color:#fff}.mo{background:#e9e9ec;color:#1c1c1e}
.sw{display:inline-block;width:28px;height:28px;border-radius:8px;box-shadow:0 0 0 1px var(--line)}
table{width:100%;border-collapse:collapse;font-size:14px;background:var(--panel);border-radius:12px;overflow:hidden}th{font-size:13px;text-align:left;color:var(--muted);padding:8px 12px}td{padding:8px 12px;border-top:1px solid var(--line);vertical-align:middle}
.okc{color:var(--ok);font-weight:600}.malc{color:var(--danger);font-weight:700}
.tbls{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:16px}@media(max-width:480px){.tbls{grid-template-columns:1fr}}
.icons{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.icons figure{margin:0;background:var(--panel);border-radius:12px;padding:14px;display:flex;gap:12px;align-items:center}
.icons figcaption{display:grid;font-size:14px;line-height:1.25}.icons figcaption span{color:var(--muted);font-size:13px}
.i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none;color:var(--accent)}
.constr{width:min(100%,420px);border-radius:14px;box-shadow:0 0 0 1px var(--line)}.app{width:160px;border-radius:14px}
.row{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
.ui{background:var(--panel);border-radius:14px;padding:16px;box-shadow:0 0 0 1px var(--line);display:grid;gap:12px;min-width:260px;flex:1 1 280px}
.btn{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px;border:0;border-radius:10px;background:var(--fill);color:var(--text);font:600 15px var(--ui)}.btn.p{background:var(--accent);color:var(--accent-ink)}.btn.d{color:var(--danger)}
.seg{display:flex;padding:2px;gap:2px;border-radius:9px;background:var(--fill)}.seg span{flex:1;text-align:center;padding:7px 4px;border-radius:7px;font-size:14px}.seg .on{background:var(--panel);font-weight:650;box-shadow:0 0 0 1px var(--line)}
.sw2{width:51px;height:31px;border-radius:16px;background:var(--accent);position:relative;flex:none}.sw2::after{content:"";position:absolute;top:3px;left:23px;width:25px;height:25px;border-radius:50%;background:#fff}
.lst{border-radius:12px;background:var(--panel2);overflow:hidden}.lst div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;min-height:48px}.lst div+div{border-top:1px solid var(--line)}
.est{display:flex;gap:8px;align-items:center;font-weight:600;font-size:14px}.est.e{color:var(--danger)}.est.w{color:var(--warn)}.est.k{color:var(--ok)}
.dont{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.dont figure{margin:0}.dont .cell{min-height:120px;position:relative}.dont figcaption{font-size:14px;margin-top:6px;color:var(--muted)}
.x::after{content:"";position:absolute;inset:0;background:linear-gradient(to top right,transparent calc(50% - 1px),${L.danger} 50%,transparent calc(50% + 1px));border-radius:14px}
.clear{outline:1px dashed ${L.accent};outline-offset:0;padding:21px;display:inline-block;background:#fff;border-radius:2px}
.clear svg{display:block;height:46px;width:auto;outline:1px solid rgba(10,117,128,.35)}
.type{background:var(--panel);border-radius:14px;padding:20px;box-shadow:0 0 0 1px var(--line)}.type .ui-s{font:700 34px/1.15 var(--ui);letter-spacing:-.02em}.type pre{margin:10px 0 0;font:15px/1.5 var(--mono);white-space:pre-wrap}
</style></head><body>
${sprite}
<main>
<div class="hero">${inline('simbolo.svg', '', 'style="height:88px;width:88px"')}<div><h1>Identidad de Editor C</h1><p class="mut">Logo, color, tipografía y íconos del editor. Todo se dibujó a mano en SVG, sin bibliotecas ni fuentes descargadas; esta página funciona sin conexión.</p></div></div>

<h2>La idea</h2>
<p><b>Solo letras, en blanco y negro.</b> El nombre «Editor C» va escrito parejo, sin destacar la C y sin ícono al lado: en la barra del editor alcanza con el nombre. Para los lugares donde no entra el nombre (la pestaña, la app instalada, la barra de tareas) está el símbolo <b>{C}</b>: la C entre llaves, como un bloque de código. Dice «programas en C» sin palabras y se lee a 16 px.</p>
<p>Se eligió el 09/12/2026. Antes el logo era una C con el cursor de texto, en turquesa. Las ideas probadas están en la hoja de abajo; además se descartaron «EC», «editor.c» y la C dentro de un bloque. Sirve para una familia: {C++}, {Py}, {JS}, con 1 o 2 letras entre las llaves.</p>
<img src="${img('exploracion.svg')}" alt="Ideas de logo probadas: {C} (elegida), C con cursor (la anterior), C de lazo N-S, C con el triángulo de ejecutar y C con punto y coma" style="width:100%;max-width:1020px;border-radius:14px">

<h2>Construcción</h2>
<div class="row"><div>${grilla}</div><div style="flex:1 1 280px">
<p>Grilla de 64 × 64:</p>
<ul><li>Las <b>llaves</b> son rectas, de trazo 5 con puntas cuadradas: van de y 13 a y 51 (líneas rojas de arriba y abajo), con el pico hacia afuera en y 32 y el borde exterior en x 12 y x 52.</li>
<li>La <b>C</b> es la de Inter Bold, centrada en (32, 32) y de 22,4 de alto. Entre cada llave y la C quedan ≈ 3 de aire: a 16 px no se pegan.</li>
<li>El <b>cuadrado</b> tiene puntas de radio 14 (22 %). En el ícono «maskable» llega al borde y el contenido se achica al 75 %.</li>
<li>El <b>nombre</b> es «Editor C» en Inter Medium, convertido en trazos: no depende de ninguna fuente.</li></ul>
<p class="mut">Los trazos viven en <code>tools/identidad/marca.js</code>; <code>node tools/generar-identidad.js</code> regenera todos los SVG. Inter: SIL Open Font License 1.1.</p></div></div>

<h2>Variantes</h2>
<div class="grid">
<div class="cell cl">${inline('simbolo.svg', '', 'style="height:72px"')}<small>Símbolo</small></div>
<div class="cell os">${inline('simbolo-oscuro.svg', '', 'style="height:72px"')}<small>Símbolo, para fondo oscuro</small></div>
<div class="cell mo">${inline('simbolo-mono.svg', '', 'style="height:72px"')}<small>Sin cuadrado (usa el color del texto)</small></div>
<div class="cell os">${inline('simbolo-mono-blanco.svg', '', 'style="height:72px"')}<small>Sin cuadrado, blanco</small></div>
</div>
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:12px">
<div class="cell cl">${inline('nombre-horizontal.svg', '', 'style="width:100%;max-width:300px"')}<small>Nombre horizontal</small></div>
<div class="cell os">${inline('nombre-horizontal-oscuro.svg', '', 'style="width:100%;max-width:300px"')}<small>Nombre horizontal, fondo oscuro</small></div>
<div class="cell mo">${inline('nombre-horizontal-mono.svg', '', 'style="width:100%;max-width:300px"')}<small>Nombre horizontal, monocromo</small></div>
<div class="cell cl">${inline('nombre-apilado.svg', '', 'style="height:150px"')}<small>Nombre apilado</small></div>
<div class="cell os">${inline('nombre-apilado-oscuro.svg', '', 'style="height:150px"')}<small>Nombre apilado, fondo oscuro</small></div>
<div class="cell mo">${inline('nombre-apilado-mono.svg', '', 'style="height:150px"')}<small>Nombre apilado, monocromo</small></div>
</div>
<p class="mut">Archivos: <code>simbolo*.svg</code>, <code>nombre-horizontal*.svg</code>, <code>nombre-apilado*.svg</code> en esta misma carpeta.</p>

<h2>Ícono de la app y favicon</h2>
<div class="row">
<div><img class="app" src="${img('app-icono.svg')}" alt="Ícono de la app"><p class="mut">Ícono «any» (192 y 512 px)</p></div>
<div>${seguro}<p class="mut">«Maskable»: el símbolo queda dentro del círculo seguro (radio 40 %)</p></div>
<div><img src="${png('apple-touch-icon.png')}" width="90" height="90" alt="apple-touch-icon" style="border-radius:20px;display:block"><p class="mut">apple-touch-icon 180 px</p></div>
<div style="background:#fff;padding:16px;border-radius:14px;box-shadow:0 0 0 1px var(--line)"><img src="${png('favicon-16.png')}" width="16" height="16" alt=""> <img src="${png('favicon-32.png')}" width="32" height="32" alt=""> <img src="${png('favicon-48.png')}" width="48" height="48" alt=""><p style="color:#66666d;font-size:13px;margin:6px 0 0">favicon 16, 32 y 48 px (el SVG se invierte en pestañas oscuras)</p></div>
<div><img src="${png('splash-claro.png')}" height="170" alt="Pantalla de inicio" style="border-radius:12px;box-shadow:0 0 0 1px var(--line)"> <img src="${png('splash-oscuro.png')}" height="170" alt="Pantalla de inicio oscura" style="border-radius:12px;box-shadow:0 0 0 1px var(--line)"><p class="mut">Pantalla de inicio de iPhone (claro y oscuro). En Android la arma el sistema con el ícono y <code>background_color</code>.</p></div>
</div>
<p>El fondo del ícono es negro <code>${FONDO_APP}</code> y las llaves y la C van en blanco. El manifest declara <code>background_color: ${FONDO_APP}</code> (igual al ícono, para que no haya salto al abrir) y <code>theme_color: #141517</code>; en la página hay dos <code>&lt;meta name="theme-color"&gt;</code>, una para cada modo.</p>

<h2>Color</h2>
<p>La marca es en blanco y negro. La interfaz usa neutros grises y un solo color de acento: un verde azulado (turquesa petróleo) que no se parece a ningún estado. Rojo, ámbar y verde se reservan para error, aviso y correcto, y nunca van solos: siempre llevan un ícono de forma distinta (círculo con cruz, triángulo, círculo con tilde) y un texto.</p>
<div class="tbls">${tabla(L, 'Claro')}${tabla(D, 'Oscuro')}</div>
<p class="mut">Contrastes calculados con la fórmula de WCAG 2.1. Mínimo 4,5 : 1 para texto y 3 : 1 para bordes de campos; <code>node tools/ui-smoke.js</code> los vuelve a verificar en los tres temas.</p>

<h2>Tipografía</h2>
<div class="type"><div class="ui-s">Escribí, ejecutá, probá</div><p class="mut" style="margin-top:6px">Interfaz: <code>${L.ui.replace(/"/g, '&quot;')}</code></p>
<pre>#include &lt;stdio.h&gt;
int main() { printf("Hola\\n"); return 0; }</pre><p class="mut" style="margin-top:6px">Código y consola: <code>${L.mono.replace(/"/g, '&quot;')}</code></p></div>
<p>Solo fuentes del sistema (San Francisco en iPhone y Mac, Segoe UI en Windows, Roboto en Android): no se descarga nada. Escala: 13 (notas y rótulos de grupo), 15–16 (cuerpo y controles), 18 (título de barra), 26–28 (título de hoja). Pesos 400, 500, 600 y 700. El nombre «Editor C» del logo no se escribe con una fuente: son trazos sacados de Inter Medium.</p>

<h2>Íconos de la interfaz</h2>
<p>Grilla de 24 px, zona viva de 18 px, trazo de 1,75 px, extremos y uniones redondos, esquinas de radio 2,5. Rellenos solo en ejecutar, detener y el primer escalón de «pista». Sprite en <code>iconos.svg</code>.</p>
<div class="icons">${iconos}</div>

<h2>Ejemplos de uso</h2>
<div class="row">
<div class="ui"><h4>Botones</h4><div style="display:flex;gap:8px;flex-wrap:wrap"><span class="btn p"><svg class="i" style="color:inherit"><use href="#i-ejecutar"/></svg>Ejecutar</span><span class="btn"><svg class="i"><use href="#i-captura"/></svg>Captura</span><span class="btn d"><svg class="i" style="color:inherit"><use href="#i-detener"/></svg>Detener</span></div>
<h4>Selector segmentado</h4><div class="seg"><span>Automático</span><span class="on">Claro</span><span>Oscuro</span></div>
<h4>Estados</h4><div class="est e"><svg class="i" style="color:inherit"><use href="#i-error"/></svg>Error · línea 3</div><div class="est w"><svg class="i" style="color:inherit"><use href="#i-aviso"/></svg>Aviso · línea 7</div><div class="est k"><svg class="i" style="color:inherit"><use href="#i-ok"/></svg>Terminó (código 0)</div></div>
<div class="ui"><h4>Lista agrupada</h4><div class="lst"><div><span>Mostrar espacios</span><span class="sw2" style="background:var(--fill);box-shadow:inset 0 0 0 1px var(--lineS)"><i style="position:absolute;top:3px;left:3px;width:25px;height:25px;border-radius:50%;background:var(--lineS)"></i></span></div><div><span>Cerrar solo llaves y comillas</span><span class="sw2"></span></div><div><span>Programas</span><svg class="i" style="color:var(--muted)"><use href="#i-derecha"/></svg></div></div></div>
</div>

<h2>Guía de uso</h2>
<h3>Margen mínimo</h3>
<p>Alrededor del símbolo queda libre, como mínimo, un cuarto de su lado (en el de 64 px son 16 px). Alrededor del nombre, el alto de su «E».</p>
<div class="clear">${inline('simbolo.svg', '', 'style="height:64px;width:64px"')}</div>
<h3>Tamaños mínimos</h3>
<ul><li>Símbolo: <b>16 px</b> en pantalla y <b>6 mm</b> impreso.</li>
<li>Nombre: <b>64 px</b> de ancho en pantalla y <b>18 mm</b> impreso. Por debajo de eso, usar el símbolo.</li></ul>
<h3>Qué no hacer</h3>
<div class="dont">
<figure><div class="cell cl x">${inline('simbolo.svg', '', 'style="height:64px;width:64px;transform:scaleX(1.5)"')}<small></small></div><figcaption>No estirar ni deformar.</figcaption></figure>
<figure><div class="cell cl x"><svg viewBox="0 0 64 64" style="height:64px">${M.simbolo('#0a7580', '#ffffff')}</svg></div><figcaption>No ponerle color: la marca es en blanco y negro.</figcaption></figure>
<figure><div class="cell cl x"><svg viewBox="${M.VB_NOMBRE}" style="height:28px">${M.nombreG('#0b0b0c')}</svg><svg viewBox="0 0 64 64" style="height:40px;margin-left:8px">${M.simbolo('#0b0b0c', '#ffffff')}</svg></div><figcaption>No poner el símbolo al lado del nombre: la C quedaría repetida.</figcaption></figure>
<figure><div class="cell cl x"><span style="font:800 40px var(--ui);color:#1c1c1e">Editor <span style="background:#0b0b0c;color:#fff;padding:0 6px;border-radius:8px">C</span></span></div><figcaption>No destacar la C del nombre ni escribirlo con otra fuente: usar los SVG.</figcaption></figure>
<figure><div class="cell cl x" style="background:linear-gradient(135deg,#7c5cff,#2fb7ff)">${inline('simbolo.svg', '', 'style="height:64px;width:64px"')}</div><figcaption>Sin degradados, sombras, brillos ni efectos; ni sobre fondos con degradado o fotos.</figcaption></figure>
</div>
<h3>Qué no entra en la interfaz</h3>
<p>Sin emoji, sin íconos de chispa, estrella o varita, sin tarjetas iguales en grilla con ícono, título y descripción, sin degradados ni cristal esmerilado, sin ilustraciones genéricas, sin textos grises diminutos (el mínimo es 13 px y 4,5 : 1). Los controles se reconocen por su forma y su texto, no solo por el color.</p>
</main></body></html>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
};
