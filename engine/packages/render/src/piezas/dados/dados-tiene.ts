// dados-tiene: which dice have a 3D model, on its own so the always-present face of the dice (dados-vista.ts) does not pull the tables
// of the fall and of the shapes (dados-caida.ts, dados-formas.ts) into the first load: those arrive with the first roll that is drawn.
// test/dados-caida.test.ts holds this list equal to what dados-caida.ts and dados-formas.ts can draw.
export const tiene3D = (caras: number): boolean => caras === 100 || caras === 6 || caras === 20 || caras === 4 || caras === 8 || caras === 10 || caras === 12;
