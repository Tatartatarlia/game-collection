import assert from 'node:assert/strict'
import {
  ELITE_FRACTIONS,
  SKILLS,
  SKILL_MAP,
  STAGES,
  aggregateStats,
  canUpgrade,
  createAccount,
  formatEffect,
  isNewStagePending,
  isStageUnlocked,
  levelInfo,
  quickUpgrade,
  rebirth,
  recordProgress,
  sanitizeAccount,
  skillCost,
  skillParent,
  stageBlockers,
  stageStatusText,
  unlockedStageCount,
  upgradeSkill,
} from './logic.js'

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

// 初始状态
const fresh = createAccount()
assert.equal(unlockedStageCount(fresh), 1)
assert.equal(isStageUnlocked(fresh, 0), true)
assert.equal(isStageUnlocked(fresh, 1), false)
assert.equal(stageStatusText(fresh, 1), '还没解锁')
assert.equal(stageStatusText(fresh, 8), '还没解锁')
assert.equal(isNewStagePending(fresh), true)

// 关卡怪物血量逐关增幅明显（果园相比农场至少 +50%）
assert.equal(STAGES[0].hp, 10)
assert.ok(STAGES[1].hp / STAGES[0].hp > 1.5, '果园怪物血量增幅应大于 50%')
for (let i = 2; i < STAGES.length; i++) {
  assert.ok(STAGES[i].hp > STAGES[i - 1].hp * 1.25, `第 ${i + 1} 关血量增幅应足够明显`)
}

// 技能树有 6 条分支 × 6 层 = 36 个节点
assert.equal(SKILLS.length, 36)
assert.equal(new Set(SKILLS.map((s) => `${s.branch}-${s.tier}`)).size, 36)
const sweepSkill = SKILL_MAP.b1t2
assert.equal(sweepSkill.name, '巨剑横扫')
assert.equal(skillParent(SKILL_MAP.b1t3), sweepSkill)

// 前置未学不能升级
const poor = { ...fresh, coins: 100000, stars: 1000, gems: 1000 }
let check = canUpgrade(poor, 'b1t2')
assert.equal(check.ok, false)
assert.match(check.reason, /巨剑横扫|前置|先学会/)

// 循环刷新两侧物品后，技能消耗已随资源产出上调
assert.equal(skillCost(SKILL_MAP.b0t1, 0).coins, 240)
assert.equal(skillCost(SKILL_MAP.b0t1, 1).coins, 408)
assert.equal(skillCost(SKILL_MAP.b0t6, 0).coins, 1920)
assert.equal(skillCost(SKILL_MAP.b0t4, 0).stars, 7)
assert.equal(skillCost(SKILL_MAP.b0t5, 0).gems, 7)

// 正常升级扣资源
const cost1 = skillCost(SKILL_MAP.b0t1, 0)
const rich = { ...fresh, coins: 1000, stars: 10, gems: 10 }
const up = upgradeSkill(rich, 'b0t1')
assert.equal(up.ok, true)
assert.equal(up.account.skills.b0t1, 1)
assert.equal(up.account.coins, 1000 - cost1.coins)
assert.equal(rich.skills.b0t1, undefined, '不应修改原对象')

// 升级后属性提升
const baseStats = aggregateStats(fresh)
const upStats = aggregateStats(up.account)
assert.ok(upStats.swordLen > baseStats.swordLen)
assert.ok(upStats.starChance === 0 && upStats.gemChance === 0)
const starAcc = { ...fresh, skills: { b3t2: 2, b3t3: 2, b0t1: 3, b4t3: 2 } }
const starStats = aggregateStats(starAcc)
assert.ok(starStats.starChance > 0)
assert.ok(starStats.gemChance > 0)
assert.ok(starStats.critChance > 0)

// 巨剑横扫解锁与加成
assert.equal(baseStats.sweepUnlocked, false)
const sweepAcc = { ...fresh, skills: { b1t2: 1, b1t3: 2, b1t1: 3 } }
const sweepStats = aggregateStats(sweepAcc)
assert.equal(sweepStats.sweepUnlocked, true)
assert.ok(sweepStats.sweepDmgMult > 1)
assert.ok(sweepStats.energyMult > 1)

