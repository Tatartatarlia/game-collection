import { DUST_COLS, DUST_ROWS, DUST_TIME, remainingCount } from './dust.js'
import { ORGANIZE_TOTAL } from './organize.js'

const DUST_KEY = 'clean-game-dust-save'
const ORGANIZE_KEY = 'clean-game-organize-save'

function readJson(key) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson(key, value) {
  window.localStorage.setItem(key, JSON.stringify(value))
}

function isDustBoard(board) {
  return (
    Array.isArray(board) &&
    board.length === DUST_ROWS &&
    board.every((row) => Array.isArray(row) && row.length === DUST_COLS)
  )
}

export function loadDustSave() {
  const save = readJson(DUST_KEY)
  if (!save || !isDustBoard(save.board)) return null
  if (typeof save.timeLeft !== 'number' || save.timeLeft <= 0 || save.timeLeft > DUST_TIME) return null
  if (remainingCount(save.board) <= 0) return null
  return {
    board: save.board,
    timeLeft: Math.floor(save.timeLeft),
  }
}

export function saveDustProgress(board, timeLeft) {
  if (!isDustBoard(board) || remainingCount(board) <= 0 || timeLeft <= 0) {
    clearDustSave()
    return
  }
  writeJson(DUST_KEY, { board, timeLeft })
}

export function clearDustSave() {
  window.localStorage.removeItem(DUST_KEY)
}

function isOrganizeTile(tile) {
  return (
    tile &&
    typeof tile.id === 'number' &&
    typeof tile.x === 'number' &&
    typeof tile.y === 'number' &&
    typeof tile.z === 'number' &&
    typeof tile.type === 'string'
  )
}

export function loadOrganizeSave() {
  const save = readJson(ORGANIZE_KEY)
  if (!save || !Array.isArray(save.tiles) || save.tiles.length === 0) return null
  if (save.tiles.length > ORGANIZE_TOTAL || !save.tiles.every(isOrganizeTile)) return null
  return { tiles: save.tiles }
}

export function saveOrganizeProgress(tiles) {
  if (!Array.isArray(tiles) || tiles.length === 0) {
    clearOrganizeSave()
    return
  }
  writeJson(ORGANIZE_KEY, { tiles })
}

export function clearOrganizeSave() {
  window.localStorage.removeItem(ORGANIZE_KEY)
}

export function getDustSaveSummary(save) {
  if (!save) return ''
  const cleared = 48 - remainingCount(save.board)
  return `已整理 ${cleared} 件，剩余 ${save.timeLeft} 秒`
}

export function getOrganizeSaveSummary(save) {
  if (!save) return ''
  return `剩余 ${save.tiles.length} 件`
}
