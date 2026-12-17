-- Tək oyun reytinqi: düz cavablar xal gətirir, səhvlər xal aparır
-- (asan 5 düz +1 / 2 səhv −1, normal 3 / 3, çətin 2 / 4).
-- Artıq qalan düz və səhv cavablar hər səviyyə üçün ayrıca saxlanılır və növbəti oyuna keçir.
ALTER TABLE "user_ratings" ADD COLUMN "solo_progress" JSONB NOT NULL DEFAULT '{}';

-- Yarımçıq seriyalar itmir: yeni sayğaca düz cavab kimi keçir.
UPDATE "user_ratings"
SET "solo_progress" = jsonb_build_object("solo_streak_level", jsonb_build_object('right', "solo_streak", 'wrong', 0))
WHERE "solo_streak_level" IN ('easy', 'normal', 'hard') AND "solo_streak" > 0;
