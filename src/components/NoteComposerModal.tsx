import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { StudyNote } from '../types/translation';
import { createEntryId } from '../utils/translator';

export interface NoteDraftInput {
  id?: string;
  title: string;
  japanese: string;
  reading: string;
  english: string;
  noteBody: string;
  tags: string[];
  source: StudyNote['source'];
  createdAt?: string;
}

interface NoteComposerModalProps {
  draft: NoteDraftInput | null;
  onClose: () => void;
  onSave: (note: StudyNote) => void;
}

export function NoteComposerModal({ draft, onClose, onSave }: NoteComposerModalProps) {
  const [title, setTitle] = useState('');
  const [japanese, setJapanese] = useState('');
  const [reading, setReading] = useState('');
  const [english, setEnglish] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) return;
    setTitle(draft.title);
    setJapanese(draft.japanese);
    setReading(draft.reading);
    setEnglish(draft.english);
    setNoteBody(draft.noteBody);
    setTagsText(draft.tags.join(', '));
    setValidationError(null);
  }, [draft]);

  useEffect(() => {
    if (!draft) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [draft, onClose]);

  if (!draft) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanJa = japanese.trim();
    const cleanEn = english.trim();
    const cleanNote = noteBody.trim();
    if (!cleanJa && !cleanNote) {
      setValidationError('Enter a Japanese phrase or study note before saving.');
      return;
    }

    const now = new Date().toISOString();
    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);

    const savedNote: StudyNote = {
      id: draft.id ?? createEntryId('note'),
      title: title.trim() || cleanJa.slice(0, 28) || 'Study Note',
      japanese: cleanJa,
      reading: reading.trim(),
      english: cleanEn,
      noteBody: cleanNote,
      tags: parsedTags,
      source: draft.source,
      createdAt: draft.createdAt ?? now,
      updatedAt: now,
    };

    onSave(savedNote);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-composer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-[#e4e0d5] bg-[#fcfbf8] shadow-xl dark:border-[#272b34] dark:bg-[#181b21]">
        <div className="flex items-center justify-between border-b border-[#ece8df] px-6 py-4 dark:border-[#232730]">
          <h2
            id="note-composer-title"
            className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
          >
            {draft.id ? 'Edit Study Note' : 'Save Study Note'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close note editor"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-[#efece4] hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:bg-[#232730] dark:hover:text-[#ebe9e2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="note-title-input"
              className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
            >
              Note Title
            </label>
            <input
              id="note-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Polite request with いただけますか"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="note-ja-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Japanese Phrase
              </label>
              <input
                id="note-ja-input"
                lang="ja"
                type="text"
                value={japanese}
                onChange={(e) => setJapanese(e.target.value)}
                placeholder="日本語のフレーズ"
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor="note-reading-input"
                className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
              >
                Reading (Kana)
              </label>
              <input
                id="note-reading-input"
                lang="ja"
                type="text"
                value={reading}
                onChange={(e) => setReading(e.target.value)}
                placeholder="ひらがな・カタカナ"
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="note-en-input"
              className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
            >
              English Meaning
            </label>
            <input
              id="note-en-input"
              type="text"
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
              placeholder="Natural English translation..."
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
            />
          </div>

          <div>
            <label
              htmlFor="note-body-input"
              className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
            >
              Personal Notes &amp; Grammar Reminders
            </label>
            <textarea
              id="note-body-input"
              rows={4}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Write down nuance, usage tips, kanji mnemonics, or context..."
              className="mt-1.5 w-full resize-y rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2.5 text-sm leading-relaxed text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
            />
          </div>

          <div>
            <label
              htmlFor="note-tags-input"
              className="block text-xs font-medium text-stone-600 dark:text-zinc-400"
            >
              Tags (comma separated)
            </label>
            <input
              id="note-tags-input"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="grammar, keigo, youtube, kanji"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#e4e0d5] bg-[#f6f4ef]/60 px-3.5 py-2 text-sm text-[#1d1c19] placeholder:text-stone-400 focus:border-indigo-700 focus:outline-none dark:border-[#272b34] dark:bg-[#12151a] dark:text-[#ebe9e2] dark:placeholder:text-zinc-500 dark:focus:border-indigo-400"
            />
          </div>

          {validationError && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-400">
              {validationError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#ece8df] pt-4 dark:border-[#232730]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-[#e4e0d5] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-[#f2efe8] dark:border-[#272b34] dark:text-zinc-300 dark:hover:bg-[#232730]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-indigo-900 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Save Note
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