// 满级后不能继续升级
const maxed = { ...rich, skills: { b0t1: SKILL_MAP.b0t1.max } }
assert.equal(canUpgrade(maxed, 'b0t1').ok, false)
assert.equal(canUpgrade(maxed, 'b0t1').reason, '已满级')

// 资源不足
const broke = { ...fresh, coins: 0 }
assert.equal(canUpgrade(broke, 'b0t1').ok, false)
assert.match(canUpgrade(broke, 'b0t1').reason, /金币/)

// 快捷强化：挑选可负担的最低耗费
const quickAcc = { ...fresh, coins: skillCost(SKILL_MAP.b0t1, 0).coins }
const quick = quickUpgrade(quickAcc)
assert.equal(quick.ok, true)
assert.equal(quick.skill.id, 'b0t1')
assert.equal(quickUpgrade({ ...fresh, coins: 0 }).ok, false)
// 快捷强化会一直强化到剩余资源不够升级任意技能
const richQuick = quickUpgrade({ ...fresh, coins: 500 })
assert.equal(richQuick.ok, true)
assert.ok(richQuick.count > 1)
assert.ok(SKILLS.every((skill) => !canUpgrade(richQuick.account, skill.id).ok), '快捷强化后不应还有可升级技能')
assert.ok(richQuick.account.coins < 500)

// 关卡解锁：只有 100% 才解锁下一关
let acc = fresh
const p48 = recordProgress(acc, 0, 48)
assert.equal(p48.newlyUnlocked, false)
assert.equal(unlockedStageCount(p48.account), 1, '未通关不能解锁第二关')
const p60 = recordProgress(p48.account, 0, 60)
assert.equal(p60.newlyUnlocked, false)
assert.equal(p60.account.stageBest[0], 60)
assert.equal(unlockedStageCount(p60.account), 1)
const cleared = recordProgress(p60.account, 0, 100)
assert.equal(cleared.newlyUnlocked, true)
assert.equal(cleared.unlockedStage, 1)
assert.equal(cleared.account.currentStage, 1)
assert.equal(unlockedStageCount(cleared.account), 2)
assert.equal(isNewStagePending(cleared.account), true)
assert.equal(stageStatusText(cleared.account, 0), '已通关')
assert.equal(stageStatusText(cleared.account, 1), '最远 0%')

// 重玩已通关旧关卡不会解锁新关卡（果园尚未通关）
const replayFarm = { ...cleared.account, currentStage: 0 }
const again = recordProgress(replayFarm, 0, 100)
assert.equal(again.newlyUnlocked, false)
assert.equal(unlockedStageCount(again.account), 2)

// 进度不会倒退
const lower = recordProgress(cleared.account, 0, 40)
assert.equal(lower.account.stageBest[0], 100)
assert.equal(lower.newlyUnlocked, false)

// 逐关解锁：无需转生也能一路解锁到城堡与无限
let chain = cleared.account
for (let i = 1; i <= 7; i++) {
  const res = recordProgress(chain, i, 100)
  assert.equal(res.newlyUnlocked, true, `通关第 ${i} 关应解锁下一关`)
  chain = res.account
}
assert.equal(unlockedStageCount(chain), 9)
assert.equal(isStageUnlocked(chain, 7), true)
assert.equal(isStageUnlocked(chain, 8), true)
assert.equal(stageStatusText(chain, 7), '已通关')
assert.equal(stageStatusText(chain, 8), '最远 0%')
const lastClear = recordProgress(chain, 8, 100)
assert.equal(lastClear.newlyUnlocked, false)
assert.equal(stageStatusText(lastClear.account, 8), '已通关')
assert.equal(unlockedStageCount(lastClear.account), 9)

