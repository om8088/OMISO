import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Headphones,
  Mic,
  MonitorSpeaker,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  LiveAudioSource,
  LiveDisplayLayout,
  LiveTurn,
  ReadingScale,
  TranslationResult,
} from '../types/translation';
import {
  classifyAudioCaptureError,
  commitLiveTurn,
  getNoAudioTrackMessage,
  isSafariBrowser,
  liveTurnToTranslationResult,
} from '../utils/liveTranscript';
import {
  PCM_WORKLET_CODE,
  PCM_WORKLET_PROCESSOR_NAME,
  computeRmsLevel,
  encodeAudioToBase64Pcm16,
  mixToMono,
} from '../utils/pcmAudio';
import { isPhraseSaved } from '../utils/storage';
import { extractKanjiChars } from '../utils/studyAnalytics';
import { formatRelativeTimestamp } from '../utils/translator';

interface LiveTranslateViewProps {
  turns: LiveTurn[];
  savedEntries: TranslationResult[];
  readingScale: ReadingScale;
  surfaceClass: string;
  onTurnsChange: React.Dispatch<React.SetStateAction<LiveTurn[]>>;
  onSaveTurn: (entry: TranslationResult) => void;
  onMakeNoteFromTurn: (turn: { japanese: string; english: string }) => void;
  onInspectKanji: (kanji: string) => void;
  onOpenInTranslator: (japaneseText: string) => void;
}

type ConnectionStatus = 'idle' | 'connecting' | 'listening' | 'error';

const LIVE_PROSE_SCALE: Record<ReadingScale, string> = {
  normal: 'text-lg leading-[1.7] sm:text-[1.1875rem]',
  large: 'text-xl leading-[1.75] sm:text-2xl',
  xl: 'text-2xl leading-[1.7] sm:text-[1.7rem]',
};

const TRANSCRIPT_ENGLISH_SCALE: Record<ReadingScale, string> = {
  normal: 'text-base leading-[1.7]',
  large: 'text-lg leading-[1.75]',
  xl: 'text-xl leading-[1.75]',
};

const TRANSCRIPT_JAPANESE_SCALE: Record<ReadingScale, string> = {
  normal: 'text-sm leading-relaxed',
  large: 'text-base leading-relaxed',
  xl: 'text-lg leading-relaxed',
};

