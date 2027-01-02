import { test } from "node:test";
import assert from "node:assert/strict";
import { crearMandoVR } from "../apps/plaza/constructor-xr-mando.ts";
import { montarPantallaRed } from "../apps/plaza/pantalla-red.ts";
import { audio } from "../packages/render/src/audio/nucleo.ts";
import { PANTALLA_MOTIVO, PANTALLA_VP8 } from "../packages/net/src/index.ts";

test("Receiver lifecycle: a reused share id requires a draw by the new decoder", (t) => {
  // Exercise the page callbacks, not codec support. No browser, camera or file is used.
  const outputs: VideoFrameOutputCallback[] = [], errors: WebCodecsErrorCallback[] = [];
  const sounds: ((data: AudioData) => void)[] = [];
  const context = {
    state: "suspended", currentTime: 1,
    createMediaStreamDestination: () => ({ stream: { getAudioTracks: () => [] }, disconnect() {} }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(480) }),
    createBufferSource: () => ({ connect() {}, start() {} }),
  };
  t.mock.method(audio(), "ctx", () => context);
  const packet = { numberOfChannels: 1, numberOfFrames: 480, sampleRate: 48000, copyTo() {}, close() {} } as unknown as AudioData;
  let closed = 0, stopped = 0, drawn = 0;
  const globals = {
    VideoEncoder: undefined, VideoFrame: undefined, EncodedVideoChunk: class {},
    EncodedAudioChunk: class {}, AudioDecoder: class {
      constructor(init: { output: (data: AudioData) => void }) { sounds.push(init.output); }
      close() {}
    },
    VideoDecoder: class {
      constructor(init: VideoDecoderInit) { outputs.push(init.output); errors.push(init.error); }
      configure() {}
      close() { closed++; }
    },
    document: { createElement: () => ({
      getContext: () => ({ drawImage: () => drawn++ }),
      captureStream: () => ({ getTracks: () => [{ stop: () => stopped++ }] }),
    }) },
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else Reflect.deleteProperty(globalThis, key); });
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const session: Parameters<typeof montarPantallaRed>[0]["session"] = {
    entity: 2, onPantallaEstado: null, onPantallaTrama: null, onPantallaClave: null, onPantallaSonido: null,
    pantallaEmpezar: () => false, pantallaParar: () => assert.fail("no stop on the new connection"),
    pantallaTrama: () => false, pantallaSonido: () => false, enviadoPendiente: () => 0,
  };
  let sender = "<b>Guest</b>", notice = "";
  const red = montarPantallaRed({ session, view: { pantallaEnVivo: () => true }, decir(t) { notice = t; }, nombreDe: () => "",
    senderName: id => id === 1 ? sender : undefined });
  const open = () => session.onPantallaEstado!({ id: 8, key: "o1", emisor: 1, vivo: true, codec: PANTALLA_VP8, ancho: 320, alto: 240, motivo: 0, puedeParar: false });
  const frame = { displayWidth: 320, displayHeight: 240, close() {} } as VideoFrame;
  open();
  const initial = red.liveAt("o1");
  assert.equal(initial?.title(), "<b>Guest</b> is sharing");
  assert.match(notice, /<b>Guest<\/b> is sharing/);
  sender = "\u202e \n";
  assert.equal(initial?.title(), "Someone is sharing");
  assert.equal(red.liveAt("o2"), null);
  sounds[0](packet);
  assert.deepEqual(initial?.reception(), { drawn: false, audioQueued: false, declarationSent: false });
  context.state = "running"; sounds[0](packet);
  assert.deepEqual(initial?.reception(), { drawn: false, audioQueued: true, declarationSent: false });
  assert.equal(red.confirmar(8, () => assert.fail()), false);
  outputs[0](frame);
  assert.equal(red.recibida("o1"), 8);
  assert.equal(red.confirmar(8, () => false), false);
  assert.deepEqual(initial?.reception(), { drawn: true, audioQueued: true, declarationSent: false });
  assert.ok(red.confirmar(8, () => true));
  assert.deepEqual(initial?.reception(), { drawn: true, audioQueued: true, declarationSent: true });
  assert.equal(red.recibida("o1"), 0);
  red.cerrarTodo(false);
  assert.equal(red.liveAt("o1"), null);
  assert.deepEqual([closed, stopped, red.estado.viendo], [1, 1, 0]);
  open(); outputs[0](frame); errors[0](new DOMException());
  sounds[0](packet);
  assert.equal(red.estado.sonidoOido, 1);
  assert.equal(initial?.reception(), null);
  assert.deepEqual(red.liveAt("o1")?.reception(), { drawn: false, audioQueued: false, declarationSent: false });
  assert.notEqual(red.liveAt("o1"), initial);
  assert.equal(drawn, 1); assert.equal(red.recibida("o1"), 0);
  outputs[1](frame);
  assert.equal(red.recibida("o1"), 8);
  errors[1](new DOMException());
  assert.deepEqual([closed, stopped, red.estado.viendo, red.recibida("o1")], [2, 2, 0, 0]);
  assert.equal(red.confirmar(8, () => assert.fail()), false);
  red.cerrarTodo(false);
});

