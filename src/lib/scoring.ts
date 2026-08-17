import type { ChoiceQuestion, InterviewQuestion, InterviewScore, MasteryStatus } from '../types'

export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/[\s`~!@#$%^&*()_+\-=\[\]{};:'"\\|,.<>/?，。！？、；：“”‘’（）【】《》]+/g, '')
}

export function scoreChoice(question: ChoiceQuestion, selected: string[]) {
  const expected = [...question.correctOptionIds].sort()
  const actual = [...selected].sort()
  const correct = expected.length === actual.length && expected.every((id, index) => id === actual[index])
  return { correct, score: correct ? 100 : 0 }
}

export function masteryFromScore(score: number): MasteryStatus {
  if (score >= 80) return 'mastered'
  if (score >= 50) return 'review'
  return 'viewed'
}

export function scoreInterview(question: InterviewQuestion, answer: string): InterviewScore {
  const normalized = normalizeAnswer(answer)
  const matched = question.keyPointGroups.filter((group) =>
    group.terms.some((term) => normalized.includes(normalizeAnswer(term))),
  )
  const missing = question.keyPointGroups.filter((group) => !matched.includes(group))
  const totalWeight = question.keyPointGroups.reduce((sum, group) => sum + group.weight, 0) || 1
  const matchedWeight = matched.reduce((sum, group) => sum + group.weight, 0)
  const score = Math.round((matchedWeight / totalWeight) * 100)
  return { score, matched, missing, level: masteryFromScore(score) }
}
