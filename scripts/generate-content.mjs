import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { access, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { toString } from 'mdast-util-to-string'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { curriculumManifest, curatedCrossTrackLinks } from './curriculum.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bundledSourceRoot = path.join(projectRoot, 'content-source')
const workspaceRoot = existsSync(bundledSourceRoot) ? bundledSourceRoot : path.resolve(projectRoot, '..')
const generatedRoot = path.join(projectRoot, '.generated')
const publicContentRoot = path.join(projectRoot, 'public', 'content')

const tracks = [
  {
    id: 'agent',
    name: 'Agent 智能体',
    english_name: 'Agent',
    description: '从核心架构、规划与记忆，到多智能体协作和工程评测。',
    color: '#bfe4d1',
    icon: 'bot',
    order_index: 1,
  },
  {
    id: 'rag',
    name: 'RAG 检索增强',
    english_name: 'RAG',
    description: '理解索引、检索、生成、优化策略与完整评估体系。',
    color: '#c8dcf5',
    icon: 'database',
    order_index: 2,
  },
  {
    id: 'harness',
    name: 'Harness 工程',
    english_name: 'Harness',
    description: '为 AI Agent 搭建可约束、可验证、可观察的工程环境。',
    color: '#f7d6a3',
    icon: 'wrench',
    order_index: 3,
  },
]

const documents = [
  {
    id: 'agent-guide',
    trackId: 'agent',
    title: '大模型 AI Agent 知识从 0-1',
    relativePath: '大模型AI Agent知识从0-1笔记-万字详解版本！/大模型AI Agent知识从0-1笔记-万字详解版本！.md',
  },
  {
    id: 'rag-guide',
    trackId: 'rag',
    title: 'RAG 技术从小白到深入理解',
    relativePath: 'AI应用开发：RAG技术从小白到深入理解-详细版/AI应用开发：RAG技术从小白到深入理解-详细版.md',
  },
  {
    id: 'harness-guide',
    trackId: 'harness',
    title: 'AI Harness 入门与实践',
    relativePath: '万字详解！AI Harness 入门与实践！一篇博文给你讲透！ /万字详解！AI Harness 入门与实践！一篇博文给你讲透！.md',
  },
]

const interviewDocument = {
  id: 'ai-interview',
  trackId: 'agent',
  title: 'AI 应用开发面试题',
  relativePath: 'AI应用开发面试题 _ Agent _ RAG /AI应用开发面试题 _ Agent _ RAG.md',
}

const parser = unified().use(remarkParse).use(remarkGfm)
const ignoredTitles = new Set(['前言', '小结', '总结', '说明', '一句话概括'])

function hash(value, size = 9) {
  return createHash('sha1').update(value).digest('hex').slice(0, size)
}

function cleanText(value) {
  return value
    .replace(/\\([\-_.!#*()\[\]])/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function slugify(value) {
  const slug = cleanText(value)
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 52)
  return slug || 'knowledge'
}

function normalizeTitle(value) {
  return cleanText(value)
    .replace(/^\d+(?:\.\d+)?[、.\s]+/, '')
    .replace(/[：:？?！!（）()【】\[\]“”"'`*#]/g, '')
    .toLocaleLowerCase('zh-CN')
}

function shortTitle(value) {
  return cleanText(value)
    .replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/gu, '')
    .replace(/^第[一二三四五六七八九十\d]+章[：:\s]*/, '')
    .replace(/^[一二三四五六七八九十]+、\s*/, '')
    .replace(/^\d+(?:\.\d+)?[、.：:\s]+/, '')
    .trim()
}

function inferDifficulty(title) {
  if (/进阶|优化|评估|评测|性能|安全|多agent|multi|实战|源码|架构设计|工业|生产/.test(title.toLowerCase())) {
    return 'advanced'
  }
  if (/什么是|入门|概览|基础|核心定义|为什么|整体架构/.test(title.toLowerCase())) return 'beginner'
  return 'intermediate'
}

const tagRules = [
  ['Agent', /agent|智能体/i],
  ['RAG', /rag|检索增强/i],
  ['Harness', /harness/i],
  ['记忆', /记忆|memory|上下文/i],
  ['规划', /规划|planning|react|推理|意图/i],
  ['工具', /工具|tool|function call|mcp/i],
  ['检索', /检索|retrieval|向量|embedding|索引/i],
  ['生成', /生成|generation|llm|大模型/i],
  ['评测', /评估|评测|eval|指标|幻觉/i],
  ['工程化', /工程|部署|可观测|安全|guardrail|ci|沙箱/i],
  ['多智能体', /multi.?agent|多agent|多智能体/i],
]

function inferTags(title, summary, trackId) {
  const text = `${title} ${summary}`
  const tags = [tracks.find((track) => track.id === trackId)?.english_name ?? trackId]
  for (const [tag, pattern] of tagRules) {
    if (pattern.test(text) && !tags.includes(tag)) tags.push(tag)
  }
  return tags.slice(0, 5)
}

function findSectionEnd(headings, index, rawLength) {
  const current = headings[index]
  for (let cursor = index + 1; cursor < headings.length; cursor += 1) {
    if (headings[cursor].depth <= current.depth) return headings[cursor].position?.start.offset ?? rawLength
  }
  return rawLength
}

function sectionBody(raw, heading, endOffset) {
  const headingEnd = heading.position?.end.offset ?? heading.position?.start.offset ?? 0
  const firstBreak = raw.indexOf('\n', headingEnd)
  return raw.slice(firstBreak === -1 ? headingEnd : firstBreak + 1, endOffset).trim()
}

function extractSummary(markdown, fallbackTitle) {
  const tree = parser.parse(markdown)
  let summary = ''
  visit(tree, (node) => {
    if (summary || (node.type !== 'paragraph' && node.type !== 'listItem')) return
    const text = cleanText(toString(node))
    if (text.length >= 18 && !/^image\.?png$/i.test(text)) summary = text
  })
  if (!summary) summary = `${fallbackTitle}的核心概念、工作机制与应用方法。`
  return summary.slice(0, 168)
}

function extractKeyPoints(markdown, title, summary) {
  const tree = parser.parse(markdown)
  const candidates = []
  visit(tree, (node) => {
    if (node.type !== 'strong' && node.type !== 'listItem') return
    const text = cleanText(toString(node)).replace(/^[（(]?\d+[）).、\s]+/, '')
    if (text.length >= 2 && text.length <= 56 && !candidates.includes(text)) candidates.push(text)
  })
  const titleParts = cleanText(title).split(/[：:、/与和及]|\s+-\s+/).filter((part) => part.length >= 2)
  for (const part of titleParts) if (!candidates.includes(part)) candidates.push(part)
  if (candidates.length < 3) {
    for (const sentence of summary.split(/[，。；：]/)) {
      const text = cleanText(sentence)
      if (text.length >= 4 && text.length <= 48 && !candidates.includes(text)) candidates.push(text)
    }
  }
  return candidates.slice(0, 6)
}

async function pathExists(filePath) {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function rewriteAndCopyImages(markdown, document) {
  const documentDir = path.dirname(path.join(workspaceRoot, document.relativePath))
  const assetDir = path.join(publicContentRoot, 'assets', document.id)
  await mkdir(assetDir, { recursive: true })
  const imagePattern = /!\[([^\]]*)\]\(([^)]+)\)/g
  const matches = [...markdown.matchAll(imagePattern)]
  let rewritten = markdown

  for (const match of matches) {
    let rawUrl = match[2].trim().replace(/^<|>$/g, '')
    if (/^(https?:|data:)/i.test(rawUrl)) continue
    try {
      rawUrl = decodeURIComponent(rawUrl)
    } catch {
      // Keep malformed percent escapes literal and try the path as-is.
    }
    const sourcePath = path.resolve(documentDir, rawUrl)
    if (!sourcePath.startsWith(documentDir) || !(await pathExists(sourcePath))) continue
    const extension = path.extname(sourcePath).toLowerCase() || '.png'
    const fileName = `${hash(path.relative(documentDir, sourcePath), 12)}${extension}`
    await copyFile(sourcePath, path.join(assetDir, fileName))
    rewritten = rewritten.replace(match[0], `![${match[1]}](./content/assets/${document.id}/${fileName})`)
  }
  return rewritten
}

function canonicalKey(trackId, title) {
  const normalized = normalizeTitle(title)
  if (trackId === 'agent') {
    if (/什么是agent|agent的核心定义|对agent了解多少/.test(normalized)) return 'agent-basics'
    if (/agent和llm|agentvsllm/.test(normalized)) return 'agent-vs-llm'
    if (/agent.*整体架构|完整的agent.*架构/.test(normalized)) return 'agent-architecture'
    if (/agentloop/.test(normalized)) return 'agent-loop'
  }
  if (trackId === 'rag') {
    if (/rag是什么|overviewrag|概览/.test(normalized)) return 'rag-basics'
    if (/评估rag如何知道你的系统靠不靠谱/.test(normalized)) return 'rag-evaluation'
    if (/实战代码手把手搭建你的第一个rag/.test(normalized)) return 'rag-practice'
    if (/进阶技巧让你的rag系统脱颖而出/.test(normalized)) return 'rag-advanced'
  }
  return `${trackId}:${normalized}`
}

function sourceReference(document, section) {
  return {
    documentId: document.id,
    documentTitle: document.title,
    section: cleanText(section),
    sourcePath: document.relativePath,
  }
}

async function extractKnowledgePoints(document) {
  const absolutePath = path.join(workspaceRoot, document.relativePath)
  const raw = await readFile(absolutePath, 'utf8')
  const tree = parser.parse(raw)
  const headings = []
  visit(tree, 'heading', (node) => {
    if (node.depth === 2 || node.depth === 3) headings.push(node)
  })
  const selectedH2 = headings.filter((heading) => heading.depth === 2)
  const selectedH3 = headings
    .filter((heading) => heading.depth === 3 && !ignoredTitles.has(cleanText(toString(heading))))
    .slice(0, Math.max(0, 36 - selectedH2.length))
  const selected = new Set([...selectedH2, ...selectedH3])
  const sections = []

  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index]
    if (!selected.has(heading)) continue
    const title = cleanText(toString(heading)).replace(/^\*+|\*+$/g, '')
    if (!title || ignoredTitles.has(title)) continue
    const body = sectionBody(raw, heading, findSectionEnd(headings, index, raw.length))
    if (cleanText(body).length < 36) continue
    const articleMarkdown = await rewriteAndCopyImages(body, document)
    const summary = extractSummary(body, title)
    sections.push({
      canonicalKey: canonicalKey(document.trackId, title),
      trackId: document.trackId,
      title,
      summary,
      difficulty: inferDifficulty(title),
      tags: inferTags(title, summary, document.trackId),
      keyPoints: extractKeyPoints(body, title, summary),
      sourceRef: sourceReference(document, title),
      articleMarkdown,
    })
  }
  return sections
}

function mergeKnowledgeSections(sections) {
  const merged = new Map()
  for (const section of sections) {
    const existing = merged.get(section.canonicalKey)
    if (!existing) {
      const slug = `${section.trackId}-${slugify(section.title)}-${hash(section.canonicalKey, 6)}`
      merged.set(section.canonicalKey, {
        id: `${section.trackId}-${hash(section.canonicalKey)}`,
        slug,
        track_id: section.trackId,
        title: section.title,
        summary: section.summary,
        difficulty: section.difficulty,
        tags: section.tags,
        key_points: section.keyPoints,
        source_refs: [section.sourceRef],
        related_ids: [],
        article_markdown: section.articleMarkdown,
      })
      continue
    }
    existing.source_refs.push(section.sourceRef)
    existing.tags = [...new Set([...existing.tags, ...section.tags])].slice(0, 6)
    existing.key_points = [...new Set([...existing.key_points, ...section.keyPoints])].slice(0, 8)
    existing.article_markdown += `\n\n---\n\n> 补充来源：${section.sourceRef.documentTitle} · ${section.title}\n\n${section.articleMarkdown}`
  }

  const points = [...merged.values()]
  for (const point of points) {
    point.related_ids = points
      .filter((candidate) => candidate.id !== point.id && candidate.track_id === point.track_id)
      .map((candidate) => ({
        id: candidate.id,
        overlap: candidate.tags.filter((tag) => point.tags.includes(tag)).length,
      }))
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, 4)
      .map((candidate) => candidate.id)
  }
  for (const link of curatedCrossTrackLinks) {
    const left = points.find((point) => point.track_id === link.left[0] && link.left[1].test(point.title))
    const right = points.find((point) => point.track_id === link.right[0] && link.right[1].test(point.title))
    if (!left || !right) continue
    if (!left.related_ids.includes(right.id)) left.related_ids.push(right.id)
    if (!right.related_ids.includes(left.id)) right.related_ids.push(left.id)
  }
  return points
}

