# Incorporación del profesorado por curso

## Acceso y alcance

En **Usuarios → Incorporación**, `/usuarios/incorporacion`. Exclusivo de
Administración y Gestión. Superadministración ve el conjunto; cada coordinación
solo su provincia; las jefaturas solo su centro. No amplía competencias de
prospección, visibilidad de documentos ni permisos de gestión de cuentas.
No crea un elemento nuevo en el primer nivel de navegación.

El selector utiliza los cursos existentes y propone el curso activo. Provincia,
isla, municipio, centro, ciclo, módulo y estado se combinan en el servidor. Los
indicadores se recalculan para los centros seleccionados. La selección curricular
se apoya en oferta **del curso** y asignaciones, no exige tener docentes para que
aparezca un centro con oferta. La falta de oferta registrada no prueba que el
centro no imparta módulos.

### Definiciones

Las 13 definiciones se presentan junto a sus recuentos:

1. Centros vivos del directorio y familia seleccionada.
2. Centros con cuenta activa de jefatura administrativamente adscrita.
3. Centros con interlocución autorizada expresamente para ese curso.
4. Centros con al menos una cuenta docente activa relacionada.
5. Centros sin asignaciones válidas de personas activas en curso y módulos filtrados.
6. Personas docentes activas únicas: incluye gestores con relación docente.
7. Personas con perfil completo según el mismo criterio que el perfil existente,
   aplicado al curso consultado (centro/provincia y módulos o no docencia).
8. Personas del punto anterior que no cumplen ese criterio.
9. Códigos de invitación del curso pendientes, vigentes y con plazas disponibles.
10. Códigos del curso usados alguna vez. Un multiuso todavía abierto cuenta
    también como pendiente: los indicadores **no son estados excluyentes**.
11. Códigos pendientes del curso con fecha de validez vencida.
12. Módulos únicos con asignaciones válidas de personas activas.
13. Módulos aplicables a la oferta del curso sin participantes.

Los totales de personas y módulos no son la suma de las filas. Las cuentas
inactivas/eliminadas no cuentan como incorporación actual. El curso filtra la
docencia y la confirmación, pero nombres, centros y perfiles son los actuales:
**no es un censo histórico congelado**.

**Sin participación**: ninguna asignación válida. **Incompleto**: hay
participantes, pero ninguno reúne perfil completo y confirmación anual en el
centro. **Incorporado**: al menos uno sí los reúne. Este último estado no significa
que todo el claustro esté incorporado, ni exige jefatura propia o interlocutor.
Registro, participación, perfil y confirmación anual son conceptos distintos.

### Interlocución sin roles paralelos

Abrir un centro y una persona relacionada permite documentar su autorización
como responsable de familia, docente único, docente de FP Adaptada adscrito a
otro departamento o interlocutor. Se conserva quién lo autorizó y cuándo.
Se puede actualizar o retirar la autorización. No cambia su rol ni concede
competencias de jefatura. No se deduce autorización del correo del directorio.
Una jefatura que solo imparte en otro centro no cuenta allí como jefatura propia.

## Referencia inicial y altas posteriores

La migración propone **31/01/2027** para `2026/2027`. Se almacena en una tabla
de referencias por curso, separada de las fechas de confirmación anual.
Superadministración puede editarla o quitarla. Una repetición de la migración no
sobrescribe ediciones humanas. No está conectada a tareas automáticas,
desactivación, caducidad de cuentas, registro o sesiones. La política anterior de
confirmación anual no se modifica.

Las nuevas invitaciones se vinculan al curso activo cuando se crean. Los códigos
antiguos sin curso se mantienen válidos y utilizables según sus reglas previas,
pero **no se atribuyen retrospectivamente a un curso** ni se infiere cuántas
personas faltan a partir de un enlace multiuso. Las invitaciones provinciales sin
centro solo entran en los indicadores generales de su ámbito; se excluyen al
aplicar filtros propios de un centro o currículo.

## Recordatorios revisados

1. Seleccionar centros no incorporados, hasta 100.
2. Redactar asunto y mensaje.
3. Preparar la vista previa. No se envía nada en este paso.
4. Revisar destinatarios, direcciones, centro, motivo y contenido guardado.
5. Confirmar en un diálogo separado.
6. Consultar cada resultado; la URL con `op=` permite recuperarlo tras recargar.

