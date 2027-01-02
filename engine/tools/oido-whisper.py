#!/usr/bin/env python3
"""Example ear for `tools/mcp-mundo.ts --oido-cmd "python3 tools/oido-whisper.py"` (consola, story 4).

Reads ONE clip on stdin as raw PCM s16le, 16 kHz, mono; writes what was said on stdout (plain text). Nothing is written to disk and the audio is
dropped when the program ends. Language is detected from the audio.

Needs `faster-whisper` (MIT) installed in the Python that runs this file: it is NOT a dependency of the engine (no package.json, no lockfile).
The model is downloaded by faster-whisper the first time THIS program runs (never when the engine starts). Environment:
  OIDO_MODELO   model name or folder (default "small"; "base" or "tiny" are faster on a weak CPU)
  OIDO_HILOS    CPU threads (default 4)
  OIDO_IDIOMA   force a language code such as "es" (default: detect)
"""
import os
import sys


def main() -> int:
    try:
        from faster_whisper import WhisperModel
        import numpy as np
    except ImportError as e:
        sys.stderr.write(f"falta {e.name}: instala faster-whisper (pip install faster-whisper) en el Python que ejecuta oido-whisper.py\n")
        return 2
    datos = sys.stdin.buffer.read()
    muestras = np.frombuffer(datos[: len(datos) // 2 * 2], dtype="<i2")
    if muestras.size == 0:
        return 0
    audio = muestras.astype(np.float32) / 32768.0
    nombre = os.environ.get("OIDO_MODELO", "small")
    try:
        modelo = WhisperModel(nombre, device="cpu", compute_type="int8", cpu_threads=int(os.environ.get("OIDO_HILOS", "4")))
    except Exception as e:  # no network the first time, a wrong name, a corrupt cache: say what to change, not a traceback
        sys.stderr.write(f"no pude cargar el modelo «{nombre}» ({type(e).__name__}): la primera vez hace falta red para bajarlo; o pon OIDO_MODELO=<carpeta o nombre de un modelo ya bajado>\n")
        return 3
    trozos, _info = modelo.transcribe(audio, language=os.environ.get("OIDO_IDIOMA") or None, beam_size=1, vad_filter=True)
    sys.stdout.write(" ".join(t.text.strip() for t in trozos).strip() + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
