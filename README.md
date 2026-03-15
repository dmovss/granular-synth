# GRANULAR — Spectral Audio Engine

A high-end, visually stunning **Granular Audio Synthesis & Real-time Spectral Visualizer** built with React 19, TypeScript (strict), Zustand, Web Audio API, and HTML5 Canvas.

## 🚀 Quick Start

```bash
npm install
npm run dev
```

Open http://localhost:5173 — drop any MP3/WAV/OGG/FLAC file to begin.

## 🎛️ Features

### Audio Engine (`src/hooks/useAudioEngine.ts`)
- **Complex Audio Graph**: `Source → BiquadFilter → Gain → AnalyserMain → ChannelSplitter → AnalyserL/R → ChannelMerger → DynamicsCompressor → Destination`
- **Granular Synthesis**: Scheduled grain cloud with Hann window envelopes, pitch randomization, stereo panning, and position spread
- **Real-time VU Metering**: Per-channel RMS + peak hold with decay

### Visualizer (`src/components/Visualizer.tsx`)
- **Spectrum Analyzer**: Logarithmic frequency axis (20Hz–20kHz), gradient bars, FFT peak line, grain click flashes
- **Oscilloscope**: Smooth waveform rendering with cubic bezier interpolation and ghost mirroring  
- **Spectrogram**: Rolling waterfall display with heat-mapped frequency bins

### State (`src/store/useStore.ts`)
- Full Zustand store with strict TypeScript interfaces for all audio and UI state

### Math Utils (`src/utils/math.ts`)
- Frequency ↔ pixel (logarithmic), linear↔dB, RMS, Hann window, seeded random, semitone rate conversion

## 🎨 Architecture

```
src/
├── hooks/
│   └── useAudioEngine.ts    # Web Audio API graph + granular scheduler
├── components/
│   └── Visualizer.tsx       # 60FPS Canvas rendering engine
├── store/
│   └── useStore.ts          # Zustand state management
├── utils/
│   └── math.ts              # DSP & frequency math helpers
├── App.tsx                  # DAW UI — knobs, VU meters, transport, drag-drop
└── main.tsx
```

## 🎹 Usage

1. **Drop an audio file** onto the upload zone (left panel)
2. **Press Play** — the granular engine begins firing grains automatically
3. **Click the visualizer** to manually fire grains at that frequency position + pitch
4. **Adjust knobs**: Grain density, size, pitch spread, position spread
5. **Filter** the audio with the Biquad filter (lowpass/highpass/bandpass/notch)
6. **Switch views**: Spectrum | Oscilloscope | Spectrogram

## 🔧 Tech Stack

| Technology | Role |
|---|---|
| React 19 + Vite | Framework & build |
| TypeScript (strict) | Type safety |
| Zustand 5 | Reactive state |
| Web Audio API | Audio processing |
| Canvas 2D API | 60FPS visualization |
| Tailwind CSS | Styling |

## 🚀 Deploy to Vercel

```bash
npm run build
vercel --prod
```
