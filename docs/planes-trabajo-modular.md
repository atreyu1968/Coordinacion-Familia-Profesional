# Planes compartidos por módulo y curso

## Alcance y acceso

Desarrollo de la fase **Organizar planes y dinamización modular**, limitado a
Administración y Gestión. No se han desplegado ni fusionado cambios con producción.
La rama de trabajo es `feature/colaboracion-intercentros-integral`.

- Web: ficha de módulo → **Plan de trabajo compartido**, ancla `#plan-trabajo`.
- Móvil/PWA: **Mis módulos → Plan de trabajo**. Ruta `/plan-modulo?moduleId=…`.
- Panel **Mi trabajo colaborativo**: planes reales del curso activo, tareas
  aceptadas por el usuario y seguimiento del módulo para sus organizadores.
  Muestra vencimiento, estado y fase; los planes cuentan tareas finalizadas, no
  rendimiento individual ni clasificaciones.
- El curso y las capacidades se verifican en el servidor. Todas las operaciones
  llevan curso y revisión para rechazar pestañas antiguas, también cuando dos
  planes de cursos distintos tengan el mismo número de revisión.

| Capacidad | Autorización |
|---|---|
| Leer el plan | Acceso actual al módulo y perfil vigente |
| Generar, editar, organizar tareas | Coordinación del módulo, superadministración, moderación expresa o delegación vigente aceptada |
| Confirmar el plan o reconocer una revisión curricular | Coordinación del módulo o superadministración |
| Ofrecerse/asumir responsabilidad/renunciar | Solo la propia persona, sobre un plan confirmado |
| Actualizar una tarea | Organización o responsable que la aceptó personalmente |
| Proponer una delegación/sustitución | Coordinación del módulo o superadministración |
| Aceptar una delegación | Solo su destinatario |
| Revocarla | Responsable autorizado o propio destinatario, con registro |

Las excepciones vigentes de coordinación y moderación de módulos se conservan.
Una pertenencia ordinaria antigua no mantiene acceso tras cambiar de centro o
curso. La delegación no modifica roles, asignaciones docentes ni grupos.

## Datos y ciclo del plan

Cinco tablas independientes: planes, tareas, participaciones, delegaciones e
historial. No se convierten ni modifican tareas privadas, hilos históricos,
documentos o miembros existentes.

Cada plan tiene identidad única `(module_id, school_year)`. Las quince actuaciones
iniciales tienen claves estables. La generación usa una transacción, bloqueo
modular y restricción única: una repetición devuelve el mismo plan, sin sobrescribir
ediciones humanas ni volver a crear documentos o hilos.

La propuesta puede editarse antes de confirmarla. Sus tareas contienen título,
descripción, objetivo, módulo/curso por su plan, responsable aceptado,
participantes voluntarios, inicio y fin previstos, prioridad, estado, vínculos,
entregable e historial. No hay API para asignar responsabilidades a terceros.
Solo una persona puede ser responsable activa de cada tarea; los relevos requieren
renuncia o pérdida comprobada de acceso de la anterior.

Estados: **Pendiente**, **En preparación**, **En desarrollo**, **Pendiente de
revisión**, **En consulta**, **Finalizada**, **Aplazada**, **Archivada**.
Organización y responsable pueden cambiar el estado mediante controles accesibles;
no hace falta arrastrar tarjetas. Finalizar una tarea **no** aprueba ni publica
los documentos relacionados. Una tarea cerrada debe reabrirse antes de admitir
nuevos ofrecimientos.

Las fechas son días de calendario, sin desplazamientos de zona horaria, y se
rechazan días inexistentes e intervalos invertidos. Prioridades: baja, normal y alta.

## Propuesta inicial y currículo

No usa IA. Lee el currículo realmente registrado, las fuentes revisadas,
los apartados vigentes y las referencias autorizadas. Señala lo que falta en vez
de inventar contenidos. Un currículo extenso se identifica como extracto y remite
al texto íntegro de la ficha, sin alterar ese texto.

| Actuación | Apartados existentes |
|---|---|
| Recopilación de programaciones | PD-01 |
| Fuentes normativas | PD-02 |
| Revisión curricular | PD-03, PD-04 |
| Secuenciación | PD-05, PD-06 |
| Temporalización | PD-07 |
| Metodología | PD-08 |
| Actividades de aprendizaje y formación en empresa cuando proceda | PD-09, PD-14 |
| Instrumentos de evaluación | PD-10 |
| Calificación como referencia | PD-11 |
| Atención a la diversidad | PD-13 |
| Recuperación | PD-12 |
| Materiales | PD-15 |
| Referencias intercentros | PD-01, PD-02, PD-16 |
| Integración | Los 16 apartados habilitados |
| Revisión final | PD-16 |

Se conservan los títulos y plantillas configurados para esas identidades y se
omiten apartados deshabilitados. No se crea un segundo conjunto de hilos.
FP Adaptada se reconoce también por el nivel del ciclo vinculado. Sin una
estructura expresamente revisada, **no hereda las plantillas ordinarias RA/CE**:
la propuesta pide revisar sus capacidades, competencias y criterios propios y
deja los vínculos a apartados vacíos.

La huella curricular permite advertir cambios posteriores. El responsable debe
reconocer expresamente la revisión antes de confirmar; reconocerla registra la
acción, pero no reescribe ninguna tarea ni acredita aprobación institucional.

## Referencias, dinamización y delegación

Los vínculos guardan solo tipo e identidad de recurso, debate, documento o
referencia publicada. La lectura aplica los permisos actuales del origen; no
expone enlaces privados de descarga ni copia archivos. Una referencia que deja
de estar disponible se señala como tal. Las referencias de cursos anteriores
permanecen disponibles si su origen y los permisos actuales lo permiten.

