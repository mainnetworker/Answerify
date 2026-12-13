import { describe, it, expect } from 'vitest';
import { parseChoiceAnswer } from '../src/renderer/components/AnswerCard';

describe('parseChoiceAnswer', () => {
  it('reads a single short answer', () => {
    expect(parseChoiceAnswer('Savol 3 — Javob: B')).toEqual([{ question: '3', letter: 'B' }]);
    expect(parseChoiceAnswer('Javob: c')).toEqual([{ question: undefined, letter: 'C' }]);
  });

  it('reads several lines', () => {
    expect(parseChoiceAnswer('Savol 1 - Javob: A\nSavol 2 – Javob: D)')).toEqual([
      { question: '1', letter: 'A' },
      { question: '2', letter: 'D' },
    ]);
  });

  it('reads the Russian and English formats', () => {
    expect(parseChoiceAnswer('Вопрос 4 — Ответ: C')).toEqual([{ question: '4', letter: 'C' }]);
    expect(parseChoiceAnswer('Question 12 — Answer: d')).toEqual([{ question: '12', letter: 'D' }]);
    expect(parseChoiceAnswer('Answer: A')).toEqual([{ question: undefined, letter: 'A' }]);
  });

  it('falls back to plain text for anything else', () => {
    expect(parseChoiceAnswer('Fotosintez — bu jarayon.')).toBeNull();
    expect(parseChoiceAnswer('Javob: B\nChunki ...')).toBeNull();
    expect(parseChoiceAnswer('')).toBeNull();
  });
});