export function LiveTranslateView({
  turns,
  savedEntries,
  readingScale,
  surfaceClass,
  onTurnsChange,
  onSaveTurn,
  onMakeNoteFromTurn,
  onInspectKanji,
  onOpenInTranslator,
}: LiveTranslateViewProps) {
  const [audioSource, setAudioSource] = useState<LiveAudioSource>('system');
  const [displayLayout, setDisplayLayout] = useState<LiveDisplayLayout>('bilingual');
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsStandaloneTab, setNeedsStandaloneTab] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);

  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  const [liveJapanese, setLiveJapanese] = useState('');
  const [liveEnglish, setLiveEnglish] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const pendingAudioFramesRef = useRef<string[]>([]);

  const liveJaRef = useRef('');
  const liveEnRef = useRef('');
  const lastLevelTickRef = useRef(0);

  const isEmbeddedIframe =
    typeof window !== 'undefined' && window.self !== window.top;
  const isSafari = isSafariBrowser(
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
  );

  const refreshInputDevices = useCallback(
    async (requestPermissionIfNeeded: boolean) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
        return;
      }
      try {
        let devices = await navigator.mediaDevices.enumerateDevices();
        let mics = devices.filter((d) => d.kind === 'audioinput');
        const labelsHidden = mics.length === 0 || mics.every((d) => !d.label);
        if (requestPermissionIfNeeded && labelsHidden && navigator.mediaDevices.getUserMedia) {
          const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          for (const track of tempStream.getTracks()) {
            track.stop();
          }
          devices = await navigator.mediaDevices.enumerateDevices();
          mics = devices.filter((d) => d.kind === 'audioinput');
        }
        setInputDevices(mics);
        setErrorMessage(null);
      } catch (err: unknown) {
        if (requestPermissionIfNeeded) {
          const info = classifyAudioCaptureError(err, 'microphone', isEmbeddedIframe);
          setErrorMessage(info.message);
        }
      }
    },
    [isEmbeddedIframe],
  );

  useEffect(() => {
    void refreshInputDevices(false);
  }, [refreshInputDevices]);

  const cleanupSession = useCallback(
    (commitPendingTurn: boolean) => {
      if (commitPendingTurn && (liveJaRef.current.trim() || liveEnRef.current.trim())) {
        const ja = liveJaRef.current;
        const en = liveEnRef.current;
        onTurnsChange((prev) => commitLiveTurn(prev, ja, en, 100));
        liveJaRef.current = '';
        liveEnRef.current = '';
        setLiveJapanese('');
        setLiveEnglish('');
      }

      pendingAudioFramesRef.current = [];

      if (workletNodeRef.current) {
        workletNodeRef.current.port.onmessage = null;
        try {
          workletNodeRef.current.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        workletNodeRef.current = null;
      }

      if (processorRef.current) {
        processorRef.current.onaudioprocess = null;
        try {
          processorRef.current.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        processorRef.current = null;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      if (inputCtxRef.current) {
        void inputCtxRef.current.close().catch(() => {});
        inputCtxRef.current = null;
      }

      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      }

      setAudioLevel(0);
    },
    [onTurnsChange],
  );

  useEffect(() => {
    return () => {
      cleanupSession(false);
    };
  }, [cleanupSession]);

  const handleStopListening = useCallback(() => {
    cleanupSession(true);
    setStatus('idle');
  }, [cleanupSession]);

  const handleStartListening = async () => {
    if (status === 'listening' || status === 'connecting') {
      handleStopListening();
      return;
    }

    setErrorMessage(null);
    setNeedsStandaloneTab(false);
    setStatus('connecting');
    liveJaRef.current = '';
    liveEnRef.current = '';
    setLiveJapanese('');
    setLiveEnglish('');
    pendingAudioFramesRef.current = [];

    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      setStatus('error');
      setErrorMessage('Audio capture is not supported in this browser.');
      return;
    }

    // Create interactive AudioContext synchronously during click gesture for lowest capture latency.
    const inputCtx = new AudioContext({ latencyHint: 'interactive' });
    inputCtxRef.current = inputCtx;
    void inputCtx.resume().catch(() => {});

    let capturedStream: MediaStream;
    try {
      if (audioSource === 'microphone') {
        capturedStream = await navigator.mediaDevices.getUserMedia({
          audio: selectedDeviceId
            ? {
                deviceId: { exact: selectedDeviceId },
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
              },
        });
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => setInputDevices(devices.filter((d) => d.kind === 'audioinput')))
          .catch(() => {});
      } else {
        if (!navigator.mediaDevices.getDisplayMedia) {
          cleanupSession(false);
          setStatus('error');
          setErrorMessage('System/tab audio capture is not supported in this browser.');
          return;
        }

        const displayOptions = {
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          systemAudio: 'include',
          selfBrowserSurface: 'exclude',
          surfaceSwitching: 'include',
        } as DisplayMediaStreamOptions;

        capturedStream = await navigator.mediaDevices.getDisplayMedia(displayOptions);

        const audioTracks = capturedStream.getAudioTracks();
        if (audioTracks.length === 0) {
          for (const track of capturedStream.getTracks()) {
            track.stop();
          }
          cleanupSession(false);
          setStatus('error');
          setErrorMessage(getNoAudioTrackMessage(isSafari));
          return;
        }
      }
    } catch (err: unknown) {
      cleanupSession(false);
      setStatus('error');
      const info = classifyAudioCaptureError(err, audioSource, isEmbeddedIframe);
      setErrorMessage(info.message);
      setNeedsStandaloneTab(info.needsStandaloneTab);
      return;
    }

    streamRef.current = capturedStream;

    const primaryAudioTrack = capturedStream.getAudioTracks()[0];
    if (primaryAudioTrack) {
      primaryAudioTrack.onended = () => {
        cleanupSession(true);
        setStatus('idle');
      };
    }

    if (inputCtx.state === 'suspended') {
      await inputCtx.resume().catch(() => {});
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-translate`);
    wsRef.current = ws;

    let sessionReady = false;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          text?: string;
          japanese?: string;
          english?: string;
          message?: string;
        };

        if (msg.type === 'ready') {
          sessionReady = true;
          setStatus('listening');
          if (pendingAudioFramesRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
            for (const bufferedFrame of pendingAudioFramesRef.current) {
              ws.send(JSON.stringify({ type: 'audio', data: bufferedFrame }));
            }
            pendingAudioFramesRef.current = [];
          }
        } else if (msg.type === 'interimJapanese' && typeof msg.text === 'string') {
          liveJaRef.current = msg.text;
          setLiveJapanese(msg.text);
        } else if (msg.type === 'interimEnglish' && typeof msg.text === 'string') {
          liveEnRef.current = msg.text;
          setLiveEnglish(msg.text);
        } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
          liveJaRef.current = msg.text;
          setLiveJapanese(msg.text);
        } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
          liveEnRef.current = msg.text;
          setLiveEnglish(msg.text);
        } else if (msg.type === 'turnComplete') {
          const ja = (msg.japanese ?? liveJaRef.current).trim();
          const en = (msg.english ?? liveEnRef.current).trim();
          if (ja || en) {
            onTurnsChange((prev) => commitLiveTurn(prev, ja, en, 100));
          }
          liveJaRef.current = '';
          liveEnRef.current = '';
          setLiveJapanese('');
          setLiveEnglish('');
        } else if (msg.type === 'error') {
          setErrorMessage(msg.message || 'Live translation encountered an error.');
          cleanupSession(true);
          setStatus('error');
        } else if (msg.type === 'closed') {
          cleanupSession(true);
          setStatus('idle');
        }
      } catch {
        // Ignore malformed server payloads
      }
    };

    ws.onerror = () => {
      setErrorMessage('WebSocket connection error during live translation.');
      cleanupSession(true);
      setStatus('error');
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        cleanupSession(true);
        setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      }
    };

    const audioOnlyStream = new MediaStream(capturedStream.getAudioTracks());
    const sourceNode = inputCtx.createMediaStreamSource(audioOnlyStream);
    const silentGain = inputCtx.createGain();
    silentGain.gain.value = 0;

    const handlePcmFrame = (monoSamples: Float32Array) => {
      const now = performance.now();
      if (now - lastLevelTickRef.current >= 75) {
        lastLevelTickRef.current = now;
        setAudioLevel(computeRmsLevel(monoSamples));
      }

      const base64 = encodeAudioToBase64Pcm16(monoSamples, inputCtx.sampleRate, 16000);
      if (ws.readyState === WebSocket.OPEN && sessionReady) {
        ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      } else if (ws.readyState === WebSocket.CONNECTING || (ws.readyState === WebSocket.OPEN && !sessionReady)) {
        pendingAudioFramesRef.current.push(base64);
        if (pendingAudioFramesRef.current.length > 24) {
          pendingAudioFramesRef.current.shift();
        }
      }
    };

    // Prefer AudioWorklet (1024-sample frames = ~21ms) so background tab capture stays responsive.
    if (typeof AudioWorkletNode !== 'undefined' && inputCtx.audioWorklet) {
      try {
        const blob = new Blob([PCM_WORKLET_CODE], { type: 'application/javascript' });
        const workletUrl = URL.createObjectURL(blob);
        try {
          await inputCtx.audioWorklet.addModule(workletUrl);
        } finally {
          URL.revokeObjectURL(workletUrl);
        }

        if (wsRef.current !== ws || inputCtxRef.current !== inputCtx) {
          return;
        }

        const workletNode = new AudioWorkletNode(inputCtx, PCM_WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 2,
          channelCountMode: 'max',
        });
        workletNodeRef.current = workletNode;
        workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (event.data instanceof Float32Array) {
            handlePcmFrame(event.data);
          }
        };
        sourceNode.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(inputCtx.destination);
        return;
      } catch {
        // Fall back to ScriptProcessorNode below if AudioWorklet registration fails
      }
    }

    const processor = inputCtx.createScriptProcessor(1024, 2, 1);
    processorRef.current = processor;
    sourceNode.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(inputCtx.destination);

    processor.onaudioprocess = (event) => {
      const channels: Float32Array[] = [];
      for (let c = 0; c < event.inputBuffer.numberOfChannels; c++) {
        channels.push(event.inputBuffer.getChannelData(c));
      }
      handlePcmFrame(mixToMono(channels));
    };
  };

  const handleCopyText = async (text: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const isActive = status === 'listening' || status === 'connecting';

  return (
    <div className="space-y-8">
      <section aria-labelledby="live-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-1">
            <h1
              id="live-heading"
              className="font-display text-2xl font-semibold tracking-tight text-[#1d1c19] sm:text-3xl dark:text-white"
            >
              Live Screen &amp; Call Translation
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600 dark:text-zinc-300">
              Translate Japanese spoken on Zoom, Google Meet, Discord, YouTube, or any video call on your screen into calm, readable English captions (Japanese audio → English text).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Caption layout"
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4]/90 p-1 backdrop-blur-xs dark:border-white/12 dark:bg-black/45"
            >
              <button
                type="button"
                aria-pressed={displayLayout === 'bilingual'}
                onClick={() => setDisplayLayout('bilingual')}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  displayLayout === 'bilingual'
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
                }`}
              >
                Bilingual
              </button>
              <button
                type="button"
                aria-pressed={displayLayout === 'english'}
                onClick={() => setDisplayLayout('english')}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  displayLayout === 'english'
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
                }`}
              >
                English Focus
              </button>
            </div>

            <div
              role="group"
              aria-label="Audio source"
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#e4e0d5] bg-[#efece4]/90 p-1 backdrop-blur-xs dark:border-white/12 dark:bg-black/45"
            >
              <button
                type="button"
                disabled={isActive}
                aria-pressed={audioSource === 'system'}
                onClick={() => {
                  setAudioSource('system');
                  setErrorMessage(null);
                  setNeedsStandaloneTab(false);
                }}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium disabled:opacity-60 ${
                  audioSource === 'system'
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
                }`}
              >
                <MonitorSpeaker className="h-3.5 w-3.5" aria-hidden="true" />
                Screen / Call Audio
              </button>
              <button
                type="button"
                disabled={isActive}
                aria-pressed={audioSource === 'microphone'}
                onClick={() => {
                  setAudioSource('microphone');
                  setErrorMessage(null);
                  setNeedsStandaloneTab(false);
                }}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium disabled:opacity-60 ${
                  audioSource === 'microphone'
                    ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white'
                }`}
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                BlackHole / Mic Input
              </button>
            </div>
          </div>
        </div>

        {/* Control Bar */}
        <div className={`flex flex-col justify-between gap-4 rounded-xl border border-[#e4e0d5] p-5 sm:flex-row sm:items-center dark:border-white/15 ${surfaceClass}`}>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleStartListening()}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 ${
                isActive
                  ? 'bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500'
                  : 'bg-indigo-900 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500'
              }`}
            >
              {isActive ? (
                <>
                  <Square className="h-4 w-4 fill-white" aria-hidden="true" />
                  Stop Listening
                </>
              ) : audioSource === 'microphone' ? (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Start Input Listening
                </>
              ) : (
                <>
                  <MonitorSpeaker className="h-4 w-4" aria-hidden="true" />
                  Capture Screen / Call Audio
                </>
              )}
            </button>

            {audioSource === 'microphone' && (
              <div className="flex flex-wrap items-center gap-2">
                {inputDevices.length > 0 && (
                  <select
                    aria-label="Audio input device"
                    disabled={isActive}
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="min-h-[40px] max-w-[260px] rounded-lg border border-[#e4e0d5] bg-[#fcfbf8]/85 px-3 py-2 text-xs text-stone-700 focus:border-indigo-700 focus:outline-none disabled:opacity-60 dark:border-white/15 dark:bg-black/45 dark:text-zinc-100 dark:focus:border-indigo-400"
                  >
                    <option value="">Default Input Device</option>
                    {inputDevices.map((device, idx) => {
                      const rawLabel = device.label || `Audio Input ${idx + 1}`;
                      const isLoopback = /blackhole|vb-audio|cable|loopback|soundflower|stereo mix/i.test(
                        rawLabel,
                      );
                      return (
                        <option key={device.deviceId || idx} value={device.deviceId}>
                          {isLoopback ? `${rawLabel} (Loopback)` : rawLabel}
                        </option>
                      );
                    })}
                  </select>
                )}
                <button
                  type="button"
                  disabled={isActive}
                  onClick={() => void refreshInputDevices(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8]/85 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] disabled:opacity-60 dark:border-white/15 dark:bg-black/45 dark:text-zinc-100 dark:hover:bg-white/10"
                  title="Detect microphones and virtual loopback devices like BlackHole or VB-Cable"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Detect Inputs
                </button>
              </div>
            )}

            <button
              type="button"
              aria-expanded={showSetupGuide}
              onClick={() => setShowSetupGuide((prev) => !prev)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              Audio Setup Guide
              {showSetupGuide ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-stone-600 dark:text-zinc-300">
              {status === 'connecting'
                ? 'Connecting...'
                : status === 'listening'
                  ? audioSource === 'microphone'
                    ? 'Listening (Loopback / Mic)'
                    : 'Listening (Screen / Call)'
                  : status === 'error'
                    ? 'Stopped (Error)'
                    : 'Ready'}
            </span>
            <div
              role="progressbar"
              aria-label="Audio input level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(audioLevel * 100)}
              className="h-2 w-24 overflow-hidden rounded-full bg-[#efece4] dark:bg-white/12"
            >
              <div
                className="h-full bg-indigo-700 transition-transform duration-75 dark:bg-indigo-400"
                style={{
                  transform: `scaleX(${Math.max(0.02, audioLevel)})`,
                  transformOrigin: 'left',
                }}
              />
            </div>
          </div>
        </div>

        {/* BlackHole & Screen Audio Setup Guide */}
        {showSetupGuide && (
          <div
            data-testid="audio-setup-guide"
            className={`space-y-3 rounded-xl border border-[#e4e0d5] px-5 py-4 text-xs leading-relaxed text-stone-700 dark:border-white/15 dark:text-zinc-200 ${surfaceClass}`}
          >
            <div className="flex flex-col justify-between gap-2 border-b border-[#ece8df] pb-3 sm:flex-row sm:items-center dark:border-white/10">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1d1c19] dark:text-white">
                  How to Let Your PC Hear Meeting Calls &amp; Screen Audio (Japanese Only Currently)
                </h2>
                <p className="mt-0.5 text-stone-600 dark:text-zinc-300">
                  Installing a virtual loopback app like <strong>BlackHole</strong> (macOS) or <strong>VB-Cable</strong> (Windows) is important so your computer can route audio from Zoom, Discord, Teams, or native video players directly into Omiso.
                </p>
              </div>
              {isEmbeddedIframe && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/85 px-3 py-1.5 font-medium text-indigo-900 hover:bg-[#ece8df] dark:border-white/15 dark:bg-white/10 dark:text-indigo-300 dark:hover:bg-white/15"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in standalone tab
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <p className="font-medium text-[#1d1c19] dark:text-white">
                  Option A · Install BlackHole (macOS) or VB-Cable (Windows)
                </p>
                <p className="text-stone-600 dark:text-zinc-300">
                  <strong>macOS:</strong> Install <strong>BlackHole 2ch</strong>, open <strong>Audio MIDI Setup</strong> → <strong>Create Multi-Output Device</strong> (check Headphones + BlackHole 2ch), set it as Mac Sound Output, then choose <strong>BlackHole 2ch</strong> under <strong>BlackHole / Mic Input</strong>.
                </p>
                <p className="text-stone-600 dark:text-zinc-300">
                  <strong>Windows:</strong> Install <strong>VB-Cable</strong> (or enable Stereo Mix) and pick it under <strong>BlackHole / Mic Input</strong> so Omiso hears any call or desktop app cleanly.
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-medium text-[#1d1c19] dark:text-white">
                  Option B · Direct Screen / Tab Capture (Chrome, Brave, Edge, Arc)
                </p>
                {isSafari ? (
                  <p className="font-medium text-amber-800 dark:text-amber-300">
                    Safari does not pass system or tab audio through screen sharing—use Option A with <strong>BlackHole 2ch</strong>, or open Omiso in <strong>Brave / Chrome</strong>.
                  </p>
                ) : (
                  <p className="text-stone-600 dark:text-zinc-300">
                    For <strong>YouTube, Google Meet, or Zoom Web</strong>: click <strong>Capture Screen / Call Audio</strong>, select the browser tab, and check <strong>Also share tab audio</strong>. For desktop Discord/Zoom, select <strong>Entire Screen</strong> + <strong>Share system audio</strong> (or use BlackHole/VB-Cable above).
                  </p>
                )}
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isActive}
                    onClick={() => {
                      setAudioSource('microphone');
                      setErrorMessage(null);
                      setNeedsStandaloneTab(false);
                      void refreshInputDevices(true);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#e4e0d5] px-3 py-1 font-medium text-[#1d1c19] hover:bg-[#f2efe8] disabled:opacity-55 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    Switch to BlackHole / Virtual Input
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3.5 text-sm text-red-800 backdrop-blur-xs sm:flex-row sm:items-center dark:border-red-900/60 dark:bg-red-950/65 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
            {needsStandaloneTab && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-900 hover:bg-red-100 dark:border-red-800 dark:bg-black/60 dark:text-red-200 dark:hover:bg-black/80"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Open in standalone tab
              </a>
            )}
          </div>
        )}

        {/* Active Live Caption Spotlight */}
        <div
          className={`grid grid-cols-1 items-stretch gap-5 ${
            displayLayout === 'bilingual' ? 'lg:grid-cols-2' : ''
          }`}
        >
          {displayLayout === 'bilingual' && (
            <div
              data-testid="live-japanese-box"
              className={`flex min-h-[190px] flex-col justify-between rounded-xl border border-[#e4e0d5] dark:border-white/15 ${surfaceClass}`}
            >
              <div className="flex items-center justify-between border-b border-[#ece8df] px-6 py-3.5 dark:border-white/10">
                <div className="flex items-center gap-2 text-sm font-medium text-[#1d1c19] dark:text-white">
                  <span>Heard Japanese</span>
                  <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                    ·
                  </span>
                  <span className="text-xs font-normal text-stone-500 dark:text-zinc-400">
                    音声認識
                  </span>
                </div>
                {liveJapanese && (
                  <button
                    type="button"
                    onClick={() => void handleCopyText(liveJapanese, 'live-ja')}
                    className="text-xs font-medium text-stone-600 hover:text-[#1d1c19] dark:text-zinc-300 dark:hover:text-white"
                  >
                    {copiedId === 'live-ja' ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>

              <div className="flex-1 px-6 py-5">
                {liveJapanese ? (
                  <p
                    lang="ja"
                    className={`max-w-[65ch] font-medium text-[#1d1c19] dark:text-white ${LIVE_PROSE_SCALE[readingScale]}`}
                  >
                    {liveJapanese}
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-stone-500 dark:text-zinc-400">
                    {status === 'listening'
                      ? 'Listening for Japanese speech...'
                      : 'Spoken Japanese from your meeting call, video, or screen will appear here live.'}
                  </p>
                )}
              </div>
            </div>
          )}

          <div
            data-testid="live-english-box"
            className={`flex min-h-[190px] flex-col justify-between rounded-xl border border-[#e4e0d5] dark:border-white/15 ${surfaceClass}`}
          >
            <div className="flex items-center justify-between border-b border-[#ece8df] px-6 py-3.5 dark:border-white/10">
              <div className="flex items-center gap-2 text-sm font-medium text-[#1d1c19] dark:text-white">
                <span>Live English Translation</span>
                <span aria-hidden="true" className="text-stone-300 dark:text-zinc-600">
                  ·
                </span>
                <span className="text-xs font-normal text-stone-500 dark:text-zinc-400">
                  Japanese → English text
                </span>
              </div>
              {(liveJapanese || liveEnglish) && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onMakeNoteFromTurn({
                        japanese: liveJapanese,
                        english: liveEnglish,
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-800 hover:underline dark:text-indigo-400"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Make Note
                  </button>
                  {liveEnglish && (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(liveEnglish, 'live-en')}
                      className="text-xs font-medium text-stone-600 hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:text-[#ebe9e2]"
                    >
                      {copiedId === 'live-en' ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 px-6 py-5">
              {liveEnglish ? (
                <p
                  className={`max-w-[68ch] font-medium text-[#1d1c19] dark:text-[#ebe9e2] ${LIVE_PROSE_SCALE[readingScale]}`}
                >
                  {liveEnglish}
                </p>
              ) : (
                <p className="text-sm leading-relaxed text-stone-400 dark:text-zinc-500">
                  {status === 'listening'
                    ? 'Streaming English captions as speech is heard...'
                    : 'Live English translation will stream here in comfortable, readable text.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Continuous Long-Session Reading Transcript */}
      <section aria-labelledby="transcript-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="transcript-heading"
              className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
            >
              Reading Feed
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Completed utterances stay arranged for calm, continuous reading.
            </p>
          </div>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => onTurnsChange([])}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#e4e0d5] px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-300 dark:hover:bg-[#21252d] ${surfaceClass}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Feed
            </button>
          )}
        </div>

        {turns.length === 0 ? (
          <div className={`rounded-xl border border-[#e4e0d5] px-6 py-12 text-center dark:border-white/15 ${surfaceClass}`}>
            <p className="text-sm text-stone-500 dark:text-zinc-400">
              No completed live utterances yet. Capture screen/call audio or select BlackHole / Mic to stream Japanese-to-English captions.
            </p>
          </div>
        ) : (
          <ul className={`divide-y divide-[#ece8df] rounded-xl border border-[#e4e0d5] dark:divide-white/10 dark:border-white/15 ${surfaceClass}`}>
            {turns.map((turn) => {
              const entry = liveTurnToTranslationResult(turn);
              const saved = isPhraseSaved(savedEntries, entry);
              const turnKanji = Array.from(new Set(extractKanjiChars(turn.japanese))).slice(0, 8);
              return (
                <li
                  key={turn.id}
                  className="group px-6 py-5 transition-colors hover:bg-[#f6f4ef]/60 dark:hover:bg-[#1e222a]/70"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 max-w-[68ch] flex-1 space-y-2">
                      {displayLayout === 'bilingual' && turn.japanese && (
                        <p
                          lang="ja"
                          className={`text-stone-500 dark:text-zinc-400 ${TRANSCRIPT_JAPANESE_SCALE[readingScale]}`}
                        >
                          {turn.japanese}
                        </p>
                      )}
                      {turn.english && (
                        <p
                          className={`font-medium text-[#1d1c19] dark:text-[#ebe9e2] ${TRANSCRIPT_ENGLISH_SCALE[readingScale]}`}
                        >
                          {turn.english}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="font-mono text-[11px] tabular-nums text-stone-400 dark:text-zinc-500">
                          {formatRelativeTimestamp(turn.createdAt)}
                        </span>
                        {turnKanji.map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => onInspectKanji(k)}
                            title={`Understand Kanji ${k}`}
                            className="inline-flex h-6 min-w-[24px] items-center justify-center rounded border border-[#e4e0d5] px-1.5 text-xs font-medium text-indigo-800 hover:border-indigo-400 dark:border-[#272b34] dark:text-indigo-300"
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 transition-opacity duration-150 sm:opacity-65 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() =>
                          onMakeNoteFromTurn({
                            japanese: turn.japanese,
                            english: turn.english,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Note
                      </button>
                      {turn.japanese && (
                        <button
                          type="button"
                          onClick={() => onOpenInTranslator(turn.japanese)}
                          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          Analyze
                        </button>
                      )}
                      {turn.english && (
                        <button
                          type="button"
                          onClick={() => void handleCopyText(turn.english, turn.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]"
                        >
                          {copiedId === turn.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSaveTurn(entry)}
                        className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          saved
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-[#e4e0d5] bg-[#fcfbf8] text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:bg-[#21252d] dark:text-zinc-200 dark:hover:bg-[#2a2f3a]'
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${saved ? 'fill-indigo-900 dark:fill-indigo-300' : ''}`}
                          aria-hidden="true"
                        />
                        {saved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
