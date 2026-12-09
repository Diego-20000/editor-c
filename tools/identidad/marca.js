// Marca «Editor C» (desde el 09/12/2026): solo letras, en blanco y negro. Un solo lugar para las medidas: de acá salen todos los SVG
// (tools/generar-identidad.js) y el nombre de la barra del editor (build.js lo pone en la plantilla).
//
// · Nombre: «Editor C» escrito parejo, en Inter Medium (sin destacar la C y sin ícono al lado).
// · Símbolo (ícono de la app y favicon): {C}, la C entre llaves, en un cuadrado de puntas redondeadas.
//   Grilla de 64 × 64: llaves rectas de trazo 5 (x 12 → 22 y 42 → 52, de y 13 a 51, con el pico en y 32) y la C de Inter Bold
//   centrada en (32, 32), de 22,4 de alto. Entre cada llave y la C quedan ≈ 3 de aire, para que a 16 px no se peguen.
// Las letras son trazos (no dependen de ninguna fuente). Inter: © The Inter Project Authors, SIL Open Font License 1.1.
// Los trazos se sacaron de Inter-Medium.otf e Inter-Bold.otf con fontTools (unidades: em = 1000, línea base en y = 0, y hacia abajo).
const f = (n) => String(+(+n).toFixed(3));
const NOMBRE = 'M80.6 0H541.5V-95.7H191.9V-319.8H514.2V-415H191.9V-631.8H538.6V-727.5H80.6ZM873.4 10.7C972.1 10.7 1011.6 -50.8 1030.6 -85.4H1039.4V0H1143.9V-727.5H1036.5V-457H1030.6C1012.1 -490.7 975 -552.7 873.4 -552.7C742.1 -552.7 644.9 -449.2 644.9 -271.5C644.9 -95.2 740.6 10.7 873.4 10.7ZM896.9 -80.6C803.6 -80.6 754.8 -164.1 754.8 -272.5C754.8 -379.9 802.1 -461.4 896.9 -461.4C989.1 -461.4 1038.5 -385.7 1038.5 -272.5C1038.5 -158.7 988.2 -80.6 896.9 -80.6ZM1283.5 0H1390.9V-545.9H1283.5ZM1337.7 -629.4C1374.8 -629.4 1405.5 -657.7 1405.5 -692.9C1405.5 -728.5 1374.8 -756.8 1337.7 -756.8C1300.5 -756.8 1269.8 -728.5 1269.8 -692.9C1269.8 -657.7 1300.5 -629.4 1337.7 -629.4ZM1763.8 -545.9H1654.9V-675.8H1547.5V-545.9H1467.9V-458.5H1547.5V-138.7C1547.5 -45.9 1604.6 7.3 1703.8 7.3C1728.7 7.3 1756 3.9 1778.9 -3.9L1759.9 -89.8C1746.7 -86.9 1725.7 -84 1714.5 -84C1672 -84 1654.9 -103.5 1654.9 -147.5V-458.5H1763.8ZM2095.2 11.2C2249 11.2 2350.6 -101.6 2350.6 -270C2350.6 -439.9 2249 -552.7 2095.2 -552.7C1941.4 -552.7 1840.4 -439.9 1840.4 -270C1840.4 -101.6 1941.4 11.2 2095.2 11.2ZM2095.2 -79.6C1996.6 -79.6 1949.7 -166.5 1949.7 -270C1949.7 -375 1996.6 -461.9 2095.2 -461.9C2194.8 -461.9 2241.7 -374.5 2241.7 -270C2241.7 -166.5 2194.8 -79.6 2095.2 -79.6ZM2464.7 0H2572.2V-331.5C2572.2 -403.3 2626.9 -454.1 2702.1 -454.1C2724.5 -454.1 2750.4 -450.2 2758.2 -448.2V-550.8C2747 -552.2 2726.5 -553.7 2712.8 -553.7C2648.8 -553.7 2594.6 -517.6 2574.6 -458H2568.8V-545.9H2464.7ZM3418.6 9.8C3579.3 9.8 3696.4 -91.8 3718.9 -235.8H3606.6C3588 -143.1 3510.4 -91.8 3419.6 -91.8C3295.1 -91.8 3201.3 -186.5 3201.3 -363.3C3201.3 -539.1 3294.6 -635.7 3419.6 -635.7C3510.4 -635.7 3588 -585 3606.6 -492.2H3718.4C3694 -646.5 3571.9 -737.3 3418.6 -737.3C3230.1 -737.3 3091 -596.7 3091 -363.3C3091 -130.9 3229.6 9.8 3418.6 9.8Z';
const NOMBRE_CAJA = [80.6, -756.8, 3718.9, 11.2];   // [x0, y0, x1, y1] de la tinta
const LETRA_C = 'M383.8 9.8C567.4 9.8 680.7 -113.8 697.3 -249H546.4C531.7 -169.9 469.2 -122.6 386.2 -122.6C273.9 -122.6 197.3 -205.6 197.3 -363.3C197.3 -517.6 272.9 -605 386.7 -605C469.7 -605 532.2 -558.1 545.9 -479H696.8C675.3 -642.6 549.3 -737.3 383.8 -737.3C191.9 -737.3 45.9 -601.1 45.9 -363.3C45.9 -127 189.9 9.8 383.8 9.8Z';
const C_CAJA = [45.9, -737.3, 697.3, 9.8];
const NEGRO = '#0b0b0c', BLANCO = '#ffffff';
const LLAVES = 'M22 13H17V27L12 32L17 37V51H22M42 13H47V27L52 32L47 37V51H42';
const TRAZO_LLAVE = 5, RADIO = 14;
// la C centrada en (cx, cy) con alto de tinta h
function letraC(color, cx, cy, h) {
  const s = h / (C_CAJA[3] - C_CAJA[1]);
  const tx = cx - (C_CAJA[0] + C_CAJA[2]) / 2 * s, ty = cy - (C_CAJA[1] + C_CAJA[3]) / 2 * s;
  return `<path d="${LETRA_C}" fill="${color}" transform="translate(${f(tx)} ${f(ty)}) scale(${f(s)})"/>`;
}
// contenido del símbolo (sin el cuadrado), en la grilla de 64
const simboloG = (color) => `<path d="${LLAVES}" fill="none" stroke="${color}" stroke-width="${TRAZO_LLAVE}" stroke-linecap="square"/>` + letraC(color, 32, 32, 22.4);
// símbolo completo: cuadrado de fondo + llaves y C de color «tinta»
const simbolo = (fondo, tinta, rx) => `<rect width="64" height="64" rx="${rx === undefined ? RADIO : rx}" fill="${fondo}"/>` + simboloG(tinta);
// el nombre ajustado a su tinta: viewBox y path (hereda el color con fill="currentColor" o el que se pase)
const VB_NOMBRE = `${f(NOMBRE_CAJA[0])} ${f(NOMBRE_CAJA[1])} ${f(NOMBRE_CAJA[2] - NOMBRE_CAJA[0])} ${f(NOMBRE_CAJA[3] - NOMBRE_CAJA[1])}`;
const nombreG = (color) => `<path d="${NOMBRE}" fill="${color || 'currentColor'}"/>`;
module.exports = { NOMBRE, NOMBRE_CAJA, LETRA_C, C_CAJA, NEGRO, BLANCO, LLAVES, TRAZO_LLAVE, RADIO, VB_NOMBRE, simbolo, simboloG, nombreG, letraC, f };
