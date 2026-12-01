# Acta de validación de la auditoría integral

Fecha: 1 de diciembre de 2026. Código funcional inicial:
`0832b81f831cf831ceea1683b9c156565c315be4`.
No se probó ni modificó la instalación de producción. Esta acta no sustituye
la aceptación funcional de las fases posteriores.

## Entorno y prueba de aislamiento

Se reutiliza `deploy/test-db.sh`, con un modo **solo de auditoría**:

```sh
bash deploy/test-db.sh --collaboration-audit-only
```

Este comando:

1. Se relanza con `env -i`: conserva únicamente PATH, locale y ubicación temporal.
   No hereda DATABASE_URL, claves de IA, Resend, push, Nextcloud ni App Storage.
   No carga `.env` ni copia bases existentes.
2. Crea el clúster PostgreSQL temporal privado del mecanismo existente, como
   usuario no root, puerto 55439 y **sin escucha TCP**.
3. **Antes de migrar o insertar fixtures**, comprueba por SQL el nombre de
   base, `data_directory`, directorio de socket, ausencia de dirección TCP,
   `listen_addresses=''` y ausencia de objetos en `public`. Un fallo aborta.
4. Usa HOME, almacenamiento local y TMPDIR dentro de ese directorio temporal.
   El secreto JWT es ficticio. No arranca workers de la aplicación ni servicios
   de sistema; importa el servidor Express de pruebas.
5. Precarga `deploy/collaboration-audit-network.cjs` solo en los procesos de
   ensayo: bloquea `fetch` real, conexiones externas, puertos compartidos y
   sockets ajenos. Solo admite el socket PostgreSQL privado, IPC de tsx bajo
   TMPDIR privado y servidores loopback efímeros de pruebas (32768–65535).
   No es un aislamiento de sistema operativo contra código malicioso:
   está acotado a estas suites inspeccionadas y a los clientes Node usados.
6. Ejecuta pruebas negativas del bloqueo, instala esquema únicamente en la
   base nueva verificada y crea datos `ENSAYO`/`example.test`. La ruta vacía
   existente usa Drizzle push **sin force**, sobre cero objetos; nunca
   sincroniza una base compartida o existente. Las posteriores migraciones
   pasan por backup/preflight/SQL aditivo/verificación oficiales.
7. Ejecuta la selección API secuencial y conserva su código de salida; un
   fallo no se transforma en éxito y no impide comprobar recuperación SQL.
8. Repite dos veces migración, compara filas canario y sesión, restaura un
   dump en otra base del mismo clúster y verifica esquema/filas restauradas.
9. Al salir detiene y elimina exclusivamente su propio clúster/directorio.

Los canarios del recorrido de preservación incluyen usuario inactivo con
`token_version`/`session_nonce`, tabla ajena, módulo, hilo/post, recurso, página
wiki, chat y mensaje. La comparación es de sus filas completas antes/después
y tras restauración. **No** contiene bytes de Nextcloud ni un backup real de
archivos externos.

Reproducción rápida de almacenamiento sin repetir la suite API:

```sh
bash deploy/test-db.sh --collaboration-audit-only --storage-only
```

Ese modo **omite** API y no debe presentarse como regresión API superada.
El ensayo emite además el número de disparadores de inmutabilidad inmediatamente
después de la instalación vacía para hacer visible la incidencia detectada.

## Comandos y resultados observados

### API: línea base, no verde

Selección ejecutada por el runner:

```sh
pnpm --filter @workspace/api-server exec vitest run \
  test/invitations.test.ts test/profile.test.ts test/teaching-profile-access.test.ts \
  test/academic-assignment-family-scope.test.ts test/academic-years.test.ts \
  test/department-head-modules.test.ts test/teacher-module-visibility.test.ts \
  test/forums.test.ts test/forum-collaboration.test.ts test/forum-curriculum-review.test.ts \
  test/forum-agreements.test.ts test/curriculum-resources.test.ts \
  test/forum-digests.test.ts test/nextcloud.test.ts
```

**No ejecutar esta lista desnuda con DATABASE_URL heredada.** La forma segura
es el runner anterior.

Resultado: **14 archivos; 145 pruebas, 144 superadas y 1 fallida**. Duración de
Vitest en la primera ejecución: 55,42 segundos; en la ejecución conjunta final
con canarios históricos: 65,14 segundos, con el mismo resultado API. La suite fallida es
`forum-agreements.test.ts`, caso
`publishes one immutable wiki snapshot with reservations, scoped reads and idempotent retries`:
la escritura directa de `wiki_pages.content` no fue rechazada
(`artifacts/api-server/test/forum-agreements.test.ts:225`).

Diagnóstico contrastado con código: `deploy/db.sh` distingue base vacía
(`apply_empty_schema`, Drizzle) y existente (SQL de migraciones);
`deploy/migrations/forum-agreements.sql:42–58` instala función/disparador que
no se declara como tal en el esquema Drizzle. La primera instalación no
ejecuta esa migración SQL adicional. El bloqueo por API no sustituye la
protección a nivel de PostgreSQL.

