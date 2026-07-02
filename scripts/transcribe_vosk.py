import argparse
import json
import sys
import wave
import io
from pathlib import Path

from vosk import Model, KaldiRecognizer, SetLogLevel

# Принудительно выводим текст в UTF-8, чтобы Node.js правильно читал кириллицу
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")


def average_confidence(words):
    if not words:
        return 0.0
    values = [float(word.get("conf", 0.0)) for word in words]
    return sum(values) / len(values) if values else 0.0


def transcribe(model_path: str, audio_path: str):
    model_dir = Path(model_path)
    audio_file = Path(audio_path)

    if not model_dir.exists():
        raise FileNotFoundError(f"Model path not found: {model_dir}")

    if not audio_file.exists():
        raise FileNotFoundError(f"Audio path not found: {audio_file}")

    wf = wave.open(str(audio_file), "rb")

    if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
        raise ValueError("Audio must be WAV mono PCM 16-bit")

    if wf.getframerate() != 16000:
        raise ValueError("Audio sample rate must be 16000 Hz")

    model = Model(str(model_dir))
    recognizer = KaldiRecognizer(model, wf.getframerate())
    recognizer.SetWords(True)

    partial_results = []

    while True:
        data = wf.readframes(4000)
        if len(data) == 0:
            break
        if recognizer.AcceptWaveform(data):
            partial_results.append(json.loads(recognizer.Result()))

    final_result = json.loads(recognizer.FinalResult())

    all_text_parts = []
    all_words = []

    for result in partial_results + [final_result]:
        text = (result.get("text") or "").strip()
        if text:
            all_text_parts.append(text)
        if result.get("result"):
            all_words.extend(result.get("result", []))

    text = " ".join(all_text_parts).strip()

    return {
        "text": text,
        "confidence": average_confidence(all_words),
        "words": all_words,
    }


def main():
    SetLogLevel(-1)

    parser = argparse.ArgumentParser(description="Offline Vosk STT")
    parser.add_argument("--model", required=True, help="Path to Vosk model directory")
    parser.add_argument("--audio", required=True, help="Path to WAV audio file")
    args = parser.parse_args()

    try:
        result = transcribe(args.model, args.audio)
        print(json.dumps(result, ensure_ascii=True))
    except Exception as exc:
        print(json.dumps({"error": str(exc), "text": "", "confidence": 0.0}, ensure_ascii=True))
        sys.exit(1)


if __name__ == "__main__":
    main()
