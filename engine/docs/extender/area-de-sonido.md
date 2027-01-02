# Área propia de un sonido (`objetos.area`)

Un sonido colocado (`tipo: "sonido"`, MP3 u OGG) puede tener su propia área: dónde se oye, con qué forma y cómo se apaga al salir.
Decide el servidor, se guarda con el objeto y no entra en la simulación (la huella no cambia). Fuera del área hay silencio, también en
otra planta.

## Campos

| Campo | Valores | Defecto | Qué dice |
|---|---|---|---|
| `areaForma` | `auto`, `esfera`, `cupula`, `cilindro` | `auto` | `auto` = la esfera de siempre, sin ningún cambio. La esfera está centrada en la fuente; la cúpula y el cilindro se apoyan en ella y quedan siempre de pie, gire como gire el objeto. |
| `areaAltura` | 0,5–50 m, paso 0,1 | 3 | Altura sobre la fuente. Solo el cilindro. |
| `areaEscucha` | `espacial`, `uniforme` | `espacial` | `espacial`: viene de donde está la fuente y baja con la distancia. `uniforme`: igual en toda el área y sin dirección. |
| `areaInicio` | 0–1, paso 0,01 | 0,5 | Parte del radio desde la que empieza a bajar el volumen. Solo `espacial`. |
| `areaBorde` | 0–50 m, paso 0,1 | 1 | Anchura del borde suave, hacia dentro. 0 = se corta en el borde. Si no cabe, se recorta para que siempre quede un sitio a volumen entero. |

El **radio** es la escala del objeto (`sx`, `sy`, `sz`), como antes: 0,05–50 m. El volumen (`volumen`), si se ve la fuente (`oculto`) y quién
lo oye (`alcance`) siguen en `ajustar`. Con `alcance` `zona` o `todos` la forma no limita: se oye en toda la zona.

## Verbo

`area` lleva `id`, los cinco campos y `radio` (0 = dejar el que tiene). Es un solo mensaje y un solo paso de «deshacer». Pide el mismo permiso
que `ajustar`. Hay que mandar **todos** los campos: el que falte toma su valor por defecto. Desde la página,
`constructor.area({ forma, radio, altura, escucha, inicio, borde }, id)` rellena los que no se den con los que ya tiene el sonido.

## Quién está dentro

Se mide desde el oído de la persona (sus pies más `OIDO_M`, 1,6 m), si la vista lo da con `persona` al crear el cargador de medios
(`packages/render/src/vista/carga-medios.ts`). Sin él cuenta el oyente, que en pantalla plana es la cámara.

## Compatibilidad

Los campos son añadidos: un mundo guardado antes carga con `auto` y suena igual. La versión de la pieza no sube.
