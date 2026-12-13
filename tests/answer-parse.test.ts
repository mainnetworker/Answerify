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

  it('falls back to plain text for anything else', () => {
    expect(parseChoiceAnswer('Fotosintez — bu jarayon.')).toBeNull();
    expect(parseChoiceAnswer('Javob: B\nChunki ...')).toBeNull();
    expect(parseChoiceAnswer('')).toBeNull();
  });
});
