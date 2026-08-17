import dagre from '@dagrejs/dagre'
import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Check, ChevronDown, ChevronRight, FileQuestion, LockKeyhole } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  completedPointIds,
  getTrackCompletion,
  hasPassedAssessment,
  isKnowledgeUnlocked,
  isStageQuizUnlocked,
  isStageUnlocked,
  isTrackExamUnlocked,
  orderedPoints,
  orderedStages,
} from '../lib/learning'
import type { AssessmentAttempt, KnowledgePoint, LearningStage, Track, TrackId, UserProgress } from '../types'

const nodeSizes = {
  root: { width: 150, height: 62 },
  track: { width: 190, height: 82 },
  stage: { width: 210, height: 82 },
  point: { width: 210, height: 70 },
  exam: { width: 170, height: 66 },
}

type GraphNodeData = { kind: keyof typeof nodeSizes; lane?: TrackId; href?: string; label: React.ReactNode }

function layoutGraph(nodes: Node<GraphNodeData>[], edges: Edge[]) {
  const graph = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}))
  graph.setGraph({ rankdir: 'LR', ranksep: 62, nodesep: 34, marginx: 35, marginy: 35 })
  nodes.forEach((node) => {
    const size = nodeSizes[node.data.kind]
    // Dagre mutates node labels during layout, so every node needs its own size object.
    graph.setNode(node.id, { ...size })
  })
  edges.forEach((edge) => graph.setEdge(edge.source, edge.target))
  dagre.layout(graph)
  return nodes.map((node) => {
    const position = graph.node(node.id)
    const size = nodeSizes[node.data.kind]
    const laneY = node.data.lane === 'agent' ? 65 : node.data.lane === 'rag' ? 285 : node.data.lane === 'harness' ? 505 : 285
    return { ...node, position: { x: position.x - size.width / 2, y: laneY - size.height / 2 } }
  })
}

function progressLabel(trackId: TrackId, points: KnowledgePoint[], progress: UserProgress[]) {
  const value = getTrackCompletion(trackId, points, progress)
  return `${value.completedCount}/${value.totalCount}`
}

