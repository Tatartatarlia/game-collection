import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sharedNodeModules = path.join(root, 'node_modules')

export const sharedDepGames = [
  'hanoi',
  'nectar-pour',
  'dada-drink',
  'ice-crystal',
  'chick-park',
  'ridge-dragon',
  'slice-knife',
  'absurd-sword',
  'blind-box',
  'heque',
  'glaze-flow',
]

function isLink(target) {
  try {
    return fs.lstatSync(target).isSymbolicLink()
  } catch {
    return false
  }
}

function resolvedTarget(target) {
  try {
    return fs.realpathSync(target)
  } catch {
    return null
  }
}

function removeNodeModules(nodeModulesPath) {
  if (!fs.existsSync(nodeModulesPath) && !isLink(nodeModulesPath)) return
  if (isLink(nodeModulesPath)) {
    fs.rmdirSync(nodeModulesPath)
    return
  }
  fs.rmSync(nodeModulesPath, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })
}

export function linkSharedNodeModules(gameId) {
  if (!fs.existsSync(sharedNodeModules)) {
    throw new Error('合辑根目录还没有 node_modules，请先在合辑目录执行 npm install')
  }
  const nodeModulesPath = path.join(root, 'games', gameId, 'node_modules')
  const current = resolvedTarget(nodeModulesPath)
  const shared = fs.realpathSync(sharedNodeModules)
  if (current === shared) return false
  removeNodeModules(nodeModulesPath)
  fs.symlinkSync(sharedNodeModules, nodeModulesPath, process.platform === 'win32' ? 'junction' : 'dir')
  return true
}

export function linkAllSharedGames() {
  const linked = []
  for (const id of sharedDepGames) {
    if (linkSharedNodeModules(id)) linked.push(id)
  }
  return linked
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const linked = linkAllSharedGames()
  if (linked.length) console.log(`已联接共用依赖：${linked.join(', ')}`)
  else console.log('共用依赖已经联接完成')
}
