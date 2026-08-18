import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, type Page, test } from '@playwright/test'

const seed = JSON.parse(readFileSync(path.resolve('.generated/supabase-seed.json'), 'utf8'))
const screenshotDir = path.resolve('test-results/screenshots')

function mockJwt() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.mock`
}

function applyFilters(rows: Record<string, unknown>[], url: URL) {
  let filtered = rows
  for (const [key, rawValue] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue
    if (rawValue.startsWith('eq.')) {
      const expected = decodeURIComponent(rawValue.slice(3))
      filtered = filtered.filter((row) => String(row[key]) === expected)
    } else if (rawValue.startsWith('in.(')) {
      const expected = rawValue.slice(4, -1).split(',').map(decodeURIComponent)
      filtered = filtered.filter((row) => expected.includes(String(row[key])))
    }
  }
  const limit = Number(url.searchParams.get('limit') ?? filtered.length)
  return filtered.slice(0, limit)
}

type MockState = {
  progress: Record<string, unknown>[]
  assessments: Record<string, unknown>[]
}

async function mockSupabase(page: Page, initial?: Partial<MockState>) {
  const state: MockState = { progress: [...(initial?.progress ?? [])], assessments: [...(initial?.assessments ?? [])] }
  await page.route('http://127.0.0.1:54321/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.startsWith('/auth/v1/')) {
      const now = new Date().toISOString()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: mockJwt(),
          refresh_token: 'mock-refresh-token',
          expires_in: 3600,
          token_type: 'bearer',
          user: {
            id: '11111111-1111-4111-8111-111111111111',
            aud: 'authenticated',
            role: 'authenticated',
            email: '',
            is_anonymous: true,
            created_at: now,
            updated_at: now,
            app_metadata: { provider: 'anonymous', providers: ['anonymous'] },
            user_metadata: {},
          },
        }),
      })
      return
    }
    const table = url.pathname.split('/').filter(Boolean).at(-1) ?? ''
    if (request.method() !== 'GET') {
      const body = request.postDataJSON?.() as Record<string, unknown> | Record<string, unknown>[] | null
      const rows = Array.isArray(body) ? body : body ? [body] : []
      if (url.pathname.endsWith('/rpc/complete_knowledge_point')) {
        const pointId = String(rows[0]?.p_knowledge_point_id ?? '')
        const now = new Date().toISOString()
        const existing = state.progress.find((row) => row.knowledge_point_id === pointId)
        if (existing) Object.assign(existing, { status: 'mastered', completed_at: now, updated_at: now })
        else state.progress.push({ user_id: '11111111-1111-4111-8111-111111111111', knowledge_point_id: pointId, status: 'mastered', viewed_at: now, completed_at: now, updated_at: now })
      } else if (table === 'user_progress') {
        rows.forEach((row) => {
          const existing = state.progress.find((candidate) => candidate.knowledge_point_id === row.knowledge_point_id)
          if (!existing) state.progress.push({ ...row, completed_at: row.completed_at ?? null })
        })
      } else if (table === 'assessment_attempts') {
        rows.forEach((row, index) => state.assessments.unshift({ ...row, id: `assessment-${state.assessments.length + index}`, created_at: new Date().toISOString() }))
      }
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(rows) })
      return
    }
    const source = table === 'tracks'
      ? seed.tracks
      : table === 'learning_stages'
        ? seed.learning_stages
      : table === 'knowledge_points'
        ? seed.knowledge_points
        : table === 'questions'
          ? seed.questions
          : table === 'user_progress'
            ? state.progress
            : table === 'assessment_attempts'
              ? state.assessments
          : []
    const rows = applyFilters(source, url)
    const wantsObject = request.headers().accept?.includes('application/vnd.pgrst.object')
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(wantsObject ? rows[0] ?? null : rows),
      headers: { 'content-range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
    })
  })
  return state
}

test.beforeAll(() => mkdirSync(screenshotDir, { recursive: true }))
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.title.includes('通过方向大考')) {
    const now = new Date().toISOString()
    const agentPoints = seed.knowledge_points.filter((point: { track_id: string }) => point.track_id === 'agent')
    const agentStages = seed.learning_stages.filter((stage: { track_id: string }) => stage.track_id === 'agent')
    await mockSupabase(page, {
      progress: agentPoints.map((point: { id: string }) => ({ user_id: '11111111-1111-4111-8111-111111111111', knowledge_point_id: point.id, status: 'mastered', viewed_at: now, completed_at: now, updated_at: now })),
      assessments: agentStages.map((stage: { id: string }, index: number) => ({ id: `stage-pass-${index}`, user_id: '11111111-1111-4111-8111-111111111111', scope_type: 'stage', stage_id: stage.id, track_id: 'agent', question_ids: [], score: 100, passed: true, created_at: now })),
    })
  } else if (testInfo.title.includes('通过阶段小测')) {
    const now = new Date().toISOString()
    const firstStageIds = seed.knowledge_points.filter((point: { stage_id: string }) => point.stage_id === 'agent-a1').map((point: { id: string }) => point.id)
    await mockSupabase(page, {
      progress: firstStageIds.map((id: string) => ({ user_id: '11111111-1111-4111-8111-111111111111', knowledge_point_id: id, status: 'mastered', viewed_at: now, completed_at: now, updated_at: now })),
    })
  } else await mockSupabase(page)
})

test('浏览知识地图、筛选知识点并打开详情', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: /把零散的 AI 知识/ })).toBeVisible()
  await expect(page.locator('.track-card-agent').getByText('Agent 智能体')).toBeVisible()
  await expect(page.locator('.desktop-knowledge-graph')).toBeVisible()
  await page.locator('.atlas-node-stage').first().click()
  await expect(page.locator('.atlas-node-point').first()).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'home-desktop.png'), fullPage: true })

  await page.getByRole('link', { name: /知识点/ }).first().click()
  await expect(page.getByRole('heading', { name: '知识点图鉴' })).toBeVisible()
  await page.getByLabel('搜索知识点').fill('Agent')
  await expect(page.locator('.knowledge-card').first()).toBeVisible()
  await page.locator('.knowledge-card .card-link').first().click()
  await expect(page.getByText('内容出处')).toBeVisible()
  await expect(page.locator('.markdown-body')).not.toBeEmpty()
})

test('文章图片可放大并拖动查看细节', async ({ page }) => {
  const pointWithImage = seed.knowledge_points.find((point: { article_markdown: string }) => point.article_markdown.includes('!['))
  if (!pointWithImage) throw new Error('没有找到包含图片的知识点。')
  await page.goto(`/#/knowledge/${pointWithImage.slug}`)

  const imageTrigger = page.locator('.zoomable-image-trigger').first()
  await expect(imageTrigger).toBeVisible()
  await imageTrigger.click()
  await expect(page.getByRole('dialog', { name: /查看大图/ })).toBeVisible()

  await page.getByRole('button', { name: '放大图片' }).click()
  await page.getByRole('button', { name: '放大图片' }).click()
  await expect(page.locator('.image-lightbox-toolbar output')).toHaveText('200%')

  const stage = page.locator('.image-lightbox-stage')
  const image = page.locator('.image-lightbox-image')
  const initialTransform = await image.getAttribute('style')
  const bounds = await stage.boundingBox()
  if (!bounds) throw new Error('无法获取大图舞台尺寸。')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width / 2 - 100, bounds.y + bounds.height / 2 - 80)
  await page.mouse.up()
  await expect.poll(() => image.getAttribute('style')).not.toBe(initialTransform)
  await page.screenshot({ path: path.join(screenshotDir, 'image-lightbox-desktop.png') })

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /查看大图/ })).toBeHidden()
})

