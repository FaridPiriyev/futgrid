-- Bota qarşı reytinq: ardıcıl düzgün cavab seriyası (asan 4, normal 3, çətin 2 = +1).
-- Yarımçıq seriya növbəti oyuna keçir, buna görə hər oyun üçün saxlanılır.
ALTER TABLE "user_ratings" ADD COLUMN "solo_streak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "user_ratings" ADD COLUMN "solo_streak_level" TEXT;
