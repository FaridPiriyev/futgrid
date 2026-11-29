import { Crown, Flame, Gem, Map as MapIcon, Medal, Sparkles, Star, Swords, Target, Trophy, Users, Zap, Award } from "lucide-react";
import { tr } from "../i18n";

/** Display data for the achievement keys computed by the API. */
export const ACHIEVEMENTS = {
  first_win: { Icon: Star, tone: "from-yellow to-orange-400", title: () => tr("İlk qələbə"), text: () => tr("İstənilən oyunda ilk qələbəni qazan"), how: () => tr("Hesabına daxil ol və istənilən oyunu qazan: bota qarşı tək oyun da, onlayn duel də sayılır.") },
  games_10: { Icon: Zap, tone: "from-sky-400 to-accent", title: () => tr("Isınma"), text: () => tr("10 oyun oyna"), how: () => tr("Hesabla 10 oyun bitir. Tək oyunlar və duellər birlikdə sayılır.") },
  games_100: { Icon: Award, tone: "from-accent to-violet-500", title: () => tr("Veteran"), text: () => tr("100 oyun oyna"), how: () => tr("Hesabla 100 oyun bitir. Tək oyunlar və duellər birlikdə sayılır.") },
  duel_first: { Icon: Swords, tone: "from-rose-400 to-orange-400", title: () => tr("İlk duel qələbəsi"), text: () => tr("Onlayn duel qazan"), how: () => tr("Oyunda “Rəqib tap” düyməsi ilə təsadüfi rəqiblə və ya dostunla onlayn duel oyna və qalib gəl.") },
  duel_10: { Icon: Swords, tone: "from-rose-500 to-red-600", title: () => tr("Duelçi"), text: () => tr("10 onlayn duel qazan"), how: () => tr("Onlayn duellərdə (təsadüfi rəqiblə və ya dostla) ümumilikdə 10 qələbə qazan.") },
  duel_50: { Icon: Crown, tone: "from-yellow to-rose-500", title: () => tr("Arena kralı"), text: () => tr("50 onlayn duel qazan"), how: () => tr("Onlayn duellərdə ümumilikdə 50 qələbə qazan.") },
  streak_7: { Icon: Flame, tone: "from-orange-400 to-red-500", title: () => tr("Odlu həftə"), text: () => tr("Günlük oyunu 7 gün ardıcıl oyna"), how: () => tr("Futbol Wordle və ya Futbol X0X-da günün tapmacasını 7 gün dalbadal həll et. Bir gün buraxsan, sayğac sıfırdan başlayır.") },
  hard_win: { Icon: Target, tone: "from-emerald-400 to-teal-600", title: () => tr("Çətinə meydan oxu"), text: () => tr("Çətin səviyyədə qalib gəl"), how: () => tr("Çətinlik seçimi olan oyunda “Çətin” səviyyəni seç və oyunu ən azı 80% nəticə ilə bitir.") },
  perfect_5: { Icon: Sparkles, tone: "from-fuchsia-400 to-violet-600", title: () => tr("Mükəmməl"), text: () => tr("5 oyunu 100% nəticə ilə bitir"), how: () => tr("5 oyunu səhvsiz, tam nəticə ilə bitir: bütün cavablar düz olmalıdır.") },
  explorer: { Icon: MapIcon, tone: "from-lime-400 to-emerald-500", title: () => tr("Kəşfiyyatçı"), text: () => tr("8 fərqli oyun oyna"), how: () => tr("8 fərqli oyunu hesabla ən azı bir dəfə oyna.") },
  social_5: { Icon: Users, tone: "from-sky-400 to-cyan-500", title: () => tr("Komanda ruhu"), text: () => tr("5 dost əlavə et"), how: () => tr("5 nəfərə dostluq istəyi göndər. Onlar qəbul edəndə sayılır. Sağ altdakı “Dostlar” panelindən istifadəçi adı ilə əlavə edə bilərsən.") },
  silver: { Icon: Medal, tone: "from-slate-300 to-slate-500", title: () => tr("Gümüş liqa"), text: () => tr("Ümumi reytinqi 1100-ə çatdır"), how: () => tr("Oyunlarda qalib gələrək ümumi reytinqini 1100-ə qaldır. Çətin səviyyə və güclü rəqiblər daha çox xal verir.") },
  gold: { Icon: Gem, tone: "from-yellow to-amber-500", title: () => tr("Qızıl liqa"), text: () => tr("Ümumi reytinqi 1250-yə çatdır"), how: () => tr("Ümumi reytinqini 1250-yə qaldır. Duellərdə özündən güclü rəqibi udmaq ən çox xal gətirir.") },
};

export const achievementInfo = (key) => ACHIEVEMENTS[key] ?? { Icon: Trophy, tone: "from-accent to-accent", title: () => key, text: () => "", how: () => "" };

/** Ask the watcher to re-check the signed-in user's achievements (after a game ends). */
export function checkAchievements() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("fg:check-achievements"));
}
