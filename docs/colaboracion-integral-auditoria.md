# Auditoría de la evolución colaborativa integral

Fecha: 1 de diciembre de 2026. Alcance: **Administración y Gestión**.
Esta entrega es exclusivamente la auditoría inicial; no implementa los bloques
funcionales siguientes ni autoriza su publicación.

## Línea base y custodia

- Código inspeccionado: `0832b81f831cf831ceea1683b9c156565c315be4`.
- Estado inicial: `main`, árbol limpio, sin cambios locales que apartar.
- Punto de restauración local: etiqueta `audit-colaboracion-integral-base-20261201`
  sobre ese commit. La etiqueta es una referencia de código, **no un respaldo
  de PostgreSQL ni de archivos**, y no se ha enviado a ningún remoto.
- Rama creada sin forzar: `feature/colaboracion-intercentros-integral`.
  No se cambió ninguna rama del servidor ni se hizo merge, push o despliegue.
  El commit de esta fase se identifica con
  `git log --oneline --grep='audit: baseline colaboracion integral'`.
- Las referencias Git no viajan necesariamente en una integración de archivos:
  verificar la etiqueta y la rama en el repositorio de destino antes de continuar.
  El SHA completo anterior permite identificar el punto inicial aunque no viaje
  la etiqueta. Nunca restaurar con `reset --hard` ni descartar trabajo posterior.
- No se consultó la base compartida ni producción. No se copiaron bases reales,
  se ejecutaron actualizadores de servidor ni se tocaron credenciales/sesiones.

## Conclusiones

1. Reutilizar foros estructurados, currículo versionado, biblioteca curricular,
   acuerdos, seguimiento, avisos agrupados, espacios y Nextcloud. No reconstruirlos.
2. No existen todavía planes/tareas colaborativos de módulo, panel personal
   integral, interlocución formal, generador de programaciones ni colecciones
   pedagógicas completas. Las tareas privadas de coordinación no equivalen
   a tareas voluntarias de un grupo.
3. **Bloqueo crítico:** `PUT /academic-years/active` exige confirmar el borrado
   de conversaciones y elimina globalmente chats/mensajes, reacciones,
   ocultaciones y pertenencias; después procesa borrado de bytes. Es contrario
   al objetivo de continuidad si se usa como transición colaborativa.
4. **Diferencia territorial:** `superadmin` tiene alcance global; `coordinator`
   es provincial en gestión general. En módulos globales existen excepciones
   expresas para coordinación. No asumir que un coordinador sin provincia es
   autonómico en todos los recursos. No se inspeccionó la cuenta instalada.
5. El sondeo `status.php` de acuerdos **no** demuestra acceso al archivo,
   integridad de bytes ni coedición real. El borrador remoto puede cambiar.
6. La IA dispone ya de lectura administrativa de Group Folders con filtros
   locales y exclusión de ACL avanzadas. Esto no equivale a autorización por
   sesión del usuario; revisar expresamente antes de reutilizar para documentos
   contextuales. No ampliar esa vía silenciosamente.
7. **Bloqueo de instalación nueva:** la suite detecta que una escritura directa
   puede modificar una referencia publicada porque la creación inicial omite
   el disparador SQL de inmutabilidad. La migración de base existente sí
   contiene su definición. No se corrigió funcionalidad en esta auditoría.
8. La línea base conjunta también detecta una diferencia en las filas canario
   después de API+migraciones. El recorrido sin API sí preserva y restaura.
   La causa concreta queda pendiente de diagnóstico (K14), sin afirmar pérdida
   de datos reales ni responsabilizar sin evidencia a una migración.

## Qué se considera evidencia

`existente` = mecanismo localizado en el código; no implica prueba real de
proveedores ni presencia en la instalación. `parcial` = base reutilizable con
brechas concretas. `pendiente` = no se localizó una implementación integral.
Una prueba localizada no se presenta como ejecutada: el acta de
[validación](colaboracion-integral-validacion.md) separa ambas cosas.

