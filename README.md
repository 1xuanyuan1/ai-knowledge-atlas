# AI 知识图鉴

线上地址：[https://kl.dduke.cn](https://kl.dduke.cn)

基于本目录上一级的 Agent、RAG、Harness 与 AI 面试资料构建的静态 React 网站。知识内容、题库、进度、错题和练习历史存储在 Supabase；原始 Markdown 保持只读。

## 1. 初始化 Supabase

1. 新建 Supabase 项目。
2. 在 SQL Editor 执行 `supabase/migrations/202608170001_initial_schema.sql`。
3. 在 **Authentication → Providers → Anonymous Sign-Ins** 启用匿名登录。
4. 复制 `.env.example` 为 `.env.local`，填写项目 URL、Anon Key 和 Service Role Key。

Service Role Key 只供本地导入脚本使用，不得写入 `VITE_` 变量或提交到版本库。

## 2. 生成并导入资料

```bash
pnpm install
pnpm db:seed
```

`content:generate` 会优先读取仓库内只读备份 `content-source/`，开发目录中没有该备份时则兼容读取上一级原始资料。脚本会执行以下工作：

- 解析三篇主资料的 H2/H3 章节，并合并重复主题。
- 从 AI 面试资料中只截取 AI 相关部分，排除网络与 Python 通用八股。
- 复制 Markdown 图片到 `public/content/assets/`，重写中文和百分号编码路径。
- 校验知识点、关联关系、图片、答案和三条学习路径的题量。
- 生成 `.generated/supabase-seed.json`，随后由 `db:seed` 使用 Service Role 导入 Supabase。

## 3. 本地开发与验证

```bash
pnpm dev
pnpm test
pnpm build
pnpm preview
```

网站使用 Hash Router 和相对资源路径，可部署到任意静态子目录。浏览器本地只保存 Supabase 匿名会话令牌；知识、题库和学习数据均从 Supabase 读取。

## 4. GitHub Pages 部署

`main` 分支的每次推送都会触发 `.github/workflows/deploy.yml`，完成测试、构建和 GitHub Pages 发布。仓库需配置：

- Actions Variable：`VITE_SUPABASE_URL`
- Actions Secret：`VITE_SUPABASE_ANON_KEY`
- Pages 部署源：GitHub Actions

`public/CNAME` 已将 Pages 自定义域名设为 `kl.dduke.cn`。DNSPod 需添加主机记录 `kl` 的 CNAME，指向 `<GitHub 用户名>.github.io`。

## 素材说明

`public/assets/generated/` 中的机器人与三张学习路径插画由本地 Bitto CLI 生成，再通过 `scripts/remove-chroma.py` 去除绿幕背景。可复用的提示词保存在 `scripts/image-prompts/`。
