import React, { useRef, useEffect, useCallback, memo } from 'react';
import { useStore } from '../store/useStore';
import { AudioEngine } from '../hooks/useAudioEngine';
import {
  freqToX,
  lerp,
  clamp,
  mapRange,
  SPECTRUM_GRADIENT,
  GrainEvent,
} from '../utils/math';

interface VisualizerProps {
  engine: AudioEngine;
  onGrainClick: (x: number, y: number, canvasWidth: number, canvasHeight: number) => void;
}

// ─── Color helpers ───────────────────────────────────────────────────────────

function interpolateGradient(stops: Array<[number, string]>, t: number): string {
  const clamped = clamp(t, 0, 1);
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (clamped >= t0 && clamped <= t1) {
      const localT = (clamped - t0) / (t1 - t0);
      return blendHex(c0, c1, localT);
    }
  }
  return stops[stops.length - 1][1];
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendHex(c0: string, c1: string, t: number): string {
  const [r0, g0, b0] = hexToRgb(c0);
  const [r1, g1, b1] = hexToRgb(c1);
  const r = Math.round(lerp(r0, r1, t));
  const g = Math.round(lerp(g0, g1, t));
  const b = Math.round(lerp(b0, b1, t));
  return `rgb(${r},${g},${b})`;
}

// ─── Per-frame smoothing state ────────────────────────────────────────────────

const smoothedBars: number[] = [];
const spectrogramRows: Uint8Array[] = [];
const MAX_SPECTROGRAM_ROWS = 200;

// ─── Spectrum Renderer ────────────────────────────────────────────────────────

