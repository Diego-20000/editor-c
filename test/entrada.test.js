// Un número esperado y otra cosa escrita: el motor avisa una sola vez, y solo si el programa no mira lo que devuelve scanf.
// uso: node test/entrada.test.js
const { compile } = require('../src/compiler.js'), { runProgram } = require('../src/runtime.js');
const m = (b) => '#include <stdio.h>\nint main() {\n' + b + '\n}\n';
const CASOS = [
  ['una letra', 'int A = 7;\nscanf("%d", &A);\nprintf("%d", A);', ['hola'], '7', ['hola', true]],
  ['decimales en un entero', 'int A, B = 0;\nscanf("%d", &A);\nscanf("%d", &B);\nprintf("%d %d", A, B);', ['3.5', '4'], '3 0', ['.5', true]],
  ['coma en un float', 'float A, B = 0;\nscanf("%f", &A);\nscanf("%f", &B);\nprintf("%.1f %.1f", A, B);', ['3,5'], '3.0 0.0', [',5', false]],
  ['una sola vez en un lazo', 'int A = 1, I;\nfor (I = 0; I < 5; I++) { scanf("%d", &A); }\nprintf("%d", A);', ['x'], '1', ['x', true]],
  ['letras con tilde, y corto', 'int A = 0;\nscanf("%d", &A);\nprintf("%d", A);', ['ñandúñandúñandúñandúñandú'], '0', ['ñandúñandúñandúñandú…', true]],
  ['el programa mira scanf en un if', 'int A = 0;\nif (scanf("%d", &A) != 1) { printf("mal"); }', ['x'], 'mal', null],
  ['el programa mira scanf en un while', 'int A;\nwhile (scanf("%d", &A) == 1) { printf("%d", A); }', ['4', 'x'], '4', null],
  ['el programa guarda lo que devuelve', 'int A = 0, R;\nR = scanf("%d", &A);\nprintf("%d", R);', ['x'], '0', null],
  ['faltan datos (fin de la entrada)', 'int A = 1;\nscanf("%d", &A);\nprintf("%d", A);', [], '1', null],
  ['todo bien', 'int A, B;\nscanf("%d %d", &A, &B);\nprintf("%d", A + B);', ['4 5'], '9', null],
  ['texto donde va texto', 'char C;\nscanf("%c", &C);\nprintf("%c", C);', ['x'], 'x', null],
];
(async () => {
  let mal = 0;
  for (const [n, cuerpo, entrada, salida, esp] of CASOS) {
    const r = compile(m(cuerpo)), q = entrada.slice(), av = []; let o = '';
    const x = r.js ? await runProgram(r.js, { write: (s) => { o += s; }, readLine: async () => (q.length ? q.shift() : null), noLeyo: (d) => av.push([d.t, d.entero]) }) : { error: 'no compila' };
    if (x.error || o !== salida || JSON.stringify(av) !== JSON.stringify(esp ? [esp] : [])) { mal++; console.log('FALLA ' + n, JSON.stringify([x, o, av])); }
  }
  console.log((CASOS.length - mal) + '/' + CASOS.length + ' pruebas bien'); process.exit(mal ? 1 : 0);
})();
