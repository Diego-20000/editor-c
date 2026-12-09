/* Editor C, de Diego Segurotti (ArtPrograms Studio). Uso libre dentro de este sitio, sin fines comerciales. Prohibido copiar, redistribuir o vender sin permiso. PolyForm Strict License 1.0.0. */
/* Configuración del editor. CORREO: dirección a la que va «Avisar a Diego» (abre el redactor de Gmail con el mensaje listo).
   Vacío = el botón abre el redactor sin destinatario. */
(function (root) {
  'use strict';
  var CONFIG = { CORREO: 'artprogramsstudio@gmail.com', VERSION: '2181e84f4608' };
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);
