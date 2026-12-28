export default function RulesModal({ mode, onClose }) {
  const isDust = mode === 'dust'

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal-card rules-card" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2>玩法攻略</h2>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <div className="rules-tabs">
          <span className={isDust ? 'active' : ''}>除尘</span>
          <span className={!isDust ? 'active' : ''}>理物</span>
        </div>
        {isDust ? (
          <div className="rules-body">
            <p>将相同的两个物品用三根以内的直线连在一起，且连线路径上没有其他物品即可消除。</p>
            <ul>
              <li>直线相连、一次转弯、两次转弯都可以消除。</li>
              <li>三次及以上转弯不能消除。</li>
              <li>棋盘为 8×10，物品集中在中间，外围格子保持空白，连线可以绕行空白格。</li>
              <li>每局限时 45 秒，可随时暂停。</li>
              <li>若场上没有可消除的物品，会自动刷新。</li>
            </ul>
          </div>
        ) : (
          <div className="rules-body">
            <p>在已亮起的图案中，连续点击两个相同的图案，即可消除。</p>
            <ul>
              <li>亮起的物品可以点选，暗下的物品不能点选。</li>
              <li>上层没有被其他物品覆盖，并且左右两侧任意一边没有其他物品，会自动亮起为可选择状态。</li>
              <li>若场上没有可消除的物品，会自动刷新。</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
