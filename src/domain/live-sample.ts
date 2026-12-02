// Keep the commenter cohort in a small check: 180 likers + up to 20 comments,
// before deduplication/author exclusion, can never exceed 200 people.
export const SAMPLE_SIZE=200 as const;
export const SAMPLE_LIKERS=180;
export const SAMPLE_LIKES_CAP_USD=0.254;
export const SAMPLE_PROFILE_CAP_USD=0.52;
export const SAMPLE_RESERVATION_YEN=700;
export function isSmallSample(value:unknown){return value===SAMPLE_SIZE;}
