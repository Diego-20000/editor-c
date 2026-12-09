'use strict';
// gcc real (opcional, apagado por defecto en la interfaz): compila el programa del alumno y lo ejecuta con su entrada.
// En Windows el programa corre aislado (sandbox.exe: AppContainer sin red ni escritura + Job Object con límites de memoria,
// CPU y procesos) y antes pasa por un filtro de código (filtro.js). En Linux (solo desarrollo) corre como programa común.
const { spawn, spawnSync } = require('child_process');
const { StringDecoder } = require('string_decoder');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { revisar } = require('./filtro');

const MAX_MENSAJES = 64 << 10, MAX_SALIDA = 1 << 20, T_COMPILAR = 25000, T_EJECUTAR = 5000, MAX_ENTRADA = 64 << 10, MEM_MB = 128;
const WIN = process.platform === 'win32';

function entorno(gccRuta) {
  const bin = path.dirname(gccRuta);
  const env = Object.assign({}, process.env);
  const k = Object.keys(env).find((x) => x.toUpperCase() === 'PATH') || 'PATH';
  env[k] = bin + path.delimiter + (env[k] || '');
  return env;
}

function matar(hijo) {
  try {
    if (WIN) spawnSync('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-hijo.pid, 'SIGKILL');
  } catch (e) { try { hijo.kill('SIGKILL'); } catch (x) { /* ya terminó */ } }
}

// corre un programa y junta lo que escribe (stdout y stderr juntos) hasta un tope
function correr(cmd, args, { cwd, env, entrada, tiempo, max }) {
  return new Promise((resolve) => {
    let salida = '', cortada = false, vencio = false, listo = false;
    const hijo = spawn(cmd, args, { cwd, env, windowsHide: true, detached: !WIN, stdio: ['pipe', 'pipe', 'pipe'] });
    const dec = new StringDecoder('utf8');   // un carácter con acento puede quedar partido entre dos trozos
    const juntar = (d) => { if (salida.length < max) { salida += dec.write(d); if (salida.length > max) { salida = salida.slice(0, max); cortada = true; } } else cortada = true; };
    hijo.stdout.on('data', juntar); hijo.stderr.on('data', juntar);
    hijo.stdin.on('error', () => {});
    try { hijo.stdin.end(entrada || ''); } catch (e) { /* el programa no leyó */ }
    const t = setTimeout(() => { vencio = true; matar(hijo); }, tiempo);
    const fin = (codigo) => { if (listo) return; listo = true; clearTimeout(t); resolve({ salida: salida.replace(/\r\n/g, '\n'), codigo: codigo === null || codigo === undefined ? -1 : codigo, vencio, cortada }); };
    hijo.on('error', () => fin(-1));
    hijo.on('close', (c) => fin(c));
  });
}

// opts.sandbox: ruta de sandbox.exe (AppContainer + Job Object). En Windows es obligatorio: sin él no se ejecuta nada.
async function compilarYEjecutar(gccRuta, { code, input }, opts) {
  opts = opts || {};
  const msg = (m) => ({ compiled: false, messages: m, output: '', exit: 0, timeout: false, truncated: false });
  const rechazo = revisar(code);
  if (rechazo) return msg('gcc real no compila este programa: ' + rechazo + '.\nUsa «Ejecutar» (el editor) para probarlo.');
  if (WIN && !(opts.sandbox && fs.existsSync(opts.sandbox))) return msg('gcc real no está disponible: falta el aislamiento de programas (sandbox.exe). Reinstala la app.');
  const entrada = String(input || '').slice(0, MAX_ENTRADA);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'editorc-'));
  try {
    const fuente = path.join(dir, 'programa.c'), exe = path.join(dir, WIN ? 'programa.exe' : 'programa');
    fs.writeFileSync(fuente, String(code || ''), { mode: 0o600 });
    const env = entorno(gccRuta);
    // -static en Windows: el programa no necesita las DLL de gcc (dentro del aislamiento solo se lee su carpeta)
    const flags = ['-std=gnu99', '-Wall', '-Wextra'].concat(WIN ? ['-static'] : [], ['-o', exe, fuente, '-lm']);
    const c = await correr(gccRuta, flags, { cwd: dir, env, entrada: '', tiempo: T_COMPILAR, max: MAX_MENSAJES });
    const res = { compiled: false, messages: c.salida + (c.vencio ? '\n(la compilación tardó demasiado)' : ''), output: '', exit: 0, timeout: false, truncated: false };
    if (c.codigo !== 0 || c.vencio) return res;
    res.compiled = true;
    const e = WIN
      ? await correr(opts.sandbox, [dir, exe, String(T_EJECUTAR), String(MEM_MB)], { cwd: dir, env: { SystemRoot: process.env.SystemRoot || 'C:\\Windows' }, entrada, tiempo: T_EJECUTAR + 1500, max: MAX_SALIDA })
      : await correr(exe, [], { cwd: dir, env, entrada, tiempo: T_EJECUTAR, max: MAX_SALIDA });
    res.output = e.salida; res.truncated = e.cortada;
    if (WIN && e.codigo === 125) { res.compiled = false; res.messages = 'No se pudo aislar el programa; no se ejecutó.\n' + e.salida; res.output = ''; return res; }
    res.timeout = e.vencio || (WIN && e.codigo === 124);
    res.exit = res.timeout ? -1 : e.codigo;
    return res;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function versionGcc(gccRuta) {
  try { const r = spawnSync(gccRuta, ['-dumpfullversion'], { env: entorno(gccRuta), windowsHide: true, timeout: 10000 }); return r.status === 0 ? r.stdout.toString().trim() : ''; } catch (e) { return ''; }
}

module.exports = { compilarYEjecutar, versionGcc };
