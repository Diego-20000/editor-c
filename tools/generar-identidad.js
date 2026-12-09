// Genera la identidad visual de «Editor C» a partir de código (sin descargar nada, solo node):
//   docs/identidad/*.svg      símbolo, nombre (horizontal y apilado), monocromo, fondo oscuro, ícono de app, favicon, íconos de la interfaz, exploración
//   docs/identidad/index.html página de identidad (autocontenida, sin red)
// Los PNG, el .ico y la pantalla de inicio salen de tools/generar-iconos.js (necesita Chromium de Playwright para dibujar los SVG).
// Uso: node tools/generar-identidad.js
const fs = require('fs'), path = require('path');
const M = require('./identidad/marca.js');
const ICONOS = require('./identidad/iconos.js');
const OUT = path.join(__dirname, '..', 'docs', 'identidad');
fs.mkdirSync(OUT, { recursive: true });
const W = (f, s) => { fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true }); fs.writeFileSync(path.join(OUT, f), s); };
const { f, NEGRO, BLANCO } = M;

// colores de la interfaz (los mismos valores que --accent y --text de src/app.css; la página de identidad los lee de ahí y avisa si no coinciden).
// La marca es en blanco y negro (desde el 09/12/2026): el acento queda solo para la interfaz.
const COL = {
  claro: { tinta: '#1c1c1e', acento: '#0a7580' },
  oscuro: { tinta: '#f2f2f4', acento: '#3cc4cd' }
};
const FONDO_APP = NEGRO;   // fondo del ícono de la app

const SVG = (vb, body, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra || ''}>${body}</svg>\n`;
const TIT = (t) => `<title>${t}</title>`;

// ---- símbolo {C}: cuadrado negro con llaves y C blancas; en fondo oscuro, al revés ----
W('simbolo.svg', SVG('0 0 64 64', TIT('Editor C') + M.simbolo(NEGRO, BLANCO), 'role="img"'));
W('simbolo-oscuro.svg', SVG('0 0 64 64', TIT('Editor C') + M.simbolo(BLANCO, NEGRO), 'role="img"'));
// sin cuadrado: llaves y C solas (para sellos o impresiones de un color)
W('simbolo-mono.svg', SVG('9.5 10.5 45 43', TIT('Editor C') + M.simboloG('currentColor'), 'role="img"'));
W('simbolo-mono-blanco.svg', SVG('9.5 10.5 45 43', TIT('Editor C') + M.simboloG(BLANCO), 'role="img"'));

// ---- nombre: «Editor C» parejo, sin ícono al lado (es el que va en la barra del editor) ----
const horizW = M.NOMBRE_CAJA[2] - M.NOMBRE_CAJA[0];
W('nombre-horizontal.svg', SVG(M.VB_NOMBRE, TIT('Editor C') + M.nombreG(NEGRO), 'role="img"'));
W('nombre-horizontal-oscuro.svg', SVG(M.VB_NOMBRE, TIT('Editor C') + M.nombreG(BLANCO), 'role="img"'));
W('nombre-horizontal-mono.svg', SVG(M.VB_NOMBRE, TIT('Editor C') + M.nombreG('currentColor'), 'role="img"'));

// ---- nombre apilado: el símbolo arriba y el nombre debajo (para portadas, la pantalla «Acerca de», impresos) ----
{
  const anchoN = 3638.3, altoN = 768, escN = 150 / anchoN;   // el nombre ocupa 150 de ancho
  const lado = 96, gap = 18, W2 = 150, H2 = lado + gap + altoN * escN;
  const apilado = (fondo, tinta, letras) => SVG(`0 0 ${W2} ${f(H2)}`, TIT('Editor C') +
    `<g transform="translate(${f((W2 - lado) / 2)} 0) scale(${f(lado / 64)})">${M.simbolo(fondo, tinta)}</g>` +
    `<g transform="translate(${f(-M.NOMBRE_CAJA[0] * escN)} ${f(lado + gap - M.NOMBRE_CAJA[1] * escN)}) scale(${f(escN)})">${M.nombreG(letras)}</g>`, 'role="img"');
  W('nombre-apilado.svg', apilado(NEGRO, BLANCO, NEGRO));
  W('nombre-apilado-oscuro.svg', apilado(BLANCO, NEGRO, BLANCO));
  W('nombre-apilado-mono.svg', apilado('currentColor', BLANCO, 'currentColor'));
}

// ---- ícono de la app: cuadrado negro de puntas redondeadas con el símbolo ----
{
  // «any»: esquinas de radio 22,5 % (como las de iOS, sin copiar la curva exacta)
  W('app-icono.svg', SVG('0 0 512 512', TIT('Editor C') + `<g transform="scale(8)">${M.simbolo(FONDO_APP, BLANCO, 14.4)}</g>`, 'role="img"'));
  // «maskable»: sin esquinas, el fondo llega al borde; el símbolo se achica (75 %) para caber en el círculo seguro (radio 40 % = 204,8 px)
  W('app-icono-maskable.svg', SVG('0 0 512 512', TIT('Editor C') + `<rect width="512" height="512" fill="${FONDO_APP}"/><g transform="translate(64 64) scale(6)">${M.simboloG(BLANCO)}</g>`, 'role="img"'));
  // pantalla de inicio (claro y oscuro): el símbolo centrado
  const spl = (bg, fondo, tinta) => SVG('0 0 390 844', `<rect width="390" height="844" fill="${bg}"/><g transform="translate(147 332) scale(1.5)">${M.simbolo(fondo, tinta)}</g>`);
  W('pantalla-inicio.svg', spl('#f2f2f4', NEGRO, BLANCO));
  W('pantalla-inicio-oscura.svg', spl('#141517', BLANCO, NEGRO));
}

// ---- favicon: el símbolo; en pestañas oscuras se invierte (cuadrado blanco, llaves y C negras) ----
W('favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>@media (prefers-color-scheme:dark){.f{fill:${BLANCO}}.t [stroke]{stroke:${NEGRO}}.t path:not([stroke]){fill:${NEGRO}}}</style>` +
  `<rect class="f" width="64" height="64" rx="${M.RADIO}" fill="${NEGRO}"/><g class="t">${M.simboloG(BLANCO)}</g></svg>\n`);

