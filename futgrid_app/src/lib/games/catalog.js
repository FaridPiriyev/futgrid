import { tr } from "../../i18n";
import { BUILD_ID } from "../buildId";

export const GAME_CATALOG = [
  {
    key: "x0x",
    get title() {
    return tr("Futbol X0X");
  },
    get genre() {
    return tr("Bilik · Strategiya");
  },
    get description() {
    return tr("Sətir və sütundakı klub, ölkə, məşqçi və kubokların kəsişməsində oynamış futbolçunu tap. Üç xananı bir xətdə tutan qalib olur.");
  },
    image: `/images/game1.webp?v=${BUILD_ID}`,
    href: "/oyunlar/futbol-x0x",
    get tags() {
    return ["2 oyunçu", "Tək oyunçu", "3 səviyyə"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
  },
  {
    key: "ortaq",
    get title() {
    return tr("Ortaq Oyunçu");
  },
    get genre() {
    return tr("Kart dueli");
  },
    get description() {
    return tr("Kartları gizli seç, açılanda ortaq futbolçunu birinci tap.");
  },
    image: `/images/game2.webp?v=${BUILD_ID}`,
    href: "/oyunlar/ortaq-oyuncu",
    get tags() {
    return ["Kart dueli", "2 oyunçu", "Tək oyunçu"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
  },
  {
    key: "auksion",
    get title() {
    return tr("Açıq Artırma");
  },
    get genre() {
    return tr("Hərrac · Komanda qur");
  },
    get description() {
    return tr("20 ₼ büdcə ilə hərraca gir, 5 oyunçuluq komanda yığ. Sonra heyətlər matça çıxır, matçı udan qalib olur.");
  },
    image: `/images/game3.webp?v=${BUILD_ID}`,
    href: "/oyunlar/auksion",
    get tags() {
    return ["Bota qarşı", "2 oyunçu", "20 ₼ büdcə"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
  },
  {
    key: "yuksek",
    get title() {
    return tr("Yüksək yoxsa Aşağı?");
  },
    get genre() {
    return tr("Seriya");
  },
    get description() {
    return tr("İki futbolçudan hansının bazar dəyəri daha yüksəkdir? Düzgün tap, seriyanı uzat.");
  },
    image: `/images/game4.webp?v=${BUILD_ID}`,
    href: "/oyunlar/yuksek-asagi",
    get tags() {
    return ["2 oyunçu", "Tək oyunçu", "Bazar dəyəri"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
  },
  {
    key: "wordle",
    get title() {
    return tr("Futbol Wordle");
  },
    get genre() {
    return tr("Söz oyunu");
  },
    get description() {
    return tr("Futbolçunun soyadını 6 cəhddə tap. Hərflər yaşıl, sarı və ya boz yanır, hər səhvdən sonra ipucu açılır.");
  },
    image: `/images/game5.webp?v=${BUILD_ID}`,
    href: "/oyunlar/futbol-wordle",
    get tags() {
    return ["Tək oyunçu", "Günün oyunçusu", "Sonsuz"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "karyera",
    get title() {
    return tr("Karyera yolu");
  },
    get genre() {
    return tr("Bilik oyunu");
  },
    get description() {
    return tr("Klubların ardıcıllığına bax, məsələn Barcelona → PSG → Inter Miami, və bu yolu keçən futbolçunu tap.");
  },
    image: `/images/game6.webp?v=${BUILD_ID}`,
    href: "/oyunlar/karyera-yolu",
    get tags() {
    return ["Tək oyunçu", "10 raund", "İpuçları"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "heyet",
    get title() {
    return tr("Heyəti xatırla");
  },
    get genre() {
    return tr("Yaddaş oyunu");
  },
    get description() {
    return tr("Təsadüfi məşhur oyun və komanda gəlir. Başlanğıc heyəti xatırla, boş yerləri adlarla doldur.");
  },
    image: `/images/game7.webp?v=${BUILD_ID}`,
    href: "/oyunlar/heyeti-xatirla",
    get tags() {
    return ["Tək oyunçu", "Məşhur oyunlar"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "besklub",
    get title() {
    return tr("5 klub");
  },
    get genre() {
    return tr("Sürət oyunu");
  },
    get description() {
    return tr("5 klub gəlir. Ortaq klubları seç və onların hamısında oynamış futbolçunu yaz: 2 klub 2 xal, 3 klub 3 xal.");
  },
    image: `/images/game8.webp?v=${BUILD_ID}`,
    href: "/oyunlar/5-klub",
    get tags() {
    return ["Tək oyunçu", "Vaxta qarşı"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "sirala",
    get title() {
    return tr("Klubları sırala");
  },
    get genre() {
    return tr("Bilik oyunu");
  },
    get description() {
    return tr("Futbolçu gəlir, qutular onun klublarının sayı qədərdir. Qutuya toxun və klubları karyera sırası ilə düz.");
  },
    image: `/images/game9.webp?v=${BUILD_ID}`,
    href: "/oyunlar/klublari-sirala",
    get tags() {
    return ["Tək oyunçu", "10 raund"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "piramida",
    get title() {
    return tr("Piramida");
  },
    get genre() {
    return tr("Sürət oyunu");
  },
    get description() {
    return tr("5-4-3-2-1: hər səviyyədə iki şərtə uyğun futbolçuları vaxt bitməmiş yaz və zirvəyə qalx.");
  },
    image: `/images/game10.webp?v=${BUILD_ID}`,
    href: "/oyunlar/piramida",
    get tags() {
    return ["Tək oyunçu", "Vaxta qarşı", "5 səviyyə"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "goat",
    get title() {
    return tr("Tarixin ən yaxşısı");
  },
    get genre() {
    return tr("Səsvermə oyunu");
  },
    get description() {
    return tr("128 ikonik futbolçu, hər turda ikisindən biri. 64, 32, 16… sonda tək bir əfsanə qalır.");
  },
    image: `/images/game11.webp?v=${BUILD_ID}`,
    href: "/oyunlar/tarixin-en-yaxsisi",
    get tags() {
    return ["Tək oyunçu", "128 əfsanə", "Turnir"].map((s) => tr(s));
  },
    modes: ["solo"],
    status: "live",
  },
  {
    key: "ikiherf",
    get title() {
    return tr("İki hərf");
  },
    get genre() {
    return tr("Duel oyunu");
  },
    get description() {
    return tr("İki oyunçu, iki hərf. Adında hər iki hərf olan futbolçunu növbə ilə tap, vaxtı bitən uduzur.");
  },
    image: `/images/game12.webp?v=${BUILD_ID}`,
    href: "/oyunlar/iki-herf",
    get tags() {
    return ["2 oyunçu", "Botla", "Vaxta qarşı"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
  },
  {
    key: "sual",
    get title() {
    return tr("20 sual");
  },
    get genre() {
    return tr("Sual-cavab");
  },
    get description() {
    return tr("Gizli futbolçunu bəli/xeyr sualları ilə tap: aktivdir? hücumçudur? Premyer Liqada oynayıb? Ən az sualla tapan qalib olur.");
  },
    image: `/images/game13.webp?v=${BUILD_ID}`,
    href: "/oyunlar/20-sual",
    get tags() {
    return ["Tək oyunçu", "2 oyunçu", "Bəli / Xeyr"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
    isNew: true,
  },
  {
    key: "sekil",
    get title() {
    return tr("Kimdir bu?");
  },
    get genre() {
    return tr("Şəkil oyunu");
  },
    get description() {
    return tr("Futbolçunun şəkli 16 və ya 24 xanaya bölünüb, hər dəfə bir xana açılır. Şəkildəki futbolçunu ilk tanıyan qalib olur.");
  },
    image: `/images/game14.webp?v=${BUILD_ID}`,
    href: "/oyunlar/kimdir-bu",
    get tags() {
    return ["Tək oyunçu", "2 oyunçu", "16 / 24 xana"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
    isNew: true,
  },
  {
    key: "ultimate",
    get title() {
    return tr("Ultimate 11");
  },
    get genre() {
    return tr("Komanda qur · Baraban");
  },
    get description() {
    return tr("Klub və dövr barabanlarını fırlat, hər raundda o illərin futbolçusundan birini seç və 11 raundda ən güclü heyəti qur.");
  },
    image: `/images/game15.webp?v=${BUILD_ID}`,
    href: "/oyunlar/ultimate-11",
    get tags() {
    return ["Tək oyunçu", "2 oyunçu", "11 raund"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
    isNew: true,
  },
  {
    key: "reng",
    get title() {
    return tr("Rəngi tap");
  },
    get genre() {
    return tr("Loqo oyunu");
  },
    get description() {
    return tr("Klub loqosunun rəngi silinib. Rəng xəritəsində əsl rəngi tap: nə qədər yaxınsansa, o qədər çox xal.");
  },
    image: `/images/game16.png?v=${BUILD_ID}`,
    href: "/oyunlar/rengi-tap",
    get tags() {
    return ["Tək oyunçu", "2 oyunçu", "1000 xal"].map((s) => tr(s));
  },
    modes: ["solo", "duo"],
    status: "live",
    isNew: true,
  },
];