Los documentos de octubre son **antecedentes**, no un certificado vigente.
Por ejemplo, el diagnóstico antiguo decía cero RA/CE en aquella base; hoy el
repositorio incorpora un catálogo con 75 módulos verificados declarados,
76 incluidos, 72 con currículo, 4 vacíos y 9 incidencias manuales. Sus JSON
contienen 414 resultados y 2.833 criterios. Son recuentos de archivos versionados,
no de la base de desarrollo ni de producción, ni una nueva validación normativa.
No se ejecutaron seeds curriculares oficiales durante esta auditoría.
FP Adaptada incluye capacidades/competencias que **no son RA ordinarios**.

## Inventario contrastado

Rutas de esta tabla relativas a la raíz; en la matriz se usan los códigos E/T.

| Código | Área y evidencia actual | Alcance observado / límite |
|---|---|---|
| E01 | `lib/db/src/schema/{users,provinces,islands,municipalities,centers,cycles,modules,trainingOffer,teachingAssignments,academicYears,teacherYearConfirmations,invitations}.ts` | Directorio, territorio, oferta, asignaciones anuales, confirmaciones e invitaciones; no interlocutor formal ni fecha de incorporación general por curso |
| E02 | `artifacts/api-server/src/middlewares/auth.ts`: `resolveReadScope`, `hasScopeOver`, `canManageUser`; `src/lib/teachingModuleAccess.ts` | Separar lectura, gestión, centro/provincia, asignación activa y membresía |
| E03 | `lib/db/src/schema/{moduleMemberships,forums,forumCollaboration}.ts`; API `src/routes/{forums,forumCollaboration}.ts`; `lib/db/src/forumCurriculum.ts` | Coordinador por módulo, moderadores, hilos, 16 apartados, fuentes, huella curricular e historial; no plan con tareas |
| E04 | API `src/routes/forumAgreements.ts`, `src/lib/forumAgreementSupport.ts`; esquema `forumAgreements.ts` | Estados, síntesis delegada, censo, posturas, historial y página inmutable; sin calendario de consulta ni huella de bytes remotos |
| E05 | Esquema `resources.ts`, `resourceCurriculum.ts`; API `src/routes/curriculumResources.ts`, `src/lib/resourceCurriculumAccess.ts` | Licencia, versión, audiencia, archivo, asociaciones RA/CE y referencia canónica; sin colección pedagógica ordenada |
| E06 | API `src/routes/forumTracking.ts`; web `src/pages/foros-seguimiento.tsx`, `src/lib/collab-tracking.ts` | Pilotos visibles y personas/centros únicos; no filtro anual de hechos ni todos los indicadores del encargo |
| E07 | API `src/routes/{collab,collaborativeSpaces}.ts`; `src/lib/{nextcloud,moduleNextcloudSync,oidc}.ts` | Grupos/carpetas, SSO y reconciliación; espacios independientes con matrícula manual, no equivalentes a grupos automáticos de módulo |
| E08 | API `src/lib/{aiKnowledge,aiKnowledgeNextcloud}.ts`, `src/routes/ai.ts` | Conocimiento autorizado, indexación y proveedores existentes; no asistente completo del plan ni garantía automática sobre revocaciones concurrentes |
| E09 | Esquema `forumDigests.ts`; API `src/lib/{forumDigestQueue,forumDigestWorker,notify,push,email}.ts` | Cola agrupada, reintentos y canales configurables; no resumen semanal integral |
| E10 | API `src/routes/academicYears.ts:189–389`, `src/lib/academicYearTransition.ts`, `src/lib/chatAttachmentDeletionWorker.ts` | Copia de asignaciones/oferta/grupos separada de activación; activación borra todos los chats y encola adjuntos, sin filtro por curso/familia |
| E11 | Esquema `coordinatorTasks.ts`, `annualReports.ts`; API `src/routes/{coordinatorTasks,dashboard}.ts` | Tareas privadas del coordinador y memorias/estadísticas generales; no tareas voluntarias intercentros ni memoria colaborativa completa |
| E12 | `artifacts/web/src/{App.tsx,pages/foros.tsx,components/forum-collaboration.tsx,components/forum-curriculum-review.tsx,components/forum-agreement/,pages/espacio-colaborativo.tsx}` | Pantallas reales existentes; integrar accesos, no crear otra app |
| E13 | `artifacts/movil/app/{foros.tsx,foros/modulo/[id].tsx,foros/tema/[id].tsx,espacios-colaborativos.tsx}` | Cliente Expo/PWA independiente; acuerdos priorizan consulta/postura, gestión remite a web |
| E14 | `lib/api-spec/openapi.yaml:841–1090,3160–3235,5969–6210`; `lib/api-zod`, `lib/api-client-react` | Contratos de seguimiento, colaboración, acuerdos y curso; toda nueva forma debe pasar por contrato/codegen |
| E15 | `deploy/{install.sh,update.sh,db.sh,verify-schema.ts,test-db.sh}`, `deploy/migrations/`, `deploy/nextcloud/` | Actualización solo main; migraciones existentes aditivas y verificación; no ejecutar instalador/actualizador aquí |
| E16 | `scripts/src/lib/{seed-learning-outcomes,seed-forum-curriculum,seed-forum-threads,seed-fpa,fp-adapted-catalog}.ts`, `scripts/src/data/{learning-outcomes-adg,curriculum-sources-adg,fpa-adg}.json` | Currículo con procedencia y casos pendientes; no inferir vigencia a partir de URL ni rellenar ausencias |
| E17 | `docs/colaboracion-intercentros-{diagnostico,validacion,uso,recursos,acuerdos,seguimiento,avisos}.md` | Manuales históricos por funcionalidad; no sustituyen nueva prueba real ni cinco manuales por perfil |
| E18 | `docs/{instalacion-actualizacion,manual-funcionamiento-red}.md`, `README.md`, `replit.md` | Operación y manual general; actualizar por fase sin prometer lo pendiente |
| E19 | `lib/db/src/schema/wikiModuleCollections.ts` | Referencia heredada de colecciones externas; **no** colección didáctica nativa reutilizable como producto terminado |