**No se corrigió este comportamiento en esta tarea de auditoría.** Queda como
K03 y requisito impeditivo de candidata. No atribuir este resultado al servidor
instalado ni afirmar que todos sus datos estén desprotegidos.

Los primeros intentos de preparar el ensayo se detuvieron antes de la suite:
el bloqueo de sockets también bloqueaba el IPC de tsx. Se acotó la excepción
a su directorio privado y se contempló la forma de argumentos normalizados
de Node. Los bloqueos negativos siguieron activos. Un fixture posterior de
preservación necesitó informar autor/remitente obligatorios; se corrigió solo
el dato ficticio, no el esquema ni la aplicación.

### Web: reglas y componentes, sin navegador

```sh
env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 \
  pnpm --filter @workspace/web exec vitest run \
  src/lib/forum-agreement.test.ts \
  src/lib/forum-collaboration-classify.test.ts \
  src/lib/forum-curriculum-parser.test.ts \
  src/lib/curriculum-resources.test.ts \
  src/lib/collab-tracking.test.ts \
  src/components/forum-collaboration.test.tsx \
  src/components/forum-curriculum-review.test.tsx
```

Resultado: **7 archivos, 46 pruebas superadas**, 6,93 segundos.
Pruebas de reglas/jsdom: no certifican navegación autenticada, diseño visual,
Expo nativo ni coedición.

### Tipos

```sh
env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 pnpm run typecheck
```

Resultado: bibliotecas, API, web, móvil, sandbox y scripts superados.
No se cambió el contrato ni se necesitó codegen.

### Preservación, migraciones y restauración

Comando: modo `--storage-only` descrito arriba. **Superado**, salida 0:

- Identidad del clúster privado y bloqueo de conexiones comprobados.
- Instalación vacía: **107 tablas, 996 columnas** verificadas.
- Disparadores `forum_agreement_page_immutable` tras instalación vacía:
  **0**, cuando se espera 1; corroboración independiente de K03.
- Dos migraciones repetidas por la ruta existente, con respaldo previo
  y verificación posterior; filas históricas y sesión canario idénticas.
- Dump completo restaurado en otra base temporal; esquema y mismas filas
  canario comparadas correctamente.

El código 0 de este modo certifica sus comprobaciones de preservación y
restauración, **no** resuelve K03 ni certifica la suite API. El dato del
disparador se informa, no se altera para hacer pasar el ensayo.
No confundir restauración PostgreSQL con restauración de originales remotos.

**Resultado conjunto adicional (K14):** el modo completo, con los canarios
históricos añadidos, ejecutó la misma selección API (144/145), completó las
dos migraciones y falló en la comparación `before.json` / `after.json`
(primera diferencia en byte 1645). Abortó antes de restaurar el dump en ese
recorrido, como corresponde a su comprobación estricta.

El modo `--storage-only` sí conserva las mismas filas y restaura correctamente.
Por tanto, hay una diferencia asociada al recorrido que incluye las suites,
pero **no se ha identificado qué fila/campo cambia ni qué operación lo
origina**. No atribuirla sin evidencia a borrado, pérdida de sesión o fallo
de una migración. El clúster se eliminó al salir y solo contenía ficticios.
La reproducción está disponible en el comando completo; el siguiente
diagnóstico debe comparar snapshots también inmediatamente después de API,
sin debilitar la comparación ni modificar funcionalidad para ocultarla.

La línea base integrada queda **roja** por el fallo API y la comparación,
no se presenta el ensayo independiente de almacenamiento como éxito conjunto.

## Matriz de las 25 pruebas obligatorias del adjunto

T01–T12 remiten al [catálogo de pruebas](colaboracion-integral-auditoria.md).
«Parcial» significa que **no** se ha aceptado el requisito completo.

