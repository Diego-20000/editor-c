// uso: node test/coincide.test.js   -> cuándo una prueba «coincide» con el resultado esperado (loQueFalta y revisaEjercicio, en src/app.js) y los datos de src/ejercicios.js
const fs = require('fs'), path = require('path');
const a = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
const i = a.indexOf('  function loQueFalta('), f = a.slice(i, a.indexOf('\n  }\n', i) + 5);
const loQueFalta = eval('(' + f.trim() + ')');
const casos = [   // esperado, salida del programa, lo primero que falta (null = coincide)
  ['El doble es 10', 'Ingrese un numero: \nEl doble es 10\n', null],
  ['5', 'Total: 15\n', '5'], ['5', 'Total: 5.20\n', '5'], ['5', 'Total: -5\n', '5'], ['5', 'x=-5\n', '5'], ['5', 'Total: 5.\n', null], ['5', 'Total=5\n', null], ['5', 'Total:5, fin\n', null],
  ['5', '15 y 5\n', null], ['-5', 'da -5\n', null], ['-5', 'da -52\n', '-5'], ['5', 'Resultado 3-5\n', null], ['7.5', 'PROM = 7.50\n', '7.5'], ['7.50', 'PROM =   7.50\n', null],
  ['A\nB', 'A\nB\n', null], ['A\nB', 'B\nA\n', 'B'], ['3\n3', 'da 3\n', '3'], ['3\n3', '3 3', null], ['  Es   par ', 'Es\tpar', null], ['par', 'impar', 'par'], ['año', 'Un año', null], ['Año', 'año', 'Año'],
  ['par', 'Es par.', null], ['', 'algo', null], ['hola', '', 'hola'], ['10%', 'sube 10%\n', null], ['(3)', 'v(3)', null], ['1\r\n2', '1 2', null]
];
let mal = 0;
casos.forEach(([e, s, q]) => { const r = loQueFalta(e, s); if (r !== q) { mal++; console.log('FALLA esperado=' + JSON.stringify(e) + ' salida=' + JSON.stringify(s) + ' dio ' + JSON.stringify(r) + ' y tenía que dar ' + JSON.stringify(q)); } });
// ejercicios del libro (revisaEjercicio): por valor, sin mayúsculas ni tildes, y sin lo que no va en el caso
const k = a.indexOf('  function revisaEjercicio('), revisa = eval('(' + a.slice(k, a.indexOf('\n  }\n', k) + 5).trim() + ')');
const ejercicio = [   // [prueba, salida desde el último dato, coincide]
  [{ e: '2048' }, 'MB: 2048.00', true], [{ e: '2048' }, 'MB: 2048.40', false], [{ e: '13.43' }, 'Promedio 13.428571', true], [{ e: '13.43' }, 'Promedio 13', false], [{ e: '5' }, 'x = -5', false],
  [{ e: 'OTOÑO' }, 'Es otono', true], [{ e: '300\n500' }, '500 300', false], [{ e: '300\n500', libre: 1 }, '500 300', true], [{ e: '3\n3' }, 'son 3', false],
  [{ e: 'PUEDE ENTRAR', x: ['NO PUEDE ENTRAR'] }, 'NO PUEDE ENTRAR', false], [{ e: 'NO PUEDE ENTRAR', x: ['PUEDE ENTRAR'] }, 'NO PUEDE ENTRAR', true], [{ e: 'BIEN', x: ['ALTA'] }, 'BIEN\nALTA', false],
  [{ e: '21\n28', x: ['14', '35'] }, 'Entre 14 y 35:\nMultiplo de 7: 21\nMultiplo de 7: 28\nFin', true], [{ e: '21\n28', x: ['14', '35'] }, 'Multiplo de 7: 14\nMultiplo de 7: 21\nMultiplo de 7: 28', false],
  [{ e: '21\n28', x: ['14', '35'] }, '14 21 28 35', false],
  // soluciones buenas que antes se rechazaban: coma que separa, redondeo a menos decimales, error de los float, otro orden con sus nombres, datos repetidos antes
  [{ e: '14\n21\n28' }, '14,21,28,', true], [{ e: '300\n500' }, '300,500', true], [{ e: '1.68' }, 'Promedio: 1.7', true], [{ e: '1.68' }, 'Promedio: 2', false], [{ e: '1.68' }, 'Promedio: 1.6', false], [{ e: '30000' }, '30000.001953', true], [{ e: '2048' }, '2048.10', false],
  [{ e: '6.17\n13', o: ['LENTAS\n13\nRÁPIDAS\n6.17'] }, 'Lentas: 13.00\nRapidas: 6.17', true], [{ e: '6.17\n13', o: ['LENTAS\n13\nRÁPIDAS\n6.17'] }, 'Rapidas: 13.00\nLentas: 6.17', false],
  [{ e: '120', x: ['80', '95'], ult: 1 }, 'Cocina: 120\nLuz: 80\nClima: 95\nEl mayor es: 120', true], [{ e: '120', x: ['80', '95'], ult: 1 }, 'Cocina: 120\nLuz: 80\nClima: 95\nEl mayor es: 95', false], [{ e: '120', x: ['80', '95'], ult: 1 }, '120 es mayor que 80 y 95', true],
  // y errores que antes pasaban
  [{ e: '300\n500', ult: 1 }, 'Ingresaste 500 y 300\nOrdenados: 500 300', false], [{ e: '300\n500', ult: 1 }, 'Ingresaste 500 y 300\nOrdenados: 300 500', true], [{ e: '0', x: ['9'], ult: 1 }, '9 x 0 = 9', false], [{ e: '0', x: ['9'], ult: 1 }, '9 x 0 = 0', true],
  // mensajes pegados por no poner \n: el correcto vale y el que sobra se ve
  [{ e: 'BAJO', x: ['CRÍTICO', 'MEDIO'] }, 'Estado: CRÍTICOEstado: BAJO', false], [{ e: 'MEDIO', x: ['BAJO'] }, 'BAJOMEDIO', false], [{ e: '29', x: ['28'] }, 'Tiene 28 diasTiene 29 dias', false],
  [{ e: 'NO HAY RÁPIDAS\n13' }, 'NO HAY RAPIDASPromedio de lentas: 13.00', true], [{ e: '16\nESCOLAR' }, '16ESCOLAR', true], [{ e: 'BIEN', x: ['ALTA'] }, 'Esta bien', true], [{ e: 'BAJO' }, 'TRABAJO', false],
];
// el veredicto: hay que leer todos los datos y ninguno de más; una pausa al final no molesta
const v = a.indexOf('  function pruVeredicto('), veredicto = new Function('revisaEjercicio', 'loQueFalta', 'return (' + a.slice(v, a.indexOf('\n  }\n', v) + 5).trim() + ')')(revisa, loQueFalta);
const veredictos = [   // [resultado de correrCaso, texto]
  [{ cola: 'Da 25', quedan: 0 }, /^Coincide/], [{ cola: 'Da 25\n', fin: { cola: 'Da 25' }, quedan: 0 }, /^Coincide/], [{ cola: '\nDa 25', fin: { cola: 'Dato: ' }, quedan: 0 }, /pidió más datos/], [{ cola: 'Da 25', quedan: 1 }, /sin leer todos/], [{ cola: 'Da 20', quedan: 0 }, /no apareció «25»/]
];
veredictos.forEach(([r, q]) => { const t = veredicto({ e: '25', ej: 1 }, Object.assign({ estado: 'ok' }, r)).txt; if (!q.test(t)) { mal++; console.log('FALLA veredicto ' + JSON.stringify(r) + ' dio ' + t); } });
if (revisa({ e: '300\n500' }, '500 300').orden !== true) { mal++; console.log('FALLA: no avisa que están en otro orden'); }
ejercicio.forEach(([p, s, q]) => { if ((revisa(p, s) === null) !== q) { mal++; console.log('FALLA ejercicio ' + JSON.stringify(p) + ' salida=' + JSON.stringify(s) + ' y tenía que ' + (q ? '' : 'no ') + 'coincidir'); } });
// cada ejercicio trae enunciado y pruebas completas
const g = {}; new Function('g', fs.readFileSync(path.join(__dirname, '../src/ejercicios.js'), 'utf8') + '\ng.E = EJERCICIOS;')(g);
g.E.forEach((e) => { if (!(e.g && e.s && e.t && e.d && e.q && e.p.length && e.p.every((p) => p.ej && p.i && p.e)) || e.q.includes('*/')) { mal++; console.log('FALLA datos de ' + e.t); } });
const { compile } = require('../src/compiler.js');
g.E.forEach((e) => {   // el enunciado como comentario no rompe el programa
  const r = compile('/* ' + e.t + ': ' + e.d + '\n\n' + e.q + '\n*/\n#include <stdio.h>\nint main() {\n}\n'); if (r.errors.length || r.warnings.length) { mal++; console.log('FALLA enunciado de ' + e.t); }
  e.p.forEach((p) => { const m = revisa(p, p.e); if (m) { mal++; console.log('FALLA la prueba «' + p.n + '» de ' + e.t + ' se contradice: ' + JSON.stringify(m)); } });
});
// La lista puede crecer al cambiar de edición. Nunca se sacrifica una prueba personal para actualizarla.
const extraer = (nombre) => {
  const inicio = a.indexOf('  function ' + nombre + '(');
  return a.slice(inicio, a.indexOf('\n  }\n', inicio) + 5);
};
const actualizar = new Function('EJERCICIOS', 'MAX_PRUEBAS', 'nombreLimpio', 'toast',
  [extraer('pruLimpiar'), extraer('ejDe'), extraer('pruAlDia'), 'return pruAlDia;'].join('\n'))(g.E, 30, (n) => n, () => {});
const uno = g.E.find((e) => e.t === 'Problema 1');
const previo = (n) => ({ name: uno.t, tests: uno.p.slice(0, -1).concat(Array.from({ length: n }, (_, j) => ({ n: 'Personal ' + j, i: String(j) }))) });
const lleno = previo(31 - uno.p.length), antes = JSON.stringify(lleno);
actualizar(lleno);
if (JSON.stringify(lleno) !== antes) { mal++; console.log('FALLA al actualizar un ejercicio sin espacio para más pruebas'); }
const justo = previo(30 - uno.p.length), propias = justo.tests.filter((t) => !t.ej);
actualizar(justo);
if (justo.tests.length !== 30 || JSON.stringify(justo.tests.slice(uno.p.length)) !== JSON.stringify(propias)) { mal++; console.log('FALLA al conservar las pruebas personales cuando hay espacio'); }
const total = casos.length + ejercicio.length + veredictos.length + 3;
console.log((total - mal) + '/' + total + ' comparaciones bien, ' + g.E.length + ' ejercicios revisados');
process.exit(mal ? 1 : 0);
