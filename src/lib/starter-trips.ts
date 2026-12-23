import { FIRST_CATEGORIES, FIRST_DISPLAY, type Trip } from "../../shared/api"
import { t, type Lang } from "./i18n"
import { STARTERS, type Starter } from "./starter"

type Stop = { wikidata: string; name: Record<Lang, string>; at: [lat: number, lng: number]; meal?: "lunch" | "dinner" }

/** Two easy days in each place. Names and positions are from Wikidata, which the photos are found with too. */
const DAYS: Record<Starter, Stop[][]> = {
  taipei: [
    [
      { wikidata: "Q540794", name: { en: "Chiang Kai-shek Memorial Hall", zh: "中正紀念堂", es: "Memorial a Chiang Kai-shek" }, at: [25.03444, 121.52167] },
      { wikidata: "Q706761", name: { en: "Longshan Temple", zh: "艋舺龍山寺", es: "Templo Longshan" }, at: [25.03722, 121.4999] },
      { wikidata: "Q16926585", name: { en: "Ningxia Night Market", zh: "寧夏夜市", es: "Mercado nocturno de Ningxia" }, at: [25.05538, 121.5151], meal: "dinner" },
    ],
    [
      { wikidata: "Q10902996", name: { en: "Beitou Hot Spring Museum", zh: "北投溫泉博物館", es: "Museo de las Termas de Beitou" }, at: [25.13667, 121.50722] },
      { wikidata: "Q83101", name: { en: "Taipei 101", zh: "台北101", es: "Taipei 101" }, at: [25.03361, 121.56472] },
      { wikidata: "Q707622", name: { en: "Raohe Street Night Market", zh: "饒河街觀光夜市", es: "Mercado nocturno de Raohe" }, at: [25.05017, 121.57264], meal: "dinner" },
    ],
  ],
  shanghai: [
    [
      { wikidata: "Q1328025", name: { en: "Yu Garden", zh: "豫園", es: "Jardín Yuyuan" }, at: [31.22917, 121.4875] },
      { wikidata: "Q6964451", name: { en: "Nanxiang Steamed Bun Restaurant", zh: "南翔饅頭店", es: "Nanxiang Steamed Bun Restaurant" }, at: [31.22852, 121.48713], meal: "lunch" },
      { wikidata: "Q125474", name: { en: "The Bund", zh: "外灘", es: "El Bund" }, at: [31.23803, 121.48614] },
    ],
    [
      { wikidata: "Q1051293", name: { en: "Shanghai Museum", zh: "上海博物館", es: "Museo de Shanghái" }, at: [31.23028, 121.47056] },
      { wikidata: "Q1326515", name: { en: "Xintiandi", zh: "新天地", es: "Xintiandi" }, at: [31.2226, 121.47], meal: "lunch" },
      { wikidata: "Q223207", name: { en: "Oriental Pearl Tower", zh: "東方明珠塔", es: "Torre Perla Oriental" }, at: [31.24167, 121.49472] },
    ],
  ],
  porto: [
    [
      { wikidata: "Q3408689", name: { en: "Livraria Lello", zh: "萊羅書店", es: "Librería Lello" }, at: [41.14681, -8.61483] },
      { wikidata: "Q18642", name: { en: "Clérigos Church", zh: "教士教堂", es: "Iglesia de los Clérigos" }, at: [41.14587, -8.61401] },
      { wikidata: "Q3208239", name: { en: "Café Majestic", zh: "Café Majestic", es: "Café Majestic" }, at: [41.14717, -8.60655], meal: "lunch" },
    ],
    [
      { wikidata: "Q1441255", name: { en: "Porto Cathedral", zh: "波爾圖主教座堂", es: "Catedral de Oporto" }, at: [41.14282, -8.6112] },
      { wikidata: "Q1322447", name: { en: "Dom Luís I Bridge", zh: "路易一世大橋", es: "Puente Don Luis I" }, at: [41.13972, -8.60944] },
      { wikidata: "Q7322292", name: { en: "Ribeira Square", zh: "里貝拉廣場", es: "Plaza de la Ribeira" }, at: [41.1407, -8.613], meal: "dinner" },
    ],
  ],
  athens: [
    [
      { wikidata: "Q131013", name: { en: "Acropolis of Athens", zh: "雅典衛城", es: "Acrópolis de Atenas" }, at: [37.97167, 23.72611] },
      { wikidata: "Q421084", name: { en: "Acropolis Museum", zh: "衛城博物館", es: "Museo de la Acrópolis" }, at: [37.96842, 23.72847] },
      { wikidata: "Q1231816", name: { en: "Plaka", zh: "普拉卡", es: "Plaka" }, at: [37.97222, 23.73056], meal: "dinner" },
    ],
    [
      { wikidata: "Q395367", name: { en: "Ancient Agora of Athens", zh: "古雅典市集", es: "Ágora de Atenas" }, at: [37.975, 23.7225] },
      { wikidata: "Q1235440", name: { en: "Monastiraki", zh: "蒙納斯提拉奇", es: "Monastiraki" }, at: [37.97639, 23.72361], meal: "lunch" },
      { wikidata: "Q1357713", name: { en: "Mount Lycabettus", zh: "利卡維多斯山", es: "Monte Licabeto" }, at: [37.98306, 23.74694] },
    ],
  ],
  zermatt: [
    [
      { wikidata: "Q666796", name: { en: "Gornergrat", zh: "戈爾內格拉特", es: "Gornergrat" }, at: [45.98333, 7.78361] },
      { wikidata: "Q672967", name: { en: "Riffelsee", zh: "里弗爾湖", es: "Riffelsee" }, at: [45.98333, 7.76222] },
      { wikidata: "Q15251785", name: { en: "Matterhorn Museum", zh: "馬特洪峰博物館", es: "Museo del Cervino" }, at: [46.01972, 7.74611] },
    ],
    [
      { wikidata: "Q675446", name: { en: "Klein Matterhorn", zh: "小馬特洪峰", es: "Klein Matterhorn" }, at: [45.93833, 7.72972] },
      { wikidata: "Q668432", name: { en: "Schwarzsee", zh: "黑湖", es: "Schwarzsee" }, at: [45.99083, 7.70694] },
      { wikidata: "Q1416780", name: { en: "Findeln", zh: "芬德恩", es: "Findeln" }, at: [46.0125, 7.76889] },
    ],
  ],
  kyoto: [
    [
      { wikidata: "Q714828", name: { en: "Fushimi Inari-taisha", zh: "伏見稻荷大社", es: "Fushimi Inari-taisha" }, at: [34.9672, 135.77339] },
      { wikidata: "Q221716", name: { en: "Kiyomizu-dera", zh: "清水寺", es: "Kiyomizu-dera" }, at: [34.99483, 135.785] },
      { wikidata: "Q11650434", name: { en: "Nishiki Market", zh: "錦市場", es: "Mercado Nishiki" }, at: [35.00503, 135.76614], meal: "lunch" },
    ],
    [
      { wikidata: "Q270983", name: { en: "Kinkaku-ji", zh: "金閣寺", es: "Kinkaku-ji" }, at: [35.0395, 135.7285] },
      { wikidata: "Q1759226", name: { en: "Tenryū-ji", zh: "天龍寺", es: "Tenryū-ji" }, at: [35.01599, 135.67379] },
      { wikidata: "Q11561923", name: { en: "Togetsukyō Bridge", zh: "渡月橋", es: "Puente Togetsukyō" }, at: [35.01281, 135.67772] },
    ],
  ],
  rio: [
    [
      { wikidata: "Q79961", name: { en: "Christ the Redeemer", zh: "基督救世主像", es: "Cristo Redentor" }, at: [-22.95192, -43.21046] },
      { wikidata: "Q2200939", name: { en: "Escadaria Selarón", zh: "塞勒隆階梯", es: "Escalera de Selarón" }, at: [-22.91541, -43.17941] },
      { wikidata: "Q18479573", name: { en: "Confeitaria Colombo", zh: "哥倫布咖啡館", es: "Confeitaria Colombo" }, at: [-22.905, -43.17889], meal: "lunch" },
    ],
    [
      { wikidata: "Q210722", name: { en: "Sugarloaf Mountain", zh: "糖麵包山", es: "Pan de Azúcar" }, at: [-22.94944, -43.15667] },
      { wikidata: "Q202730", name: { en: "Copacabana", zh: "科帕卡巴納", es: "Copacabana" }, at: [-22.96703, -43.1807] },
      { wikidata: "Q468540", name: { en: "Ipanema", zh: "伊帕內瑪", es: "Ipanema" }, at: [-22.98382, -43.20453] },
    ],
  ],
  giza: [
    [
      { wikidata: "Q37200", name: { en: "Great Pyramid of Giza", zh: "古夫金字塔", es: "Gran Pirámide de Guiza" }, at: [29.97915, 31.13422] },
      { wikidata: "Q130958", name: { en: "Great Sphinx of Giza", zh: "獅身人面像", es: "Gran Esfinge de Guiza" }, at: [29.97527, 31.13768] },
      { wikidata: "Q2583681", name: { en: "Grand Egyptian Museum", zh: "大埃及博物館", es: "Gran Museo Egipcio" }, at: [29.99361, 31.11972] },
    ],
    [
      { wikidata: "Q192418", name: { en: "Pyramid of Djoser", zh: "左塞爾金字塔", es: "Pirámide de Zoser" }, at: [29.87111, 31.21667] },
      { wikidata: "Q201219", name: { en: "Egyptian Museum", zh: "埃及博物館", es: "Museo Egipcio" }, at: [30.04778, 31.23333] },
      { wikidata: "Q1061621", name: { en: "Khan el-Khalili", zh: "哈利利市場", es: "Jan el-Jalili" }, at: [30.0475, 31.26222] },
    ],
  ],
  agra: [
    [
      { wikidata: "Q9141", name: { en: "Taj Mahal", zh: "泰姬瑪哈陵", es: "Taj Mahal" }, at: [27.175, 78.04194] },
      { wikidata: "Q171857", name: { en: "Agra Fort", zh: "阿格拉堡", es: "Fuerte de Agra" }, at: [27.17958, 78.0213] },
      { wikidata: "Q12061618", name: { en: "Mehtab Bagh", zh: "月光花園", es: "Mehtab Bagh" }, at: [27.17972, 78.04194] },
    ],
    [
      { wikidata: "Q416646", name: { en: "Akbar's Tomb", zh: "阿克巴陵", es: "Tumba de Akbar" }, at: [27.22056, 77.95056] },
      { wikidata: "Q6127147", name: { en: "Jama Masjid", zh: "賈瑪清真寺", es: "Jama Masjid" }, at: [27.18194, 78.01611] },
      { wikidata: "Q7397570", name: { en: "Sadar Bazaar", zh: "薩達爾市集", es: "Sadar Bazaar" }, at: [27.15915, 78.00983], meal: "dinner" },
    ],
  ],
  newyork: [
    [
      { wikidata: "Q9202", name: { en: "Statue of Liberty", zh: "自由女神像", es: "Estatua de la Libertad" }, at: [40.68921, -74.04443] },
      { wikidata: "Q125006", name: { en: "Brooklyn Bridge", zh: "布魯克林大橋", es: "Puente de Brooklyn" }, at: [40.70567, -73.99633] },
      { wikidata: "Q2611788", name: { en: "Katz's Delicatessen", zh: "卡茨熟食店", es: "Katz's Delicatessen" }, at: [40.7223, -73.9874], meal: "dinner" },
    ],
    [
      { wikidata: "Q160236", name: { en: "Metropolitan Museum of Art", zh: "大都會藝術博物館", es: "Museo Metropolitano de Arte" }, at: [40.77944, -73.96333] },
      { wikidata: "Q160409", name: { en: "Central Park", zh: "中央公園", es: "Central Park" }, at: [40.7825, -73.96611] },
      { wikidata: "Q11259", name: { en: "Times Square", zh: "時報廣場", es: "Times Square" }, at: [40.7575, -73.98583] },
    ],
  ],
  banff: [
    [
      { wikidata: "Q1072342", name: { en: "Moraine Lake", zh: "夢蓮湖", es: "Lago Moraine" }, at: [51.3225, -116.18556] },
      { wikidata: "Q1367398", name: { en: "Lake Louise", zh: "路易斯湖", es: "Lago Louise" }, at: [51.41167, -116.22806] },
      { wikidata: "Q2967922", name: { en: "Chateau Lake Louise", zh: "路易斯湖城堡酒店", es: "Chateau Lake Louise" }, at: [51.4178, -116.217], meal: "lunch" },
    ],
    [
      { wikidata: "Q842987", name: { en: "Sulphur Mountain", zh: "硫磺山", es: "Montaña Sulphur" }, at: [51.12361, -115.55556] },
      { wikidata: "Q4854872", name: { en: "Banff Upper Hot Springs", zh: "班夫上溫泉", es: "Aguas termales Banff Upper" }, at: [51.1506, -115.561] },
      { wikidata: "Q37289", name: { en: "Bow Falls", zh: "弓河瀑布", es: "Cataratas Bow" }, at: [51.16797, -115.56149] },
    ],
  ],
  hanoi: [
    [
      { wikidata: "Q864770", name: { en: "Trấn Quốc Pagoda", zh: "鎮國寺", es: "Pagoda Trấn Quốc" }, at: [21.0479, 105.837] },
      { wikidata: "Q1186292", name: { en: "One Pillar Pagoda", zh: "一柱寺", es: "Pagoda del Pilar Único" }, at: [21.03588, 105.83363] },
      { wikidata: "Q1202019", name: { en: "Temple of Literature", zh: "河內文廟", es: "Templo de la Literatura" }, at: [21.02861, 105.83556] },
    ],
    [
      { wikidata: "Q1151254", name: { en: "Hoàn Kiếm Lake", zh: "還劍湖", es: "Lago Hoàn Kiếm" }, at: [21.02889, 105.8525] },
      { wikidata: "Q1923783", name: { en: "Saint Joseph Cathedral", zh: "聖若瑟主教座堂", es: "Catedral de San José" }, at: [21.0286, 105.849] },
      { wikidata: "Q1094375", name: { en: "Dong Xuan Market", zh: "同春市場", es: "Mercado Đồng Xuân" }, at: [21.03816, 105.85003], meal: "lunch" },
    ],
  ],
}

/** A trip to start from, in the language chosen now. */
export function starterTrip(to: Starter, lang: Lang): Trip {
  const now = Date.now()
  const days = DAYS[to].map((stops, i) => ({
    id: crypto.randomUUID(),
    name: `Day ${i + 1}`,
    date: "",
    stops: stops.map(({ wikidata, name, at: [lat, lng], meal }, j) => ({
      id: crypto.randomUUID(),
      name: name[lang],
      address: t(STARTERS[to]),
      lat,
      lng,
      wikidata,
      categoryId: meal ? "eat" : "destinations",
      ...(meal && { meal }),
      createdAt: now + i * 10 + j,
    })),
  }))
  return {
    categories: FIRST_CATEGORIES,
    places: days.flatMap((d) => d.stops),
    days: days.map(({ stops, ...day }) => ({ ...day, placeIds: stops.map((s) => s.id) })),
    display: { ...FIRST_DISPLAY, view: "days" },
  }
}