function applyCurriculum(points) {
  const assigned = new Set()
  for (const track of tracks) {
    const sourcePoints = points.filter((point) => point.track_id === track.id)
    const stages = curriculumManifest
      .filter((stage) => stage.track_id === track.id)
      .sort((a, b) => a.order_index - b.order_index)
    const ordered = []
    for (const stage of stages) {
      stage.source_indexes.forEach((sourceIndex) => {
        const point = sourcePoints[sourceIndex - 1]
        if (!point) throw new Error(`${stage.id} 引用了不存在的原始知识点 ${sourceIndex}`)
        if (assigned.has(point.id)) throw new Error(`${point.id} 被重复分配到课程阶段`)
        assigned.add(point.id)
        ordered.push({ point, stage })
      })
    }
    ordered.forEach(({ point, stage }, index) => {
      point.short_title = shortTitle(point.title)
      point.stage_id = stage.id
      point.order_index = index + 1
      point.prerequisite_ids = index === 0 ? [] : [ordered[index - 1].point.id]
    })
  }
  if (assigned.size !== points.length) {
    const missing = points.filter((point) => !assigned.has(point.id)).map((point) => point.id)
    throw new Error(`存在未分配的知识点：${missing.join(', ')}`)
  }
  return points
}

function option(id, text) {
  return { id, text: cleanText(text).slice(0, 150) }
}

