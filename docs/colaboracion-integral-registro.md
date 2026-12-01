## Planes y dinamización modular — 2026-12-01

Implementada y comprobada la fase de planes compartidos, separada de tareas
privadas e hilos curriculares. El detalle funcional, la matriz de capacidades,
las migraciones, los resultados y las limitaciones están en
[Planes compartidos por módulo y curso](planes-trabajo-modular.md).
No se ha desplegado ni fusionado con producción ni iniciado la fase siguiente.

# Registro de desarrollo y puertas de fase

1 de diciembre de 2026. Complementa la [auditoría](colaboracion-integral-auditoria.md)
y el [acta de pruebas](colaboracion-integral-validacion.md).
El registro describe el orden autorizado del encargo; **esta entrega termina
en la auditoría**, sin empezar las fases funcionales posteriores.

Actualización posterior: la fase de entrada personal está descrita en
[Mi trabajo colaborativo](mi-trabajo-colaborativo.md), con sus permisos,
pruebas y límites. El contenido siguiente conserva el registro de la auditoría.

## Matriz de autoridad territorial y modular

Comportamiento observado en `middlewares/auth.ts`, `routes/forums.ts`,
`lib/teachingModuleAccess.ts`, `routes/forumCollaboration.ts`,
`routes/forumAgreements.ts` y `lib/nextcloud.ts` del API. No es una nueva
concesión de permisos ni una descripción de cuentas de producción.

| Perfil/capacidad | Directorio y administración territorial | Comunidad de módulo / documentos | Límite que debe permanecer |
|---|---|---|---|
| Superadministración | Global, ambas provincias; gestión sujeta a jerarquía de usuarios | Acceso y publicación con las comprobaciones de familia/currículo/documento | No suprimir revisiones ni confirmaciones por ser superadmin |
| Coordinación autonómica organizativa | No hay un rol separado `autonomic_coordinator` en el modelo inspeccionado | No deducir atribuciones globales de un nombre visible | **Decisión D01:** verificar cómo se representa la función autorizada; no modificar la cuenta actual |
| `coordinator` con provincia | Lectura provincial; gestión en provincia y rango inferior, no gestión provincial ajena | Excepción de lectura/configuración/publicación para módulos globales; módulos de centro dentro de ámbito o autorización específica | El acceso a módulo global no da administración de personas de otra provincia |
| `coordinator` sin provincia | `resolveReadScope` devuelve `none`; no gestión territorial global | Conserva excepciones expresas de módulos globales | No «arreglarlo» interpretando null como ambas provincias |
| Jefatura (`department_head`) | Gestión de su centro y profesorado permitido por jerarquía; lectura administrativa acotada | Foros/módulos docentes requieren asignación del curso activo, no basta pertenencia antigua o gestionar el centro | No publicar acuerdos por ser jefatura; directorio familiar más amplio no equivale a gestión |
| Prospección (`prospector`) | Lectura provincial existente, sin facultad general de administrar usuarios | No figura entre gestores del foro; Nextcloud `decideModuleAccess` no le concede acceso por rol | No heredar competencias de coordinación; cualquier excepción debe ser explícita |
| Coordinación de módulo | Capacidad en `module_memberships.role=coordinator`, no rol global | Organizar miembros y facultades expresas de estructura; revisar currículo según código | No designar coordinadores ni publicar por el mero indicador modular si el rol global no lo autoriza |
| Moderación de módulo | Sin administración territorial | `forumModerator`, moderación; síntesis solo si está delegada y es elegible | No verificar currículo, configurar estructura ni publicar por ser moderador |
| Docente | Perfil propio; directorio familiar no administrativo | Asignaciones del curso activo para foros; postura propia, recursos según permiso, Nextcloud autorizado | No convertir una inscripción manual en asignación docente ni dar lectura histórica perpetua |
| Interlocutor autorizado | **No existe designación formal específica localizada** | No tiene permisos nuevos por esta auditoría | D02 antes de implementar; no simularlo convirtiéndolo en jefe de departamento |

La jefatura y el docente están limitados también por perfil válido, familia
activa y centro cuando corresponde. Las excepciones de moderación/coordinación
se aplican en el orden concreto de cada recurso; no hay garantía de una única
regla transversal entre foro, biblioteca, IA y proveedor remoto.

### Matriz de escenarios que debe conservarse

