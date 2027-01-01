import assert from 'node:assert/strict'
import {
  BOX_PRICE,
  INITIAL_COINS,
  ITEM_BY_KEY,
  ITEMS,
  SAVE_KEY,
  SELL_RATIO,
  TIERS,
  WORK_REWARD,
  accountStats,
  bagList,
  createInitialAccount,
  drawBoxes,
  expectedSellValue,
  formatSigned,
  itemKey,
  resetAccount,
  sanitizeAccount,
  sellAll,
  sellItem,
  sellPrice,
  workReward,
} from './logic.js'

// 5 档甜点，权重合计 100，物品 key 唯一
assert.equal(TIERS.length, 5)
assert.equal(TIERS.reduce((sum, tier) => sum + tier.weight, 0), 100)
assert.equal(ITEMS.length, 23)
assert.equal(new Set(ITEMS.map(itemKey)).size, ITEMS.length)

// 基础经济：100 币一盒，10000 初始资金，3000 工作奖励，70% 回收
assert.equal(BOX_PRICE, 100)
assert.equal(INITIAL_COINS, 10000)
assert.equal(WORK_REWARD, 3000)
assert.equal(SELL_RATIO, 0.7)
assert.equal(sellPrice({ price: 100 }), 70)
assert.equal(sellPrice({ price: 30 }), 21)

// 长期小亏：单盒期望回收价值低于 100，但高于 85（不会亏太狠）
const ev = expectedSellValue()
assert.ok(ev < BOX_PRICE, `期望回收 ${ev} 应低于盒价`)
assert.ok(ev > BOX_PRICE * 0.85, `期望回收 ${ev} 应高于 85`)

// 初始账户
const fresh = createInitialAccount()
assert.equal(fresh.coins, 10000)
assert.equal(fresh.totalSpent, 0)
assert.equal(fresh.totalIncome, 0)
assert.equal(fresh.totalDraws, 0)
assert.deepEqual(fresh.bag, {})
assert.deepEqual(fresh.history, [])

// 资金不足
const poor = { ...fresh, coins: 99 }
assert.equal(drawBoxes(poor, 1, () => 0).ok, false)
assert.equal(drawBoxes(poor, 1, () => 0).reason, 'insufficient')
assert.equal(drawBoxes({ ...fresh, coins: 999 }, 10, () => 0).reason, 'insufficient')
// 只允许单拆和十连
assert.equal(drawBoxes(fresh, 2, () => 0).reason, 'invalid')

// 单拆：固定随机数 0 → 普通档第一件 马卡龙（原价 30，回收 21）
const one = drawBoxes(fresh, 1, () => 0, 1700000000000)
assert.equal(one.ok, true)
assert.equal(one.cost, 100)
assert.equal(one.results.length, 1)
assert.equal(one.results[0].id, 'macaron')
assert.equal(one.account.coins, 9900)
assert.equal(one.account.totalSpent, 100)
assert.equal(one.account.totalDraws, 1)
assert.equal(one.account.bag['common:macaron'], 1)
assert.equal(one.account.history.length, 1)
assert.equal(one.account.history[0].count, 1)
assert.equal(one.account.history[0].cost, 100)
assert.deepEqual(one.account.history[0].items, ['common:macaron'])
// 不改动原账户
assert.equal(fresh.coins, 10000)
assert.deepEqual(fresh.bag, {})

// 十连：固定随机数 0.999 → 隐藏档最后一件，价格 3500，回收 2450
const ten = drawBoxes(fresh, 10, () => 0.999)
assert.equal(ten.ok, true)
assert.equal(ten.cost, 1000)
assert.equal(ten.account.coins, 9000)
assert.equal(ten.account.totalSpent, 1000)
assert.equal(ten.account.totalDraws, 10)
assert.equal(ten.results.every((item) => item.tier === 'hidden' && item.price === 3500), true)
assert.equal(ten.account.bag['hidden:carousel'], 10)
assert.equal(ten.account.history[0].count, 10)
assert.equal(ten.account.history[0].items.length, 10)

// 总体盈亏含背包估值
let stats = accountStats(one.account)
assert.equal(stats.bagValue, 21)
assert.equal(stats.itemCount, 1)
assert.equal(stats.profit, 21 - 100)
assert.equal(formatSigned(stats.profit), '-79')
assert.equal(formatSigned(1234), '+1,234')

