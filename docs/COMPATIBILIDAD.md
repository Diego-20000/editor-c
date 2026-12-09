# Qué significa «igual que gcc»

**Contrato.** Para los programas del subconjunto documentado, que usan solo comportamiento definido por C y se ejecutan en el objetivo de referencia, Editor C produce la misma salida estándar y el mismo código de salida. Lo que no está soportado se informa como error; nunca se simula en silencio.

## Objetivo de referencia
- Linux x86-64, glibc. **Salidas y comportamiento: gcc 13** (`-std=gnu99`; las salidas de un programa válido son las mismas en gcc 13 y 14). **Errores y avisos: gcc 14** (la versión de Programiz, 14.2, y OnlineGDB, 14.3, comprobadas el 21/11/2026): lo que gcc 14 rechaza como error el editor también lo rechaza (función usada sin prototipo, `return;` sin valor en una función que devuelve un valor, entero asignado a puntero, punteros incompatibles). Prueba: `node test/gcc14.js` (con `gcc-14` instalado también compara contra él).
- Modelo LP64: `char` 8 bits con signo, `short` 16, `int` 32, `long` y `long long` 64 (BigInt), versiones `unsigned` de cada uno, `float` binary32, `double` binary64, `bool` de `<stdbool.h>`.
- `printf`/`scanf`, `rand`/`srand` y `ctype.h` imitan a glibc (valores de retorno incluidos).
- **Qué es error y qué es aviso** sigue a Programiz (comprobado el 10/11/2026 con 20 programas de errores comunes), que usa un gcc más nuevo y estricto que el 13: son **error** (no se ejecuta) usar `printf`/`scanf`/otras funciones o constantes sin su `#include`, y llamar a una función antes de definirla sin prototipo. Con gcc 13 esos casos solo dan aviso. **`main()` sin tipo es solo un aviso** (decisión de Diego, 09/12/2026): es el estilo de clase y gcc 13, el de la app, lo compila; el aviso dice que Programiz y gcc 14 lo rechazan.
- Diferencias conocidas con Programiz, a propósito: `scanf("%d", A)` (sin `&`) es error en el editor y en Programiz compila y se rompe al ejecutar; un `;` que falta se marca en su línea y gcc lo marca en la línea de abajo; una función mal escrita se marca solo la primera vez, como gcc.

## Subconjunto soportado
Ver la sección «Qué soporta» del README. Textos: `char[]`, `char *` inicializado con un texto o con otro arreglo, arreglos de textos (`char n[3][20]`, `char *n[]`), `%s` y `%[...]` en `printf`/`scanf`, `fgets`/`gets`, `sprintf`/`snprintf`, `strlen`, `strcpy`, `strncpy`, `strcat`, `strncat`, `strcmp`, `strncmp`, `strcspn`, `strspn`, `atoi`, `atol`, `atof`; los textos son bytes UTF-8 como en gcc. Tampoco hay todavía (dan un error claro, no un resultado distinto): `goto` y etiquetas, inicializadores con designador (`{[2] = 7}`), `#` y `##` en macros, `__LINE__`. Los escapes `\xNN` y octales (`\303\261`) mayores a 127 dentro de un texto se tratan como bytes: si juntos forman UTF-8 válido (por ejemplo ñ) sale como en gcc; un byte suelto que no forma un carácter sigue sin coincidir. Un prototipo con parámetro puntero (`void f(int *p);`) que no se define ni se usa se acepta y se ignora; definir o llamar a esa función da un error claro. Todavía no: punteros en general (aritmética de punteros, `&x`, `malloc`), `strchr`/`strstr`/`strtok` y otras funciones que devuelven punteros, funciones que devuelven `char *`, `sscanf`, `struct`, `union`, `enum`, `typedef`, archivos.

## Comportamiento indefinido
Estos casos no tienen resultado garantizado en C, así que el editor no promete coincidir con gcc:
- desbordamiento de `int` con signo (el editor lo hace dar la vuelta, como gcc sin optimizar);
- conversión de un decimal fuera de rango a entero (gcc da distinto según optimice o no);
- leer una variable local sin inicializar (el editor la inicia en 0 y avisa);
- orden de evaluación de los argumentos de una llamada (gcc evalúa de derecha a izquierda; el editor lo imita cuando hay efectos, pero no está garantizado por el estándar);
- índices fuera de un arreglo (el editor se detiene con un error y el número de línea);
- el final de la entrada: el editor agrega un salto de línea a la última línea del cuadro «Entrada» (como cuando se escribe en una consola y se pulsa Enter). Con un archivo que termina sin salto de línea, gcc lee `FIN` y el editor lee `FIN\n` (se nota con `fgets`).
- el signo de un cero o de un NaN en cadenas largas de operaciones decimales: el editor imprime `-nan` para `0/0`, `sqrt(-1)` y similares, y `nan` para `NAN`, `atof("nan")` y `scanf` de `nan` (también al negar, `fabs`, `fmax`/`fmin`), como gcc; el signo se sigue con una marca interna que el navegador puede no conservar en cuentas raras.

## Límites propios del editor
- Los textos y la entrada son **bytes UTF-8**, como en glibc: `strlen`, los anchos de `%s`, `%c`, `getchar`, `fgets` y `%[...]` cuentan bytes, y lo que se imprime de a un byte (`%c`, `putchar`) se junta como UTF-8 (dos llamadas con los bytes de una `é` muestran una `é`). Lo único que no se reproduce igual: una secuencia UTF-8 incompleta o inválida (por ejemplo cortar una `é` por la mitad con un ancho) se muestra como «�» en lugar de imprimir el byte suelto, porque la salida del editor es texto.
- Arreglos de hasta 20 millones de elementos; ancho y precisión de formato hasta 100000.
- La recursión se corta antes que en gcc (el límite depende del navegador): medido en noviembre de 2026, entre 8.000 y 10.000 niveles en Chromium y Node; gcc pasa de 100.000. El editor avisa «desbordamiento de la pila».
- Cada arreglo admite hasta 20 millones de elementos (un arreglo más grande se rechaza con un mensaje); no hay un tope para el total del programa.
- Sumarle un número a un texto o a un arreglo (`"hola" + 2`, `T + 1`) es aritmética de punteros: no está soportado.
- `%e`/`%g` con 15 o más cifras cerca de potencias de 10 y funciones de `math.h` pueden diferir en 1 ulp de glibc.

## Cómo se comprueba
- `bash test/run_all.sh`: compara contra gcc la salida y el código de salida de cada programa de `test/cases`.
- `bash test/fuzz_run.sh [N] [EXPRESIONES]`: genera programas aleatorios y los compara contra gcc. Puede marcar casos de comportamiento indefinido (ver arriba).
