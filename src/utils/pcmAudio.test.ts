import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToInt16,
  computeRmsLevel,
  downsampleFloat32,
  encodeAudioToBase64Pcm16,
  float32ToInt16Pcm,
  int16PcmToFloat32,
  int16ToBase64,
  mixToMono,
} from './pcmAudio';
import {
  appendEnglishLiveChunk,
  appendJapaneseLiveChunk,
  appendTranscriptChunk,
  classifyAudioCaptureError,
  commitLiveTurn,
  getNoAudioTrackMessage,
  isSafariBrowser,
  liveTurnToTranslationResult,
  normalizeJapaneseLiveText,
} from './liveTranscript';

test('downsampleFloat32 converts 48kHz buffers down to 16kHz preserving signal', () => {
  const input = new Float32Array(480);
  input.fill(0.5);
  const resampled = downsampleFloat32(input, 48000, 16000);
  assert.equal(resampled.length, 160);
  assert.ok(Math.abs(resampled[0] - 0.5) < 0.001);
  assert.ok(Math.abs(resampled[159] - 0.5) < 0.001);
});

test('float32ToInt16Pcm clamps out-of-range samples and converts to signed 16-bit PCM', () => {
  const samples = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
  const pcm = float32ToInt16Pcm(samples);
  assert.equal(pcm[0], -32768);
  assert.equal(pcm[1], -16384);
  assert.equal(pcm[2], 0);
  assert.equal(pcm[3], 16384);
  assert.equal(pcm[4], 32767);
});

test('int16ToBase64 and base64ToInt16 round-trip cleanly with int16PcmToFloat32', () => {
  const original = new Int16Array([0, 1024, -2048, 32767, -32768]);
  const b64 = int16ToBase64(original);
  const decoded = base64ToInt16(b64);
  assert.deepEqual(Array.from(decoded), Array.from(original));

  const floatBack = int16PcmToFloat32(decoded);
  assert.equal(floatBack[0], 0);
  assert.equal(floatBack[4], -1);
});

test('encodeAudioToBase64Pcm16 produces expected 16kHz byte count from 48kHz input', () => {
  const input48k = new Float32Array(4800);
  const b64 = encodeAudioToBase64Pcm16(input48k, 48000, 16000);
  const decoded = base64ToInt16(b64);
  assert.equal(decoded.length, 1600);
});

test('computeRmsLevel returns bounded 0..1 amplitude', () => {
  assert.equal(computeRmsLevel(new Float32Array(0)), 0);
  assert.equal(computeRmsLevel(new Float32Array([0, 0, 0])), 0);
  assert.equal(computeRmsLevel(new Float32Array([1, 1, 1])), 1);
  const quiet = computeRmsLevel(new Float32Array([0.1, -0.1, 0.1, -0.1]));
  assert.ok(quiet > 0 && quiet < 1);
});

test('mixToMono averages stereo channels without clipping', () => {
  const left = new Float32Array([1.0, -0.5, 0.2]);
  const right = new Float32Array([0.0, 0.5, 0.6]);
  const mono = mixToMono([left, right]);
  assert.equal(mono.length, 3);
  assert.ok(Math.abs(mono[0] - 0.5) < 0.0001);
  assert.ok(Math.abs(mono[1] - 0.0) < 0.0001);
  assert.ok(Math.abs(mono[2] - 0.4) < 0.0001);
});

test('live transcript helpers append chunks, skip empty turns, and convert to TranslationResult', () => {
  let ja = '';
  ja = appendTranscriptChunk(ja, 'おはよう');
  ja = appendTranscriptChunk(ja, 'ございます');
  assert.equal(ja, 'おはようございます');

  const unchanged = commitLiveTurn([], '   ', '   ');
  assert.equal(unchanged.length, 0);

  const committed = commitLiveTurn([], ja, 'Good morning.');
  assert.equal(committed.length, 1);
  assert.equal(committed[0].japanese, 'おはようございます');
  assert.equal(committed[0].english, 'Good morning.');

  const savedFormat = liveTurnToTranslationResult(committed[0]);
  assert.equal(savedFormat.sourceText, 'おはようございます');
  assert.equal(savedFormat.english, 'Good morning.');
  assert.equal(savedFormat.detectedRegister, 'Live Audio');
});

test('classifyAudioCaptureError flags iframe permissions-policy blocks for standalone tab fallback', () => {
  const policyErr = classifyAudioCaptureError(
    { name: 'NotAllowedError', message: 'Access to the feature "display-capture" is disallowed by permissions policy.' },
    'system',
    true,
  );
  assert.equal(policyErr.needsStandaloneTab, true);
  assert.ok(policyErr.message.includes('standalone'));

  const micDenied = classifyAudioCaptureError({ name: 'NotAllowedError', message: 'Permission denied' }, 'microphone', false);
  assert.equal(micDenied.needsStandaloneTab, false);
});

test('isSafariBrowser distinguishes Safari from Chrome and Edge and tailors missing-audio-track guidance', () => {
  const macSafariUa =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
  const macChromeUa =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const macEdgeUa =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

  assert.equal(isSafariBrowser(macSafariUa), true);
  assert.equal(isSafariBrowser(macChromeUa), false);
  assert.equal(isSafariBrowser(macEdgeUa), false);

  const safariMsg = getNoAudioTrackMessage(true);
  assert.ok(safariMsg.includes('Safari'));
  assert.ok(safariMsg.includes('BlackHole'));

  const chromiumMsg = getNoAudioTrackMessage(false);
  assert.ok(chromiumMsg.includes('Share tab audio'));
});

test('appendJapaneseLiveChunk removes spurious CJK spaces while preserving Latin words', () => {
  assert.equal(normalizeJapaneseLiveText('すみ ませ ん 。'), 'すみません。');
  let ja = '';
  ja = appendJapaneseLiveChunk(ja, 'すみ ませ ん 。');
  ja = appendJapaneseLiveChunk(ja, '駅 は どこ です か ?');
  assert.equal(ja, 'すみません。駅はどこですか?');

  let mixed = '';
  mixed = appendJapaneseLiveChunk(mixed, 'YouTube');
  mixed = appendJapaneseLiveChunk(mixed, 'と');
  mixed = appendJapaneseLiveChunk(mixed, 'Discord');
  assert.equal(mixed, 'YouTubeとDiscord');
});

test('appendEnglishLiveChunk joins incremental translation deltas with clean spacing', () => {
  let en = '';
  en = appendEnglishLiveChunk(en, 'Excuse me.');
  en = appendEnglishLiveChunk(en, ' Where');
  en = appendEnglishLiveChunk(en, ' is the station?');
  en = appendEnglishLiveChunk(en, 'Turn right, please.');
  assert.equal(en, 'Excuse me. Where is the station? Turn right, please.');
});
