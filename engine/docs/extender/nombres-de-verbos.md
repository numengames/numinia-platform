# Naming a verb

The rule for **new** pieces. Today's verbs keep their names: a verb name is part of the protocol (agents, the cable and saved
data call it), so renaming one needs its own change with a version bump.

| What it does | Name it |
|---|---|
| Any verb | an infinitive, first word of the camelCase name (`abrir`, `decirZona`), never a noun or a conjugated form |
| Turn something on or off | the boolean field is `activa` (`encender { activa }`) |
| Take something away that can be put back | `quitar` |
| Destroy something that cannot be brought back | `borrar` |
| Go back to the starting state | `restaurar` |

## Verbs that do not follow it (as of this page; not to be copied)

**Not an infinitive**

| Piece | Verbs |
|---|---|
| `contadores` | `arranca`, `para`, `suma`, `reinicia` |
| `misiones` | `hace`, `foto`, `resultadosClase`, `contenido`, `contenidoTrozo` |
| `movedores` | `activa` |
| `pnj` | `adios` |
| `objetos` | `trepable`, `hueco`, `cupo`, `encargo` |
| `teletransporte` | `gente`, `encontrable`, `foto`, `punto` |
| `web` | `dominioPoner`, `dominioQuitar` |
| `inventario` | `barra`, `hueco` |
| `ia` | `atenta`, `modelo` |
| `elementos` | `aguaHeredada` |
| others | `baculo.cantidad`, `capsulas.caja`, `director.escena`, `entorno.preset`, `espacio-base.semilla`, `espejo.embed`, `frases.frase`, `impulso.impulso`, `lectura.pagina`, `lucha.habilidad`, `voltereta.voltereta` |

**On/off under another name than `activa`**

| Where | Field |
|---|---|
| `disparadores.activar`, `disparadores.bloquear`, `teletransporte.permitir` | `si` |
| `trepar.trepar` | `on` |
| `pesca.recoger`, `pesca.estanqueAR` (and the event field `ar.activo`) | `activo` |
| state of `suelo` and of `teletransporte` | `activo` |

A yes/no that answers a question (`director.acudir`, `subtitulos.leer`, `teletransporte.encontrable`: `si`) is not an on/off.

**Removing and going back**

| Verb | What happens | The rule says |
|---|---|---|
| `objetos.borrar` | can be taken back with `deshacer` | `quitar` |
| `inventario.soltar` | the item is thrown away for good | `borrar` |
| `objetos.vaciar` | takes the picture out of a frame; it can be put again | `quitar` |
| `elementos.vaciar` | removes every element | `quitar` |
| `espacios.retirar` | removes a thing from a space; it can be placed again | `quitar` |
| `objetos.reiniciar` | the world's objects go back to the starting ones | `restaurar` |
| `contadores.reinicia` | back to the starting value | `restaurar` |
| `misiones.reiniciarClase` | class totals back to zero | `restaurar` |
