import { useRef, useCallback, useEffect } from 'react';
import { useStore } from '../store/useStore';
import {
  computeRMS,
  semitonesToRate,
  hannWindow,
  clamp,
  seededRandom,
} from '../utils/math';

// ─── Audio Node Graph Interfaces ─────────────────────────────────────────────

interface AudioGraph {
  context: AudioContext;
  sourceNode: AudioBufferSourceNode | null;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  analyserMain: AnalyserNode;
  splitter: ChannelSplitterNode;
  merger: ChannelMergerNode;
  filterNode: BiquadFilterNode;
  gainNode: GainNode;
  compressor: DynamicsCompressorNode;
}

interface GrainSchedulerState {
  nextGrainTime: number;
  grainSeed: number;
  activeGrains: Set<AudioBufferSourceNode>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useAudioEngine = () => {
  const graphRef = useRef<AudioGraph | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const animFrameRef = useRef<number>(0);
  const vuAnimRef = useRef<number>(0);
  const grainSchedulerRef = useRef<GrainSchedulerState>({
    nextGrainTime: 0,
    grainSeed: 0,
    activeGrains: new Set(),
  });
  const grainIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const playbackStartedRef = useRef<boolean>(false);

  const {
    masterGain,
    filter,
    fftSize,
    smoothing,
    playbackState,
    grainDensity,
    grainSize,
    grainPitchSpread,
    grainPositionSpread,
    loopEnabled,
    setPlaybackState,
    setCurrentTime,
    setDuration,
    setFileName,
    setSampleRate,
    setVuMeters,
    setActiveGrainCount,
    clearGrains,
  } = useStore();

  // ── Initialize AudioContext & Graph ────────────────────────────────────────
  const initGraph = useCallback((): AudioGraph => {
    const context = new AudioContext({ sampleRate: 44100 });

    const analyserMain = context.createAnalyser();
    analyserMain.fftSize = fftSize;
    analyserMain.smoothingTimeConstant = smoothing;
    analyserMain.minDecibels = -90;
    analyserMain.maxDecibels = -10;

    const analyserL = context.createAnalyser();
    analyserL.fftSize = 256;
    analyserL.smoothingTimeConstant = 0.6;

    const analyserR = context.createAnalyser();
    analyserR.fftSize = 256;
    analyserR.smoothingTimeConstant = 0.6;

    const splitter = context.createChannelSplitter(2);
    const merger = context.createChannelMerger(2);

    const filterNode = context.createBiquadFilter();
    filterNode.type = filter.type;
    filterNode.frequency.value = filter.frequency;
    filterNode.Q.value = filter.Q;

    const gainNode = context.createGain();
    gainNode.gain.value = masterGain;

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 30;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;

    // Graph: source → filter → gain → analyserMain → splitter
    //                                                   ├─ L → analyserL → merger
    //                                                   └─ R → analyserR → merger
    //                                                                       → compressor → destination
    filterNode.connect(gainNode);
    gainNode.connect(analyserMain);
    analyserMain.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);
    analyserL.connect(merger, 0, 0);
    analyserR.connect(merger, 0, 1);
    merger.connect(compressor);
    compressor.connect(context.destination);

    return {
      context,
      sourceNode: null,
      analyserL,
      analyserR,
      analyserMain,
      splitter,
      merger,
      filterNode,
      gainNode,
      compressor,
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load Audio File ────────────────────────────────────────────────────────
  const loadFile = useCallback(async (file: File) => {
    setPlaybackState('loading');
    clearGrains();

    try {
      if (!graphRef.current) {
        graphRef.current = initGraph();
      }
      const { context } = graphRef.current;

      const arrayBuffer = await file.arrayBuffer();
      const audioBuffer = await context.decodeAudioData(arrayBuffer);
      bufferRef.current = audioBuffer;

      setDuration(audioBuffer.duration);
      setSampleRate(audioBuffer.sampleRate);
      setFileName(file.name.replace(/\.[^/.]+$/, ''));
      setPlaybackState('paused');
    } catch (err) {
      console.error('Audio decode error:', err);
      setPlaybackState('error');
    }
  }, [initGraph, setPlaybackState, clearGrains, setDuration, setSampleRate, setFileName]);

  // ── Create & Connect Source Node ───────────────────────────────────────────
  const createSourceNode = useCallback((offset: number): AudioBufferSourceNode => {
    const graph = graphRef.current!;
    const buffer = bufferRef.current!;

    if (graph.sourceNode) {
      try { graph.sourceNode.stop(); } catch (_) {}
      graph.sourceNode.disconnect();
    }

    const source = graph.context.createBufferSource();
    source.buffer = buffer;
    source.loop = loopEnabled;
    source.connect(graph.filterNode);

    source.start(0, offset);
    source.onended = () => {
      if (!loopEnabled && playbackStartedRef.current) {
        setPlaybackState('paused');
        offsetRef.current = 0;
        playbackStartedRef.current = false;
      }
    };

    graph.sourceNode = source;
    return source;
  }, [loopEnabled, setPlaybackState]);

  // ── Play ───────────────────────────────────────────────────────────────────
  const play = useCallback(() => {
    if (!bufferRef.current || !graphRef.current) return;
    const graph = graphRef.current;

    if (graph.context.state === 'suspended') {
      graph.context.resume();
    }

    startTimeRef.current = graph.context.currentTime - offsetRef.current;
    playbackStartedRef.current = true;
    createSourceNode(offsetRef.current);
    setPlaybackState('playing');
  }, [createSourceNode, setPlaybackState]);

  // ── Pause ──────────────────────────────────────────────────────────────────
  const pause = useCallback(() => {
    if (!graphRef.current) return;
    const { context, sourceNode } = graphRef.current;
    offsetRef.current = context.currentTime - startTimeRef.current;
    if (sourceNode) {
      try { sourceNode.stop(); } catch (_) {}
    }
    playbackStartedRef.current = false;
    setPlaybackState('paused');
  }, [setPlaybackState]);

  // ── Seek ───────────────────────────────────────────────────────────────────
  const seek = useCallback((time: number) => {
    offsetRef.current = clamp(time, 0, bufferRef.current?.duration ?? 0);
    if (playbackState === 'playing') {
      startTimeRef.current = graphRef.current!.context.currentTime - offsetRef.current;
      createSourceNode(offsetRef.current);
    }
  }, [playbackState, createSourceNode]);

  // ── Spawn a single grain ───────────────────────────────────────────────────
  const spawnGrain = useCallback((
    positionOverride?: number,
    pitchOverride?: number
  ) => {
    if (!bufferRef.current || !graphRef.current) return;
    const { context, filterNode } = graphRef.current;
    const buffer = bufferRef.current;
    const scheduler = grainSchedulerRef.current;

    const seed = scheduler.grainSeed++;
    const r1 = seededRandom(seed * 31);
    const r2 = seededRandom(seed * 73 + 17);
    const r3 = seededRandom(seed * 137 + 41);

    const currentPos = positionOverride ??
      (offsetRef.current / buffer.duration) + (r1 - 0.5) * grainPositionSpread;
    const clampedPos = clamp(currentPos, 0, 1);

    const grainDurSec = (grainSize / 1000) * (0.8 + r2 * 0.4);
    const pitchOffset = pitchOverride ?? (r3 - 0.5) * 2 * grainPitchSpread;
    const playbackRate = semitonesToRate(pitchOffset);
    const pan = (r1 - 0.5) * 0.6;

    const grainSource = context.createBufferSource();
    grainSource.buffer = buffer;
    grainSource.playbackRate.value = playbackRate;

    // Per-grain gain with Hann envelope
    const grainGain = context.createGain();
    grainGain.gain.value = 0;

    const panner = context.createStereoPanner();
    panner.pan.value = pan;

    grainSource.connect(grainGain);
    grainGain.connect(panner);
    panner.connect(filterNode);

    const now = context.currentTime;
    const attackTime = grainDurSec * 0.2;
    const releaseTime = grainDurSec * 0.3;

    // Apply Hann window via gain automation
    grainGain.gain.setValueAtTime(0, now);
    grainGain.gain.linearRampToValueAtTime(0.7, now + attackTime);
    grainGain.gain.setValueAtTime(0.7, now + grainDurSec - releaseTime);
    grainGain.gain.linearRampToValueAtTime(0, now + grainDurSec);

    grainSource.start(now, clampedPos * buffer.duration, grainDurSec);

    scheduler.activeGrains.add(grainSource);
    grainSource.onended = () => {
      scheduler.activeGrains.delete(grainSource);
      grainGain.disconnect();
      panner.disconnect();
      setActiveGrainCount(scheduler.activeGrains.size);
    };

    setActiveGrainCount(scheduler.activeGrains.size);
    return { clampedPos, pitchOffset };
  }, [grainSize, grainPitchSpread, grainPositionSpread, setActiveGrainCount]);

  // ── Update Filter ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!graphRef.current) return;
    const { filterNode } = graphRef.current;
    filterNode.type = filter.type;
    filterNode.frequency.setTargetAtTime(filter.frequency, graphRef.current.context.currentTime, 0.01);
    filterNode.Q.setTargetAtTime(filter.Q, graphRef.current.context.currentTime, 0.01);
  }, [filter]);

  // ── Update Gain ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!graphRef.current) return;
    graphRef.current.gainNode.gain.setTargetAtTime(
      masterGain,
      graphRef.current.context.currentTime,
      0.02
    );
  }, [masterGain]);

  // ── Update Analyser Config ─────────────────────────────────────────────────
  useEffect(() => {
    if (!graphRef.current) return;
    graphRef.current.analyserMain.fftSize = fftSize;
    graphRef.current.analyserMain.smoothingTimeConstant = smoothing;
  }, [fftSize, smoothing]);

  // ── Grain Scheduler ────────────────────────────────────────────────────────
  useEffect(() => {
    if (grainIntervalRef.current) clearInterval(grainIntervalRef.current);

    if (playbackState === 'playing') {
      grainIntervalRef.current = setInterval(() => {
        spawnGrain();
      }, grainDensity);
    }

    return () => {
      if (grainIntervalRef.current) clearInterval(grainIntervalRef.current);
    };
  }, [playbackState, grainDensity, spawnGrain]);

  // ── VU Meter Animation ─────────────────────────────────────────────────────
  useEffect(() => {
    let peakL = 0, peakR = 0;
    let peakDecayL = 0, peakDecayR = 0;

    const tick = () => {
      vuAnimRef.current = requestAnimationFrame(tick);
      if (!graphRef.current) return;

      const { analyserL, analyserR, context } = graphRef.current;
      const bufL = new Float32Array(analyserL.frequencyBinCount);
      const bufR = new Float32Array(analyserR.frequencyBinCount);
      analyserL.getFloatTimeDomainData(bufL);
      analyserR.getFloatTimeDomainData(bufR);

      const rmsL = computeRMS(bufL);
      const rmsR = computeRMS(bufR);

      if (rmsL > peakL) { peakL = rmsL; peakDecayL = context.currentTime + 2; }
      if (rmsR > peakR) { peakR = rmsR; peakDecayR = context.currentTime + 2; }
      if (context.currentTime > peakDecayL) peakL *= 0.995;
      if (context.currentTime > peakDecayR) peakR *= 0.995;

      setVuMeters(
        clamp(rmsL * 2.5, 0, 1),
        clamp(rmsR * 2.5, 0, 1),
        clamp(peakL * 2.5, 0, 1),
        clamp(peakR * 2.5, 0, 1)
      );

      // Update playhead time
      if (playbackStartedRef.current && graphRef.current) {
        const elapsed = graphRef.current.context.currentTime - startTimeRef.current;
        const dur = bufferRef.current?.duration ?? 1;
        setCurrentTime(loopEnabled ? elapsed % dur : Math.min(elapsed, dur));
      }
    };

    vuAnimRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(vuAnimRef.current);
  }, [setVuMeters, setCurrentTime, loopEnabled]);

  // ── Get Analyser Data ──────────────────────────────────────────────────────
  const getFrequencyData = useCallback((): Uint8Array => {
    if (!graphRef.current) return new Uint8Array(0);
    const data = new Uint8Array(graphRef.current.analyserMain.frequencyBinCount);
    graphRef.current.analyserMain.getByteFrequencyData(data);
    return data;
  }, []);

  const getTimeDomainData = useCallback((): Float32Array => {
    if (!graphRef.current) return new Float32Array(0);
    const data = new Float32Array(graphRef.current.analyserMain.frequencyBinCount);
    graphRef.current.analyserMain.getFloatTimeDomainData(data);
    return data;
  }, []);

  const getFrequencyBinCount = useCallback((): number =>
    graphRef.current?.analyserMain.frequencyBinCount ?? 0,
  []);

  const getSampleRate = useCallback((): number =>
    graphRef.current?.context.sampleRate ?? 44100,
  []);

  // ── Cleanup ────────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      cancelAnimationFrame(vuAnimRef.current);
      if (grainIntervalRef.current) clearInterval(grainIntervalRef.current);
      graphRef.current?.context.close();
    };
  }, []);

  return {
    loadFile,
    play,
    pause,
    seek,
    spawnGrain,
    getFrequencyData,
    getTimeDomainData,
    getFrequencyBinCount,
    getSampleRate,
  };
};

export type AudioEngine = ReturnType<typeof useAudioEngine>;
