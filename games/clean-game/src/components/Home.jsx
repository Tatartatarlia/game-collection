import { useState } from 'react'
import {
  getDustSaveSummary,
  getOrganizeSaveSummary,
  loadDustSave,
  loadOrganizeSave,
} from '../game/save.js'
import PalaceScene from './PalaceScene.jsx'
import RulesModal from './RulesModal.jsx'

export default function Home({ onStart }) {
  const [rules, setRules] = useState(null)
  const [pendingMode, setPendingMode] = useState(null)
  const dustSave = loadDustSave()
  const organizeSave = loadOrganizeSave()

  function handleModeClick(mode) {
    const save = mode === 'dust' ? dustSave : organizeSave
    if (save) {
      setPendingMode(mode)
      return
    }
    onStart(mode, false)
  }

  const pendingSave = pendingMode === 'dust' ? dustSave : organizeSave
  const pendingTitle = pendingMode === 'dust' ? '除尘' : '理物'
  const pendingSummary =
    pendingMode === 'dust' ? getDustSaveSummary(dustSave) : getOrganizeSaveSummary(organizeSave)

  return (
    <div className="screen home-screen">
      <PalaceScene />
      <div className="home-card">
        <p className="eyebrow">宫廷日常</p>
        <h1>宫院清扫</h1>
        <p className="home-desc">整理散落器物，在两种玩法中完成清扫。</p>
        <button className="mode-btn dust" onClick={() => handleModeClick('dust')}>
          <strong>除尘</strong>
          <span>{dustSave ? `有未完成进度 · ${getDustSaveSummary(dustSave)}` : '连线消除 · 限时 45 秒'}</span>
        </button>
        <button className="mode-btn organize" onClick={() => handleModeClick('organize')}>
          <strong>理物</strong>
          <span>{organizeSave ? `有未完成进度 · ${getOrganizeSaveSummary(organizeSave)}` : '点亮配对 · 整理 120 件'}</span>
        </button>
        <div className="home-links">
          <button className="text-btn" onClick={() => setRules('dust')}>除尘规则</button>
          <button className="text-btn" onClick={() => setRules('organize')}>理物规则</button>
        </div>
      </div>

      {pendingMode && pendingSave && (
        <div className="modal-mask" onClick={() => setPendingMode(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <h2>发现{pendingTitle}存档</h2>
            <p>{pendingSummary}。可以继续上次进度，或新开一局覆盖存档。</p>
            <button
              className="primary-btn"
              onClick={() => {
                onStart(pendingMode, true)
                setPendingMode(null)
              }}
            >
              继续存档
            </button>
            <button
              className="ghost-btn wide"
              onClick={() => {
                onStart(pendingMode, false)
                setPendingMode(null)
              }}
            >
              新开一局
            </button>
          </div>
        </div>
      )}

      {rules && <RulesModal mode={rules} onClose={() => setRules(null)} />}
    </div>
  )
}
