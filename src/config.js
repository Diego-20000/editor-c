/* Configuración del editor. CORREO: dirección a la que va «Avisar a Diego» (abre el redactor de Gmail con el mensaje listo).
   Vacío = el botón abre el redactor sin destinatario. */
(function (root) {
  'use strict';
  var CONFIG = { CORREO: 'artprogramsstudio@gmail.com', VERSION: '@@VERSION@@' };
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);
