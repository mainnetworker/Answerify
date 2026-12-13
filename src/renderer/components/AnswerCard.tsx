import React, { useState } from 'react';
import { Copy, Check, X } from '@phosphor-icons/react';
import { Bubble } from './ui';
import { useI18n } from '../i18n';

interface AnswerCardProps {
  answer: string;
  onClear?: () => void;
}

interface ChoiceLine {
  question?: string;
  letter: string;
}

// "Javob: B" / "Savol 3 — Javob: B": the short multiple-choice format the AI is asked to use,
// in whichever interface language it was asked in (Uzbek, Russian or English)
const CHOICE_LINE =
  /^(?:(?:Savol|Вопрос|Question)\s+(.+?)\s*[—–-]\s*)?(?:Javob|Ответ|Answer):\s*([A-Za-zА-Яа-яЁё0-9])\)?\.?$/i;

/** Every line is a multiple-choice answer → return them; otherwise null (show plain text). */
export function parseChoiceAnswer(answer: string): ChoiceLine[] | null {
  const lines = answer.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0 || lines.length > 12) return null;
  const parsed = lines.map((l) => l.match(CHOICE_LINE));
  if (parsed.some((m) => !m)) return null;
  return parsed.map((m) => ({ question: m![1], letter: m![2].toUpperCase() }));
}

export const AnswerCard: React.FC<AnswerCardProps> = ({ answer, onClear }) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const choices = parseChoiceAnswer(answer);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error('Failed to copy answer:', err);
    }
  };

  const actions = (
    <div className="flex flex-shrink-0 items-center gap-0.5 self-start">
      <button
        type="button"
        onClick={() => void handleCopy()}
        title={t('ans_copy')}
        aria-label={t('ans_copy_aria')}
        className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-sunken hover:text-text"
      >
        {copied ? <Check size={15} weight="bold" className="text-ok" /> : <Copy size={15} />}
      </button>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          title={t('ov_close')}
          aria-label={t('ans_close_aria')}
          className="flex h-7 w-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-sunken hover:text-text"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );

  if (choices) {
    const single = choices.length === 1;
    return (
      <div className="flex items-start gap-2 rounded-lg border border-line bg-panel py-2 pl-3 pr-1.5" aria-label={answer}>
        <ul className={`min-w-0 flex-1 ${single ? '' : 'space-y-1.5 py-0.5'}`}>
          {choices.map((c, i) => (
            <li key={i} className="flex items-center gap-3">
              <Bubble filled letter={c.letter} size={single ? 38 : 26} />
              {single ? (
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-text">{t('ans_answer', { l: c.letter })}</span>
                  {c.question && <span className="block truncate text-[12px] text-muted">{t('ans_question', { q: c.question })}</span>}
                </span>
              ) : (
                <span className="min-w-0 truncate text-[13px] text-text">
                  {c.question ? t('ans_question', { q: c.question }) : t('ans_answer', { l: c.letter })}
                </span>
              )}
            </li>
          ))}
        </ul>
        {actions}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-1 rounded-lg border border-line bg-panel py-2 pl-3 pr-1.5">
      <p className="max-h-48 min-w-0 flex-1 select-text overflow-y-auto whitespace-pre-wrap break-words py-0.5 pr-1 text-[13px] leading-[1.5] text-text">
        {answer}
      </p>
      {actions}
    </div>
  );
};
