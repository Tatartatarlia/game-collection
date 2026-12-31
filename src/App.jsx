import { useMemo, useState } from 'react'
import { games } from './games.js'

const tags = ['全部', ...new Set(games.map((game) => game.tag))]

export default function App() {
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('全部')

  const visible = useMemo(() => {
    const keyword = query.trim()
    return games.filter((game) => {
      const matchTag = tag === '全部' || game.tag === tag
      const matchQuery =
        !keyword ||
        game.title.includes(keyword) ||
        game.blurb.includes(keyword) ||
        game.tag.includes(keyword)
      return matchTag && matchQuery
    })
  }, [query, tag])

  return (
    <div className="page">
      <header className="hero">
        <p className="eyebrow">二十四款小游戏</p>
        <h1>小游戏合辑</h1>
        <p className="lead">从下面选一款开始。每款游戏都是单独的一页，玩完可以回到这里换另一款。</p>
        <label className="search">
          <span>查找</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="输入游戏名或玩法"
            type="search"
          />
        </label>
        <div className="tags" role="tablist" aria-label="按玩法筛选">
          {tags.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tag === item}
              className={tag === item ? 'tag active' : 'tag'}
              onClick={() => setTag(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </header>

      <main>
        {visible.length === 0 ? (
          <p className="empty">没有符合的游戏，换个词或分类试试。</p>
        ) : (
          <ul className="grid">
            {visible.map((game, index) => (
              <li key={game.id}>
                <a className="card" href={`./games/${game.id}/`} style={{ '--accent': game.accent }}>
                  <span className="index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="tag-pill">{game.tag}</span>
                  <strong>{game.title}</strong>
                  <span className="blurb">{game.blurb}</span>
                  <span className="go">开始</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