test('主线一次只解锁一节，完成后继续到下一节', async ({ page }) => {
  await page.goto('/#/learn/agent')
  await expect(page.getByRole('heading', { name: 'Agent 智能体 学习路线' })).toBeVisible()
  const lessons = page.locator('.route-lessons li')
  await expect(lessons.nth(0)).not.toHaveClass(/is-locked/)
  await expect(lessons.nth(1)).toHaveClass(/is-locked/)
  await lessons.nth(0).getByRole('link').click()
  await page.getByRole('button', { name: /学完并继续/ }).click()
  await expect(page).toHaveURL(/knowledge\/agent-1-1/)
  await expect(page.getByText('第 2 / 34 节')).toBeVisible()
})

test('未完成阶段时阶段小测保持锁定', async ({ page }) => {
  await page.goto('/#/exam/stage/agent-a1')
  await expect(page.getByRole('heading', { name: /尚未解锁/ })).toBeVisible()
  await expect(page.getByText(/完成本阶段全部知识点/)).toBeVisible()
})

test('通过阶段小测后刷新仍保留最佳成绩', async ({ page }) => {
  await page.goto('/#/exam/stage/agent-a1')
  await page.getByRole('button', { name: /开始考试/ }).click()
  for (let index = 0; index < 3; index += 1) {
    const prompt = await page.locator('.question-card h1').innerText()
    const question = seed.questions.find((candidate: { prompt: string; kind: string }) => candidate.kind === 'choice' && candidate.prompt === prompt)
    for (const optionId of question.correct_option_ids) {
      await page.locator(`.option-button[data-option-id="${optionId}"]`).click()
    }
    await page.getByRole('button', { name: index === 2 ? /交卷/ : /下一题/ }).click()
  }
  await expect(page.getByRole('heading', { name: '考试通过！' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('历史最佳')).toBeVisible()
  await expect(page.getByText('100', { exact: true })).toBeVisible()
})

test('通过方向大考后刷新仍显示方向徽章', async ({ page }) => {
  await page.goto('/#/exam/track/agent')
  await expect(page.getByRole('heading', { name: 'Agent 方向大考' })).toBeVisible()
  await page.getByRole('button', { name: /开始考试/ }).click()
  for (let index = 0; index < 15; index += 1) {
    const prompt = await page.locator('.question-card h1').innerText()
    const question = seed.questions.find((candidate: { prompt: string; kind: string }) => candidate.kind === 'choice' && candidate.prompt === prompt)
    for (const optionId of question.correct_option_ids) {
      await page.locator(`.option-button[data-option-id="${optionId}"]`).click()
    }
    await page.getByRole('button', { name: index === 14 ? /交卷/ : /下一题/ }).click()
  }
  await expect(page.getByText('恭喜获得 Agent 方向徽章。')).toBeVisible()
  await page.reload()
  await expect(page.getByText('历史最佳')).toBeVisible()
  await page.goto('/#/learn/agent')
  await expect(page.getByText('方向徽章已获得')).toBeVisible()
})

test('完成一轮客观题并获得云端结果页', async ({ page }) => {
  await page.goto('/#/practice')
  await expect(page.getByRole('heading', { name: '模拟答题' })).toBeVisible()
  await page.getByRole('button', { name: /开始答题/ }).click()

  for (let index = 0; index < 10; index += 1) {
    await expect(page.locator('.question-card')).toBeVisible()
    await page.locator('.option-button').first().click()
    await page.getByRole('button', { name: '提交答案' }).click()
    await expect(page.locator('.answer-feedback')).toBeVisible()
    await page.getByRole('button', { name: index === 9 ? /查看结果/ : /下一题/ }).click()
  }

  await expect(page.getByRole('heading', { name: '本轮练习完成！' })).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'practice-result.png'), fullPage: true })
})

test('自由作答显示关键点覆盖反馈', async ({ page }) => {
  await page.goto('/#/practice')
  await page.getByRole('button', { name: /面试自由作答/ }).click()
  await page.getByRole('button', { name: /开始答题/ }).click()
  await page.locator('textarea').fill('这个方案包含 Agent 的规划、记忆、工具调用和反馈闭环，并需要评测与错误恢复。')
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.locator('.answer-feedback')).toBeVisible()
  await expect(page.getByText('查看参考答案')).toBeVisible()
})

test('移动端首页保持单列卡片与可用导航', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: /把零散的 AI 知识/ })).toBeVisible()
  await page.getByRole('button', { name: '打开导航' }).click()
  await expect(page.getByLabel('主导航').getByRole('link', { name: '模拟答题' })).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'home-mobile.png'), fullPage: true })
})
