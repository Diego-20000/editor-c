'use strict';
// Filtro previo del gcc real: segunda capa de defensa (la primera es el aislamiento del proceso).
// Rechaza lo que la materia no usa y que sirve para tocar el sistema: otros #include, system/popen/exec, archivos, etc.
const INCLUDES = new Set(['stdio.h', 'stdlib.h', 'math.h', 'string.h', 'ctype.h', 'time.h', 'stdbool.h', 'limits.h', 'float.h', 'stdint.h']);
const PROHIBIDAS = ['system', 'popen', 'pclose', 'fork', 'vfork', 'exec', 'execl', 'execlp', 'execle', 'execv', 'execvp', 'execve', 'spawnl', 'spawnv',
  'fopen', 'freopen', 'fdopen', 'tmpfile', 'remove', 'rename', 'getenv', 'putenv', 'setenv', 'chdir', 'mkdir', 'rmdir', 'unlink', 'creat',
  'CreateProcess', 'CreateProcessA', 'ShellExecute', 'ShellExecuteA', 'WinExec', 'LoadLibrary', 'LoadLibraryA', 'GetProcAddress', 'dlopen', 'socket'];
const PROHIBIDAS_SET = new Set(PROHIBIDAS);

// saca comentarios y el contenido de textos y caracteres (deja las comillas) para no confundirse con lo que dice un printf
function limpiar(src) {
  let o = '', i = 0; const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); const fin = j < 0 ? n : j + 2; o += ' '.repeat(0) + ' '; i = fin; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '"' || c === "'") {
      o += c; i++;
      while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') i++; i++; }
      if (i < n && src[i] === c) { o += c; i++; }
      continue;
    }
    o += c; i++;
  }
  return o;
}

function revisar(code) {
  const src = String(code || '');
  if (src.indexOf('\0') >= 0) return 'el programa tiene caracteres no válidos';
  if (src.length > 256 * 1024) return 'el programa es demasiado largo';
  const txt = limpiar(src.replace(/\\\r?\n/g, ''));   // une las líneas cortadas con barra
  // #include: solo los de la lista, con <>
  for (const m of txt.matchAll(/^[ \t]*#[ \t]*include[ \t]*(.*)$/gm)) {
    const r = /^<([A-Za-z0-9_]+\.h)>/.exec(m[1].trim());
    if (!r || !INCLUDES.has(r[1])) return 'no se permite este #include: ' + m[1].trim().slice(0, 40);
  }
  // otras directivas que no se usan en la materia y sirven para saltear el filtro
  if (/^[ \t]*#[ \t]*(pragma|import|include_next|line|ident|sccs|assert|unassert)\b/m.test(txt)) return 'no se permite esta directiva del preprocesador';
  // palabras clave y llamadas prohibidas
  if (/\b(__asm__|__asm|asm)\b/.test(txt)) return 'no se permite código en ensamblador';
  if (/\b__attribute__\b|\b__declspec\b/.test(txt)) return 'no se permiten atributos del compilador';
  for (const m of txt.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) { if (PROHIBIDAS_SET.has(m[0])) return 'no se permite usar «' + m[0] + '» en este modo'; }
  // #define que ocultan palabras: no se puede armar un nombre prohibido con ## ni con #define de un nombre prohibido (ya cubierto arriba por el escaneo)
  if (/##/.test(txt)) return 'no se permite el operador ## en este modo';
  return '';
}

module.exports = { revisar, INCLUDES, PROHIBIDAS };