| Caso | Resultado de referencia / validación que falta |
|---|---|
| Autonómica gestiona las dos provincias | Global solo donde está autorizado; falta aceptación integral con representación organizativa D01 |
| Provincial A consulta/gestiona un centro de A | Permitido según rol/jerarquía; probado parcialmente en suites de ámbito |
| Provincial A intenta administrar centro/usuarios de B | Denegado; excepción de módulo global nunca amplía administración territorial |
| Dos docentes de A/B e islas distintas asignados al mismo módulo global | Colaboración intercentros permitida por identidad modular, no exigir provincia común; falta recorrido completo de demo |
| Docente no asignado o asignado solo al curso anterior | Denegado salvo capacidad específica vigente; posturas antiguas no autorizan lectura |
| Jefatura de centro sin asignación al módulo | No obtiene el foro por gestionar el centro; sí sus controles administrativos de centro |
| Persona con varias asignaciones/centros | Una persona única; centro de postura elegido entre autorizados, no voto colectivo del centro |
| Cambio de centro, baja o retirada de asignación | Recalcular lectura actual y revocar Nextcloud confirmando resultado; probar sesión de editor ya abierta |
| Cambio de curso | Renovar accesos desde asignaciones activas, sin transferir posturas; activación destructiva actual bloquea aceptación |
| Fuente fuera de Administración y Gestión | Fuera del piloto incluso para superadmin; no bloquear por ello otras funciones genéricas de la aplicación |

## Conceptos y decisiones pendientes

Estas son propuestas de contrato para las fases siguientes, no cambios ya
aplicados. Hasta que se aprueben, prevalecen las capacidades actuales.

| ID | Decisión propuesta y motivo | Quién debe resolver / puerta |
|---|---|---|
| D01 | Representar la coordinación autonómica sin retirar atribuciones actuales ni convertir todos los coordinadores provinciales en globales | Responsable funcional con administración; antes de agregar paneles territoriales |
| D02 | Interlocutor: persona expresamente designada por centro, finalidad de incorporación, designante, vigencia y revocación auditadas. Docente único o responsable FPA puede ser interlocutor sin jefatura | Responsable funcional; sin acceso de gestión extra hasta autorización explícita |
| D03 | Dinamizador como capacidad modular, no rol global. Separar coordinación, moderación, preparación y publicación. Confirmar quién designa/sustituye y por cuánto tiempo | Coordinación autorizada; antes del plan y sus facultades |
| D04 | Sustituciones con inicio/fin, motivo y actor; revocar capacidad al finalizar y conservar historial, sin transferir silenciosamente autorías/posturas | Coordinación autorizada; antes de delegación ampliada |
| D05 | Participante asignado, miembro inscrito, voluntario de tarea y actor de actividad son relaciones diferentes. Publicar definición y denominador de cada indicador | Responsable funcional; antes de incorporación/planes/informes |
| D06 | FP Adaptada: mantener itinerario, fuente y tipo de objetivo (capacidad/competencia/criterio) sin reconvertir a RA. Revisar correspondencias y posibles erratas documentadas | Revisión curricular humana; bloquear generación que requiera datos ausentes |
| D07 | Archivo de chats y transición no destructiva: elegir retención/acceso histórico preservando restricciones actuales y bytes. No ejecutar confirmación de borrado como prueba de continuidad | Autorización explícita antes de cambiar política; puerta crítica de C |
| D08 | IA/documentos: concretar base autorizada, proveedor, material enviable y acceso delegado. La lectura administrativa filtrada actual requiere revisión frente a la prohibición de eludir sesión de usuario | Responsable de datos y coordinación; antes de nuevo uso de documentos remotos |
| D09 | Consulta exacta: escoger revisión Nextcloud conservada o snapshot de bytes autorizado con hash; distinguir snapshot de texto de ficha de original remoto | Tras ensayo de proveedor autorizado; puerta de B |

No se pide una decisión ahora para seguir con otras tareas fuera del alcance.
Se eleva cada decisión como condición de entrada a su fase, en vez de aplicar
una ampliación de permisos por defecto.

## Riesgos y tratamiento

