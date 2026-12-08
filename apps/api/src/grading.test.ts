import { describe, expect, it } from 'vitest';
import { calculateCumulative, calculateTerm, validateGradeBands } from './grading.js';

const bands = [{ minimumPercent: 80, grade: 'A', points: 9 }, { minimumPercent: 60, grade: 'B', points: 7 }, { minimumPercent: 0, grade: 'F', points: 0 }];
describe('grade calculations', () => {
  it('uses configured boundaries and weights points by credits', () => {
    const term = calculateTerm([{ code: 'A', credits: 4, score: 80, maximum: 100, complete: true }, { code: 'B', credits: 2, score: 60, maximum: 100, complete: true }], bands);
    expect(term.sgpa).toBe(8.33);
    expect(term.courses.map(course => course.grade)).toEqual(['A', 'B']);
  });
  it('does not calculate incomplete or invalid terms', () => {
    expect(calculateTerm([{ code: 'A', credits: 4, score: 50, maximum: 100, complete: false }], bands).sgpa).toBeNull();
    expect(calculateTerm([{ code: 'A', credits: 4, score: 101, maximum: 100, complete: true }], bands).sgpa).toBeNull();
    expect(() => validateGradeBands([{ minimumPercent: 50, grade: 'A', points: 10 }])).toThrow();
  });
  it('weights cumulative results by credits without rounding term points first', () => {
    const first = calculateTerm([{ code: 'A', credits: 4, score: 80, maximum: 100, complete: true }], bands);
    const second = calculateTerm([{ code: 'B', credits: 2, score: 60, maximum: 100, complete: true }], bands);
    expect(calculateCumulative([first, second])).toBe(8.33);
    expect(calculateCumulative([first, calculateTerm([], bands)])).toBeNull();
  });
});
