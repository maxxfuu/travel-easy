/**
 * An example photo of each dish, from Wikimedia Commons, with the credit its licence asks for.
 * Each was checked by eye to show the dish as it's served, so do the same when adding one.
 */
export type DishPhoto = { image: string; credit: string }

export const DISH_PHOTOS: Record<string, DishPhoto> = {
  "Burgers": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/RedDot_Burger.jpg/500px-RedDot_Burger.jpg",
    credit: "Hongreddotbrewhouse · CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Coffee": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Latte_and_dark_coffee.jpg/500px-Latte_and_dark_coffee.jpg",
    credit: "Bex Walton · CC BY 2.0 · Wikimedia Commons",
  },
  "Crab": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Boiled_crab_%2810962860075%29.jpg/500px-Boiled_crab_%2810962860075%29.jpg",
    credit: "pelican · CC BY-SA 2.0 · Wikimedia Commons",
  },
  "Croissants": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Croissant-Petr_Kratochvil.jpg/500px-Croissant-Petr_Kratochvil.jpg",
    credit: "Petr Kratochvil · CC0 · Wikimedia Commons",
  },
  "Curry": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Beef_curry_rice_003.jpg/500px-Beef_curry_rice_003.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Dango": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Mitarashi_dango_by_denver935.jpg/500px-Mitarashi_dango_by_denver935.jpg",
    credit: "denver935 · CC BY 2.0 · Wikimedia Commons",
  },
  "Gyoza": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/%E5%8F%B0%E7%81%A3%E5%8D%97%E6%8A%95%E8%8D%89%E5%B1%AF%E6%B0%B4%E9%A4%83Nantou%2C_Taiwan_Caotun_dumplings.jpg/500px-%E5%8F%B0%E7%81%A3%E5%8D%97%E6%8A%95%E8%8D%89%E5%B1%AF%E6%B0%B4%E9%A4%83Nantou%2C_Taiwan_Caotun_dumplings.jpg",
    credit: "Yeepunchmen · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Gyudon": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Gyuu-don_001.jpg/500px-Gyuu-don_001.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Hamburg steak": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Hamburg-Steak.jpg/500px-Hamburg-Steak.jpg",
    credit: "MaedaAkihiko · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Hiyashi chuka": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Hiyashi_chuka_by_woinary_at_551_Horai_in_Osaka_Intl_Airport.jpg/500px-Hiyashi_chuka_by_woinary_at_551_Horai_in_Osaka_Intl_Airport.jpg",
    credit: "woinary · CC BY-SA 2.0 · Wikimedia Commons",
  },
  "Ice cream": {
    image: "https://upload.wikimedia.org/wikipedia/commons/f/f3/Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg",
    credit: "Steven Depolo · CC BY 2.0 · Wikimedia Commons",
  },
  "Kaiseki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Jisaku_Kaiseki_Ryori_01.jpg/500px-Jisaku_Kaiseki_Ryori_01.jpg",
    credit: "CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Kakigori": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Macha_kakigori_snow_cone.jpg/500px-Macha_kakigori_snow_cone.jpg",
    credit: "CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Karaage": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Chicken_karaage_003.jpg/500px-Chicken_karaage_003.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Katsu curry": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/%E3%81%A8%E3%82%93%E3%81%8B%E3%82%89%E4%BA%AD_%E6%AD%A6%E8%94%B5%E9%87%8E%E3%83%96%E3%83%A9%E3%83%83%E3%82%AF%E3%81%8B%E3%81%A4%E3%82%AB%E3%83%AC%E3%83%BC_-_1.jpg/500px-%E3%81%A8%E3%82%93%E3%81%8B%E3%82%89%E4%BA%AD_%E6%AD%A6%E8%94%B5%E9%87%8E%E3%83%96%E3%83%A9%E3%83%83%E3%82%AF%E3%81%8B%E3%81%A4%E3%82%AB%E3%83%AC%E3%83%BC_-_1.jpg",
    credit: "Kyu3a · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Katsudon": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Katsudon_001.jpg/500px-Katsudon_001.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Kushikatsu": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/KushikatsuDaruma01.jpg/500px-KushikatsuDaruma01.jpg",
    credit: "Aiko99ann · CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Matcha": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/72/Powderedgreentea.jpg/500px-Powderedgreentea.jpg",
    credit: "CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Melonpan": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Melonpan_on_the_plastic_bag.jpg/500px-Melonpan_on_the_plastic_bag.jpg",
    credit: "Kyu3a · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Mochi": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Made_in_Hawaii_Foods%27_Fresh_Strawberry_Mochi_%2815680531514%29.jpg/500px-Made_in_Hawaii_Foods%27_Fresh_Strawberry_Mochi_%2815680531514%29.jpg",
    credit: "Arnold Gatilao · CC BY 2.0 · Wikimedia Commons",
  },
  "Monjayaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Monjayaki_Before.JPG/500px-Monjayaki_Before.JPG",
    credit: "Jpatokal · CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Motsunabe": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/Motsunabe.jpg/500px-Motsunabe.jpg",
    credit: "w:ja:利用者:Hykw-a4 · CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Oden": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Yataioden.jpg/500px-Yataioden.jpg",
    credit: "Hykw-a4 · CC BY-SA 3.0 · Wikimedia Commons",
  },
  "Okonomiyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Okonomiyaki_001.jpg/500px-Okonomiyaki_001.jpg",
    credit: "ume-y · CC BY 2.0 · Wikimedia Commons",
  },
  "Omurice": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Omurice_by_Taimeiken.jpg/500px-Omurice_by_Taimeiken.jpg",
    credit: "Kanesue · CC BY 2.0 · Wikimedia Commons",
  },
  "Onigiri": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/%E5%B0%8F%E6%96%99%E7%90%86%E3%83%90%E3%83%AB%E3%81%95%E3%81%8F%E3%82%89_%E7%89%B9%E8%A3%BD%E3%81%8A%E3%81%AB%E3%81%8E%E3%82%8A.jpg/500px-%E5%B0%8F%E6%96%99%E7%90%86%E3%83%90%E3%83%AB%E3%81%95%E3%81%8F%E3%82%89_%E7%89%B9%E8%A3%BD%E3%81%8A%E3%81%AB%E3%81%8E%E3%82%8A.jpg",
    credit: "脇山航 · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Oyakodon": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Oyakodon_003.jpg/500px-Oyakodon_003.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Oysters": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Chargrilled_oysters.jpg/500px-Chargrilled_oysters.jpg",
    credit: "DJC1970 · Public domain · Wikimedia Commons",
  },
  "Pancakes": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg/500px-Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg",
    credit: "Mae Mu · CC0 · Wikimedia Commons",
  },
  "Parfait": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Matcha_parfait_at_dessert_parlour_in_Brisbane.jpg/500px-Matcha_parfait_at_dessert_parlour_in_Brisbane.jpg",
    credit: "Misaochan2 · CC BY 4.0 · Wikimedia Commons",
  },
  "Pasta": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/-2019-01-28_Spaghetti_carbonara%2C_Cromer.JPG/500px--2019-01-28_Spaghetti_carbonara%2C_Cromer.JPG",
    credit: "Kolforn (Kolforn) · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Pizza": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Pizza-3007395.jpg/500px-Pizza-3007395.jpg",
    credit: "igorovsyannykov · CC0 · Wikimedia Commons",
  },
  "Ramen": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Shoyu_Ramen%EF%BC%88Tokyo_Ramen%EF%BC%89_-_01.jpg/500px-Shoyu_Ramen%EF%BC%88Tokyo_Ramen%EF%BC%89_-_01.jpg",
    credit: "Quercus acuta · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Sandwiches": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Bacon%2C_lettuce%2C_tomato%2C_and_avocado.jpg/500px-Bacon%2C_lettuce%2C_tomato%2C_and_avocado.jpg",
    credit: "Jami430 · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Sashimi": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/241109_Shigaraki_ware_Koga_Shiga_pref_Japan01s3.jpg/500px-241109_Shigaraki_ware_Koga_Shiga_pref_Japan01s3.jpg",
    credit: "663highland · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Shabu-shabu": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Shabu-shabu-01.jpg/500px-Shabu-shabu-01.jpg",
    credit: "jimg944 · CC BY 2.0 · Wikimedia Commons",
  },
  "Soba": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/%E4%B8%80%E8%88%AC%E7%9A%84%E3%81%AA%E3%81%96%E3%82%8B%E8%95%8E%E9%BA%A6.jpg/500px-%E4%B8%80%E8%88%AC%E7%9A%84%E3%81%AA%E3%81%96%E3%82%8B%E8%95%8E%E9%BA%A6.jpg",
    credit: "加茂川の民2 · CC0 · Wikimedia Commons",
  },
  "Steak": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Steak_with_shitaki_mushrooms.jpg/500px-Steak_with_shitaki_mushrooms.jpg",
    credit: "Jon Sullivan · Public domain · Wikimedia Commons",
  },
  "Sukiyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Sukiyaki_01.jpg/500px-Sukiyaki_01.jpg",
    credit: "ajari · CC BY 2.0 · Wikimedia Commons",
  },
  "Sushi": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/Sushi_platter.jpg/500px-Sushi_platter.jpg",
    credit: "chidorian · CC BY-SA 2.0 · Wikimedia Commons",
  },
  "Tacos": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/001_Tacos_de_carnitas%2C_carne_asada_y_al_pastor.jpg/500px-001_Tacos_de_carnitas%2C_carne_asada_y_al_pastor.jpg",
    credit: "Larry Miller · CC BY-SA 2.0 · Wikimedia Commons",
  },
  "Taiyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Taiyaki_003.jpg/500px-Taiyaki_003.jpg",
    credit: "Ocdp · CC0 · Wikimedia Commons",
  },
  "Takoyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/%E3%82%BD%E3%83%BC%E3%82%B9%E3%81%A8%E3%83%9D%E3%83%B3%E9%85%A2%E3%81%AE%E3%81%9F%E3%81%93%E7%84%BC%E3%81%8D.jpg/500px-%E3%82%BD%E3%83%BC%E3%82%B9%E3%81%A8%E3%83%9D%E3%83%B3%E9%85%A2%E3%81%AE%E3%81%9F%E3%81%93%E7%84%BC%E3%81%8D.jpg",
    credit: "加茂川の民 · CC0 · Wikimedia Commons",
  },
  "Tamagoyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/%E9%B3%A5%E7%84%BC%E3%81%8D%E5%B1%85%E9%85%92%E5%B1%8B_%2839394233682%29.jpg/500px-%E9%B3%A5%E7%84%BC%E3%81%8D%E5%B1%85%E9%85%92%E5%B1%8B_%2839394233682%29.jpg",
    credit: "極地狐 · CC BY 2.0 · Wikimedia Commons",
  },
  "Tempura": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Tempura_01.jpg/500px-Tempura_01.jpg",
    credit: "Yaco* · CC BY 2.0 · Wikimedia Commons",
  },
  "Teppanyaki": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Benihana_dinner.jpg/500px-Benihana_dinner.jpg",
    credit: "Larry D. Moore · CC BY 4.0 · Wikimedia Commons",
  },
  "Tonkatsu": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/%22Amai-Yuwaku%22_Special_Loin_Pork_Cutlet1.jpg/500px-%22Amai-Yuwaku%22_Special_Loin_Pork_Cutlet1.jpg",
    credit: "ＫｏＺ · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Tonkotsu ramen": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Tonkotsu_ramen.JPG/500px-Tonkotsu_ramen.JPG",
    credit: "Schellack · Public domain · Wikimedia Commons",
  },
  "Tsukemen": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/%E4%BA%AC%E9%83%BD%E9%A7%85%E4%BB%98%E8%BF%91%E3%81%AE%E3%81%A4%E3%81%91%E9%BA%BA.jpg/500px-%E4%BA%AC%E9%83%BD%E9%A7%85%E4%BB%98%E8%BF%91%E3%81%AE%E3%81%A4%E3%81%91%E9%BA%BA.jpg",
    credit: "加茂川の民2 · CC0 · Wikimedia Commons",
  },
  "Udon": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/%E9%B6%8F%E5%A4%A9%E3%81%AE%E3%81%86%E3%81%A9%E3%82%93.jpg/500px-%E9%B6%8F%E5%A4%A9%E3%81%AE%E3%81%86%E3%81%A9%E3%82%93.jpg",
    credit: "加茂川の民 · CC0 · Wikimedia Commons",
  },
  "Unadon": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Tokyo_Chikuyotei_Unadon01s2100.jpg/500px-Tokyo_Chikuyotei_Unadon01s2100.jpg",
    credit: "663highland · CC BY 2.5 · Wikimedia Commons",
  },
  "Wagyu": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/JP-28_Kobe_Kobe-Beef.jpg/500px-JP-28_Kobe_Kobe-Beef.jpg",
    credit: "Jiashiang Wang New Jersey, US https://www.flickr.c · CC BY 2.0 · Wikimedia Commons",
  },
  "Yakiniku": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Yakiniku_002.jpg/500px-Yakiniku_002.jpg",
    credit: "Jonathan Lin · CC BY-SA 2.0 · Wikimedia Commons",
  },
  "Yakisoba": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Yakisoba_-_01.jpg/500px-Yakisoba_-_01.jpg",
    credit: "Quercus acuta · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Yakitori": {
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Cooking_yakitori.jpg/500px-Cooking_yakitori.jpg",
    credit: "竹麦魚(Searobin) · CC BY-SA 3.0 · Wikimedia Commons",
  },
}
