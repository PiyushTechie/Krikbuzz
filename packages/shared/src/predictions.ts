import type { PredictionBucket } from './types.js';
export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;
export function bucketForRuns(runs: number): PredictionBucket {
    if (runs <= 5)
        return '0-5';
    if (runs <= 10)
        return '6-10';
    return '11+';
}
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): number {
    const actual = bucketForRuns(actualRuns);
    if (predicted === actual)
        return 10;
    const predictedIdx = PREDICTION_BUCKETS.indexOf(predicted);
    const actualIdx = PREDICTION_BUCKETS.indexOf(actual);
    if (Math.abs(predictedIdx - actualIdx) === 1)
        return 3;
    return 0;
}