export function KnowledgeGraph({
  tracks,
  stages,
  points,
  progress,
  attempts,
}: {
  tracks: Track[]
  stages: LearningStage[]
  points: KnowledgePoint[]
  progress: UserProgress[]
  attempts: AssessmentAttempt[]
}) {
  const navigate = useNavigate()
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set())
  const completed = completedPointIds(progress)

  function toggleStage(stageId: string) {
    setExpandedStages((current) => {
      const next = new Set(current)
      if (next.has(stageId)) next.delete(stageId)
      else next.add(stageId)
      return next
    })
  }

  const graph = useMemo(() => {
    const nodes: Node<GraphNodeData>[] = [{
      id: 'root',
      position: { x: 0, y: 0 },
      className: 'atlas-node atlas-node-root',
      data: { kind: 'root', label: <strong>从 0 开始</strong> },
      draggable: false,
    }]
    const edges: Edge[] = []
    const visiblePointIds = new Set<string>()
    const addEdge = (source: string, target: string, dashed = false) => edges.push({
      id: `${source}-${target}`,
      source,
      target,
      className: dashed ? 'atlas-edge-cross' : 'atlas-edge-sequence',
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
      style: dashed ? { strokeDasharray: '7 7' } : undefined,
    })

    tracks.forEach((track) => {
      const trackNodeId = `track-${track.id}`
      nodes.push({
        id: trackNodeId,
        position: { x: 0, y: 0 },
        className: `atlas-node atlas-node-track track-${track.id}`,
        data: {
          kind: 'track',
          lane: track.id,
          href: `/learn/${track.id}`,
          label: <><small>{track.englishName}</small><strong>{track.name}</strong><span>{progressLabel(track.id, points, progress)} 节完成</span></>,
        },
        draggable: false,
      })
      addEdge('root', trackNodeId)
      const trackStages = orderedStages(stages, track.id)
      let previousNodeId = trackNodeId

      trackStages.forEach((stage) => {
        const stagePoints = orderedPoints(points).filter((point) => point.stageId === stage.id)
        const stageNodeId = `stage-${stage.id}`
        const stageOpen = isStageUnlocked(stage, stages, attempts)
        nodes.push({
          id: stageNodeId,
          position: { x: 0, y: 0 },
          className: `atlas-node atlas-node-stage track-${track.id} ${stageOpen ? '' : 'is-locked'}`,
          data: {
            kind: 'stage',
            lane: track.id,
            label: <><small>{stage.title.split(' ')[0]}</small><strong>{stage.title.replace(/^\S+\s+/, '')}</strong><span>{expandedStages.has(stage.id) ? '收起知识点' : `${stagePoints.length} 节 · 展开`}</span></>,
          },
          draggable: false,
        })
        addEdge(previousNodeId, stageNodeId)
        let tailNodeId = stageNodeId

        if (expandedStages.has(stage.id)) {
          stagePoints.forEach((point) => {
            const pointNodeId = `point-${point.id}`
            visiblePointIds.add(point.id)
            const unlocked = isKnowledgeUnlocked(point, points, stages, progress, attempts)
            nodes.push({
              id: pointNodeId,
              position: { x: 0, y: 0 },
              className: `atlas-node atlas-node-point track-${point.trackId} ${unlocked ? '' : 'is-locked'} ${completed.has(point.id) ? 'is-complete' : ''}`,
              data: {
                kind: 'point',
                lane: point.trackId,
                href: `/knowledge/${point.slug}`,
                label: <><small>第 {point.orderIndex} 节</small><strong>{point.shortTitle}</strong><span>{completed.has(point.id) ? '已完成' : unlocked ? '可学习' : '可查阅 · 主线未解锁'}</span></>,
              },
              draggable: false,
            })
            addEdge(tailNodeId, pointNodeId)
            tailNodeId = pointNodeId
          })
        }

        if (expandedStages.has(stage.id)) {
          const quizNodeId = `quiz-${stage.id}`
          const quizUnlocked = isStageQuizUnlocked(stage.id, points, progress)
          const quizPassed = hasPassedAssessment(attempts, 'stage', stage.id)
          nodes.push({
            id: quizNodeId,
            position: { x: 0, y: 0 },
            className: `atlas-node atlas-node-exam track-${track.id} ${quizUnlocked ? '' : 'is-locked'} ${quizPassed ? 'is-complete' : ''}`,
            data: {
              kind: 'exam',
              lane: track.id,
              href: `/exam/stage/${stage.id}`,
              label: <><FileQuestion size={17} /><strong>{stage.title.split(' ')[0]} 小测</strong><span>{quizPassed ? '已通过' : quizUnlocked ? '3 题 · 60% 通过' : '完成本阶段后解锁'}</span></>,
            },
            draggable: false,
          })
          addEdge(tailNodeId, quizNodeId)
          previousNodeId = quizNodeId
        } else previousNodeId = stageNodeId
      })

      const finalNodeId = `final-${track.id}`
      const finalUnlocked = isTrackExamUnlocked(track.id, stages, attempts)
      const finalPassed = hasPassedAssessment(attempts, 'track', track.id)
      nodes.push({
        id: finalNodeId,
        position: { x: 0, y: 0 },
        className: `atlas-node atlas-node-final track-${track.id} ${finalUnlocked ? '' : 'is-locked'} ${finalPassed ? 'is-complete' : ''}`,
        data: {
          kind: 'exam',
          lane: track.id,
          href: `/exam/track/${track.id}`,
          label: <><FileQuestion size={17} /><strong>{track.englishName} 方向大考</strong><span>{finalPassed ? '徽章已获得' : finalUnlocked ? '80% 通过' : '通过全部阶段后解锁'}</span></>,
        },
        draggable: false,
      })
      addEdge(previousNodeId, finalNodeId)
    })

    const addedCrossEdges = new Set<string>()
    points.forEach((point) => {
      if (!visiblePointIds.has(point.id)) return
      point.relatedIds.forEach((relatedId) => {
        const related = points.find((candidate) => candidate.id === relatedId)
        if (!related || related.trackId === point.trackId || !visiblePointIds.has(related.id)) return
        const key = [point.id, related.id].sort().join(':')
        if (addedCrossEdges.has(key)) return
        addedCrossEdges.add(key)
        addEdge(`point-${point.id}`, `point-${related.id}`, true)
      })
    })

    return { nodes: layoutGraph(nodes, edges), edges }
  }, [attempts, completed, expandedStages, points, progress, stages, tracks])

  return (
    <>
      <div className="desktop-knowledge-graph" aria-label="AI 循序学习知识图谱">
        <ReactFlow
          nodes={graph.nodes}
          edges={graph.edges}
          minZoom={0.28}
          maxZoom={1.5}
          fitView
          fitViewOptions={{ padding: 0.12 }}
          nodesConnectable={false}
          nodesDraggable={false}
          onNodeClick={(_event, node) => {
            if (node.id.startsWith('stage-')) toggleStage(node.id.replace('stage-', ''))
            else if (node.data.href) navigate(node.data.href)
          }}
        >
          <Background color="rgba(23, 51, 82, .12)" gap={22} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <div className="mobile-knowledge-tree" aria-label="AI 循序学习纵向路线">
        {tracks.map((track) => (
          <section className={`mobile-track-tree track-${track.id}`} key={track.id}>
            <header>
              <div><small>{track.englishName}</small><h3>{track.name}</h3></div>
              <Link className="button secondary small" to={`/learn/${track.id}`}>路线详情</Link>
            </header>
            {orderedStages(stages, track.id).map((stage) => {
              const open = expandedStages.has(stage.id)
              const unlocked = isStageUnlocked(stage, stages, attempts)
              const stagePoints = orderedPoints(points).filter((point) => point.stageId === stage.id)
              return (
                <div className={`mobile-stage ${unlocked ? '' : 'is-locked'}`} key={stage.id}>
                  <button type="button" aria-expanded={open} onClick={() => toggleStage(stage.id)}>
                    <span>{open ? <ChevronDown /> : <ChevronRight />}</span>
                    <strong>{stage.title}</strong>
                    <small>{unlocked ? `${stagePoints.length} 节` : '未解锁'}</small>
                  </button>
                  {open && (
                    <ol>
                      {stagePoints.map((point) => {
                        const pointUnlocked = isKnowledgeUnlocked(point, points, stages, progress, attempts)
                        return (
                          <li className={completed.has(point.id) ? 'is-complete' : pointUnlocked ? '' : 'is-locked'} key={point.id}>
                            <Link to={`/knowledge/${point.slug}`}>
                              {completed.has(point.id) ? <Check /> : pointUnlocked ? <span>{point.orderIndex}</span> : <LockKeyhole />}
                              <span>{point.shortTitle}<small>{pointUnlocked ? '可学习' : '可查阅'}</small></span>
                            </Link>
                          </li>
                        )
                      })}
                      <li className={hasPassedAssessment(attempts, 'stage', stage.id) ? 'is-complete' : isStageQuizUnlocked(stage.id, points, progress) ? '' : 'is-locked'}>
                        <Link to={`/exam/stage/${stage.id}`}><FileQuestion /><span>阶段小测<small>3 题 · 60% 通过</small></span></Link>
                      </li>
                    </ol>
                  )}
                </div>
              )
            })}
          </section>
        ))}
      </div>
    </>
  )
}