test("Moving a share releases the previous screen before a refusal and never sends unacknowledged frames", async (t) => {
  const calls: string[] = [];
  let pulse = () => {};
  const globals = {
    MediaStream: class {}, VideoDecoder: class { configure() {} close() {} }, EncodedVideoChunk: class {},
    VideoFrame: class { close() {} },
    Worker: class {
      onmessage = () => {};
      postMessage() { pulse = this.onmessage; }
      terminate() {}
    },
    VideoEncoder: class {
      static async isConfigSupported() { return { supported: true }; }
      configure() {}
      encode() { calls.push("frame"); }
      close() {}
    },
    document: { createElement: () => ({
      readyState: 2, videoWidth: 320, videoHeight: 240, play() {}, pause() {},
      captureStream: () => ({ getTracks: () => [] }),
      getContext: () => ({ drawImage() {}, fillRect() {} }),
    }) },
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else Reflect.deleteProperty(globalThis, key); });
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const session: Parameters<typeof montarPantallaRed>[0]["session"] = {
    entity: 1, onPantallaEstado: null, onPantallaTrama: null, onPantallaClave: null, onPantallaSonido: null,
    pantallaEmpezar: key => !!calls.push(key), pantallaParar: () => !!calls.push("stop"),
    pantallaTrama: () => true, pantallaSonido: () => true, enviadoPendiente: () => 0,
  };
  const pictures: (MediaStream | null)[] = [];
  const red = montarPantallaRed({ session, view: { pantallaEnVivo: (_, stream) => !!pictures.push(stream) },
    alPararPropia() { pictures.push(null); }, decir() {}, nombreDe: () => "" });
  t.after(() => red.cerrarTodo(false));
  const stream = { active: true, getVideoTracks: () => [{ getSettings: () => ({}) }], getAudioTracks: () => [] } as unknown as MediaStream;
  const ack = { id: 8, key: "o1", emisor: 1, vivo: true, codec: PANTALLA_VP8, ancho: 320, alto: 240, motivo: 0, puedeParar: false };
  await red.empezar("o1", stream); pulse();
  session.onPantallaEstado!(ack); pulse();
  session.onPantallaEstado!({ ...ack, key: "o2", id: 42, emisor: 2 });
  await red.empezar("o2", stream); pulse();
  session.onPantallaEstado!({ ...ack, key: "o2", id: 0, vivo: false, motivo: PANTALLA_MOTIVO.ocupada });
  assert.deepEqual(calls, ["o1", "frame", "stop", "o2"]);
  assert.ok(pictures[0]);
  assert.deepEqual(pictures, [pictures[0], null, pictures[0]]);
  assert.equal(red.estado.enviando, null);
  await red.empezar("o1", stream);
  red.parar();
  await red.empezar("o1", stream);
  session.onPantallaEstado!({ ...ack, id: 10 }); pulse();
  assert.equal(calls.at(-1), "o1");
  session.onPantallaEstado!({ ...ack, id: 10, vivo: false, motivo: PANTALLA_MOTIVO.fin });
  session.onPantallaEstado!({ ...ack, id: 9 }); pulse();
  assert.equal(red.estado.enviando, "o1");
  assert.equal(calls.at(-1), "frame");
});

test("XR output dialogue uses the selected monitor id, not the seek target", () => {
  const source = { id: "o1", tipo: "video", ext: "mp4", modelo: "a".repeat(64) };
  const monitor = { ...source, id: "o2", fuenteVideo: source.id };
  const control = crearMandoVR({ estado: { puede: true, seleccionado: monitor.id }, relojVideo: () => undefined,
    mandarVideo: () => ({ ok: true }), salidaVideo: () => ({ ok: true }) }, () => {});
  control.actualizar(monitor, [source, monitor]);
  control.elegir(1); control.elegir(4);
  assert.match(control.dialogo().texto, /^o2:/);
});