// ---- íconos de la interfaz ----
const sprite = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
  ICONOS.map(([id, , , body]) => `<symbol id="i-${id}" viewBox="0 0 24 24">${body}</symbol>`).join('') + '</svg>\n';
W('iconos.svg', sprite);

// ---- ideas probadas (hoja de exploración) ----
{
  const t = (c, w) => `fill="none" stroke="${c}" stroke-width="${w || 7}" stroke-linecap="round" stroke-linejoin="round"`;
  const N = NEGRO, A = '#0a7580';
  const ideas = [
    ['{C} · llaves', 'ELEGIDA', M.simbolo(N, BLANCO)],
    ['C con cursor', 'la anterior', `<path d="M42.79 18.21A19.5 19.5 0 1 0 42.79 45.79" ${t(N)}/><path d="M54 18.21V45.79" ${t(A)}/>`],
    ['C de lazo N-S', 'descartada', `<path d="M14 13h36v9H23v20h27v9H14z" fill="${N}"/><rect x="29" y="27.2" width="18.5" height="9.6" rx="2" fill="none" stroke="${A}" stroke-width="3"/>`],
    ['C con «ejecutar»', 'descartada', `<path d="M38.75 21.75A14.5 14.5 0 1 0 38.75 42.25" ${t(N, 8.5)}/><path d="M45.5 26.5V37.5L55 32Z" fill="${A}" stroke="${A}" stroke-width="2.6" stroke-linejoin="round"/>`],
    ['C;', 'descartada', `<path d="M35 20A13 13 0 1 0 35 44" ${t(N, 8)}/><circle cx="45.5" cy="25.5" r="4.4" fill="${A}"/><circle cx="45.5" cy="38.5" r="4.4" fill="${A}"/>`]
  ];
  const body = ideas.map(([n, e, g], i) => `<g transform="translate(${i * 200 + 20} 20)"><rect width="160" height="160" rx="26" fill="#fff" stroke="#d0d0d6"/><g transform="translate(20 20) scale(1.875)">${g}</g><text x="0" y="190" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="#1c1c1e">${n}</text><text x="0" y="210" font-family="system-ui,sans-serif" font-size="13" fill="${e === 'ELEGIDA' ? '#0b0b0c' : '#66666d'}" font-weight="${e === 'ELEGIDA' ? 700 : 400}">${e}</text></g>`).join('');
  W('exploracion.svg', SVG('0 0 1020 240', `<rect width="1020" height="240" fill="#f2f2f4"/>` + body, 'font-family="system-ui,sans-serif"'));
}

// ---- la página ----
require('./identidad/pagina.js')({ OUT, COL, ICONOS, sprite, M, FONDO_APP, horizW });
console.log('identidad generada en docs/identidad/');
