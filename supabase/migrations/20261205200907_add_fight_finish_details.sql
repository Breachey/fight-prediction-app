ALTER TABLE public.fight_results
  ADD COLUMN finish_method text CHECK (char_length(btrim(finish_method)) BETWEEN 1 AND 80),
  ADD COLUMN finish_round smallint CHECK (finish_round > 0);
