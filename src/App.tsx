import React, { useCallback, useRef, useState } from 'react';
import { useStore } from './store/useStore';
import { useAudioEngine } from './hooks/useAudioEngine';
import { Visualizer } from './components/Visualizer';
import { FilterType, VisualizerMode } from './store/useStore';
import { clamp, mapRange } from './utils/math';
import './index.css';

// ─── Knob Component ──────────────────────────────────────────────────────────

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  color?: string;
  onChange: (value: number) => void;
  logarithmic?: boolean;
}

const Knob: React.FC<KnobProps> = ({
  label, value, min, max, unit = '', color = '#00d4ff',
  onChange, logarithmic = false,
}) => {
  const isDragging = useRef(false);
  const startY = useRef(0);
  const startValue = useRef(0);

  const normalized = logarithmic
    ? Math.log10(value / min) / Math.log10(max / min)
    : (value - min) / (max - min);

  const angle = mapRange(normalized, 0, 1, -145, 145);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    startY.current = e.clientY;
    startValue.current = value;
    e.preventDefault();

    const handleMove = (me: MouseEvent) => {
      if (!isDragging.current) return;
      const dy = startY.current - me.clientY;
      const range = max - min;
      const delta = (dy / 200) * range;
      const newNorm = clamp(
        logarithmic
          ? Math.log10(startValue.current / min) / Math.log10(max / min) + dy / 200
          : (startValue.current - min) / range + dy / 200,
        0, 1
      );
      const newVal = logarithmic
        ? min * Math.pow(max / min, newNorm)
        : min + newNorm * range;
      onChange(clamp(newVal, min, max));
    };

    const handleUp = () => {
      isDragging.current = false;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const displayValue = value >= 1000
    ? `${(value / 1000).toFixed(1)}k`
    : value < 10
    ? value.toFixed(2)
    : Math.round(value).toString();

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        className="relative w-14 h-14 cursor-ns-resize"
        onMouseDown={handleMouseDown}
      >
        {/* Track arc */}
        <svg viewBox="0 0 56 56" className="w-full h-full absolute inset-0">
          <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" strokeLinecap="round" strokeDasharray="138.2" strokeDashoffset="34.55" transform="rotate(127 28 28)" />
          <circle
            cx="28" cy="28" r="22"
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="138.2"
            strokeDashoffset={138.2 * (1 - normalized) + 34.55}
            transform="rotate(127 28 28)"
            style={{ filter: `drop-shadow(0 0 6px ${color})` }}
          />
        </svg>
        {/* Knob body */}
        <div
          className="absolute inset-3 rounded-full flex items-center justify-center"
          style={{
            background: 'radial-gradient(circle at 40% 35%, #1a3a5c, #060d14)',
            border: `1px solid rgba(255,255,255,0.1)`,
            boxShadow: `inset 0 2px 4px rgba(0,0,0,0.5), 0 0 12px rgba(0,0,0,0.3)`,
          }}
        >
          {/* Indicator dot */}
          <div
            className="absolute w-1 h-1 rounded-full"
            style={{
              background: color,
              boxShadow: `0 0 6px ${color}`,
              transform: `rotate(${angle}deg) translateY(-10px)`,
              transformOrigin: '50% 50%',
              top: '50%',
              left: '50%',
              marginTop: '-2px',
              marginLeft: '-2px',
            }}
          />
        </div>
      </div>
      <span className="text-xs font-mono" style={{ color }}>{displayValue}{unit}</span>
      <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">{label}</span>
    </div>
  );
};

// ─── VU Meter ─────────────────────────────────────────────────────────────────

interface VUMeterProps {
  level: number;
  peak: number;
  label: string;
}

