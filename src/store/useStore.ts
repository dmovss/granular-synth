import { create } from 'zustand';
import { GrainConfig } from '../utils/math';

// ─── Type Definitions ────────────────────────────────────────────────────────

export type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'notch';
export type VisualizerMode = 'spectrum' | 'oscilloscope' | 'spectrogram';
export type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export interface FilterState {
  type: FilterType;
  frequency: number;   // Hz (20–20000)
  Q: number;           // Quality factor (0.1–30)
  gain: number;        // dB (-40 to +40)
}

export interface GrainEvent extends GrainConfig {
  id: string;
  timestamp: number;
  x: number;
  y: number;
}

export interface AudioEngineState {
  playbackState: PlaybackState;
  masterGain: number;           // 0–1
  filter: FilterState;
  grains: GrainEvent[];
  activeGrainCount: number;
  currentTime: number;          // seconds into buffer
  duration: number;             // total buffer duration
  fileName: string | null;
  sampleRate: number;
  fftSize: 512 | 1024 | 2048 | 4096 | 8192;
  smoothing: number;            // 0–1
  visualizerMode: VisualizerMode;
  vuLeft: number;               // 0–1 peak
  vuRight: number;
  peakLeft: number;
  peakRight: number;
  grainDensity: number;         // ms between grains (20–500)
  grainSize: number;            // ms grain duration (10–500)
  grainPitchSpread: number;     // semitones ±
  grainPositionSpread: number;  // 0–1
  loopEnabled: boolean;
}

export interface AudioEngineActions {
  setPlaybackState: (state: PlaybackState) => void;
  setMasterGain: (gain: number) => void;
  setFilter: (filter: Partial<FilterState>) => void;
  addGrain: (grain: GrainEvent) => void;
  clearGrains: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setFileName: (name: string) => void;
  setSampleRate: (rate: number) => void;
  setFftSize: (size: AudioEngineState['fftSize']) => void;
  setSmoothing: (val: number) => void;
  setVisualizerMode: (mode: VisualizerMode) => void;
  setVuMeters: (left: number, right: number, peakL: number, peakR: number) => void;
  setGrainDensity: (val: number) => void;
  setGrainSize: (val: number) => void;
  setGrainPitchSpread: (val: number) => void;
  setGrainPositionSpread: (val: number) => void;
  setActiveGrainCount: (count: number) => void;
  toggleLoop: () => void;
  reset: () => void;
}

const defaultFilter: FilterState = {
  type: 'lowpass',
  frequency: 8000,
  Q: 1.0,
  gain: 0,
};

const initialState: AudioEngineState = {
  playbackState: 'idle',
  masterGain: 0.8,
  filter: defaultFilter,
  grains: [],
  activeGrainCount: 0,
  currentTime: 0,
  duration: 0,
  fileName: null,
  sampleRate: 44100,
  fftSize: 2048,
  smoothing: 0.85,
  visualizerMode: 'spectrum',
  vuLeft: 0,
  vuRight: 0,
  peakLeft: 0,
  peakRight: 0,
  grainDensity: 80,
  grainSize: 120,
  grainPitchSpread: 4,
  grainPositionSpread: 0.1,
  loopEnabled: true,
};

// ─── Store ───────────────────────────────────────────────────────────────────

export const useStore = create<AudioEngineState & AudioEngineActions>()((set) => ({
  ...initialState,

  setPlaybackState: (playbackState) => set({ playbackState }),
  setMasterGain: (masterGain) => set({ masterGain }),
  setFilter: (filter) => set((s) => ({ filter: { ...s.filter, ...filter } })),
  addGrain: (grain) =>
    set((s) => ({
      grains: [...s.grains.slice(-49), grain], // keep last 50
    })),
  clearGrains: () => set({ grains: [] }),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setFileName: (fileName) => set({ fileName }),
  setSampleRate: (sampleRate) => set({ sampleRate }),
  setFftSize: (fftSize) => set({ fftSize }),
  setSmoothing: (smoothing) => set({ smoothing }),
  setVisualizerMode: (visualizerMode) => set({ visualizerMode }),
  setVuMeters: (vuLeft, vuRight, peakLeft, peakRight) =>
    set({ vuLeft, vuRight, peakLeft, peakRight }),
  setGrainDensity: (grainDensity) => set({ grainDensity }),
  setGrainSize: (grainSize) => set({ grainSize }),
  setGrainPitchSpread: (grainPitchSpread) => set({ grainPitchSpread }),
  setGrainPositionSpread: (grainPositionSpread) => set({ grainPositionSpread }),
  setActiveGrainCount: (activeGrainCount) => set({ activeGrainCount }),
  toggleLoop: () => set((s) => ({ loopEnabled: !s.loopEnabled })),
  reset: () => set({ ...initialState }),
}));
