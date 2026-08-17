import { ArrowRight, BookOpenCheck, CheckCircle2, Cloud, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { KnowledgeGraph } from '../components/KnowledgeGraph'
import { KnowledgeCard } from '../components/KnowledgeCard'
import { ErrorState, LoadingState } from '../components/States'
import { assetPath, trackArt } from '../lib/assets'
import { useAsync } from '../lib/hooks'
import { nextLearningPoint } from '../lib/learning'
import { fetchAssessmentAttempts, fetchKnowledgePoints, fetchLearningStages, fetchProgress, fetchQuestionStats, fetchTracks } from '../lib/repository'

export function HomePage() {
  const state = useAsync(async () => {
    const [tracks, stages, points, progress, attempts, stats] = await Promise.all([
      fetchTracks(),
      fetchLearningStages(),
      fetchKnowledgePoints(),
      fetchProgress().catch(() => []),
      fetchAssessmentAttempts().catch(() => []),
      fetchQuestionStats().catch(() => []),
    ])
    return { tracks, stages, points, progress, attempts, stats }
  }, [])

  if (state.loading) return <LoadingState />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '知识云暂时不可用。'} />

  const { tracks, stages, points, progress, attempts, stats } = state.data
  const completed = progress.filter((item) => item.completedAt).length
  const correctAttempts = stats.reduce((sum, item) => sum + item.correctCount, 0)
  const totalAttempts = stats.reduce((sum, item) => sum + item.attempts, 0)
  const accuracy = totalAttempts ? Math.round((correctAttempts / totalAttempts) * 100) : 0
  const continuePoint = tracks
    .map((track) => nextLearningPoint(track.id, points, stages, progress, attempts))
    .find((point) => point !== null)

  return (
    <div className="page home-page">
      <section className="hero paper-panel">
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={16} /> 一图搞懂 · 系统学习</span>
          <h1><span className="hero-title-line">把零散的 AI 知识</span><br /><em>连成一张图</em></h1>
          <p>从 Agent、RAG 到 Harness 工程，读知识卡、练高频题、把每一次薄弱点留在云端。</p>
          <div className="hero-actions">
            <Link className="button primary" to={continuePoint ? `/knowledge/${continuePoint.slug}` : '/learn/agent'}>{completed ? '继续学习' : '从 0 开始'} <ArrowRight size={18} /></Link>
            <Link className="button secondary" to="/practice">模拟答题</Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="orbit orbit-one">✦</span>
          <span className="orbit orbit-two">✧</span>
          <img src={assetPath('robot-study-v2.png')} alt="" />
          <div className="speech-bubble">今天也来<br />攻克一个知识点！</div>
        </div>
      </section>

      <section className="stats-strip" aria-label="学习进度">
        <div><BookOpenCheck /><span><strong>{progress.length}</strong> 已阅读</span></div>
        <div><CheckCircle2 /><span><strong>{completed}</strong> 课程完成</span></div>
        <div><Target /><span><strong>{accuracy}%</strong> 答题正确率</span></div>
        <div><Cloud /><span><strong>在线</strong> 云端进度</span></div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="section-kicker">LEARNING PATHS</span>
            <h2>三条主线，循序渐进</h2>
          </div>
          <p>每条路径都从概念卡开始，最后落到工程实践与面试表达。</p>
        </div>
        <div className="track-grid">
          {tracks.map((track, index) => {
            const count = points.filter((point) => point.trackId === track.id).length
            return (
              <Link className={`track-card track-card-${track.id}`} to={`/learn/${track.id}`} key={track.id}>
                <span className="track-number">0{index + 1}</span>
                <div>
                  <small>{track.englishName}</small>
                  <h3>{track.name}</h3>
                  <p>{track.description}</p>
                  <span className="track-count">{count} 个知识点 <ArrowRight size={16} /></span>
                </div>
                <img src={trackArt[track.id]} alt="" aria-hidden="true" />
              </Link>
            )
          })}
        </div>
      </section>

      <section className="section-block graph-section">
        <div className="section-heading">
          <div><span className="section-kicker">KNOWLEDGE GRAPH</span><h2>从 0 开始的完整知识图谱</h2></div>
          <p>点击阶段展开知识点；实线是学习顺序，虚线是跨方向关联。桌面端可平移缩放，手机端自动切换为纵向路线。</p>
        </div>
        <KnowledgeGraph tracks={tracks} stages={stages} points={points} progress={progress} attempts={attempts} />
      </section>

      <section className="section-block">
        <div className="section-heading compact">
          <div>
            <span className="section-kicker">QUICK START</span>
            <h2>主线的前几节</h2>
          </div>
          <Link className="text-link" to="/knowledge">查看全部 <ArrowRight size={16} /></Link>
        </div>
        <div className="knowledge-grid featured-grid">
          {points.filter((point) => point.trackId === 'agent').slice(0, 6).map((point) => (
            <KnowledgeCard
              key={point.id}
              point={point}
              status={progress.find((item) => item.knowledgePointId === point.id)?.status}
            />
          ))}
        </div>
      </section>

      <section className="tip-banner">
        <span className="tip-label">TIP</span>
        <p><strong>面试加分点：</strong>不只背概念，还要能说明为什么这样设计、如何验证，以及失败时怎么恢复。</p>
        <Link className="button ink" to="/practice">来一轮模拟答题</Link>
      </section>
    </div>
  )
}