// 转生：进度全部重置，保留转生次数
const reborn = rebirth({ ...lastClear.account, coins: 999, stars: 20, gems: 8, runs: 5 })
assert.equal(reborn.rebirths, 1)
assert.equal(reborn.coins, 0)
assert.equal(reborn.stars, 0)
assert.equal(reborn.gems, 0)
assert.equal(reborn.xp, 0)
assert.deepEqual(reborn.skills, {})
assert.deepEqual(reborn.stageBest, {})
assert.equal(reborn.currentStage, 0)
assert.equal(reborn.started, true)
assert.equal(levelInfo(reborn.xp).level, 1)
assert.equal(unlockedStageCount(reborn), 1)
assert.equal(stageStatusText(reborn, 7), '还没解锁')

// 转生后同样按进度解锁全部关卡
let rebornChain = reborn
for (let i = 0; i < 8; i++) {
  const res = recordProgress(rebornChain, i, 100)
  assert.equal(res.newlyUnlocked, true)
  rebornChain = res.account
}
assert.equal(unlockedStageCount(rebornChain), 9)
assert.equal(isStageUnlocked(rebornChain, 8), true)

// 每关 4 个精英 + 关底 BOSS
assert.equal(ELITE_FRACTIONS.length, 4)
for (const stage of STAGES) {
  const blockers = stageBlockers(stage)
  assert.equal(blockers.filter((b) => b.kind === 'elite').length, 4)
  const boss = blockers.filter((b) => b.kind === 'boss')
  assert.equal(boss.length, 1)
  const elites = blockers.filter((b) => b.kind === 'elite')
  for (let i = 1; i < elites.length; i++) {
    assert.ok(elites[i].y > elites[i - 1].y)
    assert.ok(elites[i].hp > elites[i - 1].hp)
  }
  assert.ok(boss[0].y > elites[3].y)
  assert.ok(boss[0].hp > elites[3].hp)
  assert.ok(boss[0].hp > elites[3].hp * 1.3, 'BOSS 需要一定练度')
  if (stage.id === 'farm') assert.ok(boss[0].hp > 300)
  if (stage.id === 'endless') assert.ok(boss[0].hp > 1500)
}

// 存档清洗
const storage = memoryStorage()
const dirty = {
  v: 1,
  started: true,
  coins: -5,
  stars: '12',
  gems: 3.9,
  skills: { b0t1: 999, b1t2: 1, fake: 4, b2t1: -2 },
  stageBest: { 0: 140, 1: 48.6, 9: 100 },
  currentStage: 8,
  rebirths: 0,
  settings: { sfx: false },
}
const clean = sanitizeAccount(dirty)
assert.equal(clean.coins, 0)
assert.equal(clean.stars, 12)
assert.equal(clean.gems, 3)
assert.equal(clean.skills.b0t1, SKILL_MAP.b0t1.max)
assert.equal(clean.skills.b1t2, 1)
assert.equal(clean.skills.fake, undefined)
assert.equal(clean.skills.b2t1, undefined)
assert.equal(clean.stageBest[0], 100)
assert.equal(clean.stageBest[1], 48.6)
assert.equal(clean.stageBest[9], undefined, '未解锁的关卡进度不应保留')
assert.equal(clean.currentStage, 1, '当前关卡不能超过已解锁范围')
assert.equal(clean.settings.sfx, false)

// 满级技能效果文案
assert.equal(formatEffect({ swordLen: 26 }, SKILL_MAP.b0t1).includes('剑长 +1m'), true)
assert.equal(formatEffect({}, SKILL_MAP.b1t2).includes('巨剑回旋横扫'), true)
// 所有技能效果文案都不能出现 NaN
for (const skill of SKILLS) {
  for (const [key, value] of Object.entries(skill.per)) {
    const text = formatEffect({ [key]: value }, { id: 'test' })
    assert.ok(text && !text.includes('NaN') && !text.includes('undefined'), `${skill.id} ${key}: ${text}`)
  }
}
assert.equal(levelInfo(250).level, 3)
assert.equal(levelInfo(250).percent, 50)

console.log('absurd-sword logic tests passed')
