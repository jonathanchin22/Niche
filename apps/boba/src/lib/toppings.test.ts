import assert from "node:assert/strict"
import { test } from "node:test"
import { COMMON_TOPPINGS, MAX_SHOP_TOPPINGS, MAX_TOPPING_LENGTH, buildShopMenu, shownToppings, toToppings, toppingsIn } from "./toppings.ts"

const SAME: Record<string, string[]> = {
  "classic boba": ["boba", "Bobas", "pearls", "tapioca", "tapioca pearls", "black pearls", "mini boba", "honey boba"],
  "crystal boba": ["Crystal Bobas", "crystal pearl", "agar boba", "white pearls", "konjac ball"],
  "brown sugar boba": ["tiger pearls", "brown-sugar boba", "Brown Sugar Pearls", "black sugar boba"],
  "popping boba": ["mango popping boba", "popping pearls", "bursting boba"],
  "cheese foam": ["cheese foam", "Cheese Cap", "salted cheese foam", "sea salt cheese foam", "milk cap"],
  "sea salt cream": ["sea cream", "sea salt foam", "salted cream"],
  "pudding": ["egg pudding", "Puddings", "custard pudding"],
  "tapiochi": ["barley tapiochi", "Tapiochi"],
  "creme brulee": ["crème brûlée"],
  "oreo crumbs": ["oreo", "Oreos", "cookie crumbs"],
}

for (const [id, spellings] of Object.entries(SAME)) {
  test(`every spelling of ${id} is one id`, () => {
    for (const s of spellings) assert.deepEqual(toToppings(s), [id], s)
  })
}

test("several toppings typed at once are split", () => {
  assert.deepEqual(toToppings("crystal boba and pudding"), ["crystal boba", "pudding"])
  assert.deepEqual(toToppings("boba, chia seeds"), ["classic boba", "chia seed"])
})

test("unknown toppings are tidied, and capped in length", () => {
  assert.deepEqual(toToppings("  Chia   SEEDS! "), ["chia seed"])
  assert.ok((toToppings("x".repeat(200))[0] ?? "").length <= MAX_TOPPING_LENGTH)
  assert.deepEqual(toToppings(" ,! "), [])
  assert.deepEqual(toToppings("None"), ["no topping"])
})

test("drink flavours are not mistaken for toppings", () => {
  for (const d of ["brown sugar milk tea", "taro milk tea", "strawberry cheesecake latte", "coffee", "lychee green tea", "mango smoothie"]) {
    assert.deepEqual(toppingsIn(d), [], d)
  }
})

test("resolving is idempotent, for ids, known spellings and noise", () => {
  const words = [...COMMON_TOPPINGS, ...Object.values(SAME).flat(), "chia", "berries", "glass", "seeds", "é", "&", ",", "42", "珍珠"]
  let seed = 7
  const next = () => (seed = (seed * 48271) % 2147483647)
  for (let i = 0; i < 5000; i++) {
    const text = Array.from({ length: 1 + (next() % 4) }, () => words[next() % words.length]).join(" ")
    const once = toToppings(text)
    assert.deepEqual(shownToppings(once), once, text)
  }
  for (const id of COMMON_TOPPINGS) assert.deepEqual(toToppings(id), [id])
})

test("a shop's menu comes from its logs, including toppings typed into the drink name", () => {
  const menu = buildShopMenu([
    { item_name: "jasmine tea with crystal bobas", toppings: [] },
    { item_name: "Jasmine Tea with Crystal Bobas ", toppings: ["crystal boba"] },
    { item_name: "house special", toppings: ["tiger pearls", "no topping"] },
  ])
  assert.deepEqual(menu.toppings, ["crystal boba", "brown sugar boba"])
  assert.deepEqual(menu.drinks, ["jasmine tea with crystal bobas", "house special"])
})

test("a shop never shows more than the cap, and an unlogged shop shows nothing", () => {
  const logs = Array.from({ length: 50 }, (_, i) => ({ item_name: null, toppings: [`invented ${i}`] }))
  assert.equal(buildShopMenu(logs).toppings.length, MAX_SHOP_TOPPINGS)
  assert.deepEqual(buildShopMenu([]), { toppings: [], drinks: [] })
})
