// Small diagrams, keyed by component rather than by deck position. Only literal geometry.
const ink = 'var(--bj-ink)',
  accent = 'color-mix(in srgb, var(--bj-ink) 24%, var(--bj-paper))',
  paper = 'var(--bj-paper)';
const r = (x: number, y: number, w: number, h: number, fill = paper, rx = 5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
const o = (x: number, y: number, n: number, fill = paper) =>
  `<circle cx="${x}" cy="${y}" r="${n}" fill="${fill}"/>`;
const l = (d: string, fill = 'none') => `<path d="${d}" fill="${fill}"/>`;
const t = (x: number, y: number, text: string, size = 13) =>
  `<text x="${x}" y="${y}" text-anchor="middle" stroke="none" fill="${ink}" font-family="Geist, sans-serif" font-size="${size}" font-weight="650">${text}</text>`;
const rep = (n: number, f: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => f(i)).join('');
const cursor = l('M132 55l25 16-12 1 6 13-7 3-6-14-8 9Z', paper);
const lens = o(86, 45, 21) + l('M101 60l22 21');
const user = (x: number, y: number) => o(x, y, 9) + l(`M${x - 16} ${y + 26}q16-28 32 0Z`, accent);
const star = l('M110 24l10 20 23 3-17 16 4 22-20-10-20 10 4-22-17-16 23-3Z', accent);
const win = r(37, 17, 146, 78) + l('M37 33H183') + o(47, 25, 2, accent) + o(56, 25, 2);
const table = win + l('M37 54H183M37 74H183M87 33V95M140 33V95');
const photo = l('M48 80l45-40 20 19 15-12 43 33Z', accent) + o(143, 31, 9);
const toggle = r(50, 37, 120, 38, paper, 19) + r(51, 38, 58, 36, accent, 18);
const tick = l('M98 54l8 9 18-21');
const cube =
  l('M110 20l34 18v36l-34 18-34-18V38Z', paper) +
  l('M76 38l34 18 34-18-34-18Z', accent) +
  l('M110 56v36');
const card = r(83, 12, 54, 88) + r(89, 21, 42, 29, accent) + l('M90 60h40M90 69h28M90 86h12');
const diagrams: Record<string, string> = {
  'progreso-lunar':
    o(50, 56, 20) + o(110, 56, 20) + l('M110 36a20 20 0 0 1 0 40Z', ink) + o(170, 56, 20, ink),
  foco: r(44, 25, 132, 62, 'none', 14) + r(51, 32, 118, 48, paper, 9) + l('M72 56h76'),
  tarjeta: card,
  'ribete-carta':
    r(74, 10, 72, 92) +
    r(79, 15, 62, 82, 'none', 1) +
    l('M79 37l22-22M119 15l22 22M79 75l22 22M119 97l22-22') +
    o(110, 56, 9, accent),
  'tarjeta-comunidad': user(80, 43) + user(140, 43) + user(110, 34),
  'tarjeta-mundo': o(110, 56, 32, accent) + l('M78 56h64M110 24q-30 32 0 64q30-32 0-64'),
  'tarjeta-bien': cube,
  'tarjeta-suma': r(75, 17, 70, 78) + l('M86 34h47M86 46h47M86 58h31') + o(132, 78, 11, accent),
  'tarjeta-ciudadano': r(78, 14, 64, 84) + user(110, 39) + l('M91 80h38'),
  'tarjeta-mision-libro': card + o(130, 80, 11, accent),
  'tarjeta-mision-reversible':
    r(51, 25, 42, 62) +
    r(127, 25, 42, 62, accent) +
    l('M90 16q20-16 40 0l-10 1M130 96q-20 16-40 0l10-1'),
  'marco-lista': win + rep(3, (i) => r(46 + 46 * i, 43, 35, 41, i === 0 ? accent : paper)),
  'cabecera-lista': table + r(39, 34, 142, 19, accent, 1) + l('M76 40l-5 6-5-6M125 40l-5 6-5-6'),
  'cifras-lista':
    rep(
      3,
      (i) =>
        r(35 + i * 52, 24, 46, 29, i === 1 ? accent : paper, 14) +
        t(58 + i * 52, 44, ['24', '8', '16'][i]!),
    ) + l('M39 68h142M39 82h112'),
  'barra-lista':
    r(22, 39, 95, 34) +
    o(41, 54, 6) +
    l('M45 58l6 6') +
    r(122, 39, 34, 34, accent) +
    l('M129 49h20l-8 8v7l-4 2v-9Z') +
    r(161, 39, 36, 34) +
    l('M169 50h20M169 56h20M169 62h20'),
  'cabecera-seccion': o(56, 47, 19, accent) + l('M88 39h83M88 52h57M36 80h148') + o(167, 57, 9),
  'tabla-nativa': table,
  'tabla-general': table + r(88, 55, 51, 18, accent, 1) + l('M162 41v6m-4-4 4 4 4-4'),
  paginacion:
    l('M50 46l-10 10 10 10M170 46l10 10-10 10') +
    rep(
      3,
      (i) => o(74 + i * 36, 56, 15, i === 1 ? accent : paper) + t(74 + i * 36, 61, String(i + 1)),
    ),
  'barra-movil':
    r(81, 8, 58, 96, paper, 9) +
    r(82, 76, 56, 21, accent) +
    rep(3, (i) => o(93 + i * 17, 86, 4)) +
    l('M102 15h16'),
  'tira-lugares':
    l('M28 56h164') +
    rep(5, (i) => o(38 + i * 36, 56, i === 2 ? 21 : 13, i === 2 ? accent : paper)),
  'menu-lugar': win + r(38, 34, 48, 60, accent, 1) + l('M47 48h30M47 59h20M47 71h24M104 46h62'),
  'menu-ciudad':
    l('M36 83h148M49 83V45h26v38M84 83V24h30v59M124 83V52h39v31', accent) +
    l('M93 35h12M93 46h12M93 57h12M57 56h10M134 63h18'),
  'menu-tu': user(62, 41) + r(90, 20, 79, 72) + l('M102 35h54M102 49h41M102 63h49M102 77h31'),
  'pestanas-lugar':
    r(35, 42, 150, 46) +
    rep(3, (i) => r(35 + i * 50, 22, 49, 22, i === 0 ? accent : paper)) +
    l('M48 61h91M48 73h56'),
  'pestanas-mundo':
    o(110, 40, 22, accent) +
    l('M88 40h44M110 18q-20 22 0 44q20-22 0-44') +
    rep(3, (i) => r(44 + i * 45, 72, 41, 12, i === 1 ? accent : paper)),
  ruta: l('M39 56h23M76 49l7 7-7 7M96 56h26M135 49l7 7-7 7') + r(152, 46, 31, 20, accent),
  idioma:
    r(42, 22, 73, 50) +
    t(79, 54, 'ES', 20) +
    r(105, 42, 73, 50) +
    t(142, 74, 'EN', 20) +
    l('M68 79l12 10 6-9M154 34l-12-10-6 9'),
  pie: win + r(38, 71, 144, 23, accent, 2) + l('M50 82h22M87 82h23M149 82h19'),
  boton: r(54, 34, 112, 42, accent, 12) + l('M79 55h43') + cursor,
  casilla: r(86, 30, 48, 48) + tick,
  interruptor: r(65, 33, 90, 46, accent, 23) + o(132, 56, 17),
  selector:
    r(55, 20, 110, 27) +
    l('M66 33h44M142 30l6 6 6-6') +
    r(55, 50, 110, 44) +
    r(60, 55, 100, 14, accent) +
    l('M67 81h54'),
  opciones:
    rep(3, (i) => o(75, 30 + i * 26, 8) + l(`M94 ${30 + i * 26}h56`)) + o(75, 56, 4, accent),
  'busqueda-global': lens + l('M132 30h32M132 43h43M132 56h25'),
  'filtro-plegable':
    r(49, 20, 122, 72) +
    l('M63 40h94M63 56h94M63 72h94') +
    o(91, 40, 6, accent) +
    o(132, 56, 6) +
    o(79, 72, 6),
  'todas-tuyas': toggle + user(138, 47) + l('M69 56h24'),
  'barra-panel': win + l('M54 49h62M54 63h89M54 77h35') + r(139, 42, 31, 13, accent),
  'filtros-bazar':
    l('M45 29h71L91 56v21L73 88V56Z', accent) +
    l('M123 51l35-10 21 21-33 28-23-23Z', paper) +
    o(135, 59, 3),
  autocompletado:
    r(39, 15, 142, 30) +
    l('M51 30h45M102 22v16') +
    r(39, 48, 142, 49) +
    l('M52 60h81M52 73h105M52 86h72') +
    r(46, 66, 128, 14, accent),
  'seleccion-multiple': rep(
    2,
    (i) =>
      r(32 + i * 82, 39, 74, 34, i === 0 ? accent : paper, 16) +
      l(`M${45 + i * 82} 56h28m10-4 8 8m-8 0 8-8`),
  ),
  tooltip:
    l('M50 19h120v36h-50l-10 11-10-11H50Z', paper) +
    l('M67 37h86') +
    o(110, 81, 10, accent) +
    t(110, 85, 'i'),
  'contador-caracteres':
    r(37, 19, 146, 53) + l('M49 36h93M49 53h61M116 46v14') + t(153, 89, '24 / 80'),
  'sugerencias-cartera':
    r(57, 30, 106, 60) + l('M59 34l87-16v12') + r(122, 46, 50, 29, accent) + o(134, 60, 4),
  'campo-formulario': l('M48 30h61') + r(46, 41, 128, 34) + l('M59 50v16M66 58h45'),
  'cifras-indicadores': t(90, 71, '42', 44) + l('M126 64l15-18 9 8 19-24m-15 0h15v14'),
  'graficos-mundo':
    rep(6, (i) => {
      const h = [17, 31, 24, 49, 38, 61][i]!;
      return r(47 + 22 * i, 87 - h, 15, h, i === 5 ? accent : paper, 2);
    }) + l('M39 87h142'),
  'barra-progreso': r(32, 45, 156, 22, paper, 11) + r(33, 46, 99, 20, accent, 10),
  'presupuesto-real': r(40, 33, 99, 17) + r(40, 61, 132, 17, accent) + l('M139 22v66'),
  'cuenta-atras': r(57, 32, 106, 51) + t(110, 66, '02:59', 26) + l('M101 22h18M110 22v10'),
  'espera-boton':
    r(44, 34, 132, 44, paper, 14) +
    l('M76 45a11 11 0 1 0 10 11') +
    rep(3, (i) => o(110 + i * 16, 56, 3, accent)),
  'aviso-temporal':
    win + r(88, 60, 104, 30, accent) + o(104, 75, 7) + l('M119 75h44M175 71l8 8m-8 0 8-8'),
  'calendario-encuentros':
    r(57, 20, 106, 74) +
    l('M57 39h106M80 14v13M140 14v13') +
    rep(15, (i) =>
      o(74 + (i % 5) * 18, 51 + Math.floor(i / 5) * 15, i === 8 ? 7 : 2, i === 8 ? accent : ink),
    ),
  'pasos-cierre':
    rep(3, (i) => r(61, 20 + 25 * i, 19, 19, i < 2 ? accent : paper) + l(`M92 ${30 + 25 * i}h66`)) +
    l('M65 29l5 5 7-9M65 54l5 5 7-9'),
  'indicador-etapas':
    l('M44 56h132') +
    rep(
      4,
      (i) => o(44 + i * 44, 56, 14, i < 2 ? accent : paper) + t(44 + i * 44, 61, String(i + 1)),
    ),
  'mapa-mision':
    l('M42 81h46q24 0 24-25T138 30h32M88 81L62 30') +
    o(42, 81, 8) +
    o(62, 30, 8) +
    o(112, 56, 10, accent) +
    o(170, 30, 8) +
    o(88, 81, 6),
  'dialogo-nativo': win + r(60, 31, 100, 51) + l('M74 46h72') + r(113, 59, 34, 14, accent),
  transiciones: r(32, 26, 52, 60) + r(136, 26, 52, 60, accent) + l('M69 56h77l-13-12m13 12-13 12'),
  'dialogo-base':
    r(46, 23, 128, 66) +
    l('M58 37h55M152 32l9 9m-9 0 9-9M58 53h97') +
    r(87, 66, 33, 13) +
    r(128, 66, 33, 13, accent),
  icono: r(66, 12, 88, 88, 'none', 17) + star,
  portada: r(37, 16, 146, 78) + photo,
  'visor-3d': cube + l('M67 52c-53 21 25 45 93 23 25-8 20-20-4-23m0 0 8 10m-8-10 13-4'),
  'fondo-estrellado': rep(11, (i) => {
    const x = 37 + ((i * 37) % 150),
      y = 21 + ((i * 29) % 72),
      n = 3 + (i % 5);
    return l(`M${x - n} ${y}h${2 * n}m-${n} -${n}v${2 * n}`);
  }),
  'iconos-react': star + l('M60 39L43 56l17 17M160 39l17 17-17 17'),
  iniciales: o(110, 56, 37) + t(110, 67, 'AB', 31),
  avatar: o(110, 56, 38) + user(110, 46),
  esqueleto: rep(3, (i) => o(60, 29 + 27 * i, 10) + r(80, 22 + 27 * i, 90 - 17 * i, 13, paper, 6)),
  'luna-espera':
    l('M124 21a36 36 0 1 0 20 57 36 36 0 0 1-20-57Z', accent) +
    l('M145 24v18M136 33h18M124 46v10M119 51h10'),
  'vista-vacia': l('M55 60l17-30h76l17 30v28H55Z', paper) + l('M55 60h38q17 24 34 0h38M100 43h20'),
  'error-permisos':
    l('M85 49V37a25 25 0 0 1 50 0v12') + r(74, 47, 72, 48) + l('M100 61l20 20M100 81l20-20'),
  'hojas-marca':
    r(52, 30, 85, 66) +
    r(68, 23, 85, 66) +
    r(84, 16, 85, 66) +
    o(105, 37, 11, accent) +
    l('M126 32h29M126 42h17M96 60h60M96 69h41'),
  colores: rep(5, (i) =>
    r(38 + i * 29, 28, 27, 56, ['#398f72', '#69c7ae', '#f5cd53', '#ed758f', '#9155a3'][i]!),
  ),
  'modo-dia-noche':
    o(110, 56, 33) +
    l('M110 23a33 33 0 0 1 0 66Z', ink) +
    o(125, 52, 7) +
    l('M68 56H53M80 27l-9-9M80 85l-9 9'),
  tipografia: l('M50 83h120M50 26h120') + t(110, 78, 'Aa', 58),
  forma: r(40, 37, 37, 37, paper, 1) + o(110, 56, 20, accent) + l('M162 32l21 42h-42Z', paper),
  movimiento:
    l('M39 37h53M50 56h56M66 75h26') + o(142, 56, 29, accent) + l('M135 43l19 13-19 13Z', paper),
};
export const artePiezas: Record<string, string> = Object.fromEntries(
  Object.entries(diagrams).map(([id, body]) => [
    `pieza-${id}`,
    `<svg class="bj-dibujo" viewBox="0 0 220 112" aria-hidden="true" focusable="false"><g stroke="${ink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none">${body}</g></svg>`,
  ]),
);
