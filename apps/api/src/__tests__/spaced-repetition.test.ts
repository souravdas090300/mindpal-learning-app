/**
 * Real tests for the SM-2 spaced repetition implementation.
 */
import {
  calculateNextReview,
  getDueFlashcards,
  getStudyStats,
} from '../lib/spaced-repetition';

describe('spaced-repetition', () => {
  describe('calculateNextReview', () => {
    it('passes a quality >= 3 answer and schedules the first review in 1 day', () => {
      const result = calculateNextReview(5, 0, 2.5, 1);
      expect(result.passed).toBe(true);
      expect(result.repetition).toBe(1);
      expect(result.interval).toBe(1);
      expect(result.easinessFactor).toBeGreaterThan(2.5);
      expect(result.nextReviewDate.getTime()).toBeGreaterThan(Date.now());
    });

    it('schedules the second successful review in 6 days', () => {
      const result = calculateNextReview(4, 1, 2.5, 1);
      expect(result.repetition).toBe(2);
      expect(result.interval).toBe(6);
    });

    it('multiplies the interval by the easiness factor for later reviews', () => {
      const result = calculateNextReview(4, 2, 2.5, 6);
      expect(result.repetition).toBe(3);
      expect(result.interval).toBe(Math.round(6 * result.easinessFactor));
    });

    it('resets repetition and interval after a failed answer', () => {
      const result = calculateNextReview(1, 4, 2.8, 30);
      expect(result.passed).toBe(false);
      expect(result.repetition).toBe(0);
      expect(result.interval).toBe(1);
      expect(result.easinessFactor).toBeLessThan(2.8);
    });

    it('never lowers the easiness factor below 1.3', () => {
      const result = calculateNextReview(0, 0, 1.3, 1);
      expect(result.easinessFactor).toBe(1.3);
    });
  });

  describe('getDueFlashcards', () => {
    const now = new Date('2026-01-10T12:00:00Z');

    it('treats cards without a review date as due', () => {
      const cards = [{ id: 'new' }, { id: 'scheduled', next_review_date: '2026-02-01T00:00:00Z' }];
      const due = getDueFlashcards(cards, now);
      expect(due.map((c) => c.id)).toEqual(['new']);
    });

    it('includes cards whose review date has passed', () => {
      const cards = [
        { id: 'due', next_review_date: '2026-01-01T00:00:00Z' },
        { id: 'future', next_review_date: '2026-02-01T00:00:00Z' },
      ];
      expect(getDueFlashcards(cards, now).map((c) => c.id)).toEqual(['due']);
    });
  });

  describe('getStudyStats', () => {
    it('counts new, learning and mastered cards correctly', () => {
      const cards = [
        { repetition: 0, next_review_date: '2099-01-01T00:00:00Z' },
        { repetition: 1, next_review_date: '2099-01-01T00:00:00Z' },
        { repetition: 2, next_review_date: '2099-01-01T00:00:00Z' },
        { repetition: 3, next_review_date: '2099-01-01T00:00:00Z' },
        { repetition: 5, next_review_date: '2020-01-01T00:00:00Z' },
      ];
      const stats = getStudyStats(cards);
      expect(stats.total).toBe(5);
      expect(stats.new).toBe(1);
      expect(stats.learning).toBe(2);
      expect(stats.mastered).toBe(2);
      expect(stats.due).toBe(1);
      expect(stats.duePercentage).toBe(20);
      expect(stats.masteredPercentage).toBe(40);
    });

    it('returns zero percentages for an empty deck', () => {
      expect(getStudyStats([])).toMatchObject({ total: 0, due: 0, duePercentage: 0, masteredPercentage: 0 });
    });
  });
});