Son elegibles cuentas activas relacionadas: jefatura propia, interlocución
autorizada o docente con perfil/confirmación pendientes. Se excluye al remitente.
Se deduplica por dirección normalizada, con límite de 100 personas. No se usan
correos del directorio, ni se envían mensajes automáticamente a centros vacíos.
Se puede acceder a **Invitaciones** para usar los enlaces existentes.

Antes de cada intento se releen remitente, ámbito, familia, curso, cuenta, correo,
autorización y motivo. Una operación se reclama atómicamente una sola vez.
Confirmaciones repetidas o concurrentes devuelven conflicto sin reenviar.
Editar contenido/selección descarta la vista previa local: requiere otra revisión.
El resultado es privado del autor y requiere conservar el ámbito territorial.

Estados por destinatario:
- `preview`: preparado, no enviado.
- `sending`: intento iniciado; si se interrumpe, el resultado es incierto.
- `accepted`: el transporte aceptó el mensaje; **no demuestra entrega al buzón**.
- `pending`: transporte sin configurar, nada enviado; no hay cola automática.
- `failed`: el transporte notificó fallo.
- `skipped`: no elegible al confirmar o no intentado por interrupción.

No se reanudan operaciones interrumpidas ni se reintentan destinatarios
automáticamente; así no se duplica un intento incierto. No es un sistema de
campañas ni un historial global de correo.

## Evaluación de verificación de correo

Se revisaron `routes/auth.ts`, `routes/invitations.ts`,
`routes/attendanceAccess.ts`, `lib/email.ts` y la tabla
`certificate_email_verifications`.

- El registro por invitación exige un código válido, pero el código es
  compartible/multiuso y **no acredita la titularidad del correo** introducido.
- Recuperar una contraseña demuestra acceso al correo en ese momento. No
  equivale a un estado global vigente tras un cambio de dirección.
- Los certificados de asistencia ya disponen de OTP con hash, caducidad,
  intentos y verificación ligada a la dirección. Ese control pertenece a sus
  descargas y no debe reinterpretarse como verificación de todas las cuentas.
- El transporte existente es Resend configurable en la aplicación. Sin
  configuración devuelve `pending`; no debe marcarse como entrega.
- El correo privado OAuth de coordinación acredita la autorización de esa
  cuenta del coordinador, no el correo del profesorado.

**Decisión:** no añadir en esta fase un bloqueo nuevo ni marcar cuentas como
verificadas sin prueba. No cambiar autenticación, invitaciones existentes,
contraseñas, versiones de token ni sesiones. Una futura verificación de alta o
cambio de dirección necesita aprobación de su alcance, estado ligado a la
dirección y vía justificada para incorporaciones posteriores. Nunca se activa
retroactivamente una restricción sobre cuentas actuales.

## Migración y comprobaciones

Contrato en `lib/api-spec/openapi.yaml`, clientes y validadores regenerados.
Migración revisada `deploy/migrations/teacher-onboarding.sql`, aditiva,
transaccional e idempotente; enlazada en `deploy/db.sh` tanto para base vacía como
existente, y reconocida por `deploy/verify-schema.ts`. El circuito postintegración
existente ya invoca ese migrador. No usar `push` sobre una base existente.

Ejecutar:
```sh
bash deploy/test-db.sh --teacher-onboarding-only
pnpm --filter @workspace/web exec vitest run src/components/onboarding/onboarding.test.tsx
pnpm run typecheck
```

El primer comando elimina credenciales heredadas, verifica identidad del servidor,
directorio y socket privados, deshabilita conexiones externas y usa transporte
simulado. Prueba instalación vacía, actualización con tablas nuevas ausentes,
repetición, referencia editada y conservación exacta de una cuenta/sesión ficticia.
Sus 25 pruebas incluyen ambos territorios, jefatura limitada al centro, docente
único, responsable de familia sin docencia, capacidad FP Adaptada, perfiles
incompletos, filtros combinados, multiuso/caducidad, alta posterior a referencia,
revocación y envío simultáneo, fallo y transporte pendiente.

No se ha aplicado la migración a la base compartida ni a producción, enviado
correo real, desplegado o fusionado. La interfaz autenticada no se ha comprobado
con un navegador conectado a datos reales; sus controles y estados se comprueban
con pruebas de componentes y tipos. No se ha comprobado entrega real ni volumen
de directorios muy grandes.