function buildChoiceQuestions(points) {
  const questions = []
  for (const track of tracks) {
    const trackPoints = points.filter((point) => point.track_id === track.id)
    trackPoints.forEach((point, index) => {
      const alternatives = trackPoints.filter((candidate) => candidate.id !== point.id)
      const sourceRef = point.source_refs[0]
      if (index % 3 === 0) {
        const distractors = alternatives.slice(index % Math.max(1, alternatives.length)).concat(alternatives).slice(0, 3)
        const options = [option('correct', point.summary), ...distractors.map((item, i) => option(`wrong-${i}`, item.summary))]
        questions.push({
          id: `choice-${track.id}-${hash(`${point.id}:single`)}`,
          track_id: track.id,
          kind: 'choice',
          question_type: 'single',
          prompt: `以下哪项最符合「${point.title}」的核心说明？`,
          difficulty: point.difficulty,
          knowledge_point_ids: [point.id],
          options,
          correct_option_ids: ['correct'],
          explanation: `${point.summary} 关键点：${point.key_points.slice(0, 3).join('、')}。`,
          reference_answer: null,
          key_point_groups: [],
          source_ref: sourceRef,
        })
      } else if (index % 3 === 1) {
        const correctTexts = [...new Set([...point.key_points, point.title])].slice(0, 2)
        const wrongTexts = alternatives.flatMap((item) => item.key_points).filter((text) => !correctTexts.includes(text)).slice(0, 2)
        questions.push({
          id: `choice-${track.id}-${hash(`${point.id}:multiple`)}`,
          track_id: track.id,
          kind: 'choice',
          question_type: 'multiple',
          prompt: `以下哪些内容直接属于「${point.title}」的关键点？`,
          difficulty: point.difficulty,
          knowledge_point_ids: [point.id],
          options: [
            ...correctTexts.map((text, i) => option(`correct-${i}`, text)),
            ...wrongTexts.map((text, i) => option(`wrong-${i}`, text)),
          ],
          correct_option_ids: correctTexts.map((_, i) => `correct-${i}`),
          explanation: `本题对应的核心要点包括：${correctTexts.join('、')}。`,
          reference_answer: null,
          key_point_groups: [],
          source_ref: sourceRef,
        })
      } else {
        const isTrue = index % 2 === 0
        const statement = isTrue ? point.summary : alternatives[0]?.summary ?? point.summary
        questions.push({
          id: `choice-${track.id}-${hash(`${point.id}:boolean`)}`,
          track_id: track.id,
          kind: 'choice',
          question_type: 'boolean',
          prompt: `判断：关于「${point.title}」，${statement}`,
          difficulty: point.difficulty,
          knowledge_point_ids: [point.id],
          options: [option('true', '正确'), option('false', '错误')],
          correct_option_ids: [isTrue ? 'true' : 'false'],
          explanation: point.summary,
          reference_answer: null,
          key_point_groups: [],
          source_ref: sourceRef,
        })
      }
    })
  }
  return questions
}