| ID / prioridad | Evidencia y consecuencia | Mitigación / criterio de cierre |
|---|---|---|
| K01 crítica | `academicYears.ts:219–375`: confirmación de borrado, DELETE global transaccional y eliminación posterior de adjuntos | No activar otro curso con datos que deban conservarse; transición no destructiva y prueba histórica antes de aceptar continuidad |
| K02 alta | El rollback SQL no recupera bytes eliminados tras commit; compensaciones de Nextcloud pueden fallar | Respaldo coordinado de DB+bytes+código, manifiesto y ventana controlada; reconciliar permisos y colas, no restaurar SQL a ciegas |
| K03 alta | Instalación vacía por `apply_empty_schema` crea tablas pero omite el disparador SQL de `forum-agreements.sql`; prueba directa de UPDATE pasa indebidamente | Corregir instalación y verificar disparador/ataques UPDATE/DELETE en nueva, anterior, repetida y restaurada antes de candidata; no se corrige funcionalidad en esta auditoría |
| K04 alta | `status.php` solo responde disponibilidad pública; ni permisos por archivo ni revisión/bytes del original | Prueba real con dos usuarios autorizados y uno revocado, versionado y hash D09; no presentar mocks como coedición |
| K05 alta | Revocación remota no es transacción única con PostgreSQL; editor abierto y caché/IA pueden conservar acceso | Pruebas de retirada, fallo y reintento; confirmar ausencia remota y revalidación al descargar/enviar, no solo al listar |
| K06 alta | Revertir a código antiguo ignora filtros de recursos/acuerdos e introduce exposición | Reversión compatible que conserve guardas; tablas aditivas permanecen; nunca DROP para desinstalar |
| K07 alta | `helpers.ts` limpia por curso/centro; etiquetas de prueba no aíslan acciones globales | Solo PostgreSQL temporal comprobado; no usar `vitest.config.ts` contra DATABASE_URL heredada |
| K08 alta | Integraciones reales heredadas podrían avisar a usuarios o enviar fuentes a IA | Entorno vacío por defecto y bloqueo de red del ensayo; fixtures `example.test`, sin push ni correo real |
| K09 media | Diagnóstico antiguo de RA/CE ausentes y validaciones históricas no describen servidor actual | Recuentos del catálogo diferenciados de estado de instalación; inventario curricular y piloto humano pendientes |
| K10 media | Mezclar asignación, inscripción y actividad produce métricas duplicadas o acceso excesivo | D05; claves y denominadores estables, persona/centro únicos, sin rankings |
| K11 media | Fechas 31/01/2027 y plazos de confirmación son conceptos diferentes | Configurar incorporación por curso sin cerrar cuentas existentes ni altas justificadas |
| K12 media | Duplicados de identidad, currículo FPA y mapeos por nombre | Identidad validada y mapeos explícitos; no fusionar por coincidencia textual |
| K13 media | Rendimiento y UI nativa no quedan probados por tipos/tests de reglas | Presupuesto de concurrencia y aceptación de PWA/Android/iOS en D; no prometer dispositivos probados |
| K14 alta | El recorrido conjunto API+migraciones detecta diferencia en filas canario; almacenamiento sin API sí preserva/restaura | Identificar fila/campo y operación con snapshots entre etapas en el mismo runner; no atribuir aún la causa ni desactivar la comparación |

## Secuencia completa A–D y puertas verificables

Cada fila hereda estas condiciones: datos ficticios, permisos existentes,
sin proveedores reales salvo ensayo específicamente autorizado, migración
aditiva si procede, contrato/codegen, regresión pertinente, manual actualizado,
commit identificable tras comprobaciones satisfactorias y registro de pendientes.
Una fase funcional no pasa a terminada por disponer solo de API o de interfaz.