| Nº | Obligación | Cobertura observada en esta auditoría | Pendiente / puerta |
|---|---|---|---|
| 1 | Registro docente | T01 ejecutada, invitaciones y límites | Recorrido completo nuevo de incorporación A3 |
| 2 | Completar perfil | T01 ejecutada | Verificación de pantallas nuevas web/PWA A3 |
| 3 | Configuración autonómica | Helpers de alcance y superadmin, parcial | D01 y ambas provincias en flujos completos |
| 4 | Alternativa provincial | T02 y decisiones Nextcloud simuladas | Aceptación transversal sin ampliación de permisos |
| 5 | Centros de distintas islas | Territorio reutilizable, parcial | Fixture A/B con islas distintas y recorrido D15 |
| 6 | Grupos por módulo | T02/T03 y acceso, parcial | Plan/grupo completo con voluntariado A4 |
| 7 | Plan repetido sin duplicados | T03 prueba hilos repetidos/concurrentes | Plan aún inexistente; pruebas A4 |
| 8 | Gestión de tareas | Sin prueba de tareas grupales | Campos, estados y tres vistas A4 |
| 9 | Delegación | T04 síntesis ejecutada | Sustitución/dinamización de plan A5 |
| 10 | Coedición real | **No ejecutada**; proveedor simulado | Nextcloud/Collabora de ensayo autorizado B6/D17 |
| 11 | Versiones | T03/T04 ejecutadas, 1 fallo SQL inicial | Resolver K03 y versión de bytes remotos B8 |
| 12 | Apertura/cierre consulta | T04 ejecutada | Calendario/ampliaciones y recordatorios B7 |
| 13 | Reservas/discrepancias | T04 ejecutada | Abstención explícita B7 |
| 14 | Publicación | T04 parcial, fallo inmutabilidad SQL | K03, revisión humana y archivo real autorizado |
| 15 | Programaciones | Funcionalidad no localizada | Generador + tres exportaciones B9 |
| 16 | Clasificación curricular | T05 y T11 ejecutadas | Integración de futuras colecciones C10 |
| 17 | Solucionarios | T05 permisos/referencias ejecutada | Archivo original y exportación real C10/D17 |
| 18 | Revocación | T02/T04 y T06 simulado ejecutados | Archivo/sesión abierta/cache/IA reales D15/D17 |
| 19 | Cambio de curso | T07 transición ejecutada; inspección de limpieza global | No ejecutar activación en compartida; resolver K01 antes de C13 |
| 20 | Historia documental | Snapshots T04 parciales; canarios SQL separados | Programación/plan futuro y bytes con acceso actual |
| 21 | Copia/restauración | Ensayo SQL temporal separado | Bytes locales/Nextcloud, manifiesto, permisos y código D16 |
| 22 | Caídas Nextcloud/Collabora | T04/T06 respuestas simuladas | Fallo del proveedor real, reintento/revocación y editor D17 |
| 23 | Sin IA | Suite de colaboración sin claves reales | Desconexión/configuración ausente de todos los flujos nuevos C11 |
| 24 | Móvil/PWA | Tipos y reglas compartidas web; antecedentes T12 | Sesión en Expo/PWA y dispositivos Android/iOS D15/D17 |
| 25 | Múltiples usuarios | Concurrencia funcional T03/T04/T08 | No es prueba de carga; fijar usuarios/latencia/errores y medir D15 |

## Qué no se ejecutó y por qué

- Suite API general sin filtro: excluida de esta línea base acotada; el archivo
  Vitest general no prueba por sí mismo identidad de DB. El proyecto general
  de aislamiento existente no se duplica aquí.
- `academic-year-chat-cleanup.isolation.test.ts`: disponible en
  `bash deploy/test-db.sh --chat-cleanup-only`, **no ejecutada aquí**. Su objetivo
  es confirmar borrado; pasarla no prueba continuidad. Requiere la misma
  limpieza de entorno y controles de proveedores antes de incorporarla a
  esta línea base; no sugerir ejecutarla contra DB compartida.
- Suites especializadas IA, importación LMS y monitorización normativa:
  fuera de la regresión seleccionada; algunas requieren su propio clúster/
  guardas. No están declaradas superadas ni bloquean la auditoría documental.
- Instalador/actualizador completo, apt/nginx/systemd: no ejecutados.
- Proveedores reales Nextcloud/Collabora, correo, IA y push: no hay autorización
  de uso de servicios/destinatarios reales en esta fase; bloqueados por defecto.
- Navegador autenticado, capturas nuevas, pruebas visuales y carga concurrente:
  no se cambió UI ni se implantó una función; se reservan para la aceptación
  correspondiente. Los documentos históricos no se reutilizan como prueba actual.
- La captura pública de comprobación no pudo cargar el preview (respuesta HTTP
  fallida). No se arrancaron servicios ni se dedujo un fallo funcional de la
  aplicación a partir de ello; el arranque visual queda sin verificar.
- Demo y producción: no inspeccionadas, copiadas, migradas ni desplegadas.

## Reproducibilidad y evidencias retenidas

Los resultados resumidos, comando, línea base y fallo están versionados en esta
acta. Los logs de ejecución son temporales y no una dependencia de la entrega.
Quien reproduzca puede guardar salida con `2>&1 | tee` y `set -o pipefail` en
su directorio local de resultados; no incorporar dumps, claves, datos reales ni
grandes compilaciones al repositorio. El runner siempre devuelve fallo cuando
la selección API falla.

La puerta de salida de esta **auditoría** es identificar y reproducir las
brechas con seguridad, no hacer pasar funcionalidad pendiente. La puerta de
entrada de una versión candidata exige cerrar K01/K03 y las pruebas externas
indicadas en el [registro](colaboracion-integral-registro.md).