function termsForKeyPoint(keyPoint) {
  const terms = [cleanText(keyPoint)]
  const parenthetical = keyPoint.match(/[（(]([^）)]+)[）)]/)
  if (parenthetical?.[1]) terms.push(cleanText(parenthetical[1]))
  const leading = keyPoint.split(/[（(:：]/)[0]
  if (cleanText(leading).length >= 2) terms.push(cleanText(leading))
  return [...new Set(terms.filter((term) => term.length >= 2))]
}

function groupsFromKeyPoints(keyPoints, title) {
  const points = [...new Set([...keyPoints, ...cleanText(title).split(/[：:、/]/)])]
    .map(cleanText)
    .filter((point) => point.length >= 2 && point.length <= 56)
    .slice(0, 6)
  while (points.length < 3) points.push(`${cleanText(title)}${points.length + 1}`)
  return points.map((label) => ({ label, terms: termsForKeyPoint(label), weight: 1 }))
}

function buildInterviewQuestions(points) {
  const questions = []
  for (const track of tracks) {
    const trackPoints = points.filter((point) => point.track_id === track.id).slice(0, 20)
    for (const point of trackPoints) {
      questions.push({
        id: `interview-${track.id}-${hash(point.id)}`,
        track_id: track.id,
        kind: 'interview',
        question_type: null,
        prompt: `请解释「${point.title}」的核心概念、工作机制和实际价值。`,
        difficulty: point.difficulty,
        knowledge_point_ids: [point.id],
        options: [],
        correct_option_ids: [],
        explanation: '',
        reference_answer: `${point.summary}\n\n回答时建议覆盖：${point.key_points.join('、')}。`,
        key_point_groups: groupsFromKeyPoints(point.key_points, point.title),
        source_ref: point.source_refs[0],
      })
    }
  }
  return questions
}

