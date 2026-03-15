// ─── Frequency & DSP Math Utilities ─────────────────────────────────────────

export interface FrequencyBin {
  frequency: number;
  magnitude: number;
  normalizedMagnitude: number;
  logPosition: number;
}

export interface VisualizerConfig {
  width: number;
  height: number;
  fftSize: number;
  sampleRate: number;
  minDecibels: number;
  maxDecibels: number;
  smoothingTimeConstant: number;
  barGap: number;
  barMinHeight: number;
}

export interface GrainConfig {
  startOffset: number;    // 0–1 within buffer
  duration: number;       // seconds
  pitch: number;          // semitone detune
  amplitude: number;      // 0–1
  pan: number;            // -1 to 1
}

/** Convert a linear 0–1 amplitude value to dBFS */
export const linearToDb = (linear: number): number =>
  linear === 0 ? -Infinity : 20 * Math.log10(Math.abs(linear));

/** Convert dBFS to linear 0–1 */
export const dbToLinear = (db: number): number => Math.pow(10, db / 20);

/** Map frequency (Hz) to canvas X position using logarithmic scale */
export const freqToX = (
  freq: number,
  minFreq: number,
  maxFreq: number,
  width: number
): number => {
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);
  const logFreq = Math.log10(Math.max(freq, minFreq));
  return ((logFreq - logMin) / (logMax - logMin)) * width;
};

/** Map canvas X to frequency using logarithmic scale */
export const xToFreq = (
  x: number,
  minFreq: number,
  maxFreq: number,
  width: number
): number => {
  const logMin = Math.log10(minFreq);
  const logMax = Math.log10(maxFreq);
  return Math.pow(10, logMin + (x / width) * (logMax - logMin));
};

/** FFT bin index → frequency in Hz */
export const binToFreq = (bin: number, fftSize: number, sampleRate: number): number =>
  (bin * sampleRate) / fftSize;

/** Frequency in Hz → FFT bin index */
export const freqToBin = (freq: number, fftSize: number, sampleRate: number): number =>
  Math.round((freq * fftSize) / sampleRate);

/** Smooth interpolation between two values */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Clamp a value between min and max */
export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** Map value from one range to another */
export const mapRange = (
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number => {
  const normalized = (value - inMin) / (inMax - inMin);
  return outMin + normalized * (outMax - outMin);
};

/** Generate smooth waveform path points using cubic bezier interpolation */
export const smoothPoints = (points: [number, number][], tension = 0.5): string => {
  if (points.length < 2) return '';
  let path = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) * tension;
    const cp1y = p1[1] + (p2[1] - p0[1]) * tension;
    const cp2x = p2[0] - (p3[0] - p1[0]) * tension;
    const cp2y = p2[1] - (p3[1] - p1[1]) * tension;
    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2[0]} ${p2[1]}`;
  }
  return path;
};

/** Generate a pseudo-random float in range using seed */
export const seededRandom = (seed: number): number => {
  const x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
};

/** Convert semitones to playback rate multiplier */
export const semitonesToRate = (semitones: number): number =>
  Math.pow(2, semitones / 12);

/** RMS (Root Mean Square) of a Float32Array segment */
export const computeRMS = (buffer: Float32Array, start = 0, length?: number): number => {
  const end = length ? start + length : buffer.length;
  let sum = 0;
  for (let i = start; i < end; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / (end - start));
};

/** Hann window function for grain envelope */
export const hannWindow = (t: number): number =>
  0.5 * (1 - Math.cos(2 * Math.PI * t));

/** Build frequency bins array from analyser data */
export const buildFrequencyBins = (
  dataArray: Uint8Array,
  config: VisualizerConfig
): FrequencyBin[] => {
  const bins: FrequencyBin[] = [];
  const nyquist = config.sampleRate / 2;
  const binCount = dataArray.length;

  for (let i = 0; i < binCount; i++) {
    const raw = dataArray[i];
    const normalizedMagnitude = raw / 255;
    const frequency = binToFreq(i, config.fftSize, config.sampleRate);
    const logPosition = freqToX(
      Math.max(frequency, 20),
      20,
      nyquist,
      config.width
    );

    bins.push({
      frequency,
      magnitude: raw,
      normalizedMagnitude,
      logPosition,
    });
  }
  return bins;
};

/** Color stops for spectrum gradient */
export const SPECTRUM_GRADIENT: Array<[number, string]> = [
  [0.0,  '#00d4ff'],
  [0.25, '#00ff9f'],
  [0.5,  '#ffb800'],
  [0.75, '#ff4400'],
  [1.0,  '#ff006e'],
];
