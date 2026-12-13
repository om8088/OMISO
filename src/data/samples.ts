import type { SamplePhrase } from '../types/translation';

export const SAMPLE_PHRASES: SamplePhrase[] = [
  {
    id: 'sample-meeting',
    category: 'Business',
    japanese: 'おはようございます。今日の会議は何時からですか？',
    reading: 'おはようございます。きょう の かいぎ は なんじ から ですか？',
    romaji: 'Ohayō gozaimasu. Kyō no kaigi wa nanji kara desu ka?',
    previewEnglish: 'Good morning. What time does today’s meeting start?',
    tone: 'natural',
  },
  {
    id: 'sample-station',
    category: 'Travel',
    japanese: 'すみません、最寄りの駅までの行き方を教えていただけますか？',
    reading: 'すみません、もより の えき まで の いきかた を おしえて いただけますか？',
    romaji: 'Sumimasen, moyori no eki made no ikikata o oshiete itadakemasu ka?',
    previewEnglish: 'Excuse me, could you tell me how to get to the nearest station?',
    tone: 'formal',
  },
  {
    id: 'sample-ramen',
    category: 'Daily',
    japanese: '週末に友達と渋谷で美味しいラーメンを食べに行きました。',
    reading: 'しゅうまつ に ともだち と しぶや で おいしい ラーメン を たべ に いきました。',
    romaji: 'Shūmatsu ni tomodachi to Shibuya de oishii rāmen o tabe ni ikimashita.',
    previewEnglish: 'I went to eat delicious ramen with a friend in Shibuya over the weekend.',
    tone: 'natural',
  },
  {
    id: 'sample-keigo',
    category: 'Business',
    japanese: 'お忙しいところ恐れ入りますが、添付の資料をご確認いただけますでしょうか。',
    reading: 'おいそがしい ところ おそれいりますが、てんぷ の しりょう を ごかくにん いただけますでしょうか。',
    romaji: 'Oisogashii tokoro osoreirimasu ga, tenpu no shiryō o gokakunin itadakemasu deshō ka.',
    previewEnglish: 'I apologize for troubling you while you are busy, but could you please review the attached document?',
    tone: 'formal',
  },
  {
    id: 'sample-ichigo',
    category: 'Idioms',
    japanese: '一期一会 — この出会いを大切にしたいと思います。',
    reading: 'いちごいちえ — この であい を たいせつ に したい と おもいます。',
    romaji: 'Ichigo ichie — kono deai o taisetsu ni shitai to omoimasu.',
    previewEnglish: 'Once-in-a-lifetime encounter — I want to cherish this meeting.',
    tone: 'natural',
  },
];

export const GRAMMAR_GUIDES: ReadonlyArray<{
  title: string;
  pattern: string;
  register: string;
  explanation: string;
  exampleJapanese: string;
  exampleReading: string;
  exampleEnglish: string;
}> = [
  {
    title: 'Polite Request (-ていただけますか)',
    pattern: 'Verb (て-form) + いただけますか',
    register: 'Formal / Keigo',
    explanation:
      'Literally asks whether you may humbly receive the favor of someone doing an action. Far softer and more respectful than "-てください".',
    exampleJapanese: '少し待っていただけますか。',
    exampleReading: 'すこし まっていただけますか。',
    exampleEnglish: 'Could you please wait a moment?',
  },
  {
    title: 'Topic vs. Subject (は vs. が)',
    pattern: '[Topic] は ... / [Subject] が ...',
    register: 'All Registers',
    explanation:
      'は (wa) frames what the sentence is about ("as for X"), whereas が (ga) spotlights new or specific grammatical subjects.',
    exampleJapanese: '東京は桜がきれいです。',
    exampleReading: 'とうきょう は さくら が きれい です。',
    exampleEnglish: 'As for Tokyo, the cherry blossoms are beautiful.',
  },
  {
    title: 'Softening Cushion Phrase (恐れ入りますが)',
    pattern: 'お忙しいところ恐れ入りますが、...',
    register: 'Business Keigo',
    explanation:
      'Standard email and workplace opener expressing appreciation before making a request, translating naturally to "I’m sorry to trouble you, but...".',
    exampleJapanese: '恐れ入りますが、お名前をお伺いできますか。',
    exampleReading: 'おそれいりますが、おなまえ を おうかがい できますか。',
    exampleEnglish: 'Excuse me, may I ask for your name?',
  },
  {
    title: 'Explanatory Tone (〜んです / 〜のです)',
    pattern: 'Plain Clause + んです',
    register: 'Conversational',
    explanation:
      'Signals that the speaker is offering a reason, background context, or seeking confirmation rather than stating a bare fact.',
    exampleJapanese: '今日はちょっと忙しいんです。',
    exampleReading: 'きょう は ちょっと いそがしい んです。',
    exampleEnglish: 'The thing is, I’m a bit busy today.',
  },
];
