import { Filter, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { KnowledgeCard } from '../components/KnowledgeCard'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useAsync } from '../lib/hooks'
import { fetchKnowledgePoints, fetchLearningStages, fetchProgress, fetchTracks } from '../lib/repository'
import type { Difficulty, TrackId } from '../types'

export function KnowledgePage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const track = (params.get('track') as TrackId | null) ?? 'all'
  const difficulty = (params.get('difficulty') as Difficulty | null) ?? 'all'
  const status = params.get('status') ?? 'all'
  const state = useAsync(async () => {
    const [tracks, stages, points, progress] = await Promise.all([
      fetchTracks(),
      fetchLearningStages(),
      fetchKnowledgePoints(),
      fetchProgress().catch(() => []),
    ])
    return { tracks, stages, points, progress }
  }, [])

  const filtered = useMemo(() => {
    if (!state.data) return []
    const normalized = query.trim().toLocaleLowerCase('zh-CN')
    const progressMap = new Map(state.data.progress.map((item) => [item.knowledgePointId, item.status]))
    return state.data.points.filter((point) => {
      const matchesQuery = !normalized || `${point.title} ${point.summary} ${point.tags.join(' ')}`.toLocaleLowerCase('zh-CN').includes(normalized)
      const matchesTrack = track === 'all' || point.trackId === track
      const matchesDifficulty = difficulty === 'all' || point.difficulty === difficulty
      const pointStatus = progressMap.get(point.id)
      const completed = progressMap.get(point.id) && state.data?.progress.find((item) => item.knowledgePointId === point.id)?.completedAt
      const matchesStatus = status === 'all' || (status === 'unread' ? !pointStatus : status === 'completed' ? Boolean(completed) : pointStatus === status)
      return matchesQuery && matchesTrack && matchesDifficulty && matchesStatus
    })
  }, [state.data, query, track, difficulty, status])

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value === 'all' || !value) next.delete(key)
    else next.set(key, value)
    setParams(next)
  }

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '知识点加载失败。'} />

  const progressMap = new Map(state.data.progress.map((item) => [item.knowledgePointId, item.status]))
  return (
    <div className="page knowledge-page">
      <header className="page-intro">
        <span className="eyebrow"><Filter size={16} /> KNOWLEDGE CARDS</span>
        <h1>知识点图鉴</h1>
        <p>100 个结构化知识点，均可追溯到原始资料章节。</p>
      </header>

      <section className="filter-panel paper-panel" aria-label="知识点筛选">
        <label className="search-field">
          <Search size={19} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索 Agent Loop、向量检索、Evals…"
            aria-label="搜索知识点"
          />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="清空搜索"><X size={17} /></button>}
        </label>
        <div className="filter-groups">
          <label>主题
            <select value={track} onChange={(event) => updateFilter('track', event.target.value)}>
              <option value="all">全部主题</option>
              {state.data.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>难度
            <select value={difficulty} onChange={(event) => updateFilter('difficulty', event.target.value)}>
              <option value="all">全部难度</option>
              <option value="beginner">入门</option>
              <option value="intermediate">进阶</option>
              <option value="advanced">实战</option>
            </select>
          </label>
          <label>状态
            <select value={status} onChange={(event) => updateFilter('status', event.target.value)}>
              <option value="all">全部状态</option>
              <option value="unread">未阅读</option>
              <option value="viewed">已阅读</option>
              <option value="review">需巩固</option>
              <option value="mastered">已掌握</option>
              <option value="completed">课程已完成</option>
            </select>
          </label>
        </div>
      </section>

      <div className="result-summary"><strong>{filtered.length}</strong> 个知识点</div>
      {filtered.length ? (
        <div className="knowledge-stage-groups">
          {state.data.stages.map((stage) => {
            const stagePoints = filtered.filter((point) => point.stageId === stage.id)
            if (!stagePoints.length) return null
            return (
              <section className={`knowledge-stage-group track-${stage.trackId}`} key={stage.id}>
                <header><span>{stage.title.split(' ')[0]}</span><div><h2>{stage.title.replace(/^\S+\s+/, '')}</h2><p>{stage.description}</p></div><strong>{stagePoints.length} 节</strong></header>
                <div className="knowledge-grid ordered-grid">
                  {stagePoints.map((point) => <KnowledgeCard key={point.id} point={point} status={progressMap.get(point.id)} />)}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <EmptyState title="没有匹配的知识卡" description="换一个关键词，或放宽主题与难度筛选试试。" />
      )}
    </div>
  )
}