function inferTrackFromQuestion(text) {
  if (/rag|retrieval|检索|向量|embedding|索引|召回/i.test(text)) return 'rag'
  if (/harness|agents\.md|ci\/?cd|沙箱|可观测|trace/i.test(text)) return 'harness'
  return 'agent'
}

async function extractInterviewQuestions(points) {
  const absolutePath = path.join(workspaceRoot, interviewDocument.relativePath)
  const original = await readFile(absolutePath, 'utf8')
  const cutoff = original.search(/^## 一、网络基础八股文/m)
  const raw = cutoff === -1 ? original : original.slice(0, cutoff)
  const tree = parser.parse(raw)
  const headings = []
  visit(tree, 'heading', (node) => {
    if (node.depth === 3) headings.push(node)
  })
  const questions = []
  const pointsByTrack = Object.fromEntries(tracks.map((track) => [track.id, points.filter((point) => point.track_id === track.id)]))

  for (let index = 0; index < headings.length && questions.length < 120; index += 1) {
    const heading = headings[index]
    const title = cleanText(toString(heading))
    const end = findSectionEnd(headings, index, raw.length)
    const body = sectionBody(raw, heading, end)
    if (title.length < 6 || cleanText(body).length < 40) continue
    const trackId = inferTrackFromQuestion(`${title} ${body.slice(0, 500)}`)
    const summary = extractSummary(body, title)
    const keyPoints = extractKeyPoints(body, title, summary)
    const relatedPoint = pointsByTrack[trackId].find((point) =>
      point.tags.some((tag) => inferTags(title, summary, trackId).includes(tag)),
    ) ?? pointsByTrack[trackId][0]
    questions.push({
      id: `interview-source-${hash(`${title}:${index}`)}`,
      track_id: trackId,
      kind: 'interview',
      question_type: null,
      prompt: title,
      difficulty: inferDifficulty(title),
      knowledge_point_ids: relatedPoint ? [relatedPoint.id] : [],
      options: [],
      correct_option_ids: [],
      explanation: '',
      reference_answer: cleanText(body).slice(0, 1800),
      key_point_groups: groupsFromKeyPoints(keyPoints, title),
      source_ref: sourceReference(interviewDocument, title),
    })
  }
  return questions
}

function validateSeed(seed) {
  const errors = []
  const pointIds = new Set(seed.knowledge_points.map((point) => point.id))
  const pointSlugs = new Set(seed.knowledge_points.map((point) => point.slug))
  const questionIds = new Set(seed.questions.map((question) => question.id))
  if (pointIds.size !== seed.knowledge_points.length) errors.push('知识点 ID 不唯一')
  if (pointSlugs.size !== seed.knowledge_points.length) errors.push('知识点 slug 不唯一')
  if (questionIds.size !== seed.questions.length) errors.push('题目 ID 不唯一')
  const choiceCount = seed.questions.filter((question) => question.kind === 'choice').length
  const interviewCount = seed.questions.filter((question) => question.kind === 'interview').length
  if (seed.knowledge_points.length !== 100) errors.push(`知识点必须恰好为 100 个：${seed.knowledge_points.length}`)
  if (choiceCount < 100) errors.push(`客观题不足 100 道：${choiceCount}`)
  if (interviewCount < 60) errors.push(`自由题不足 60 道：${interviewCount}`)
  for (const track of tracks) {
    const trackChoices = seed.questions.filter((question) => question.kind === 'choice' && question.track_id === track.id).length
    const trackInterviews = seed.questions.filter((question) => question.kind === 'interview' && question.track_id === track.id).length
    if (trackChoices < 20) errors.push(`${track.name} 客观题不足 20 道`)
    if (trackInterviews < 20) errors.push(`${track.name} 自由题不足 20 道`)
  }
  for (const point of seed.knowledge_points) {
    for (const relatedId of point.related_ids) if (!pointIds.has(relatedId)) errors.push(`${point.id} 引用了缺失的关联知识点`)
    if (!point.stage_id || !Number.isInteger(point.order_index)) errors.push(`${point.id} 缺少课程阶段或顺序`)
    for (const prerequisiteId of point.prerequisite_ids) {
      if (!pointIds.has(prerequisiteId)) errors.push(`${point.id} 引用了缺失的前置知识点`)
    }
    if (!seed.questions.some((question) => question.kind === 'choice' && question.knowledge_point_ids.includes(point.id))) {
      errors.push(`${point.id} 没有对应客观题`)
    }
  }
  const stageIds = new Set(seed.learning_stages.map((stage) => stage.id))
  if (stageIds.size !== seed.learning_stages.length) errors.push('课程阶段 ID 不唯一')
  for (const point of seed.knowledge_points) if (!stageIds.has(point.stage_id)) errors.push(`${point.id} 的课程阶段不存在`)
  for (const stage of seed.learning_stages) {
    const stagePointIds = seed.knowledge_points.filter((point) => point.stage_id === stage.id).map((point) => point.id)
    const stageChoices = seed.questions.filter((question) =>
      question.kind === 'choice' && question.knowledge_point_ids.some((id) => stagePointIds.includes(id)),
    )
    if (stageChoices.length < 3) errors.push(`${stage.id} 客观题不足 3 道`)
  }
  const visiting = new Set()
  const visited = new Set()
  const byId = new Map(seed.knowledge_points.map((point) => [point.id, point]))
  function visitPrerequisites(id) {
    if (visiting.has(id)) return false
    if (visited.has(id)) return true
    visiting.add(id)
    for (const prerequisiteId of byId.get(id)?.prerequisite_ids ?? []) {
      if (!visitPrerequisites(prerequisiteId)) return false
    }
    visiting.delete(id)
    visited.add(id)
    return true
  }
  for (const id of pointIds) if (!visitPrerequisites(id)) errors.push(`前置关系存在环：${id}`)
  for (const question of seed.questions) {
    if (!question.source_ref?.documentTitle) errors.push(`${question.id} 缺少出处`)
    if (question.kind === 'choice' && (!question.options.length || !question.correct_option_ids.length)) {
      errors.push(`${question.id} 缺少选项或答案`)
    }
    if (question.kind === 'interview' && question.key_point_groups.length < 3) errors.push(`${question.id} 评分概念组不足`)
  }
  if (errors.length) throw new Error(`内容校验失败：\n- ${[...new Set(errors)].join('\n- ')}`)
  return { choiceCount, interviewCount }
}

async function main() {
  await rm(publicContentRoot, { recursive: true, force: true })
  await mkdir(publicContentRoot, { recursive: true })
  await mkdir(generatedRoot, { recursive: true })

  const sections = []
  for (const document of documents) sections.push(...(await extractKnowledgePoints(document)))
  const knowledgePoints = applyCurriculum(mergeKnowledgeSections(sections))
  const choiceQuestions = buildChoiceQuestions(knowledgePoints)
  const generatedInterviews = buildInterviewQuestions(knowledgePoints)
  const sourceInterviews = await extractInterviewQuestions(knowledgePoints)
  const seed = {
    generated_at: new Date().toISOString(),
    tracks,
    learning_stages: curriculumManifest.map(({ source_indexes: _sourceIndexes, ...stage }) => stage),
    knowledge_points: knowledgePoints,
    questions: [...choiceQuestions, ...generatedInterviews, ...sourceInterviews],
  }
  const counts = validateSeed(seed)
  await writeFile(path.join(generatedRoot, 'supabase-seed.json'), JSON.stringify(seed, null, 2), 'utf8')
  await writeFile(
    path.join(generatedRoot, 'content-summary.json'),
    JSON.stringify(
      {
        tracks: tracks.length,
        knowledgePoints: knowledgePoints.length,
        choiceQuestions: counts.choiceCount,
        interviewQuestions: counts.interviewCount,
      },
      null,
      2,
    ),
    'utf8',
  )
  console.log(`内容生成完成：${knowledgePoints.length} 个知识点，${counts.choiceCount} 道客观题，${counts.interviewCount} 道自由题。`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