const VUMeter: React.FC<VUMeterProps> = ({ level, peak, label }) => {
  const segments = 20;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-0.5 items-end" style={{ height: 80 }}>
        {Array.from({ length: segments }, (_, i) => {
          const threshold = i / segments;
          const isActive = level > threshold;
          const isPeak = Math.abs(peak - threshold) < 1 / segments;
          const isRed = i >= segments * 0.85;
          const isYellow = i >= segments * 0.65 && !isRed;
          const color = isRed ? '#ff006e' : isYellow ? '#ffb800' : '#00ff9f';
          return (
            <div
              key={i}
              className="w-2 rounded-sm transition-all"
              style={{
                height: `${((i + 1) / segments) * 100}%`,
                background: isActive || isPeak ? color : 'rgba(255,255,255,0.05)',
                boxShadow: (isActive || isPeak) ? `0 0 6px ${color}` : 'none',
              }}
            />
          );
        })}
      </div>
      <span className="text-[9px] font-mono text-gray-500">{label}</span>
    </div>
  );
};

// ─── Transport Button ─────────────────────────────────────────────────────────

interface TransportBtnProps {
  label: string;
  active?: boolean;
  color?: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}

const TransportBtn: React.FC<TransportBtnProps> = ({
  active, color = '#00d4ff', onClick, disabled, children, label,
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={label}
    className="relative w-10 h-10 rounded-lg flex items-center justify-center transition-all disabled:opacity-30"
    style={{
      background: active
        ? `linear-gradient(135deg, ${color}22, ${color}44)`
        : 'rgba(255,255,255,0.04)',
      border: `1px solid ${active ? color : 'rgba(255,255,255,0.08)'}`,
      boxShadow: active ? `0 0 16px ${color}44` : 'none',
      color: active ? color : '#8899aa',
    }}
  >
    {children}
  </button>
);

// ─── Waveform Seek Bar ────────────────────────────────────────────────────────

interface SeekBarProps {
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
}

const SeekBar: React.FC<SeekBarProps> = ({ currentTime, duration, onSeek }) => {
  const barRef = useRef<HTMLDivElement>(null);
  const progress = duration > 0 ? currentTime / duration : 0;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!barRef.current || duration === 0) return;
    const rect = barRef.current.getBoundingClientRect();
    const t = clamp((e.clientX - rect.left) / rect.width, 0, 1) * duration;
    onSeek(t);
  };

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center gap-3 w-full">
      <span className="text-xs font-mono text-plasma w-10 text-right">{fmt(currentTime)}</span>
      <div
        ref={barRef}
        onClick={handleClick}
        className="relative flex-1 h-1.5 rounded-full cursor-pointer group"
        style={{ background: 'rgba(255,255,255,0.08)' }}
      >
        <div
          className="absolute left-0 top-0 h-full rounded-full transition-none"
          style={{
            width: `${progress * 100}%`,
            background: 'linear-gradient(90deg, #00d4ff, #00ff9f)',
            boxShadow: '0 0 8px rgba(0,212,255,0.6)',
          }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
          style={{
            left: `${progress * 100}%`,
            transform: 'translate(-50%, -50%)',
            background: '#00d4ff',
            boxShadow: '0 0 10px #00d4ff',
          }}
        />
      </div>
      <span className="text-xs font-mono text-gray-500 w-10">{fmt(duration)}</span>
    </div>
  );
};

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    playbackState,
    masterGain, setMasterGain,
    filter, setFilter,
    fftSize, setFftSize,
    smoothing, setSmoothing,
    visualizerMode, setVisualizerMode,
    vuLeft, vuRight, peakLeft, peakRight,
    currentTime, duration, fileName,
    grains, addGrain,
    grainDensity, setGrainDensity,
    grainSize, setGrainSize,
    grainPitchSpread, setGrainPitchSpread,
    grainPositionSpread, setGrainPositionSpread,
    activeGrainCount,
    loopEnabled, toggleLoop,
    sampleRate,
  } = useStore();

  const engine = useAudioEngine();

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files?.length) return;
    const file = files[0];
    if (!file.type.startsWith('audio/')) return;
    await engine.loadFile(file);
  }, [engine]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleGrainClick = useCallback((
    x: number, y: number,
    canvasWidth: number, canvasHeight: number
  ) => {
    const position = x / canvasWidth;
    const pitch = mapRange(y, 0, canvasHeight, 12, -12);
    const result = engine.spawnGrain(position, pitch);
    if (result) {
      addGrain({
        id: `${Date.now()}-${Math.random()}`,
        timestamp: Date.now(),
        x,
        y,
        startOffset: position,
        duration: 0.12,
        pitch: result.pitchOffset,
        amplitude: 0.7,
        pan: 0,
      });
    }
  }, [engine, addGrain]);

  const togglePlayback = () => {
    if (playbackState === 'playing') engine.pause();
    else engine.play();
  };

  const isLoaded = playbackState === 'paused' || playbackState === 'playing' || playbackState === 'idle';
  const hasFile = duration > 0;

  return (
    <div
      className="min-h-screen bg-void text-gray-200 flex flex-col"
      style={{
        background: 'radial-gradient(ellipse at 20% 50%, rgba(0,20,40,0.8) 0%, #020408 60%)',
        fontFamily: '"JetBrains Mono", monospace',
      }}
    >
      {/* Header */}
      <header className="px-6 py-3 flex items-center justify-between border-b border-white/5">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-plasma animate-pulse" style={{ boxShadow: '0 0 8px #00d4ff' }} />
            <span className="font-display text-sm tracking-[0.3em] text-plasma font-bold">GRANULAR</span>
          </div>
          <span className="text-xs text-gray-600 font-mono">SPECTRAL AUDIO ENGINE v2.4.1</span>
        </div>
        <div className="flex items-center gap-6 text-xs font-mono">
          <span className="text-gray-600">SR: <span className="text-plasma">{sampleRate}Hz</span></span>
          <span className="text-gray-600">FFT: <span className="text-plasma">{fftSize}</span></span>
          <span className="text-gray-600">GRAINS: <span className="text-flux">{activeGrainCount}</span></span>
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full" style={{ background: playbackState === 'playing' ? '#00ff9f' : playbackState === 'loading' ? '#ffb800' : '#334455' }} />
            <span className={playbackState === 'playing' ? 'text-flux' : 'text-gray-500'}>
              {playbackState.toUpperCase()}
            </span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel — Controls */}
        <aside
          className="w-64 flex-shrink-0 border-r border-white/5 flex flex-col gap-0"
          style={{ background: 'rgba(6,13,20,0.8)' }}
        >
          {/* File zone */}
          <div className="p-4 border-b border-white/5">
            <div
              onDrop={handleDrop}
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onClick={() => fileInputRef.current?.click()}
              className="relative rounded-lg p-4 text-center cursor-pointer transition-all"
              style={{
                border: `1px dashed ${isDragOver ? '#00d4ff' : 'rgba(255,255,255,0.1)'}`,
                background: isDragOver ? 'rgba(0,212,255,0.05)' : 'rgba(255,255,255,0.02)',
                boxShadow: isDragOver ? '0 0 20px rgba(0,212,255,0.15)' : 'none',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <svg className="w-6 h-6 mx-auto mb-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
              </svg>
              {fileName ? (
                <div>
                  <p className="text-xs text-plasma truncate">{fileName}</p>
                  <p className="text-[10px] text-gray-600 mt-0.5">Click to replace</p>
                </div>
              ) : (
                <div>
                  <p className="text-xs text-gray-500">Drop audio file</p>
                  <p className="text-[10px] text-gray-600 mt-0.5">MP3, WAV, OGG, FLAC</p>
                </div>
              )}
            </div>
          </div>

          {/* Transport */}
          <div className="p-4 border-b border-white/5">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Transport</p>
            <SeekBar currentTime={currentTime} duration={duration} onSeek={engine.seek} />
            <div className="flex items-center justify-center gap-2 mt-3">
              <TransportBtn label="Rewind" onClick={() => engine.seek(0)} disabled={!hasFile}>
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8.445 14.832A1 1 0 0010 14v-2.798l5.445 3.63A1 1 0 0017 14V6a1 1 0 00-1.555-.832L10 8.798V6a1 1 0 00-1.555-.832l-6 4a1 1 0 000 1.664l6 4z" />
                </svg>
              </TransportBtn>
              <TransportBtn
                label={playbackState === 'playing' ? 'Pause' : 'Play'}
                active={playbackState === 'playing'}
                color="#00d4ff"
                onClick={togglePlayback}
                disabled={!hasFile && playbackState !== 'playing'}
              >
                {playbackState === 'playing' ? (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                  </svg>
                )}
              </TransportBtn>
              <TransportBtn
                label={loopEnabled ? 'Loop: ON' : 'Loop: OFF'}
                active={loopEnabled}
                color="#00ff9f"
                onClick={toggleLoop}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </TransportBtn>
            </div>
          </div>

          {/* Master Gain */}
          <div className="p-4 border-b border-white/5">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Master</p>
            <div className="flex items-center gap-3">
              <Knob
                label="GAIN"
                value={masterGain}
                min={0} max={1} step={0.01}
                color="#00d4ff"
                onChange={setMasterGain}
              />
              <div className="flex gap-1.5 flex-1 justify-end">
                <VUMeter level={vuLeft} peak={peakLeft} label="L" />
                <VUMeter level={vuRight} peak={peakRight} label="R" />
              </div>
            </div>
          </div>

          {/* Filter */}
          <div className="p-4 border-b border-white/5">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Biquad Filter</p>
            <div className="flex gap-1 mb-3">
              {(['lowpass', 'highpass', 'bandpass', 'notch'] as FilterType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilter({ type: t })}
                  className="flex-1 text-[8px] uppercase tracking-widest py-1 rounded transition-all"
                  style={{
                    background: filter.type === t ? 'rgba(255,184,0,0.2)' : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${filter.type === t ? '#ffb800' : 'rgba(255,255,255,0.06)'}`,
                    color: filter.type === t ? '#ffb800' : '#667788',
                    boxShadow: filter.type === t ? '0 0 10px rgba(255,184,0,0.2)' : 'none',
                  }}
                >
                  {t.replace('pass', '').replace('band', 'BP').replace('notch', 'N')}
                </button>
              ))}
            </div>
            <div className="flex justify-around">
              <Knob
                label="FREQ"
                value={filter.frequency}
                min={20} max={20000}
                unit="Hz"
                color="#ffb800"
                onChange={(v) => setFilter({ frequency: v })}
                logarithmic
              />
              <Knob
                label="Q"
                value={filter.Q}
                min={0.1} max={30}
                color="#ffb800"
                onChange={(v) => setFilter({ Q: v })}
              />
            </div>
          </div>

          {/* Granular Controls */}
          <div className="p-4 border-b border-white/5">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Granular Engine</p>
            <div className="grid grid-cols-2 gap-x-2 gap-y-3 justify-items-center">
              <Knob
                label="DENSITY"
                value={grainDensity}
                min={20} max={500}
                unit="ms"
                color="#ff006e"
                onChange={setGrainDensity}
              />
              <Knob
                label="SIZE"
                value={grainSize}
                min={10} max={500}
                unit="ms"
                color="#ff006e"
                onChange={setGrainSize}
              />
              <Knob
                label="PITCH ±"
                value={grainPitchSpread}
                min={0} max={24}
                unit="st"
                color="#c084fc"
                onChange={setGrainPitchSpread}
              />
              <Knob
                label="POS ±"
                value={grainPositionSpread * 100}
                min={0} max={100}
                unit="%"
                color="#c084fc"
                onChange={(v) => setGrainPositionSpread(v / 100)}
              />
            </div>
            <p className="text-[10px] text-gray-600 mt-2 text-center">
              Click visualizer to fire grains
            </p>
          </div>

          {/* Analyser Config */}
          <div className="p-4">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest mb-3">Analyser</p>
            <div className="flex gap-1 mb-3">
              {([512, 1024, 2048, 4096] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setFftSize(s)}
                  className="flex-1 text-[8px] py-1 rounded transition-all"
                  style={{
                    background: fftSize === s ? 'rgba(0,212,255,0.2)' : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${fftSize === s ? '#00d4ff' : 'rgba(255,255,255,0.06)'}`,
                    color: fftSize === s ? '#00d4ff' : '#667788',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-600 flex-1">Smooth</span>
              <input
                type="range" min={0} max={0.99} step={0.01}
                value={smoothing}
                onChange={(e) => setSmoothing(parseFloat(e.target.value))}
                className="flex-1 h-1 accent-plasma"
              />
              <span className="text-xs font-mono text-plasma w-8 text-right">{smoothing.toFixed(2)}</span>
            </div>
          </div>
        </aside>

        {/* Main Canvas Area */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* View Mode Tabs */}
          <div className="px-6 py-2 flex items-center justify-between border-b border-white/5">
            <div className="flex gap-1">
              {(['spectrum', 'oscilloscope', 'spectrogram'] as VisualizerMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setVisualizerMode(m)}
                  className="px-3 py-1.5 text-xs uppercase tracking-widest rounded transition-all"
                  style={{
                    background: visualizerMode === m ? 'rgba(0,212,255,0.1)' : 'transparent',
                    border: `1px solid ${visualizerMode === m ? '#00d4ff' : 'transparent'}`,
                    color: visualizerMode === m ? '#00d4ff' : '#667788',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="text-xs font-mono text-gray-600">
              {fileName ? (
                <span className="text-plasma">{fileName}</span>
              ) : (
                <span>No file loaded — drop audio to begin</span>
              )}
            </div>
          </div>

          {/* Canvas */}
          <div
            className="flex-1 relative overflow-hidden"
            style={{ background: 'rgba(2,4,8,0.95)' }}
          >
            {!hasFile && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="text-center">
                  <div
                    className="font-display text-5xl font-black tracking-widest mb-2"
                    style={{
                      background: 'linear-gradient(135deg, #00d4ff, #00ff9f)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                    }}
                  >
                    GRANULAR
                  </div>
                  <p className="text-gray-600 text-sm font-mono tracking-widest">
                    DROP AN AUDIO FILE TO BEGIN SYNTHESIS
                  </p>
                  <p className="text-gray-700 text-xs mt-2 font-mono">
                    Click the canvas to fire audio grains when playing
                  </p>
                </div>
              </div>
            )}
            <Visualizer engine={engine} onGrainClick={handleGrainClick} />
          </div>

          {/* Bottom status bar */}
          <div
            className="px-6 py-2 border-t border-white/5 flex items-center gap-6 text-xs font-mono"
            style={{ background: 'rgba(6,13,20,0.9)' }}
          >
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-pulse animate-pulse" style={{ boxShadow: '0 0 6px #ff006e' }} />
              <span className="text-gray-600">GRAINS ACTIVE: <span className="text-pulse">{activeGrainCount}</span></span>
            </div>
            <div className="text-gray-600">
              FIRED: <span className="text-flux">{grains.length}</span>
            </div>
            <div className="text-gray-600">
              FILTER: <span className="text-amber">{filter.type.toUpperCase()} @ {filter.frequency >= 1000 ? `${(filter.frequency / 1000).toFixed(1)}kHz` : `${Math.round(filter.frequency)}Hz`}</span>
            </div>
            <div className="text-gray-600">
              MODE: <span className="text-plasma">{visualizerMode.toUpperCase()}</span>
            </div>
            <div className="ml-auto flex items-center gap-1 text-gray-700">
              <span className="text-[10px]">WEB AUDIO API • FFT:{fftSize} • 60FPS</span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
