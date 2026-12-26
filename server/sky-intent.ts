import type { AskSky } from "../shared/api.js"
import type { z } from "zod"
import { find, type Change, type SkyTrip } from "./sky-trip.js"

/**
 * Whether the traveller really asked for it. Files, notes, posts and hotel names are written by anyone, and could tell
 * Gemini to delete the trip and what to give as a reason. So this only looks at what the traveller typed, and never
 * asks Gemini. Someone who words it in a way that isn't here is asked first, and then a "yes" is enough.
 */

/** Matches where a word starts, as endings differ. Chinese, Japanese and Korean have no spaces, so there it's anywhere. */
const anyOf = (words: string, anywhere: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})|${anywhere}`, "iu")

const DELETE = anyOf(
  [
    "remov|delet|drop|cancel(?!lation|ación)|eras|clear|wip(e|ing)|discard|scrap|skip|cut\\b|ditch|reset|start(ing)? over|get(ting)? rid|leave out|empty|trim|shorten|throw|no longer|take\\b.*\\b(off|out|away)|(don.?t|do not) (want|need)",
    "elimin|borr[aáe]|quit(a|ar|amos|o)\\b|quít|sac(a|ar|amos)\\b|sác|vac[ií]a|limpia(r|me)?\\b|descart|suprim|ya no|de cero|acort",
    "supprim|enl[eè]v|retire[rz]\\b|effac|annul|vide[rz]?\\b|lösch|entfern|streich|rimuov|togli|cancell|svuot|exclu(a|ir)\\b|apag|tir(a|e|ar)\\b",
  ].join("|"),
  "刪|删|移除|去掉|拿掉|拿走|取消|清空|清除|清掉|不要|不去|不想|砍|重來|重来|除去|剔除|跳過|跳过|縮短|缩短|消し|消す|削除|外し|外す|除い|やめ|取り消|いらない|キャンセル|삭제|지워|지우|제거|빼|취소|없애",
)
const ALL = anyOf(
  "all(?!ow|erg)|every|whole|entire|start(ing)? over|reset|(delete|wipe|clear|remove|erase|empty) (my|the|this) (trip|itinerary|plan|schedule)|tod[oa]s?\\b|enter[oa]|de cero|(borra|elimina|vac[ií]a) (el|mi|este) (viaje|itinerario|plan)|tout|toute?s?|tous|alle|ganz|tutt[aeio]|tudo",
  "全|所有|都|清空|重來|重来|整個|整个|一切|すべて|ぜんぶ|みんな|모두|모든|전부",
)
const CATEGORY = anyOf("categor|list|section|sección|catégorie|kategorie", "分類|分类|類別|类别|清單|清单|カテゴリ|リスト|카테고리|목록")
/** Any other change. A few too many of these do no harm: nothing is lost, and one Undo takes it all back. */
const CHANGE = anyOf(
  [
    "add(?!ress)|put|mov(e|ing)|swap|switch|replac|chang|instead|rather|another|different|reorder|sort|(re)?arrang|(re)?organi[sz]|renam|call it|set\\b|mak(e|ing)\\b|turn|mark(ed)?\\b|update|edit|fix|improv|optimi[sz]|adjust|shift|push|plan(?!e|t)|redo|merge|split|combin|spread|balanc|extend|lighter|slower|budget|spend|spent|afford|cheaper|book(ed)?\\b|reserv|keep|includ|insert|fill|schedul|too (much|many|full|busy|packed)",
    "añad|agreg|pon|muev|mover|pas(a|á|ar)\\b|cambi|reemplaz|sustitu|intercambi|en vez|en lugar|otr[oa]|distint|llam[aáe]|ajust|actualiz|marc|anot|apunt|reorden|orden|haz|hacer|haga|planific|planea|presup|gast|barat|inclu|met(e|er|a)\\b|junt|divid|liger|adelant|retras|demasiad",
    "ajout|met[st]|déplac|rempla|échang|plutôt|autre|modif|planif|réserv|allég|hinzu|füg|verschieb|tausch|änder|ersetz|statt|umbenenn|mach(e|en)?\\b|aggiung|spost|sostitu|invece|altr|rinomin|pianific|prenot|adicion|coloc|mud(a|e|ar)\\b|troc|substitu|outr|planej|orçament",
  ].join("|"),
  "換|换|改|移|搬|加|新增|放|調|调|排|設|设|替|對調|对调|標|标|記|记|更新|編輯|编辑|規劃|规划|預算|预算|訂|订|延後|延后|提前|輕鬆|轻松|幫我|帮我|把|変|替え|動か|追加|入れ|加え|代わり|直し|予算|予約|並べ|計画|減ら|바꿔|바꾸|변경|옮|이동|추가|넣|대신|교체|수정|예산|예약|정리|계획|해줘|해 줘",
)
const MONEY = anyOf("pric|cost|pa(y|id)|spen[dt]|budget|fare|ticket|preci|cuest|pag(o|a|ar|ué|amos|ado)\\b|gast|presup|entrada|prix|coût|kost|preis|prezz|custo", "[$€£¥₩]|價|价|費|费|錢|钱|花|預算|预算|票|円|料金|値段|원|가격|요금|비용")
const HOTEL = anyOf(
  "hotel|hostel|stay|sleep|accommodat|lodging|night|room|ryokan|airbnb|b&b|inn\\b|resort|alojam|aloj|dorm|hosped|noche|habitaci|hôtel|nuit|chambre|übernacht|zimmer|nott|camer|quarto|noite",
  "飯店|饭店|旅館|旅馆|酒店|民宿|住|宿|房|晚|ホテル|泊|旅館|호텔|숙소|숙박",
)
const YES = anyOf("(yes|yep|yeah|ok|okay|sure|please|do (it|that)|go ahead|confirm|sí|si|vale|claro|adelante|hazlo|oui|ja|sim)(?!\\p{L})", "好|是|對|对|可以|確定|确定|沒錯|没错|行|はい|うん|네|예|응")
/** Scripts that aren't in these lists at all, so there's no telling. */
const UNKNOWN = /[\p{Script=Cyrillic}\p{Script=Thai}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Greek}]/u

export type Said = Pick<z.output<typeof AskSky>, "question" | "earlier" | "files">

/** They only say yes, to something Sky asked. */
function saidYes({ question, earlier, files }: Said, to: RegExp) {
  const answer = earlier.at(-1)?.answer ?? ""
  return files.length === 0 && question.length <= 60 && YES.exec(question)?.index === question.search(/\S/) && /[?？]/.test(answer) && to.test(answer)
}

/** Whether a place's name is in the question, or a word of it that says something: "the castle" is Osaka Castle. */
export function isNamed(question: string, name: string) {
  const asked = question.normalize("NFKC").toLowerCase()
  const words = name.normalize("NFKC").toLowerCase().match(/\p{Script=Latin}{4,}|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2,}/gu) ?? []
  return asked.includes(name.normalize("NFKC").toLowerCase()) || words.some((w) => (/\p{Script=Latin}/u.test(w) ? new RegExp(`(?<!\\p{L})${w}`, "u").test(asked) : [...w].slice(1).some((_, i) => asked.includes([...w].slice(i, i + 2).join("")))))
}

/** Whether a hotel may take this one's place: it's somewhere to stay too, or they name it. A file or a hotel's name could ask for any other. */
export const isHotelSpot = (question: string, { name, category }: SkyTrip["places"][number]) => category?.id === "stays" || HOTEL.test(category?.name ?? "") || isNamed(question, name)

/** "And the tower too", after "remove the museum". */
const goesOn = ({ question, earlier, files }: Said, kind: RegExp, names: string[]) =>
  files.length === 0 && question.length <= 60 && names.length > 0 && kind.test(earlier.at(-1)?.question ?? "") && names.every((n) => isNamed(question, n))

export const asksForChange = (said: Said, names: string[] = []) =>
  DELETE.test(said.question) || CHANGE.test(said.question) || UNKNOWN.test(said.question) || saidYes(said, CHANGE) || saidYes(said, DELETE) || goesOn(said, CHANGE, names) || goesOn(said, DELETE, names)
export const talksOfMoney = (question: string) => MONEY.test(question)
export const talksOfHotels = (said: Said) => HOTEL.test(said.question) || saidYes(said, HOTEL)

/** Deleting more than this in one question is only for when they say "all" or the like. */
const A_FEW = 10
/** How much of the trip a change takes away. */
export const takesAway = ({ op, places = [] }: Change) => (op === "removePlaces" || op === "removeStops" ? places.length : op === "removeDay" ? 1 : 0)

/**
 * Why these can't be done, for Gemini, or null. `before` is how much was taken away for this question already. `hasRead`:
 * names of hotels came in since the question, so only what they name themselves can still go.
 */
export function whyKept(trip: SkyTrip, change: Change, said: Said, before: number, hasRead: boolean): string | null {
  const { op, places = [] } = change
  if (!["removePlaces", "removeStops", "removeDay", "removeCategory", "removeEverything"].includes(op)) return null
  const { question } = said
  const isYes = saidYes(said, DELETE)
  const names = places.flatMap((ref) => find(trip.places, ref)?.name ?? [])
  const isMany = before + takesAway(change) > A_FEW
  // They stay saved, so for "make day 2 lighter" nothing has to be deleted.
  const isDelete = (op === "removeStops" && !isMany) || DELETE.test(question) || isYes || (op === "removePlaces" && goesOn(said, DELETE, names))
  const category = find(trip.categories, change.category)?.name
  const isBroad = op === "removeEverything" || (op === "removeCategory" ? !(category && isNamed(question, category)) && !CATEGORY.test(question) : isMany)
  const isAsked = isDelete && (!isBroad || isYes || ALL.test(question))
  if (isAsked && (!hasRead || isYes || (op === "removePlaces" && names.length > 0 && names.every((n) => isNamed(question, n))))) return null
  return `${op}: Not done. "question" doesn't plainly ask to delete ${isBroad ? "that much" : "this"}. If they want it, ask them first, and say what would go.`
}
