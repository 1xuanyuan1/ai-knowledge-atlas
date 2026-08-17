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

async function mockSupabase(page: Page) {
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
      await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' })
      return
    }
    const source = table === 'tracks'
      ? seed.tracks
      : table === 'knowledge_points'
        ? seed.knowledge_points
        : table === 'questions'
          ? seed.questions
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
}

test.beforeAll(() => mkdirSync(screenshotDir, { recursive: true }))
test.beforeEach(async ({ page }) => mockSupabase(page))

test('浏览知识地图、筛选知识点并打开详情', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: /把零散的 AI 知识/ })).toBeVisible()
  await expect(page.getByText('Agent 智能体')).toBeVisible()
  await page.screenshot({ path: path.join(screenshotDir, 'home-desktop.png'), fullPage: true })

  await page.getByRole('link', { name: /知识点/ }).first().click()
  await expect(page.getByRole('heading', { name: '知识点图鉴' })).toBeVisible()
  await page.getByLabel('搜索知识点').fill('Agent')
  await expect(page.locator('.knowledge-card').first()).toBeVisible()
  await page.locator('.knowledge-card .card-link').first().click()
  await expect(page.getByText('内容出处')).toBeVisible()
  await expect(page.locator('.markdown-body')).not.toBeEmpty()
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
