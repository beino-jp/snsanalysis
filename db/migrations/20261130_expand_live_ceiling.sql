BEGIN;
ALTER TABLE public.live_analyses
  DROP CONSTRAINT IF EXISTS live_analyses_ceiling_yen_check;
ALTER TABLE public.live_analyses
  ADD CONSTRAINT live_analyses_ceiling_yen_check
  CHECK (ceiling_yen BETWEEN 1 AND 3000);
COMMIT;
