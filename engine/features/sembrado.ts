// sembrado: the shape of a thing a world is born with, shared by whoever seeds them and features/objetos.
/** H5: a thing the world is born with (planted once, see `sembrar`). Same fields `colocar` would give it; `modelo` is a library id. */
export type Sembrado = { modelo: string; nombre: string; x: number; y: number; z: number; ry?: number; escala?: number; forma?: readonly [number, number, number] };
