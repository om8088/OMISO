import type { LiveTurn, TranslationResult } from '../types/translation';
import { createEntryId } from './translator';

const JA_CHAR_OR_PUNCT_RE =
  /[\u3040-\u30ff\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e]/;

export function normalizeJapaneseLiveText(text: string): string {
  return text
    .replace(
      /([\u3040-\u30ff\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e])\s+(?=[\u3040-\u30ff\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e。、．，！？!?])/g,
      '$1',
    )
    .replace(/\s+([。、．，！？!?])/g, '$1')
    .trim();
}

export function appendJapaneseLiveChunk(current: string, chunk: string): string {
  const cleanChunk = normalizeJapaneseLiveText(chunk);
  if (!cleanChunk) return current;
  if (!current) return cleanChunk;
  const lastChar = current[current.length - 1] ?? '';
  const firstChar = cleanChunk[0] ?? '';
  if (
    JA_CHAR_OR_PUNCT_RE.test(lastChar) ||
    JA_CHAR_OR_PUNCT_RE.test(firstChar) ||
    /^[。、．，！？!?.,]/.test(firstChar)
  ) {
    return normalizeJapaneseLiveText(`${current}${cleanChunk}`);
  }
  return normalizeJapaneseLiveText(`${current} ${cleanChunk}`);
}

export function appendEnglishLiveChunk(current: string, chunk: string): string {
  if (!chunk) return current;
  if (!current) return chunk.trimStart();
  if (/^\s/.test(chunk) || /^[.,!?;:'"’”)]/.test(chunk)) {
    return `${current}${chunk}`;
  }
  if (/\s$/.test(current)) {
    return `${current}${chunk}`;
  }
  return `${current} ${chunk}`;
}

export function appendTranscriptChunk(current: string, chunk: string): string {
  if (!chunk) return current;
  if (!current) return chunk;
  return `${current}${chunk}`;
}

export function commitLiveTurn(
  turns: LiveTurn[],
  japanese: string,
  english: string,
  maxTurns = 100,
): LiveTurn[] {
  const cleanJa = japanese.trim();
  const cleanEn = english.trim();
  if (!cleanJa && !cleanEn) {
    return turns;
  }

  const nextTurn: LiveTurn = {
    id: createEntryId('live'),
    japanese: cleanJa,
    english: cleanEn,
    createdAt: new Date().toISOString(),
  };

  return [nextTurn, ...turns].slice(0, maxTurns);
}

export function liveTurnToTranslationResult(turn: LiveTurn): TranslationResult {
  return {
    id: turn.id,
    sourceText: turn.japanese || '(Spoken Japanese)',
    tone: 'natural',
    english: turn.english || '',
    reading: '',
    romaji: '',
    detectedRegister: 'Live Audio',
    nuanceNote: 'Captured from live audio translation.',
    alternatives: [],
    tokens: [],
    createdAt: turn.createdAt,
  };
}

export interface AudioCaptureErrorInfo {
  message: string;
  needsStandaloneTab: boolean;
}

export function classifyAudioCaptureError(
  err: unknown,
  source: 'microphone' | 'system',
  inIframe: boolean,
): AudioCaptureErrorInfo {
  const errObj = (typeof err === 'object' && err !== null ? err : {}) as {
    name?: string;
    message?: string;
  };
  const name = errObj.name ?? '';
  const rawMessage = (errObj.message ?? '').toLowerCase();

  if (
    source === 'system' &&
    (rawMessage.includes('permissions policy') ||
      rawMessage.includes('disallowed') ||
      (inIframe && name === 'NotAllowedError' && rawMessage.includes('display')))
  ) {
    return {
      message:
        'Tab and system audio capture is blocked inside the embedded preview frame. Open Kotonoha in a standalone browser tab to capture YouTube, Discord, or system audio, or route audio through a virtual input device under Microphone / Audio Input.',
      needsStandaloneTab: true,
    };
  }

  if (name === 'NotAllowedError') {
    return {
      message:
        source === 'microphone'
          ? 'Microphone permission was denied. Please allow microphone access in your browser.'
          : inIframe
            ? 'Screen/tab capture was cancelled or blocked by the embedded frame. If you did not cancel the prompt, open Kotonoha in a standalone browser tab.'
            : 'Screen or tab audio sharing was cancelled.',
      needsStandaloneTab: source === 'system' && inIframe,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: 'No audio input device was found. Connect a microphone or virtual audio input and try again.',
      needsStandaloneTab: false,
    };
  }

  return {
    message: 'Unable to access the selected audio source. Please check permissions and try again.',
    needsStandaloneTab: false,
  };
}

export function isSafariBrowser(userAgent: string): boolean {
  if (!userAgent) return false;
  const hasSafari = /Safari\//i.test(userAgent);
  const isOtherEngine = /Chrome\/|Chromium\/|CriOS\/|Edg\/|EdgiOS\/|OPR\/|Firefox\/|FxiOS\/|Android/i.test(
    userAgent,
  );
  return hasSafari && !isOtherEngine;
}

export function getNoAudioTrackMessage(isSafari: boolean): string {
  if (isSafari) {
    return 'Safari does not share tab or system audio through screen sharing—even when macOS Screen & System Audio Recording is enabled. Open Kotonoha in Chrome, Edge, or Arc for direct tab/system audio capture, or route Discord/YouTube through a virtual loopback (such as BlackHole) under Mic / Audio Input.';
  }
  return 'No audio track was shared. For YouTube, select the browser tab and check "Share tab audio". For Discord or desktop apps, select "Entire Screen" and check "Share system audio".';
}

