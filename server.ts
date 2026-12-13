import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';
import {
  appendEnglishLiveChunk,
  appendJapaneseLiveChunk,
} from './src/utils/liveTranscript';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_TONES = new Set(['natural', 'formal', 'casual', 'literal']);
const MAX_INPUT_LENGTH = 4000;

const TONE_GUIDANCE: Record<string, string> = {
  natural: 'Produce natural, idiomatic English that preserves the speaker’s intended tone and politeness.',
  formal: 'Produce polished, professional, or respectful English suitable for business correspondence and formal contexts.',
  casual: 'Produce relaxed, conversational everyday English.',
  literal: 'Produce a faithful, structure-preserving English rendering so learners can trace Japanese grammar and phrasing.',
};

function getValidApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

const initialApiKey = getValidApiKey();
const liveAi = initialApiKey
  ? new GoogleGenAI({
      apiKey: initialApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const sharedTextAi = initialApiKey
  ? new GoogleGenAI({
      apiKey: initialApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function getAiClient(): GoogleGenAI | null {
  if (sharedTextAi) {
    return sharedTextAi;
  }
  const apiKey = getValidApiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PUNCTUATION_ONLY_RE = /^[\s。、．，！？!?・…「」『』()（）\-~〜,.]+$/;
const SENTENCE_END_RE = /[.!?。？！]$/;
const LIVE_SETTLE_COMMIT_MS = 1400;
const LIVE_LONG_TURN_CHARS = 180;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/translate', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = rawText.trim();
    const rawTone = typeof req.body?.tone === 'string' ? req.body.tone.toLowerCase() : 'natural';
    const tone = ALLOWED_TONES.has(rawTone) ? rawTone : 'natural';

    if (!text) {
      res.status(400).json({ error: 'Please enter Japanese text to translate.' });
      return;
    }

    if (text.length > MAX_INPUT_LENGTH) {
      res.status(400).json({
        error: `Input exceeds ${MAX_INPUT_LENGTH.toLocaleString()} characters. Please shorten your text.`,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const systemInstruction = [
      'You are an expert Japanese-to-English translator and Japanese linguist.',
      'Translate the user-provided Japanese text into English accurately.',
      TONE_GUIDANCE[tone],
      'Always provide:',
      '1. english: the primary English translation.',
      '2. reading: the full Japanese reading written in Hiragana/Katakana with spaces separating logical phrases.',
      '3. romaji: standard Modified Hepburn Romaji with macrons (ō, ū) or clean spacing.',
      '4. detectedRegister: short label describing the Japanese source register (e.g., "Polite (Desu/Masu)", "Formal Keigo", "Casual Plain", "Literary", or "Phrase").',
      '5. nuanceNote: 1 concise sentence explaining key grammar, particles, or cultural nuance.',
      '6. alternatives: 1 to 2 alternative English phrasings with brief context labels.',
      '7. tokens: an ordered word-by-word breakdown of the Japanese input (exclude standalone punctuation; max 20 tokens).',
    ].join('\n');

    const callModel = async (useFallbackModel = false) => {
      return ai.models.generateContent({
        model: useFallbackModel ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        contents: `Translate this Japanese text into English (target tone: ${tone}):\n\n${text}`,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: useFallbackModel ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              english: {
                type: Type.STRING,
                description: 'Primary English translation.',
              },
              reading: {
                type: Type.STRING,
                description: 'Full kana reading of the Japanese input.',
              },
              romaji: {
                type: Type.STRING,
                description: 'Modified Hepburn Romaji transliteration.',
              },
              detectedRegister: {
                type: Type.STRING,
                description: 'Detected register of the source Japanese text.',
              },
              nuanceNote: {
                type: Type.STRING,
                description: 'Brief explanation of grammar, tone, or cultural nuance.',
              },
              alternatives: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phrasing: { type: Type.STRING },
                    context: { type: Type.STRING },
                  },
                  required: ['phrasing', 'context'],
                },
              },
              tokens: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    surface: { type: Type.STRING },
                    reading: { type: Type.STRING },
                    romaji: { type: Type.STRING },
                    partOfSpeech: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ['surface', 'reading', 'romaji', 'partOfSpeech', 'meaning'],
                },
              },
            },
            required: [
              'english',
              'reading',
              'romaji',
              'detectedRegister',
              'nuanceNote',
              'alternatives',
              'tokens',
            ],
          },
        },
      });
    };

    try {
      let response;
      try {
        response = await callModel(false);
      } catch (firstErr: unknown) {
        const status = (firstErr as { status?: number })?.status;
        if (status === 429) {
          response = await callModel(true);
        } else if (status !== undefined && status >= 500) {
          await new Promise((r) => setTimeout(r, 600));
          response = await callModel(false);
        } else {
          throw firstErr;
        }
      }

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Received an empty translation response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        sourceText: text,
        tone,
        english: String(parsed.english ?? ''),
        reading: String(parsed.reading ?? ''),
        romaji: String(parsed.romaji ?? ''),
        detectedRegister: String(parsed.detectedRegister ?? 'Standard'),
        nuanceNote: String(parsed.nuanceNote ?? ''),
        alternatives: Array.isArray(parsed.alternatives) ? parsed.alternatives : [],
        tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
      });
    } catch (err: unknown) {
      const errObj = err as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 500;
      const message =
        status === 400 || status === 403
          ? 'API key invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.'
          : status === 429
            ? 'Translation rate limit reached. Please wait a moment and try again.'
            : errObj?.message || 'Translation failed. Please try again.';
      console.error('Translation API error:', err);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  app.post('/api/kanji', async (req, res) => {
    const rawKanji: string =
      typeof req.body?.kanji === 'string' ? String(req.body.kanji).trim() : '';
    const kanjiChar = Array.from<string>(rawKanji).find((ch) => /[\u4E00-\u9FAF]/.test(ch)) ?? '';

    if (!kanjiChar) {
      res.status(400).json({ error: 'Please select a valid Japanese Kanji character.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const callKanjiModel = async (useFallbackModel = false) => {
      return ai.models.generateContent({
        model: useFallbackModel ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        contents: `Provide a clear learner-friendly Kanji breakdown for "${kanjiChar}".`,
        config: {
          systemInstruction:
            'You are an expert Japanese kanji instructor. Give concise, memorable explanations of how the kanji’s radical and visual components combine to form its meaning, plus accurate onyomi/kunyomi readings and 3 practical everyday compound words.',
          thinkingConfig: {
            thinkingLevel: useFallbackModel ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kanji: { type: Type.STRING },
              meaning: { type: Type.STRING },
              onyomi: { type: Type.ARRAY, items: { type: Type.STRING } },
              kunyomi: { type: Type.ARRAY, items: { type: Type.STRING } },
              radical: { type: Type.STRING },
              components: { type: Type.STRING },
              strokes: { type: Type.INTEGER },
              jlpt: { type: Type.STRING },
              understandingNote: { type: Type.STRING },
              compounds: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    reading: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                  required: ['word', 'reading', 'meaning'],
                },
              },
            },
            required: [
              'kanji',
              'meaning',
              'onyomi',
              'kunyomi',
              'radical',
              'components',
              'strokes',
              'jlpt',
              'understandingNote',
              'compounds',
            ],
          },
        },
      });
    };

    try {
      let response;
      try {
        response = await callKanjiModel(false);
      } catch (firstErr: unknown) {
        const status = (firstErr as { status?: number })?.status;
        if (status === 429) {
          response = await callKanjiModel(true);
        } else {
          throw firstErr;
        }
      }

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Received an empty Kanji response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({
        kanji: kanjiChar,
        meaning: String(parsed.meaning ?? ''),
        onyomi: Array.isArray(parsed.onyomi) ? parsed.onyomi.map(String) : [],
        kunyomi: Array.isArray(parsed.kunyomi) ? parsed.kunyomi.map(String) : [],
        radical: String(parsed.radical ?? ''),
        components: String(parsed.components ?? ''),
        strokes: Number(parsed.strokes) || 1,
        jlpt: String(parsed.jlpt ?? 'General'),
        understandingNote: String(parsed.understandingNote ?? ''),
        compounds: Array.isArray(parsed.compounds) ? parsed.compounds.slice(0, 4) : [],
      });
    } catch (err: unknown) {
      const errObj = err as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 500;
      const message =
        status === 429
          ? 'Kanji lookup rate limit reached. Please try again in a moment.'
          : errObj?.message || 'Unable to load Kanji breakdown right now.';
      console.error('Kanji API error:', err);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/api/live-translate') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', async (clientWs) => {
    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const activeLiveAi =
      liveAi ??
      (() => {
        const key = getValidApiKey();
        return key
          ? new GoogleGenAI({
              apiKey: key,
              apiVersion: 'v1beta',
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
            })
          : null;
      })();

    if (!activeLiveAi) {
      sendToClient({
        type: 'error',
        message:
          'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      clientWs.close();
      return;
    }

    let closedByClient = false;
    let liveSession: Awaited<ReturnType<typeof activeLiveAi.live.connect>> | null = null;

    let currentJa = '';
    let currentEn = '';
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const clearSettleTimer = () => {
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const flushTurn = () => {
      clearSettleTimer();
      const ja = currentJa.trim();
      const en = currentEn.trim();
      currentJa = '';
      currentEn = '';
      if ((ja && !PUNCTUATION_ONLY_RE.test(ja)) || en) {
        sendToClient({
          type: 'turnComplete',
          japanese: ja,
          english: en,
        });
      }
    };

    const scheduleSettleCommit = () => {
      clearSettleTimer();
      if (!currentJa.trim() && !currentEn.trim()) {
        return;
      }
      if (currentEn.length >= LIVE_LONG_TURN_CHARS && SENTENCE_END_RE.test(currentEn.trim())) {
        flushTurn();
        return;
      }
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (!closedByClient && currentEn.trim()) {
          flushTurn();
        }
      }, LIVE_SETTLE_COMMIT_MS);
    };

    const sessionPromise = activeLiveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: {
        // gemini-4-live-translate streams audio + simultaneous input/output transcriptions;
        // audio parts are dropped server-side so the browser renders text captions only.
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode: 'en',
          echoTargetLanguage: false,
        },
        realtimeInputConfig: {
          automaticActivityDetection: {
            startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
            endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
            prefixPaddingMs: 100,
            silenceDurationMs: 250,
          },
        },
      },
      callbacks: {
        onopen: () => {
          sendToClient({ type: 'ready' });
        },
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (!content) return;

          if (content.inputTranscription?.text) {
            currentJa = appendJapaneseLiveChunk(currentJa, content.inputTranscription.text);
            if (currentJa) {
              sendToClient({ type: 'inputTranscript', text: currentJa });
              scheduleSettleCommit();
            }
          }

          if (content.outputTranscription?.text) {
            currentEn = appendEnglishLiveChunk(currentEn, content.outputTranscription.text);
            if (currentEn) {
              sendToClient({ type: 'outputTranscript', text: currentEn });
              scheduleSettleCommit();
            }
          }

          if (content.turnComplete && (currentJa.trim() || currentEn.trim())) {
            flushTurn();
          }
        },
        onerror: (err: unknown) => {
          clearSettleTimer();
          const rawMsg =
            err && typeof err === 'object' && 'message' in err
              ? String((err as { message?: unknown }).message)
              : 'Live translation stream error.';
          const msg = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')
            ? 'Live translation rate limit reached. Please pause briefly and try again.'
            : rawMsg;
          console.error('Gemini Live Translate error:', err);
          sendToClient({ type: 'error', message: msg });
        },
        onclose: () => {
          clearSettleTimer();
          if (!closedByClient) {
            if (currentJa.trim() || currentEn.trim()) {
              flushTurn();
            }
            sendToClient({ type: 'closed' });
          }
        },
      },
    });

    sessionPromise
      .then((session) => {
        if (closedByClient) {
          session.close();
          return;
        }
        liveSession = session;
      })
      .catch((err: unknown) => {
        clearSettleTimer();
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message?: unknown }).message)
            : 'Unable to connect to live translation service.';
        console.error('Gemini Live connect failed:', err);
        sendToClient({ type: 'error', message: msg });
        clientWs.close();
      });

    clientWs.on('message', async (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; data?: string };
        if (parsed.type === 'audio' && typeof parsed.data === 'string' && parsed.data.length > 0) {
          const session = liveSession ?? (await sessionPromise);
          if (!closedByClient) {
            session.sendRealtimeInput({
              audio: {
                data: parsed.data,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          }
        }
      } catch {
        // Ignore malformed audio frames
      }
    });

    clientWs.on('close', () => {
      closedByClient = true;
      clearSettleTimer();
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server },
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kotonoha server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