Prefijo de API en E02–E11: `artifacts/api-server/`. Prefijo de esquemas
abreviados: `lib/db/src/schema/`. Los nombres agrupados representan archivos
existentes, no tablas nuevas propuestas.

### Catálogo de pruebas localizadas

Todas las rutas T01–T10 están en `artifacts/api-server/test/`.

| Código | Archivos / qué comprueban |
|---|---|
| T01 | `invitations.test.ts`, `profile.test.ts`, `teaching-profile-access.test.ts`: alta, perfil, límites y acceso |
| T02 | `academic-assignment-family-scope.test.ts`, `department-head-modules.test.ts`, `teacher-module-visibility.test.ts`, `forums.test.ts`: ámbito familiar, asignaciones, jefatura y foros |
| T03 | `forum-collaboration.test.ts`, `forum-curriculum-review.test.ts`: generación repetida/concurrente, fuente/identidad, revisión y recuperación curricular |
| T04 | `forum-agreements.test.ts`: seguimiento, permisos, delegación, consulta, reservas, publicación, inmutabilidad y pérdida de acceso; Nextcloud simulado |
| T05 | `curriculum-resources.test.ts`: asociaciones, duplicados, biblioteca antigua, licencia/audiencia/archivo y fuentes IA |
| T06 | `nextcloud.test.ts`, `independent-nextcloud.test.ts`: decisiones y reconciliación con respuestas simuladas |
| T07 | `academic-years.test.ts`, `academic-year-chat-cleanup.isolation.test.ts`: transición y limpieza destructiva; esta última solo en clúster dedicado |
| T08 | `forum-digests.test.ts`: agrupación, concurrencia, reintentos y revocación con push simulado |
| T09 | `ai-knowledge-isolation.test.ts`, `ai-knowledge-nextcloud.unit.test.ts`: fuentes/aislamiento y proveedor simulado; no prueba real de IA |
| T10 | `forum-deployment-seed.test.ts`, migraciones de moderación y `deploy/test-db.sh`: instalación, preservación y recuperación SQL |
| T11 | `artifacts/web/src/lib/{forum-agreement,forum-collaboration-classify,forum-curriculum-parser,curriculum-resources,collab-tracking}.test.ts`, componentes `forum-collaboration.test.tsx`, `forum-curriculum-review.test.tsx` |
| T12 | Antecedentes de navegador en E17; no reejecutados ni equivalentes a Android/iOS, coedición, push o rendimiento reales |

## Matriz completa de requisitos