Las delegaciones/sustituciones tienen destinatario, autor, motivo, inicio,
fin, aceptación y revocación, con historial. Se comprueba la vigencia temporal,
el acceso del destinatario y la designación vigente de quien delegó al ejecutar
cada operación. No hay delegación encadenada.

La organización puede convocar reuniones exclusivamente para su módulo.
En web y móvil/PWA dispone del botón **Convocar reunión** dentro del plan.
El formulario fija la audiencia al módulo abierto, permite título, descripción
y fecha opcional, y utiliza la API existente. No depende del permiso general
para crear formularios o encuestas. La pérdida de capacidad o un cambio de curso
inhabilitan el guardado sin borrar el texto; el servidor vuelve a comprobar
el permiso aunque todavía no haya llegado el refresco de la pantalla.
La delegación aceptada permite preparar síntesis y propuestas de consulta con
los mecanismos existentes; no habilita el cierre, validación o publicación de
acuerdos. La moderación ordinaria conserva el requisito anterior de delegación
explícita para editar síntesis. Los enlaces a debates, documentación, reuniones
y seguimiento reutilizan sus secciones, sin duplicarlas.

## Interfaz, concurrencia y recuperación

Ambas aplicaciones ofrecen lista, calendario y Kanban sencillo, detalle, edición,
participación e historial. En móvil el calendario es una agenda mensual.
Las consultas se actualizan cada 30 segundos y al recuperar foco/conexión.
Las claves de caché incluyen al usuario; un error de lectura oculta la información
anterior y no se presenta como ausencia de tareas.

Los formularios conservan curso y revisión de apertura. Un refresco no sustituye
el texto escrito y un conflicto devuelve 409. Los diálogos web y móvil permanecen
montados ante errores de lectura y bloquean el guardado hasta recuperar el plan.
En la web, el borrador de tarea se conserva localmente por usuario, módulo y
curso, con su revisión original; puede descartarse expresamente. En móvil el
borrador se conserva mientras la pantalla permanezca montada, no después de
salir de ella. Las confirmaciones móviles utilizan un diálogo compatible con PWA,
no `Alert`, que no implementa la confirmación en navegador.

## Migración y comprobaciones

- Contrato OpenAPI y clientes/validadores regenerados.
- Migración `deploy/migrations/module-work-plans.sql`, aditiva, transaccional e
  idempotente, incorporada a las dos vías oficiales de instalación/actualización
  y al preflight. No hay sincronización destructiva ni cambios de sesiones.
- `bash deploy/test-db.sh --module-work-plans-only`: **50 pruebas API correctas**
  (16 nuevas de planes; regresión de 11 acuerdos, 14 reuniones y 9 del panel).
  El runner descarta credenciales heredadas, bloquea la red/proveedores reales,
  crea un PostgreSQL privado sin TCP y comprueba su identidad antes de escribir.
  Ensaya instalación vacía, actualización desde una base sin las tablas nuevas
  y repetición; compara una cuenta/sesión ficticia antes y después.
  La generación concurrente ejecuta 12 solicitudes en dos módulos con un pool
  de 10 conexiones y esperas SQL acotadas. Las lecturas indirectas de permisos,
  configuración y fuentes dentro de la mutación usan la conexión transaccional,
  no otra conexión del pool. El contexto es optativo y no cambia el funcionamiento
  de las consultas de otras peticiones ni de los módulos no acogidos a él.
  La regresión de acuerdos comprueba que un antiguo moderador incluido todavía
  en `editorIds` no puede archivar mediante una delegación de plan aceptada:
  también se exige su elegibilidad vigente como moderador de síntesis.
- Interfaz: **24 pruebas correctas** entre planes web/móvil y panel personal.
  Incluyen confirmación PWA, foco al escribir, borradores, cambios de revisión y
  curso, recuperación de lectura, acciones voluntarias, vistas y referencias
  inaccesibles. Son pruebas de componentes, no un recorrido de navegador con sesión.
  Las dos regresiones de convocatoria recorren aceptación de delegación,
  formulario con audiencia modular fija, creación y bloqueo de un borrador
  después de revocar. La prueba API comprueba además el 403 tras revocación.
- `pnpm run typecheck`: correcto en librerías y aplicaciones.
- Los servicios API/web/móvil arrancan. Salud API 200; plan sin sesión 401.
  La captura web muestra el acceso de usuarios, no verifica visualmente el
  plan autenticado. No se ha probado un dispositivo físico ni una compilación nativa.
- En desarrollo solo se han añadido las tablas e índices vacíos de esta fase;
  los ensayos con datos ficticios se ejecutaron en la base temporal.

La regresión conjunta detectó y corrigió una consulta correlacionada de «no
leído» que dependía accidentalmente de que coincidieran los identificadores de
mensaje e hilo. También se verificó que organizar planes no sustituye la
delegación explícita de síntesis ni otorga facultades de publicación.

## Límites y fases posteriores

- Se opera sobre el curso activo; no se copian automáticamente planes entre cursos.
- Se cargan hasta 500 referencias por origen y módulo. Si se supera el límite,
  se devuelve un aviso explícito; no se sirve un catálogo truncado como completo.
- El historial del plan se devuelve completo, sin paginación todavía.
- La delegación permite escribir el identificador del destinatario y ofrece como
  ayuda los participantes actuales; no hay un directorio nuevo de docentes.
- No hay dependencias entre tareas ni avisos automáticos por vencimiento.
- No se ha iniciado la fase de documentos contextuales, programaciones, colecciones
  ni informes generales. Sus desarrollos posteriores deben mantener separados
  coedición, consulta, validación y publicación.
