import { AlertCircle, BookMarked, CheckCircle2, RotateCcw, Trash2, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useAsync } from '../lib/hooks'
import {
  clearLearningData,
  fetchKnowledgePoints,
  fetchPracticeSessions,
  fetchProgress,
  fetchQuestionStats,
  fetchQuestionsByIds,
} from '../lib/repository'

export function ReviewPage() {
  const [reload, setReload] = useState(0)
  const [clearing, setClearing] = useState(false)
  const state = useAsync(async () => {
    const [stats, sessions, progress, points] = await Promise.all([
      fetchQuestionStats(),
      fetchPracticeSessions(),
      fetchProgress(),
      fetchKnowledgePoints(),
    ])
    const wrongIds = stats.filter((item) => item.isWrong).map((item) => item.questionId)
    const wrongQuestions = await fetchQuestionsByIds(wrongIds)
    return { stats, sessions, progress, points, wrongQuestions }
  }, [reload])

  async function clearAll() {
    if (!window.confirm('确定清空当前匿名账号的学习记录、答题历史和错题吗？此操作无法撤销。')) return
    setClearing(true)
    try {
      await clearLearningData()
      setReload((value) => value + 1)
    } finally {
      setClearing(false)
    }
  }

  if (state.loading) return <LoadingState label="正在从云端整理复盘记录…" />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '复盘数据加载失败。'} />

  const { stats, sessions, progress, points, wrongQuestions } = state.data
  const attempts = stats.reduce((sum, item) => sum + item.attempts, 0)
  const mastered = progress.filter((item) => item.status === 'mastered').length
  const bestAverage = sessions.length ? Math.max(...sessions.map((session) => session.score)) : 0

  return (
    <div className="page review-page">
      <header className="page-intro review-intro">
        <div>
          <span className="eyebrow"><BookMarked size={16} /> CLOUD REVIEW</span>
          <h1>错题与复盘</h1>
          <p>云端记录薄弱点，下一次练习就有方向。</p>
        </div>
        {(attempts > 0 || progress.length > 0) && (
          <button className="danger-link" type="button" disabled={clearing} onClick={clearAll}><Trash2 size={16} /> 清空记录</button>
        )}
      </header>

      <section className="review-stats">
        <div><RotateCcw /><span><strong>{attempts}</strong>累计答题</span></div>
        <div><AlertCircle /><span><strong>{wrongQuestions.length}</strong>当前错题</span></div>
        <div><CheckCircle2 /><span><strong>{mastered}</strong>已掌握</span></div>
        <div><TrendingUp /><span><strong>{bestAverage}</strong>最佳均分</span></div>
      </section>

      <section className="section-block">
        <div className="section-heading compact"><div><span className="section-kicker">WRONG ANSWERS</span><h2>当前错题</h2></div><Link className="button secondary small" to="/practice">再练一轮</Link></div>
        {wrongQuestions.length ? (
          <div className="wrong-list">
            {wrongQuestions.map((question) => {
              const stat = stats.find((item) => item.questionId === question.id)
              const point = points.find((item) => question.knowledgePointIds.includes(item.id))
              return (
                <article key={question.id} className={`wrong-card track-${question.trackId}`}>
                  <span>{question.trackId.toUpperCase()} · 上次 {stat?.lastScore ?? 0} 分</span>
                  <h3>{question.prompt}</h3>
                  {point && <Link to={`/knowledge/${point.slug}`}>复习「{point.title}」</Link>}
                </article>
              )
            })}
          </div>
        ) : <EmptyState title="错题本现在很干净" description="完成一轮模拟答题后，未掌握的题会自动出现在这里。" />}
      </section>

      <section className="section-block">
        <div className="section-heading compact"><div><span className="section-kicker">HISTORY</span><h2>最近练习</h2></div></div>
        {sessions.length ? (
          <div className="session-list">
            {sessions.map((session) => (
              <div key={session.id}>
                <span>{new Date(session.createdAt).toLocaleDateString('zh-CN')}</span>
                <strong>{session.mode === 'choice' ? '客观题' : '自由作答'}</strong>
                <span>{session.questionCount} 题</span>
                <b>{session.score} 分</b>
              </div>
            ))}
          </div>
        ) : <p className="muted-copy">还没有练习记录。</p>}
      </section>
    </div>
  )
}
