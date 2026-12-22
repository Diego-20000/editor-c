// uso: node test/coincide.test.js   -> cuándo una prueba «coincide» con el resultado esperado (loQueFalta, en src/app.js)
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
console.log((casos.length - mal) + '/' + casos.length + ' comparaciones bien');
process.exit(mal ? 1 : 0);
