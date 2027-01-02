# Lo que tu pieza guarda de una persona (llevárselo y borrarlo)

Toda pieza con almacén declara qué guarda de cada persona. Sin esa línea no se carga, y el error dice qué escribir.

```ts
store: { describe: "La mejor captura de cada persona.", personas: ["c:<id>"] }
store: { describe: "Cuándo se puso la última nube.", personas: false }   // nada de nadie
```

- `<id>` es la identidad de la persona; `*`, un trozo cualquiera entre dos `:`. El sufijo de página `~2` no cuenta.
- `"p:<id>"`: la entrada entera es suya. El motor la exporta y la borra; la pieza no hace nada.
- `"a:*"`: la entrada es del mundo y dentro nombra a alguien. El motor exporta su parte; borrar el nombre es cosa de la pieza:

```ts
api.onPersona({ olvidar: (id) => quitarFirmas(api.store, "a:", id) }); // la cosa se queda, sin autor
```

Usa `onPersona` también si tienes una copia en memoria (`Map` por persona): si no, la volverías a escribir. `reunir(id)`
sustituye a la exportación general cuando la entrada nombra a terceros (así `roles` no dice quién denunció).
El estado compartido con `persist: true` no pasa por aquí: no guardes en él la identidad de nadie.

## Cómo se pide
Son órdenes del chat (teclado, lector de pantalla y botón de enviar); responde un aviso escrito. Una IA nunca puede usarlas.

| Orden | Quién |
|---|---|
| `/mis-datos` | cualquiera, lo suyo: una dirección privada que vale 10 min con el JSON `numinia-engine/datos-persona@1` |
| `/borrar-mis-datos` y luego `/borrar-mis-datos sí` | cualquiera, lo suyo; sale del mundo y se borra |
| `/datos-de <nombre o id>` · `/borrar-datos-de <nombre o id>` (y `sí`) | quien manda en el mundo; por nombre si está dentro, por id si no |

## Qué queda
- Lo construido y los ficheros subidos, sin autor.
- Un veto, un silencio en marcha y los bloqueos que otras personas le pusieron: una marca de un solo sentido (`#` y 24 cifras)
  en lugar de la identidad. `/perdonar #<8 primeras>` levanta el veto.
- Un corte a medias se termina solo al arrancar: la petición (`borrar:<id>`) se guarda antes de borrar y se quita al final.
- Fuera de `datos/` no se toca nada: ni las sesiones, que caducan solas, ni las copias del mundo ya descargadas.

## Lo guardado de quien no tenía identidad
Antes se podía guardar bajo el número de asiento de la conexión (`e<número>`), que se reutiliza: no es de nadie y se borra.
Con el servidor del mundo parado:

```
npm run purge-no-identity -- <mundo>                            # solo dice qué borraría
npm run purge-no-identity -- <mundo> --backup <carpeta nueva>   # copia datos/ ahí, comprueba la copia y borra
```

- Qué trozo de la clave es una persona lo dice `personas`: una cerradura o una cosa que se llame `e5` no se toca.
- Para volver atrás, con el servidor parado, pon el `datos/` de la copia en el sitio del del mundo.
- La copia lleva datos de personas: bórrala cuando ya no la necesites.
- Lo que no sabe leer y las copias que guarda el servidor (`datos.antes-*`, `*.roto-*`) no las toca: las nombra y sale con 1.