| Orden | Entrega | Entrada | Salida verificable |
|---|---|---|---|
| A1 | Auditoría inicial (esta entrega) | Encargo completo y código preservado | Inventario/matriz, riesgos y decisiones, runner temporal verificado, resultados y fallos reproducibles publicados |
| A2 | Mi trabajo colaborativo | A1; fuentes/definiciones por rol | Agregador real web/móvil con enlaces directos, tarjetas completas; sin ampliar ámbitos ni sustituir menús existentes |
| A3 | Incorporación docente | A2; D01,D02,D05 | Fecha por curso, filtros/indicadores exactos, interlocutores sin jefatura forzada, recordatorios confirmados con destinatarios y resultados; altas tardías válidas |
| A4 | Planes de módulo | A3; D03,D05,D06 | Generación repetida/concurrente sin duplicados; propuesta confirmada; campos, ocho estados, lista/calendario/Kanban; voluntariado y entregables con historial |
| A5 | Dinamización y sustitución | A4; D03,D04 | Facultades granulares, delegación/revocación/sustitución auditadas; no publicar por delegación de síntesis |
| B6 | Automatización documental | A5; D08; Nextcloud de pruebas autorizado | Crear original único desde seis contextos y plantillas, IDs estables, carpetas ausentes solamente; prueba de permisos sin cuenta admin para eludirlos |
| B7 | Consultas y acuerdos | B6; mantener E04 | Fechas/ampliaciones/avisos, abstención diferenciada, censo y cierre motivado; no consenso por vencimiento |
| B8 | Control de versiones documental | B7; D09 | Versión exacta y verificable congelada, borrador separado, cambios detectados; confirmar proveedor y permisos reales |
| B9 | Programación colaborativa | B8; currículo verificado D06 | Selección de apartados/versiones, pendientes visibles, autorías/fuentes/RA-CE; DOCX/PDF/ODT abiertos y verificados, copia editable y advertencia |
| C10 | Colecciones y revisión | B9 | Referencias sin duplicar bytes, siete estados voluntarios, observaciones; exportación respeta original y solucionarios |
| C11 | Asistencia IA | C10; D08 | Propuestas etiquetadas, revisión humana, operaciones prohibidas denegadas, sin fuga por revocación; colaboración funciona sin IA |
| C12 | Informes y memoria | C11; D05 | Indicadores únicos/temporales, evolución mensual, agregados y exportaciones disponibles; once apartados de memoria sin certificación oficial |
| C13 | Continuidad entre cursos | C12; D07; K01/K02 resueltos | Plan nuevo desde referencia anterior; no borrar historial ni bytes, permisos activos recalculados y posturas no heredadas |
| C14 | Resumen periódico | C13 | Semanal configurable con seis fuentes, preferencias/deduplicación, revisión de acceso y reintentos sin ruido |
| D15 | Pruebas integrales | A–C funcionales y fallos críticos cerrados | 25 escenarios del acta aprobados o bloqueos explícitos impeditivos; carga concurrente medida y regresión segura |
| D16 | Migración y recuperación | D15; K03 resuelto | Nueva/antigua/repetida, configuración/usuarios/permisos/sesiones conservados; SQL y bytes restaurados juntos en pruebas |
| D17 | Instalación demo | D16; autorización del entorno | Solo ficticios; coedición/revocación/correo/push autorizados realmente probados y diferenciados de mocks |
| D18 | Manuales por perfil | D17 | Cinco manuales paso a paso y capturas reales de ficticios, web/PWA y limitaciones nativas |
| D19 | Versión candidata | D18 | Commits por fase, migraciones y compatibilidad de reversión verificadas; ninguna incidencia crítica abierta |
| D20 | Revisión previa al despliegue | D19 | Checklist y respaldos revisados; **pedir autorización expresa separada**; esta fase no fusiona ni publica |

## Actuaciones de esta fase y trabajo ya existente

- Se preservó el estado inicial y se inspeccionó el encargo completo, incluidos
  los bloques C/D y las restricciones de instalación/manuales.
- Se añadieron solo documentos y un modo acotado del mecanismo temporal de
  `deploy/test-db.sh`, no un proyecto paralelo de aislamiento ni cambios de
  permisos, datos compartidos o pantallas.
- Las pruebas descubrieron K03; no se cambió el instalador para hacer pasar
  una auditoría que debe registrar el comportamiento inicial.
- La comprobación conjunta final detectó además K14. Queda diferenciada del
  ensayo de almacenamiento superado; no se declara verde la regresión integral.
- Las tareas ya planificadas de panel personal, planes/dinamización,
  documentos, programaciones y colecciones conservan su ámbito. Las propuestas
  existentes de aislamiento general, recuperación de avisos, carreras de
  revocación IA y limpieza de chats no se duplican.
- Próxima actuación funcional: la tarea existente **Reunir mi trabajo
  colaborativo**, sin iniciar su implementación desde esta auditoría.
- Antes de una candidata es imprescindible resolver K01, K03 y K14, y obtener las
  autorizaciones/pruebas externas de B/D. Los fallos de línea base no impiden
  finalizar la auditoría, pero sí impiden declarar el producto validado.

## Actualización y reversión de esta entrega

No requiere migración de la aplicación, recompilación, reinicio ni cambio de
configuración. Los archivos de ensayo no se cargan desde la aplicación ni se
han añadido al instalador. Para retirar esta entrega basta revertir su commit
de documentos/ensayo conservando el trabajo posterior; no restaurar bases,
invalidar sesiones ni borrar tablas. La futura publicación sigue exclusivamente
desde `main` y con autorización; esta rama nunca es fuente del actualizador.
