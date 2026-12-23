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
  [{ e: '21\n28', x: ['14', '35'] }, '14 21 28 35', false]
];
ejercicio.forEach(([p, s, q]) => { if ((revisa(p, s) === null) !== q) { mal++; console.log('FALLA ejercicio ' + JSON.stringify(p) + ' salida=' + JSON.stringify(s) + ' y tenía que ' + (q ? '' : 'no ') + 'coincidir'); } });
// cada ejercicio trae enunciado y pruebas completas
const g = {}; new Function('g', fs.readFileSync(path.join(__dirname, '../src/ejercicios.js'), 'utf8') + '\ng.E = EJERCICIOS;')(g);
g.E.forEach((e) => { if (!(e.g && e.s && e.t && e.d && e.q && e.p.length && e.p.every((p) => p.ej && p.i && p.e)) || e.q.includes('*/')) { mal++; console.log('FALLA datos de ' + e.t); } });
const total = casos.length + ejercicio.length;
console.log((total - mal) + '/' + total + ' comparaciones bien, ' + g.E.length + ' ejercicios revisados');
process.exit(mal ? 1 : 0);
