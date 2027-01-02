# Probar una aventura sin jugarla a mano

```
node tools/probar-aventura.ts <plantilla | carpeta de mundo | carpeta de aventura> [--json] [--tope=<s>] [--puerto=<n>]
node tools/probar-aventura.ts --plantillas
```

Un jugador sin modelo juega cada aventura contra el servidor de verdad, sobre una copia temporal del mundo. El veredicto lo da el
libro del servidor: `completada`, `atascada` (con el paso y el porqué) o `no_comprobable` (una respuesta escrita, un paso que el
guion no sabe hacer, un requisito sin completar, tope de tiempo). Informa también de las llamadas gastadas. Salida: `0` todo
completado, `1` algo atascado, `2` nada atascado pero algo sin comprobar, `3` tope de tiempo del proceso, `64` mal uso.

Cada mundo se juega en un proceso aparte, que se mata al pasar el tope (300 s en total por defecto).

Lo que **no** comprueba:
- Viaja por teletransporte. Del camino a pie solo mira una cosa (`packages/cli/src/encierro.ts`): si la persona, la cosa o el sitio
  quedan encerrados entre paredes (cajas sólidas del entorno o de `datos/`), sin salida andando ni saltando (unos 2,7 m). Un foso,
  un recinto hecho solo de terreno o de modelos con colisión propia, o salir apareciendo dentro de un recinto, no se ven. Con vuelo para todos,
  jetpacks, trampolines, plataformas móviles o trepar no juzga; lo que un cable nombra no cuenta como pared.
- Juega con permiso de construir, y para los pasos de construir abre el candado o enciende un cable si hace falta.
- De las ramas de una aventura prueba una. Las aventuras de un mundo se juegan seguidas: lo que hace una queda para la siguiente.
