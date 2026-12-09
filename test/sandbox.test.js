'use strict';
// Pruebas del gcc real: filtro de código, interruptor del servidor y (en Linux) compilar/ejecutar con el gcc de la máquina.
// El aislamiento de Windows (sandbox.exe) solo se prueba en Windows: acá se comprueba que compila y que el filtro y la API funcionan.
const assert = require('assert');
const http = require('http');
const { revisar } = require('../app/filtro');
const { crearServidor } = require('../app/servidor');
const { compilarYEjecutar } = require('../app/gcc');
const os = require('os');
let ok = 0;
const t = (nombre, f) => { try { const r = f(); if (r && r.then) return r.then(() => { ok++; }, (e) => { console.error('FALLA', nombre, e.message); process.exitCode = 1; }); ok++; } catch (e) { console.error('FALLA', nombre, e.message); process.exitCode = 1; } };

const bien = '#include <stdio.h>\n#include <math.h>\nint main(){ int A; scanf("%d",&A); printf("%d\\n",A*2); }\n';
const mal = {
  system: '#include <stdio.h>\n#include <stdlib.h>\nint main(){ system("dir"); }',
  popen: '#include <stdio.h>\nint main(){ popen("dir","r"); }',
  fopen: '#include <stdio.h>\nint main(){ FILE *f = fopen("a","w"); }',
  windows: '#include <windows.h>\nint main(){ }',
  windowsComillas: '#include "windows.h"\nint main(){ }',
  unistd: '#include <unistd.h>\nint main(){ }',
  asm: 'int main(){ __asm__("nop"); }',
  pegado: '#include <stdlib.h>\n#define S sys##tem\nint main(){ S("dir"); }',
  continuacion: '#inc\\\nlude <windows.h>\nint main(){ }',
  cortada: 'int main(){ sys\\\ntem("dir"); }',
  getenv: '#include <stdlib.h>\nint main(){ getenv("PATH"); }',
  pragma: '#pragma comment(lib,"ws2_32")\nint main(){ }'
};
t('programa normal pasa', () => assert.strictEqual(revisar(bien), ''));
t('texto con la palabra system pasa', () => assert.strictEqual(revisar('#include <stdio.h>\nint main(){ printf("system fopen"); /* system("x") */ // fopen\n}'), ''));
for (const k of Object.keys(mal)) t('rechaza ' + k, () => assert.notStrictEqual(revisar(mal[k]), '', k));

(async () => {
  // interruptor del servidor: apagado por defecto, /api/gcc responde 404 hasta activarlo
  const srv = await crearServidor(() => __dirname, 18137, { gcc: process.platform === 'win32' ? '' : '/usr/bin/gcc', marcar: true });
  const pedir = (metodo, ruta, cuerpo, token) => new Promise((res) => {
    const rq = http.request({ host: '127.0.0.1', port: srv.port, path: ruta, method: metodo, headers: Object.assign({ 'Content-Type': 'application/json', Host: '127.0.0.1:' + srv.port }, token ? { 'X-Token': token } : {}) }, (rs) => { let d = ''; rs.on('data', (c) => d += c); rs.on('end', () => res({ s: rs.statusCode, d })); });
    if (cuerpo) rq.write(cuerpo); rq.end();
  });
  const info = JSON.parse((await pedir('GET', '/api/info')).d);
  await t('arranca apagado', () => assert.strictEqual(info.activo, false));
  await t('apagado: /api/gcc 404', async () => assert.strictEqual((await pedir('POST', '/api/gcc', JSON.stringify({ code: bien, input: '3' }), info.token)).s, 404));
  await t('activar sin token 404', async () => assert.strictEqual((await pedir('POST', '/api/gcc-activar', '{"on":true}')).s, 404));
  await t('activar con token', async () => assert.strictEqual(JSON.parse((await pedir('POST', '/api/gcc-activar', '{"on":true}', info.token)).d).activo, true));
  if (process.platform !== 'win32') {
    await t('encendido: compila y ejecuta', async () => { const r = await pedir('POST', '/api/gcc', JSON.stringify({ code: bien, input: '3\n' }), info.token); assert.strictEqual(r.s, 200); assert.strictEqual(JSON.parse(r.d).output, '6\n'); });
    await t('encendido: el filtro rechaza system', async () => { const j = JSON.parse((await pedir('POST', '/api/gcc', JSON.stringify({ code: mal.system, input: '' }), info.token)).d); assert.strictEqual(j.compiled, false); assert.ok(/no compila/.test(j.messages)); });
    await t('apagar de nuevo', async () => { await pedir('POST', '/api/gcc-activar', '{"on":false}', info.token); assert.strictEqual((await pedir('POST', '/api/gcc', JSON.stringify({ code: bien, input: '' }), info.token)).s, 404); });
    await t('bucle infinito: tiempo', async () => { const r = await compilarYEjecutar('/usr/bin/gcc', { code: 'int main(){ for(;;){} }', input: '' }, {}); assert.strictEqual(r.timeout, true); });
  } else {
    await t('Windows sin sandbox.exe: no ejecuta', async () => { const r = await compilarYEjecutar('gcc', { code: bien, input: '' }, {}); assert.strictEqual(r.compiled, false); });
  }
  await srv.close();
  console.log('sandbox.test: ' + ok + ' ok' + (process.exitCode ? ' (con fallas)' : ''));
})();
