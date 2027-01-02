// pantalla-red-captura: the two browser tricks a share needs to keep going when its tab is hidden. A hidden page's own timers are slowed to
// one a second (one a minute after five minutes), so the pictures are paced from a Web Worker, and the sound is read as the audio
// system delivers it, never by a timer.

/** `fn` every `ms`, also in a hidden tab. Returns how to stop it (the worker is ended and its URL freed). */
export function relojFiable(ms: number, fn: () => void): () => void {
  let url: string | undefined, worker: Worker | undefined;
  const release = () => {
    if (worker) { worker.onmessage = null; worker.terminate(); }
    if (url) URL.revokeObjectURL(url);
  };
  try {
    url = URL.createObjectURL(new Blob(["onmessage = (e) => setInterval(() => postMessage(0), e.data);"], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onmessage = fn; worker.postMessage(ms);
    return release;
  } catch { // no workers here: the page's own timer (slow when hidden)
    release();
    const t = setInterval(fn, ms); // runs hidden: others are watching the capture
    return () => clearInterval(t);
  }
}

type Lector = { readable: ReadableStream<AudioData> };
const PROCESO = `registerProcessor("captura-pantalla", class extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.b = null; }
  process(entradas) {
    const x = entradas[0];
    if (!x || !x.length) return true;
    const c = Math.min(2, x.length), largo = x[0].length, total = 960;
    if (!this.b || this.b.length !== c * total) { this.b = new Float32Array(c * total); this.n = 0; }
    for (let i = 0; i < c; i++) this.b.set(x[i], i * total + this.n);
    this.n += largo;
    if (this.n + largo > total) {
      const d = new Float32Array(c * this.n);
      for (let i = 0; i < c; i++) d.set(this.b.subarray(i * total, i * total + this.n), i * this.n);
      this.port.postMessage({ d, c }, [d.buffer]); this.n = 0;
    }
    return true;
  }
});`;

/** Hands `dato` every block of sound of `pista` as AudioData (closed after the call). Returns how to stop and free everything. */
export function capturarSonido(pista: MediaStreamTrack, dato: (d: AudioData) => void): () => void {
  const Procesador = (globalThis as unknown as { MediaStreamTrackProcessor?: new (o: { track: MediaStreamTrack; maxBufferSize?: number }) => Lector }).MediaStreamTrackProcessor;
  const clon = pista.clone();
  let ctx: AudioContext | null = null, parado = false, escrito = 0;
  let reader: ReadableStreamDefaultReader<AudioData> | undefined;
  const release = () => {
    if (parado) return;
    parado = true;
    void reader?.cancel().catch(() => {});
    clon.stop();
    void ctx?.close().catch(() => {});
  };
  if (Procesador) {
    void (async () => {
      const lector = new Procesador({ track: clon, maxBufferSize: 50 }).readable.getReader();
      reader = lector;
      for (;;) {
        const { value, done } = await lector.read();
        if (done) return;
        try { if (!parado) dato(value); } finally { value.close(); }
      }
    })().then(release, release); // Unsupported audio or an ended track must not interrupt video.
    return release;
  }
  void (async () => {
    ctx = new AudioContext({ sampleRate: 48000 });
    const url = URL.createObjectURL(new Blob([PROCESO], { type: "text/javascript" }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    if (parado) return;
    const nodo = new AudioWorkletNode(ctx, "captura-pantalla", { numberOfInputs: 1, numberOfOutputs: 1 });
    nodo.port.onmessage = (e: MessageEvent<{ d: Float32Array<ArrayBuffer>; c: number }>) => {
      if (parado) return;
      const { d, c } = e.data, n = d.length / c;
      const bloque = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: c, timestamp: Math.round((escrito * 1e6) / 48000), data: d });
      escrito += n;
      try { dato(bloque); } finally { bloque.close(); }
    };
    ctx.createMediaStreamSource(new MediaStream([clon])).connect(nodo);
    nodo.connect(ctx.destination); // its output is silent; being connected keeps it running
  })().catch(release); // No sound: the picture goes on.
  return release;
}
