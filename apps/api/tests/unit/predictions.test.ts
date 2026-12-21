import { describe, expect, it } from 'vitest';
import { bucketForRuns, scorePrediction } from '@krikbuzz/shared';

describe('prediction buckets & scoring', () => {
  it('maps runs to correct buckets', () => {
    expect(bucketForRuns(0)).toBe('0-5');
    expect(bucketForRuns(5)).toBe('0-5');
    expect(bucketForRuns(6)).toBe('6-10');
    expect(bucketForRuns(10)).toBe('6-10');
    expect(bucketForRuns(11)).toBe('11+');
    expect(bucketForRuns(24)).toBe('11+');
  });

  it('scores all 9 matrix combinations accurately (10 exact, 3 adjacent, 0 opposite)', () => {
    // Actual 0-5 (3 runs)
    expect(scorePrediction('0-5', 3)).toBe(10);
    expect(scorePrediction('6-10', 3)).toBe(3);
    expect(scorePrediction('11+', 3)).toBe(0);

    // Actual 6-10 (8 runs)
    expect(scorePrediction('0-5', 8)).toBe(3);
    expect(scorePrediction('6-10', 8)).toBe(10);
    expect(scorePrediction('11+', 8)).toBe(3);

    // Actual 11+ (15 runs)
    expect(scorePrediction('0-5', 15)).toBe(0);
    expect(scorePrediction('6-10', 15)).toBe(3);
    expect(scorePrediction('11+', 15)).toBe(10);
  });
});
