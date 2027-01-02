# Recuperación de un mundo / World recovery

## Español

1. Antes de actualizar, detén las ediciones. Anota la versión exacta del motor y de las piezas y conserva el instalador o la imagen verificada. Desde `/mundo` descarga una **copia**, no una plantilla (`GET /mundo/zip` autenticado). Si falla el guardado o recibes 503, no continúes. Guarda el ZIP privado fuera de la carpeta del mundo. Puede contener progreso; no incluye el motor, claves ni sesiones. Conserva la configuración de identidad por separado.
2. Usa una instalación aislada con `MOTOR_MUNDO` apuntando a una carpeta nueva, sin usuarios y con reinicio supervisado. Sin esa opción la sustitución solo cambia `datos/`. Desde `/mundo` sube el ZIP al **destino**, nunca al origen (`PUT /mundo/zip`). Revisa los avisos. La aceptación de la subida precede al cambio de carpetas: espera al reinicio y comprueba el registro, la aventura, el entorno y valores conocidos de estado y progreso tras volver a abrir. No des por válida una copia solo porque se descargó.
3. Si la versión no es compatible, para el destino. No rebajes números de formato ni abras los datos nuevos con el motor antiguo. Conserva la carpeta fallida. Restaura el ZIP **previo** en otra carpeta nueva con el motor y piezas originales verificados. Repite las comprobaciones antes de reabrir. Los cambios posteriores a la copia no se recuperan con ella. Si falta el motor original o no coinciden los valores, no reabras.

4. Mantén fuera de servicio la restauración hasta conciliar los borrados posteriores a la copia. El borrado en los datos activos no limpia los ZIP, las carpetas anteriores, las migraciones incompletas ni el destino fallido. Restringe su acceso y aplica la política de custodia y caducidad aprobada. Sin un registro fiable de borrados y una verificación del resultado, no reabras.

## English

1. Pause edits before upgrading. Record exact engine and feature versions and retain the verified installer or image. Download a **backup**, not a template, from `/mundo` (authenticated `GET /mundo/zip`). Stop on save failure or HTTP 503. Keep the private ZIP outside the world folder. It may contain progress; it excludes the engine, keys and sessions. Preserve identity configuration separately.
2. Use an isolated installation with `MOTOR_MUNDO` pointing to a fresh folder, no users and supervised restart. Without that setting only `datos/` is replaced. Upload to the **destination**, never the source, via `/mundo` (`PUT /mundo/zip`). Review warnings. Acceptance precedes the folder swap: wait for restart, inspect logs and verify adventure, environment and known state and progress values after reopening. Download success alone does not establish recoverability.
3. On incompatibility, stop the destination. Never edit format numbers down or run the old engine against upgraded data. Keep the failed folder. Restore the **pre-upgrade** ZIP into another fresh folder with the verified original engine and features. Repeat checks before reopening. The backup cannot recover later edits. If the original engine is missing or values differ, stay offline.

4. Keep the restored world offline until you reconcile deletions made after the backup. Deleting active data does not clean ZIP files, previous folders, incomplete migrations or the failed destination. Restrict access and apply the approved custody and expiration policy. Without a reliable deletion record and a verified result, do not reopen.

## Ensayo local / Local drill

`node --test test/restore-rollback.test.ts` (Node ≥ 24)

- ES: Datos sintéticos, puertos efímeros locales. Comprueba contenido, estado y almacén con una pieza de versión 1 → 2, rechazo de la versión posterior y del manifiesto futuro sin modificar el árbol, y segunda restauración desde el ZIP inicial. `importarMundo` necesita una ruta nueva y desechable: en caso de error puede eliminar el destino. No prueba dos distribuciones, la subida HTTP, el cambio en vivo, cortes de energía ni la identidad de usuarios.
- EN: Synthetic data, ephemeral loopback ports. Checks content, state and store across feature versions 1 → 2, rejects newer feature data and a future manifest without changing the tree, then restores again from the original ZIP. `importarMundo` requires a fresh disposable path: failure can remove the destination. This does not test two distributions, HTTP upload, live swap, power loss or user identity.
