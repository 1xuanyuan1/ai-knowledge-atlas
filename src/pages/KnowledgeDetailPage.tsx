import { ArrowLeft, ArrowRight, BookOpen, Check, ExternalLink, LockKeyhole } from 'lucide-react'
import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useParams } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import { KnowledgeCard } from '../components/KnowledgeCard'
import { ErrorState, LoadingState } from '../components/States'
import { ZoomableImage } from '../components/ZoomableImage'
import { useAsync } from '../lib/hooks'
import { completedPointIds, isKnowledgeUnlocked, orderedPoints } from '../lib/learning'
import { completeKnowledgePoint, fetchAssessmentAttempts, fetchKnowledgePoint, fetchKnowledgePoints, fetchLearningStages, fetchProgress, markKnowledgeViewed } from '../lib/repository'

export function KnowledgeDetailPage() {
  const { slug = '' } = useParams()
  const state = useAsync(async () => {
    const [point, allPoints, stages, progress, attempts] = await Promise.all([
      fetchKnowledgePoint(slug), fetchKnowledgePoints(), fetchLearningStages(), fetchProgress(), fetchAssessmentAttempts(),
    ])
    if (!point) throw new Error('没有找到这个知识点。')
    return { point, allPoints, stages, progress, attempts }
  }, [slug])
  const [completing, setCompleting] = useState(false)
  const [completionError, setCompletionError] = useState<string | null>(null)
  const [justCompleted, setJustCompleted] = useState(false)

  useEffect(() => {
    setJustCompleted(false)
    setCompletionError(null)
  }, [slug])

  useEffect(() => {
    if (state.data?.point.id) markKnowledgeViewed(state.data.point.id).catch(() => undefined)
  }, [state.data?.point.id])

  if (state.loading) return <LoadingState label="正在展开知识点…" />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '知识点加载失败。'} />

  const { point, allPoints, stages, progress, attempts } = state.data
  const stage = stages.find((candidate) => candidate.id === point.stageId)
  const trackPoints = orderedPoints(allPoints, point.trackId)
  const pointIndex = trackPoints.findIndex((candidate) => candidate.id === point.id)
  const previousPoint = trackPoints[pointIndex - 1]
  const nextPoint = trackPoints[pointIndex + 1]
  const prerequisites = point.prerequisiteIds.map((id) => allPoints.find((candidate) => candidate.id === id)).filter((candidate) => candidate !== undefined)
  const alreadyCompleted = justCompleted || completedPointIds(progress).has(point.id)
  const canComplete = alreadyCompleted || isKnowledgeUnlocked(point, allPoints, stages, progress, attempts)
  const isLastInStage = !nextPoint || nextPoint.stageId !== point.stageId
  const related = point.relatedIds
    .map((id) => allPoints.find((candidate) => candidate.id === id))
    .filter((candidate) => candidate !== undefined)
    .slice(0, 3)

  async function finishLesson() {
    if (!canComplete || completing) return
    if (!alreadyCompleted) {
      setCompleting(true)
      setCompletionError(null)
      try {
        await completeKnowledgePoint(point.id)
        setJustCompleted(true)
      } catch (cause) {
        setCompletionError(cause instanceof Error ? cause.message : String(cause))
        setCompleting(false)
        return
      }
      setCompleting(false)
    }
    window.location.hash = isLastInStage ? `#/exam/stage/${point.stageId}` : `#/knowledge/${nextPoint.slug}`
  }

  return (
    <div className="page detail-page">
      <Link className="back-link" to="/knowledge"><ArrowLeft size={17} /> 返回知识点图鉴</Link>
      <article className={`article-shell track-${point.trackId}`}>
        <header className="article-header">
          <div className="article-meta">
            <span>{point.trackId.toUpperCase()}</span>
            <span>{point.difficulty === 'beginner' ? '入门' : point.difficulty === 'intermediate' ? '进阶' : '实战'}</span>
            <span>第 {pointIndex + 1} / {trackPoints.length} 节</span>
            {stage && <span>{stage.title}</span>}
          </div>
          <h1>{point.title}</h1>
          <p>{point.summary}</p>
          <div className="tag-row">{point.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>
        </header>

        <section className="keypoints-note">
          <h2><Check size={19} /> 先记住这些</h2>
          <ul>{point.keyPoints.map((keyPoint) => <li key={keyPoint}>{keyPoint}</li>)}</ul>
        </section>

        <div className="markdown-body">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              img: ({ alt, node: _node, ...props }) => <ZoomableImage {...props} alt={alt ?? ''} />,
              a: ({ children, ...props }) => <a {...props} target="_blank" rel="noreferrer">{children}<ExternalLink size={13} /></a>,
            }}
          >
            {point.articleMarkdown ?? ''}
          </ReactMarkdown>
        </div>

        <footer className="source-box">
          <h2><BookOpen size={18} /> 内容出处</h2>
          {point.sourceRefs.map((source) => (
            <p key={`${source.documentId}-${source.section}`}><strong>{source.documentTitle}</strong><span>{source.section}</span></p>
          ))}
        </footer>

        <section className="lesson-completion-box">
          <div>
            <h2>{alreadyCompleted ? <><Check /> 本节已完成</> : canComplete ? '读懂了吗？完成后解锁下一节' : <><LockKeyhole /> 主线尚未解锁</>}</h2>
            {!canComplete && <p>你仍可自由查阅本文，但需要先完成 {prerequisites.map((item) => `「${item.shortTitle}」`).join('、') || '上一阶段小测'}，才能计入主线进度。</p>}
            {completionError && <p className="form-error">{completionError}</p>}
          </div>
          <button className="button primary" type="button" disabled={!canComplete || completing} onClick={finishLesson}>
            {completing ? '正在保存…' : isLastInStage ? '学完并参加阶段小测' : alreadyCompleted ? '继续下一节' : '学完并继续'} <ArrowRight />
          </button>
        </section>

        <nav className="lesson-pagination" aria-label="课程前后章节">
          {previousPoint ? <Link to={`/knowledge/${previousPoint.slug}`}><ArrowLeft /><span><small>上一节</small>{previousPoint.shortTitle}</span></Link> : <span />}
          {nextPoint ? <Link to={`/knowledge/${nextPoint.slug}`}><span><small>下一节</small>{nextPoint.shortTitle}</span><ArrowRight /></Link> : <Link to={`/learn/${point.trackId}`}><span><small>路线总览</small>查看方向进度</span><ArrowRight /></Link>}
        </nav>
      </article>

      {related.length > 0 && (
        <section className="section-block related-section">
          <div className="section-heading compact"><h2>继续串联知识</h2><Link className="text-link" to="/practice">用答题检验 <ArrowRight size={16} /></Link></div>
          <div className="knowledge-grid featured-grid">
            {related.map((candidate) => <KnowledgeCard key={candidate.id} point={candidate} />)}
          </div>
        </section>
      )}
    </div>
  )
}
