import { ArrowLeft, ArrowRight, BookOpen, Check, ExternalLink } from 'lucide-react'
import { useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useParams } from 'react-router-dom'
import remarkGfm from 'remark-gfm'
import { KnowledgeCard } from '../components/KnowledgeCard'
import { ErrorState, LoadingState } from '../components/States'
import { useAsync } from '../lib/hooks'
import { fetchKnowledgePoint, fetchKnowledgePoints, markKnowledgeViewed } from '../lib/repository'

export function KnowledgeDetailPage() {
  const { slug = '' } = useParams()
  const state = useAsync(async () => {
    const [point, allPoints] = await Promise.all([fetchKnowledgePoint(slug), fetchKnowledgePoints()])
    if (!point) throw new Error('没有找到这个知识点。')
    return { point, allPoints }
  }, [slug])

  useEffect(() => {
    if (state.data?.point.id) markKnowledgeViewed(state.data.point.id).catch(() => undefined)
  }, [state.data?.point.id])

  if (state.loading) return <LoadingState label="正在展开知识点…" />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '知识点加载失败。'} />

  const { point, allPoints } = state.data
  const related = point.relatedIds
    .map((id) => allPoints.find((candidate) => candidate.id === id))
    .filter((candidate) => candidate !== undefined)
    .slice(0, 3)

  return (
    <div className="page detail-page">
      <Link className="back-link" to="/knowledge"><ArrowLeft size={17} /> 返回知识点图鉴</Link>
      <article className={`article-shell track-${point.trackId}`}>
        <header className="article-header">
          <div className="article-meta">
            <span>{point.trackId.toUpperCase()}</span>
            <span>{point.difficulty === 'beginner' ? '入门' : point.difficulty === 'intermediate' ? '进阶' : '实战'}</span>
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
              img: ({ alt, ...props }) => <img {...props} alt={alt ?? ''} loading="lazy" />,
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