function drawSpectrum(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  freqData: Uint8Array,
  sampleRate: number,
  grains: GrainEvent[],
  time: number
) {
  ctx.clearRect(0, 0, w, h);

  // Background grid
  ctx.strokeStyle = 'rgba(0,212,255,0.06)';
  ctx.lineWidth = 1;
  const freqLines = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  const nyquist = sampleRate / 2;

  freqLines.forEach((f) => {
    const x = freqToX(f, 20, nyquist, w);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0,212,255,0.35)';
    ctx.font = '10px JetBrains Mono';
    ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3, h - 6);
  });

  // dB horizontal lines
  for (let db = -80; db <= -20; db += 10) {
    const y = mapRange(db, -90, -10, h, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font = '9px JetBrains Mono';
    ctx.fillText(`${db}`, 4, y - 2);
  }

  const binCount = freqData.length;

  // Smooth & draw bars
  while (smoothedBars.length < binCount) smoothedBars.push(0);

  const barW = Math.max(1, (w / binCount) * 1.5);

  for (let i = 0; i < binCount; i++) {
    const rawNorm = freqData[i] / 255;
    smoothedBars[i] = lerp(smoothedBars[i] ?? 0, rawNorm, 0.15);
    const norm = smoothedBars[i];
    if (norm < 0.005) continue;

    const freq = (i / binCount) * nyquist;
    const x = freqToX(Math.max(freq, 20), 20, nyquist, w);
    const barH = norm * h;
    const color = interpolateGradient(SPECTRUM_GRADIENT, norm);

    // Glow effect
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;

    const grad = ctx.createLinearGradient(0, h - barH, 0, h);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.fillRect(x - barW / 2, h - barH, barW, barH);
  }

  ctx.shadowBlur = 0;

  // Peak line (mirrored, smooth)
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(0,212,255,0.5)';
  ctx.lineWidth = 1.5;
  let firstPoint = true;

  for (let i = 1; i < binCount - 1; i++) {
    const norm = smoothedBars[i];
    const freq = (i / binCount) * nyquist;
    const x = freqToX(Math.max(freq, 20), 20, nyquist, w);
    const y = h - norm * h;
    if (firstPoint) {
      ctx.moveTo(x, y);
      firstPoint = false;
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();

  // Grain flash markers
  const now = Date.now();
  grains.forEach((grain) => {
    const age = now - grain.timestamp;
    if (age > 400) return;
    const alpha = 1 - age / 400;
    const gx = grain.x;
    const gy = grain.y;
    ctx.beginPath();
    ctx.arc(gx, gy, (1 - alpha) * 30 + 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,0,110,${alpha * 0.8})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff006e';
    ctx.shadowBlur = 20 * alpha;
    ctx.stroke();
    ctx.shadowBlur = 0;
  });

  // Animated cursor line
  const scanX = ((time * 60) % w);
  const scanGrad = ctx.createLinearGradient(scanX - 40, 0, scanX, 0);
  scanGrad.addColorStop(0, 'transparent');
  scanGrad.addColorStop(1, 'rgba(0,212,255,0.15)');
  ctx.fillStyle = scanGrad;
  ctx.fillRect(scanX - 40, 0, 40, h);
}

// ─── Oscilloscope Renderer ────────────────────────────────────────────────────

function drawOscilloscope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeData: Float32Array
) {
  ctx.clearRect(0, 0, w, h);

  // Grid
  ctx.strokeStyle = 'rgba(0,255,159,0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = (i / 4) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Waveform
  const len = timeData.length;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#00d4ff');
  grad.addColorStop(0.5, '#00ff9f');
  grad.addColorStop(1, '#00d4ff');

  ctx.beginPath();
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.shadowColor = '#00ff9f';
  ctx.shadowBlur = 12;

  for (let i = 0; i < len; i++) {
    const x = (i / len) * w;
    const y = ((timeData[i] + 1) / 2) * h;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Mirror ghost
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(0,255,159,0.15)';
  ctx.lineWidth = 1;
  ctx.shadowBlur = 0;

  for (let i = 0; i < len; i++) {
    const x = (i / len) * w;
    const y = ((timeData[i] + 1) / 2) * (h * 0.4) + h * 0.1;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Center line
  ctx.strokeStyle = 'rgba(0,255,159,0.3)';
  ctx.lineWidth = 0.5;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
}

// ─── Spectrogram Renderer ─────────────────────────────────────────────────────

function drawSpectrogram(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  freqData: Uint8Array
) {
  // Add new row
  spectrogramRows.push(new Uint8Array(freqData));
  if (spectrogramRows.length > MAX_SPECTROGRAM_ROWS) spectrogramRows.shift();

  ctx.clearRect(0, 0, w, h);

  const rowH = h / MAX_SPECTROGRAM_ROWS;
  const numRows = spectrogramRows.length;
  const binCount = freqData.length;

  for (let row = 0; row < numRows; row++) {
    const rowData = spectrogramRows[numRows - 1 - row];
    const y = row * rowH;

    for (let bin = 0; bin < binCount; bin++) {
      const norm = rowData[bin] / 255;
      if (norm < 0.02) continue;

      const x = (bin / binCount) * w;
      const bw = w / binCount + 1;
      const color = interpolateGradient(SPECTRUM_GRADIENT, norm);
      const alpha = clamp(norm * 1.5, 0, 1);

      ctx.fillStyle = color.replace('rgb', 'rgba').replace(')', `,${alpha})`);
      ctx.fillRect(x, y, bw, rowH + 1);
    }
  }
}

// ─── Main Visualizer Component ────────────────────────────────────────────────

export const Visualizer = memo(({ engine, onGrainClick }: VisualizerProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);

  const { visualizerMode, grains, sampleRate } = useStore();
  const visualizerModeRef = useRef(visualizerMode);
  const grainsRef = useRef(grains);

  useEffect(() => { visualizerModeRef.current = visualizerMode; }, [visualizerMode]);
  useEffect(() => { grainsRef.current = grains; }, [grains]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const render = () => {
      rafRef.current = requestAnimationFrame(render);
      frameCountRef.current++;

      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      const mode = visualizerModeRef.current;

      if (mode === 'spectrum') {
        const freqData = engine.getFrequencyData();
        drawSpectrum(ctx, w, h, freqData, sampleRate, grainsRef.current, frameCountRef.current / 60);
      } else if (mode === 'oscilloscope') {
        const timeData = engine.getTimeDomainData();
        drawOscilloscope(ctx, w, h, timeData);
      } else if (mode === 'spectrogram') {
        if (frameCountRef.current % 2 === 0) {
          const freqData = engine.getFrequencyData();
          drawSpectrogram(ctx, w, h, freqData);
        }
      }
    };

    rafRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, [engine, sampleRate]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    onGrainClick(x, y, rect.width, rect.height);
  }, [onGrainClick]);

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className="w-full h-full cursor-crosshair"
      style={{ display: 'block' }}
    />
  );
});

Visualizer.displayName = 'Visualizer';
