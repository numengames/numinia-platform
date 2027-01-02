// medios-reproducir: can this browser play this kind of file? On its own so the page can ask it without fetching the media code (medios.ts:
// pictures, videos, sounds, the world's clock), which arrives with the first thing of those kinds a world holds.
/** Can this browser play this kind of file? (Safari before 17 has no .ogg; some phones have no .webm.) */
export function sePuedeReproducir(ext: string): boolean {
  if (typeof document === "undefined") return false;
  const tipos: Record<string, [string, string]> = { mp3: ["audio", "audio/mpeg"], ogg: ["audio", "audio/ogg"], mp4: ["video", 'video/mp4; codecs="avc1.42E01E"'], webm: ["video", "video/webm"] };
  const t = tipos[ext];
  return !t || document.createElement(t[0] as "audio" | "video").canPlayType(t[1]) !== "";
}
