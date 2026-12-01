# Mi trabajo colaborativo

Fase desarrollada en `feature/colaboracion-intercentros-integral`.
Se conserva el panel analítico y toda la navegación existente. No se han
desplegado cambios, sincronizado esquemas ni modificado cuentas o sesiones.

## Acceso y funcionamiento

- Web: **Red y docencia → Mi trabajo colaborativo**, también desde el panel
  principal. Ruta `/mi-trabajo`.
- Móvil/PWA: **Más → Mi trabajo colaborativo**.
- El curso activo se resuelve en el servidor. Búsqueda, estado y páginas se
  conservan en la URL/parámetros de navegación.
- Hay páginas independientes para módulos y actividad (12 filas por origen).
  Los enlaces «Ver todo» abren la sección existente, no otro foro/repositorio.
- Las tarjetas cuentan **personas asignadas y centros únicos**, no filas de
  asignación, inscripciones, votos ni supuesta participación. La coordinación
  procede de designaciones vigentes; no se crea otro rol de dinamización.
- **Nuevo/Leído** usa el marcador real del foro. Abrir el panel no lo modifica.
  **Pendiente** es una consulta real sin postura en su versión actual y en la
  que el usuario todavía puede responder. Los demás elementos se denominan
  **Actividad reciente**, sin presumir que requieren actuación o están sin leer.

## Permisos y límites

El punto de entrada solo se activa para Administración y Gestión.
El API devuelve `Cache-Control: no-store`; no hay caché compartida.

- Docencia: asignaciones vigentes de su centro docente; coordinación/moderación
  modular expresa conserva sus excepciones actuales.
- Jefatura: módulos y recuentos de su centro. Ver ese contexto **no concede**
  lectura de los foros del profesorado, sus consultas ni textos privados.
- Coordinación provincial: módulos con actividad docente de su provincia y
  capacidades modulares expresas. Los recuentos no incluyen centros ajenos.
- Superadministración: ámbito global existente, sin crear un rol autonómico.
- Grupos: pertenencia propia y conversación no oculta, sin chats directos.
- Foros/acuerdos: acceso actual al módulo; las consultas reutilizan exactamente
  la elegibilidad del destino (censo, versión, currículo y centro).
- Reuniones y anuncios: autorización original de audiencias y, además, acceso
  actual al módulo cuando el destinatario es modular.
- Recursos: permisos territoriales y curriculares existentes, sin devolver URLs
  de almacenamiento ni convertir una clasificación en privacidad del proveedor.
- Referencias: páginas publicadas de acuerdos, con comprobación de acceso actual.
  No se copian borradores, mensajes ni tareas privadas de coordinación al panel.

Los accesos a módulo/RA-CE y espacio solo se ofrecen si el catálogo académico
actual permite abrirlos. Los elementos con destino nativo usan ese destino;
otros se abren en la web con sesión y permisos propios. En particular, las
videoconferencias no se reintroducen como llamadas nativas.

Cada origen tiene su propio error, distinto de cero actividad, búsqueda vacía
y función futura. Planes y documentos aún no implementados aparecen sin
contadores ni tareas inventadas.

## Actualización y volumen

Las vistas consultan al entrar y cada 30 segundos mientras están activas; la web
refresca al recuperar foco/conexión y el móvil al volver a primer plano. Durante
una recarga o un error no se presenta la respuesta antigua. El móvil cancela y
elimina el resultado al salir. Las claves incluyen al usuario.

La fecha de actividad se filtra por septiembre–agosto para cursos consecutivos
`AAAA/AAAA` o `AAAA-AAAA`. Sin curso no se inventa actividad anual. Un nombre de
curso sin intervalo reconocible produce error explícito en los orígenes
fechados, no un falso cero. Consultas elegibles y grupos actuales no dependen
de deducir ese intervalo.

El escaneo de metadatos está limitado a 5.000 registros por origen antes de
autorizar/ordenar/paginar; al superar ese límite el origen se declara no
disponible y se ofrece su sección original. No se publica un total previo a
autorización. No se consultan archivos de Nextcloud ni servicios de IA/correo
para construir este panel.

## Contrato y esquema

`GET /api/my-collaborative-work` está definido en OpenAPI y dispone de cliente
React Query y validadores Zod regenerados. El endpoint es de solo lectura y
reutiliza modelos existentes: **no hay migración nueva ni necesidad de
`db push`**. El circuito oficial de migraciones se ha ejecutado dos veces en
una base temporal vacía, no en la base de desarrollo.

## Comprobaciones realizadas

- `pnpm --filter @workspace/api-spec run codegen`: correcto.
- `pnpm run typecheck`: correcto en todas las librerías y aplicaciones.
- `bash deploy/test-db.sh --collaborative-work-only`: **9 pruebas correctas**.
  El comando elimina credenciales heredadas, comprueba la identidad real de
  PostgreSQL, usa un socket privado sin escucha TCP, aplica las migraciones
  oficiales dos veces y bloquea proveedores/red externos. Todos los datos son
  ficticios y la base temporal se destruye al finalizar.
- Pruebas API: varias provincias/islas, asignaciones repetidas y varios módulos,
  coordinación/moderación, jefatura sin asignación personal, consultas
  contestadas/no contestadas, lecturas, recursos territoriales, referencias,
  paginación y caída parcial. La retirada de asignaciones oculta la actividad
  aunque queden inscripciones/chats antiguos; también se comprueban las
  denegaciones directas del hilo y la referencia.
- Pruebas de renderizado web/móvil, selección de elementos y navegación:
  **28 pruebas correctas** en cuatro archivos, con dobles de datos/rutas
  solo para presentación, no como prueba de autorización. Cubren carga,
  errores, vacíos, estados, filtros, paginación, etiquetas accesibles,
  `aria-checked`, enlaces nativos/web y retirada de datos de la caché móvil.
- Los tres servicios de desarrollo arrancaron. El endpoint sin sesión devuelve
  401. Las capturas de web y PWA muestran el acceso a usuarios, sin errores
  bloqueantes de arranque: **no verifican visualmente el panel autenticado**.

La ejecución completa de la suite web realizada durante esta fase obtuvo
359/360 pruebas correctas. Falló `lms-pdf-player.test.tsx`, ajeno a esta función;
sus dos pruebas pasaron al ejecutarse aisladamente. No se presenta esa suite
completa como aprobada. El conjunto específico anterior sí pasó íntegramente.

No se han realizado pruebas en dispositivos físicos, compilaciones nativas ni
un recorrido de navegador con sesión. Las pruebas de renderizado no sustituyen
esas comprobaciones. Esta fase no inicia la incorporación, los planes, los
documentos ni la generación de programaciones de fases posteriores.
