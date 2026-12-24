// uso: node test/traza.test.js   -> Paso a paso: con la opción trace el programa hace lo mismo que sin ella, y se avisa cada lazo, función y condición
'use strict';
const fs = require('fs'), path = require('path');
const { compile } = require('../src/compiler.js'), { runProgram } = require('../src/runtime.js');
let bien = 0, mal = 0;
const falla = (t) => { mal++; console.log('FALLA ' + t); };
async function corre(src, ent, trace) {
  const r = compile(src, { trace, yieldLoops: true }); if (!r.js) return null;
  const l = ent.trim() ? ent.replace(/\n$/, '').split('\n') : [], pasos = []; let out = '', n = 0;
  await runProgram(r.js, {
    cancelled: () => out.length > 20000 || n > 20000, write: (s) => { out += s; }, readLine: async () => (l.length ? l.shift() : null),
    trace: (...a) => { n++; if (pasos.length < 2000) pasos.push(a); }
  });
  return { out: out.slice(0, 20000), n, pasos };
}
// lo que se avisa, resumido: «línea:k», «>f» al entrar a una función y «<f=valor» al volver
const resumen = (src, p) => p.filter((x) => x[0] > 0 || x[0] === -3).map((x) => (x[0] === -3 ? '>' + x[1][0] : x[2] === 6 ? '<' + x[6][0] + '=' + x[7] : x[0] + ':' + (x[2] === undefined ? '' : x[2]) + (x[5] ? ' ' + src.slice(...x[5].split(',').map(Number)) : ''))).join(' | ');
const casos = [
  ['int main() {\n int I = 0;\n do {\n  I++;\n } while (I < 2);\n}', '3:12 | 4: I++ | 5:1 I < 2 | 4: I++ | 5:0 I < 2'],
  ['int f(int N) {\n if (N <= 1) return 1;\n return N * f(N - 1);\n}\nint main() {\n int R;\n R = f(2);\n}', '7: R = f(2) | >f | 2:4 N <= 1 | 3:11 N * f(N - 1) | >f | 2:5 N <= 1 | 2:11 1 | <f=1 | <f=2'],
  ['int main() {\n int I;\n for (I = 0; I < 1; I++) { if (I == 5) continue; break; }\n switch (I) { case 0: I = 2; break; }\n}', '3:3 I = 0 | 3:1 I < 1 | 3:4 I == 5 | 3:8 | 4:7 I | 4: I = 2 | 4:9']
];
(async () => {
  for (const [src, q] of casos) { const r = await corre(src, '', true), t = r ? resumen(src, r.pasos) : 'no compila'; if (t === q) bien++; else falla(JSON.stringify(src) + '\n  dio  ' + t + '\n  y es ' + q); }
  { // dos variables con el mismo nombre: se ven las dos, y cada una lleva su propia marca
    const r = await corre('int main() {\n int S = 0;\n {\n  int S;\n  S = 5;\n }\n S = 1;\n}', '', true), v = r.pasos.filter((x) => x[0] >= 0).map((x) => JSON.stringify(x[1])).join(' '), m = r.pasos.filter((x) => x[0] < 0).map((x) => x[1][0][2] ? 'adentro' : 'afuera').join(' ');
    if (v === '{"S (de afuera)":0,"S":0} {"S (de afuera)":0,"S":5} {"S":0} {"S":1}' && m === 'adentro adentro afuera') bien++; else falla('variable tapada: ' + v + ' | ' + m);
  }
  for (const d of ['cases', 'ejercicios']) for (const f of fs.readdirSync(path.join(__dirname, d)).filter((x) => x.endsWith('.c'))) {
    const src = fs.readFileSync(path.join(__dirname, d, f), 'utf8'), i = path.join(__dirname, d, f.replace(/\.c$/, '.in')), ent = fs.existsSync(i) ? fs.readFileSync(i, 'utf8') : '';
    if (/rand|time\s*\(|clock/.test(src)) continue;
    const a = await corre(src, ent, false); if (!a) continue;
    const b = await corre(src, ent, true); if (b && (b.n > 20000 || b.out === a.out)) bien++; else falla(d + '/' + f);
  }
  console.log(bien + '/' + (bien + mal) + ' programas iguales en Paso a paso');
  process.exit(mal ? 1 : 0);
})();