La columna «Ref.» sigue los apartados del adjunto
`attached_assets/Pasted--INSTRUCCIONES-DE-DESARROLLO-COORDINAFP-Evoluci-n-del-s_1796146114953.txt`
(870 líneas). Las listas dentro de una fila se auditan conjuntamente cuando
comparten estado; la brecha enumera las diferencias. «Sin prueba» es una carencia,
no una validación implícita. Las fases A–D se detallan en el registro enlazado.

| ID / Ref. | Requisito cubierto | Estado | Evidencia / pruebas | Brecha, dependencia o decisión |
|---|---|---|---|---|
| R01 · 1 | Cooperación por módulos entre centros/islas; programaciones, RA/CE, materiales, actividades e instrumentos | parcial | E03–E07; T02–T05 | Plan/programación integradora pendientes; no burocracia adicional |
| R02 · 1 | Experiencias, proyectos, acuerdos y conocimiento permanente | parcial | E03–E05, E17; T03–T05 | Proyectos/planes con entregables aún sin entidad integrada |
| R03 · 2 | Auditar código, esquema, permisos, API, web/móvil antes de cambiar funciones | existente | Este inventario/matriz | Auditoría de repositorio, no del servidor |
| R04 · 2 | Rama independiente y punto de restauración; inventario | existente | Custodia anterior | No confundir código con copia de bytes |
| R05 · 2 | Solo desarrollo/pruebas y datos ficticios, sin producción ni demo real copiada | existente | Acta de validación; runner temporal | Mantener misma puerta en cada fase |
| R06 · 2 | No reconstruir, eliminar funciones/datos/usuarios/mensajes/acuerdos, reinstalar o variar permisos/sesiones | parcial | E10, E15; T07 | Activación de curso incompatible con preservación; no ejecutarla en compartida |
| R07 · 2 | Sin credenciales en Git, migración productiva, push destructivo ni publicación automática | existente | Cambio limitado a documentos y ensayos | Sin despliegue, cambios de secretos ni sincronización forzada |
| R08 · 2 | Migraciones aditivas/transaccionales/idempotentes y pruebas de toda novedad | parcial | E15; T10 | Cada funcionalidad nueva deberá aportar sus pruebas/migraciones; no se adelantan aquí |
| R09 · 3 | Mantener coordinaciones autonómica/provincial, prospección y jefaturas | parcial | E01–E02; T01–T02 | Confirmar correspondencia del perfil autonómico con permisos globales, sin ampliarlos |
| R10 · 3 | Mantener coordinación/moderación modular y límites docentes | existente | E02–E03; T02–T04 | Distinguir asignación y pertenencia; no crear rol global de dinamizador |
| R11 · 3 | Probar gestión de ambas provincias y alternativa provincial | parcial | E02, E07; T02,T06 | Falta aceptación integral de configuración autonómica y dos provincias con todos los recursos |
| R12 · 3 | Grupos modulares autonómicos/intercentros sin exigir misma provincia | parcial | E03,E07; T02,T06 | Módulos globales lo permiten; escenarios de dos islas/provincias reales de demo pendientes |
| R13 · 4 | «Mi trabajo colaborativo» como entrada sin sustituir secciones | pendiente | E06,E12–E13 | Reutilizar navegación compacta; tarea posterior ya prevista |
| R14 · 4.1 | Módulos y grupos propios, próximas reuniones y debates nuevos | parcial | E03,E07,E09,E12–E13 | Fuentes separadas, sin agregador personal con enlaces |
| R15 · 4.1 | Consultas pendientes, tareas asignadas/aceptadas y documentos por revisar | pendiente | E04,E11 como base | Faltan tarea grupal y revisión documental contextual |
| R16 · 4.1 | Recursos y referencias recientes, vencimientos y avisos relevantes | parcial | E04–E06,E09 | Agregar por usuario y plazo; enlaces directos de todas las actuaciones |
| R17 · 4.2 | Tarjeta con código, nombre, ciclo, responsable, participantes y centros | parcial | E03,E06,E12 | Componentes dispersos; no tarjeta personal completa |
| R18 · 4.2 | Tarjeta con tareas/consultas/debates/documentos/estado del plan | pendiente | E03–E06 bases | Depende del modelo de plan y tareas |
| R19 · 4.2 | Accesos foro, espacio, recursos, documentación, plan, acuerdos, RA/CE | parcial | E03–E07,E12–E13 | Enlaces existentes por sección; falta tarjeta y plan |
| R20 · 4.3 | Docente propio, dinamizador grupo, jefatura centro, autonomía global | parcial | E02,E06 | Nuevo agregador no debe ampliar lectura; decidir autonomía y delegación |
| R21 · 5 | Fecha inicial 31/01/2027 configurable por curso, sin bloqueo de altas tardías | pendiente | E01 confirma otro plazo, no este | No reutilizar sin más la ventana de confirmación de 15 días |
| R22 · 5.1 | Centros directorio/con jefatura/con interlocutor/con docentes/sin participación | parcial | E01,E11; T01 | Falta interlocutor y definición de «sin participación» |
| R23 · 5.1 | Docentes registrados, completos e incompletos; invitaciones pendientes/usadas/caducadas | parcial | E01,E11; T01 | Reunir contadores sin duplicar ni exponer perfiles fuera de ámbito |
| R24 · 5.1 | Módulos con/sin participantes | parcial | E03,E06 | Definir participante: asignado, inscrito o activo; no mezclar |
| R25 · 5.2 | Filtros provincia/isla/municipio/centro/ciclo/módulo/estado de incorporación | parcial | E01,E11 | Falta seguimiento conjunto; mantener filtros territoriales |
| R26 · 5.2 | Centros sin jefatura, docente único, responsable de familia, FP Adaptada en otro departamento | pendiente | E01,E16 | Interlocución autorizada con alcance/caducidad explícitos; no jefatura ficticia |
| R27 · 5.3 | Preparar recordatorios, confirmar masivo, revisar destinatarios, registrar resultados y deduplicar autorizados | parcial | E09; T01,T08 | No hay envío de incorporación completo; revisión previa obligatoria |
| R28 · 5.3 | Valorar verificación de correo con integración existente sin bloquear cuentas | parcial | E01; esquema `certificateEmailVerifications.ts` | Verificación de certificados no es verificación universal de registro |
| R29 · 6 | Plan de trabajo integrado en módulo | pendiente | E03,E11 | Las tareas privadas no sirven como plan multiusuario |
| R30 · 6.1 | Generar desde módulo/curso/currículo/RA/CE/apartados/recursos/acuerdos previos | parcial | E03–E05,E16; T03 | Se generan hilos, no propuesta de plan contextual |
| R31 · 6.1 | Plan idempotente, editable, confirmado por responsable | pendiente | T03 cubre solo hilos | Clave módulo/curso/plantilla, concurrencia y confirmación separada |
| R32 · 6.2 | Plantillas: recopilar programaciones, revisar normativa y RA/CE, secuenciar, temporalizar, metodología, actividades | parcial | E03: 16 apartados | Son debates, no actuaciones del plan |
| R33 · 6.2 | Plantillas: instrumentos/calificación orientativa/diversidad/recuperación/materiales/referencias/integración/revisión final | parcial | E03 | Convertir en propuestas voluntarias adaptadas al módulo, no obligaciones |
| R34 · 6.2 | Adaptar estructura a capacidades/competencias de FP Adaptada | parcial | E16 | Nueve incidencias manuales; no convertir capacidades en RA ficticios |
| R35 · 6.3 | Tarea: título/descripción/objetivo/módulo/curso/responsable/participantes | pendiente | E11 privada, no grupal | Modelo compartido y aceptación voluntaria pendientes |
| R36 · 6.3 | Tarea: inicio/fin/prioridad/estado/documentos/debates/recursos/entregable/historial | pendiente | E03–E05,E11 bases | Referencias estables, historial y permisos de origen |
| R37 · 6.3 | Estados pendiente/preparación/desarrollo/revisión/consulta/finalizada/aplazada/archivada | pendiente | E11 no equivale | Transiciones y pruebas por rol |
| R38 · 6.3 | Vistas lista/calendario/Kanban sencillo | pendiente | E12–E13 | Backend y tres vistas funcionales, no mockups |
| R39 · 6.4 | Ofrecerse voluntario, asignar con aceptación y dinamizar sin ranking | pendiente | E03 pertenencia como base | No derivar rendimiento individual de contadores |
| R40 · 7 | Reutilizar membresía/coordinación/moderación sin roles paralelos | parcial | E03; T02,T04 | Mantener separación de facultades |
| R41 · 7 | Dinamizador: plan, actuaciones, tareas, reuniones, debates y voluntarios | parcial | E03,E07 | Faltan plan, tareas y selección voluntaria |
| R42 · 7 | Dinamizador: síntesis, documentos, consultas, seguimiento e informes | parcial | E04,E06; T04 | Delegación de síntesis existe; no delegación general automática |
| R43 · 7 | Validación/publicación reservadas; sustitución/delegación con historial | parcial | E04; T04 | Falta vigencia/sustituciones del dinamizador; decidir alcance |
| R44 · 8 | Mantener Nextcloud/Collabora, sin otro almacén | existente | E07 | No reinstalar ni sustituir; uso real no verificado |
| R45 · 8.1 | Crear documentos desde plan/tarea/debate/acuerdo/apartado/RA-CE | pendiente | E04,E07 | Plantilla local y enlace manual existentes, no creación contextual remota |
| R46 · 8.1 | Plantillas programación/unidad/situación/supuesto/actividad/rúbrica/instrumento/banco/acta/informe/acuerdo | parcial | E04 plantilla acuerdo; actas existentes | Catálogo y creación remota de once tipos pendientes |
| R47 · 8.1 | Original único en módulo autorizado, ID estable y referencias sin copias por sección | parcial | E04,E05,E07 | Definir fileId y versionId verificables con sesión autorizada |
| R48 · 8.2 | Carpetas 01 Programaciones, 02 Unidades, 03 Actividades, 04 Instrumentos, 05 Solucionarios | pendiente | E07 carpeta base | Crear solo ausentes, sin mover ni renombrar nada |
| R49 · 8.2 | 06 Recursos, 07 Acuerdos, 08 Actas, 09 Histórico; no borrar/mover archivos previos | pendiente | E07 | Provisionar mínimo necesario de forma idempotente |
| R50 · 8.3 | Coherencia foro/biblioteca/documentación/Nextcloud/Collabora/acuerdos/planes | parcial | E02–E08; T02–T06 | Contrato de capacidades y comprobación de proveedor pendientes |
| R51 · 8.3 | Centros/provincias distintos, baja, cambio de centro/asignación/curso y revocación | parcial | E07,E10; T02,T04,T06,T07 | Prueba real de revocación y sesiones de editor; bloqueo de activación destructiva |
| R52 · 8.3 | No usar cuenta administrativa para eludir acceso del usuario | parcial | E07–E08 | IA usa lectura administrativa filtrada; revisar frente al requisito, sin considerarla sesión de usuario |
| R53 · 9 | Preservar acuerdos, estados, posturas, historial y publicación versionada | parcial | E04; T04 | Inmutabilidad SQL falla tras instalación vacía; conservar IDs y URLs, no crear sistema paralelo |
| R54 · 9.1 | Apertura/cierre previstos, ampliación justificada, recordatorios, pendientes y aviso al dinamizador | pendiente | E04 sin campos específicos | Migración aditiva y reglas de fechas; no cerrar por reloj |
| R55 · 9.1 | Indicadores, cierre motivado y ningún consenso automático | existente | E04,E06; T04 | Añadir calendario sin alterar cierre humano |
| R56 · 9.2 | Versión exacta consultada y borrador separado, sin cambios silenciosos | parcial | E04 snapshot de texto; T04 | No congela bytes/versionado del archivo remoto |
| R57 · 9.2 | Estudiar versión Nextcloud y SHA-256 identificable | pendiente | E03 tiene hash curricular, no documental | No confundir huella RA/CE con hash de archivo; decisión técnica tras ensayo autorizado |
| R58 · 9.3 | Elegibles/efectivos/centros/a favor/reservas/en contra | existente | E04; T04 | Censo congelado y una postura por persona/versión |
| R59 · 9.3 | Abstención diferenciada de ausencia; porcentajes orientativos y criterios de grupo | parcial | E04 tres posturas | Falta abstención explícita y configuración orientativa; no aprobación institucional |
| R60 · 9.4 | Advertencia literal y versiones/fuentes/reservas/responsables/referencias | parcial | E03–E04; T04 | Advertencia presente; fallo de protección SQL inicial impide certificar conservación inmutable |
| R61 · 10 | Programación didáctica colaborativa integradora | pendiente | E03–E05 | No confundir plantilla de acuerdo con programación completa |
| R62 · 10.1 | Elegir apartados y versiones, detectar pendientes e incorporar referencias | pendiente | E03–E04 contienen entradas | Selector y ensamblado trazable por versión |
| R63 · 10.1 | Recursos/anexos/tablas RA-CE/temporalización/instrumentos/reservas/fuentes normativas | pendiente | E03–E05,E16 | Respetar permisos y ausencias; sin contenido ficticio |
| R64 · 10.1 | Reutilizar 16 apartados sin inventar currículo ni ocultar incompletos | parcial | E03,E16; T03 | Adaptar plantilla y señalar pendiente de forma visible |
| R65 · 10.2 | Curso/módulo/versión curricular/fecha/apartados/versiones/autorías/fuentes/estado | pendiente | E03–E04 bases | Instantánea generada con procedencia completa |
| R66 · 10.2 | Borrador/revisión/referencia/archivo | pendiente | E04 estados de acuerdo diferentes | Estado documental propio, no aprobación institucional |
| R67 · 10.3 | DOCX/PDF/ODT con portada/índice/numeración/tablas/referencias/anexos y copia editable local | parcial | E04 Word de acuerdo | Exportador integral y pruebas de tres formatos pendientes |
| R68 · 11 | Preservar biblioteca y asociaciones RA/CE | existente | E05; T05 | No copiar bytes para catalogar |
| R69 · 11 | Colecciones/unidades/secuencias/bancos actividades-preguntas/supuestos/instrumentos/rúbricas/complementarios | pendiente | E05,E19 | Tabla legacy wiki no cubre colecciones pedagógicas |
| R70 · 11 | Múltiples referencias sin duplicar archivos; autor/procedencia/licencia/versión/clasificación | parcial | E05; T05 | Estructura de colección y versiones del conjunto pendientes |
| R71 · 11.1 | Estados inicial/pendiente/en revisión/revisado/recomendado/actualizar/archivo, observaciones y mejora voluntaria | parcial | E05 archivo/revisión curricular | Falta flujo pedagógico de siete estados; no moderación previa obligatoria |
| R72 · 11.2 | Restringir solucionarios y verificar original, no solo etiqueta | parcial | E05,E07; T05 | El recurso no privatiza una URL pública; comprobar proveedor real |
| R73 · 11.2 | Exportar colecciones con permisos efectivos, sin incluir restringidos por defecto | pendiente | E05 base | Descarga/exportación con revalidación en cada original |
| R74 · 12 | Reutilizar IA configurada y preservar colaboración sin IA | parcial | E08; T09 | Configuración opcional existente; probar flujo nuevo sin proveedor |
| R75 · 12 | Resumir, coincidencias/discrepancias/síntesis y proponer actuaciones | parcial | E08,E11 asistencias existentes | Asistencia contextual completa del grupo pendiente |
| R76 · 12 | Duplicados/clasificación/incompletos/coherencia RA-CE/informes/mejoras metodológicas | pendiente | E08 como integración | Definir entradas autorizadas, salidas revisables y trazabilidad |
| R77 · 12 | Etiquetar propuesta humana; no aprobar, declarar consenso, votar, publicar, tocar currículo, borrar o cambiar permisos | parcial | E04,E08 separan escritura | No existe agente nuevo con estos poderes; verificar límites negativos en fase C |
| R78 · 12 | Sin datos personales de alumnado/credenciales/restringidos externos sin base autorizada | parcial | E08 filtros | Evaluar configuración/base de envío y revocación durante indexación/generación |
| R79 · 13 | Ampliar seguimiento, no duplicar indicadores | parcial | E06,E11; T04,T11 | Pilotos y panel general distintos; definir fuente única por indicador |
| R80 · 13 | Centros/docentes/perfiles/grupos activos/sin dinamizador | parcial | E01,E03,E06 | Incorporación y dinamizador formal pendientes |
| R81 · 13 | Planes/pendientes/finalizadas/consultas/referencias/programaciones/materiales/revisados/reuniones/evolución mensual | parcial | E04–E06,E11 | Faltan hechos de planes/programaciones y series mensuales comparables |
| R82 · 13 | Histórico vs curso, únicos de personas/centros y agregados | parcial | E06; T04 | Seguimiento usa acceso actual, no filtro temporal del hecho |
| R83 · 13 | PDF/Excel/CSV según disponible | parcial | E06 CSV; E11 informes | No exportación integral equivalente en tres formatos |
| R84 · 13.1 | Memoria: objetivos/actuaciones/participación/grupos/resultados/documentos/recursos/dificultades/mejoras/pendientes/siguiente curso | parcial | E11 memoria general | Integración colaborativa versionada pendiente |
| R85 · 13.1 | Sin certificación oficial de horas/formación | existente | E06,E17 | Mantener advertencia; certificados de asistencia son otra función |
| R86 · 14 | No eliminar grupos/programaciones/referencias/recursos/debates/documentos ni reiniciar permisos indiscriminadamente | parcial | E03–E05,E10; T07 | Chats globales físicamente borrados en activación: bloqueo crítico |
| R87 · 14 | Mantener módulo/versión curricular y señalar revisión por cambios | parcial | E03–E05; T03–T05 | Falta continuidad del futuro documento generado |
| R88 · 14 | Nuevo plan desde anterior, permisos curso activo sin arrastrar accesos ni posturas | parcial | E02–E04,E10 | Nuevo plan pendiente; posturas no se copian al abrir versión; comprobar accesos externos |
| R89 · 15 | Mantener agrupadas, añadir semanal configurable: novedades/tareas/consultas/plazos/recursos/reuniones | parcial | E09; T08 | No resumen semanal completo; deduplicar/revalidar justo antes de envío |
| R90 · 15 | Evitar ruido, conservar marca/menús y reutilizar UI compacta/accesible/responsive/sin formación técnica | parcial | E12–E13; T11,T12 | No modificar diseño en auditoría; aceptación por fase en web/PWA y accesibilidad pendiente |
| R91 · 16 | 25 pruebas obligatorias, regresión y resultados sin confundir mocks/proveedores | parcial | Matriz de pruebas del acta | Cobertura y bloqueos individualizados allí |
| R92 · 17 | Instalación nueva, actualización anterior, compatibilidad y conservación de configuración/integraciones/documentos/credenciales/usuarios/permisos | parcial | E15; T10 | Clúster limpio comprueba SQL; falta demo e instalación de servicios reales autorizada |
| R93 · 17 | Copia previa/verificación/recuperación; migraciones en proceso oficial; nunca producción durante desarrollo | parcial | E15; acta | SQL aislado sin API pasa; comparación conjunta falla (K14); dump no contiene bytes |
| R94 · 17 | Demo separada, solo usuarios/centros/documentos ficticios sin copiar reales | pendiente | Runner temporal es pruebas, no demo | Inspección/validación de instalación demo fuera de esta auditoría |
| R95 · 18 | Manuales separados docente/jefatura/dinamizador/autonomía/técnico, procedimientos y capturas reales ficticias | parcial | E17–E18 | Faltan manuales por perfil de funciones nuevas; sin inventar capturas |
| R96 · 18 | Estado: implementado/verificado/pendiente/incidencias/migraciones/pruebas/riesgos/actualización | existente | Este documento, acta y registro | Actualizar en cada fase; no certificar lo no ejecutado |
| R97 · 19 | Secuencia A incorporación-organización, B producción, C consolidación, D validación | existente | Registro de fases | Puertas verificables; no ejecutar fases funcionales en esta tarea |
| R98 · 20 | Reutilizar, implementar progresivamente real integrado, comprobar/corregir/documentar/commit por fase | parcial | Auditoría y commit de fase inicial | Las implementaciones posteriores siguen en tareas ya planificadas |
| R99 · 20 | Bloqueos requieren autorización; no fusionar/publicar automáticamente | existente | Registro y custodia | No se solicitó ni asumió autorización de producción |

## Documentación complementaria

- [Permisos, riesgos y secuencia A–D](colaboracion-integral-registro.md).
- [Validación segura y pruebas obligatorias](colaboracion-integral-validacion.md).
- Antecedentes: [diagnóstico anterior](colaboracion-intercentros-diagnostico.md),
  [validaciones anteriores](colaboracion-intercentros-validacion.md),
  [acuerdos](colaboracion-intercentros-acuerdos.md) y
  [seguimiento](colaboracion-intercentros-seguimiento.md).
