# MusixBooth

**Sound tools, redefined.** A browser-based toolkit for music producers and audio engineers.

Version `v0.1.0` (pre-release)

## Features

| Tool | Description |
|---|---|
| **BPM Tapper** | Tap tempo by mouse or spacebar, with metronome feedback and a one-bar playback. |
| **Delay / Reverb Calculator** | Reverb presets, note, dotted and triplet delay times, and an ms / note / Hz converter. Syncs with the BPM Tapper. |
| **Scale Finder** | Select notes on a virtual keyboard to find matching scales and preview their remaining notes. |
| **BPM / Key Analyzer** | Estimate the tempo and key of an audio file, locally in the browser. |

## Roadmap

1. **LUFS Meter**: loudness measurement.
2. **Streaming Preview**: listen to a track with an approximation of streaming loudness normalization and compression.
3. **Desktop app**: under consideration, depending on interest in the web version.

## Privacy

Audio is processed entirely in your browser. Your files are never uploaded to any server.

## Getting started

No build step is required. An internet connection is needed to load Tailwind CSS and the Geist font.

```bash
git clone https://github.com/wavvocean/musixbooth.git
cd musixbooth
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Tech stack

HTML, vanilla JavaScript, Web Audio API, Tailwind CSS (CDN) and localStorage.

```
musixbooth/
├── index.html
└── script/
    ├── analyzer.js      # BPM / Key Analyzer
    ├── audio.js         # Metronome and note synthesis
    ├── router.js        # Navigation
    ├── tapper.js        # BPM Tapper
    ├── calculator.js    # Delay / Reverb Calculator
    └── scaleFinder.js   # Scale Finder
```

## License

To be determined.

## Contact

[@wavvocean](https://github.com/wavvocean) · wavvocean@icloud.com