// 出售：单卖后盈亏不变（只是背包估值变成已实现收入）
const soldOne = sellItem(one.account, 'common:macaron', 1)
assert.equal(soldOne.ok, true)
assert.equal(soldOne.income, 21)
assert.equal(soldOne.sold, 1)
assert.equal(soldOne.account.coins, 9900 + 21)
assert.equal(soldOne.account.totalIncome, 21)
assert.equal(soldOne.account.bag['common:macaron'], undefined)
stats = accountStats(soldOne.account)
assert.equal(stats.bagValue, 0)
assert.equal(stats.profit, -79)
// 背包为空时无法继续出售
assert.equal(sellItem(soldOne.account, 'common:macaron', 1).ok, false)

// 出售多件与一键出售
const tenStatsBefore = accountStats(ten.account)
assert.equal(tenStatsBefore.bagValue, 2450 * 10)
assert.equal(tenStatsBefore.profit, 2450 * 10 - 1000)
const soldSome = sellItem(ten.account, 'hidden:carousel', 3)
assert.equal(soldSome.income, 2450 * 3)
assert.equal(soldSome.account.bag['hidden:carousel'], 7)
assert.equal(sellItem(ten.account, 'hidden:carousel', 99).sold, 10)
const soldAll = sellAll(ten.account)
assert.equal(soldAll.ok, true)
assert.equal(soldAll.sold, 10)
assert.equal(soldAll.income, 2450 * 10)
assert.deepEqual(soldAll.account.bag, {})
assert.equal(soldAll.account.totalIncome, 2450 * 10)
assert.equal(accountStats(soldAll.account).profit, 2450 * 10 - 1000)
assert.equal(sellAll(soldAll.account).ok, false)

// 背包列表排序与统计
const mixedBag = {
  ...fresh,
  bag: { 'common:macaron': 2, 'hidden:diamond': 1, 'legendary:velvet': 3 },
}
const rows = bagList(mixedBag)
assert.equal(rows.length, 3)
assert.equal(rows[0].item.tier, 'hidden')
assert.equal(rows[0].key, 'hidden:diamond')
assert.equal(rows[1].item.tier, 'legendary')
assert.equal(rows[2].item.tier, 'common')
assert.equal(rows[2].count, 2)
assert.equal(rows[2].subtotal, 21 * 2)

// 工作奖励
const worked = workReward(fresh)
assert.equal(worked.coins, 13000)
assert.equal(fresh.coins, 10000)
assert.equal(workReward(fresh, 500).coins, 10500)

// 重置
const reset = resetAccount()
assert.deepEqual(reset, createInitialAccount())
assert.equal(reset.coins, 10000)
assert.equal(reset.totalSpent, 0)
assert.deepEqual(reset.history, [])

// 存档清理：忽略非法字段与未知物品，限制历史长度
const dirty = sanitizeAccount({
  coins: -5,
  totalSpent: 'oops',
  totalIncome: 12.9,
  totalDraws: 3.7,
  bag: { 'common:macaron': 2, 'unknown:item': 5, 'rare:daifuku': -1, 'epic:mousse': 1.8 },
  history: [
    { id: 'a', time: 1700000000000, cost: 100, items: ['common:macaron', 'bad:key'] },
    { id: 'b', time: 1700000001000, cost: 100, items: [] },
    null,
  ],
})
assert.equal(dirty.coins, 0)
assert.equal(dirty.totalSpent, 0)
assert.equal(dirty.totalIncome, 12)
assert.equal(dirty.totalDraws, 3)
assert.deepEqual(dirty.bag, { 'common:macaron': 2, 'epic:mousse': 1 })
assert.equal(dirty.history.length, 1)
assert.deepEqual(dirty.history[0].items, ['common:macaron'])
assert.equal(dirty.history[0].count, 1)
assert.deepEqual(sanitizeAccount(null), createInitialAccount())
assert.equal(SAVE_KEY, 'blind-box-save-v1')
assert.ok(ITEM_BY_KEY['hidden:unicorn'])

// 各档位概率边界抽样：0 / 0.6 / 0.9 / 0.96 / 0.999
const pickTier = (r) => drawBoxes(fresh, 1, () => r).results[0].tier
assert.equal(pickTier(0), 'common')
assert.equal(pickTier(0.6), 'rare')
assert.equal(pickTier(0.9), 'epic')
assert.equal(pickTier(0.97), 'legendary')
assert.equal(pickTier(0.999), 'hidden')

console.log('blind-box logic tests passed')
