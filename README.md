# Walnut

[个人网站](https://wa1nuqtq.github.io/) · Astro 6 · Node.js 24 · pnpm 10.33

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

运行 `corepack pnpm build` 生成 `dist/`，用 `corepack pnpm preview` 检查正式页面。推送到 `main` 会触发 [GitHub Pages 部署](.github/workflows/deploy.yml)。

## 写文章

```sh
corepack pnpm new-post study/example
```

所有文章使用[同一个模板](templates/post.md)，新建文件默认是草稿。完成后把 `draft` 改成 `false`，再构建发布。`toc` 控制目录，长笔记会自动提供查找和续读。文章默认用文件路径作为网址，移动已发布的文件时用 `slug` 保留原地址。

- [文章](src/content/posts/)分为 `study`、`papers`、`projects` 和 `games`。配图和视频按文章放在 [public/images/](public/images/) 下，正文用 `/images/项目名/文件名` 引用。`public/` 内的文件会随站点发布。
- 需要拖动对比两张图时，把文章后缀改为 `.mdx`，参考 [OneCap](src/content/posts/projects/OneCap.mdx) 使用 [ImageComparison](src/components/Reader/ImageComparison.astro)。两张图用相同的尺寸和机位。
- [演示](src/demos/index.ts)只登记可公开的成片。将素材放进 `src/demos/项目名/`，用 `import image from './项目名/图片.webp?url'` 引入。支持单图、视频和前后对比。没有成片时保留望远镜插画。
- 课程作业和运行说明保存在本地的 `assignments/` 和 `docs/assignments.md`，构建网站时无需下载。

## 维护网站

| 想改的内容 | 对应位置 |
| --- | --- |
| 名字、简介、配色和联系链接 | [src/config.ts](src/config.ts) |
| 首页、文章、演示和关于页 | [src/pages/](src/pages/) 和 [关于我的正文](src/content/about.md) |
| 全站布局和样式 | [Layout.astro](src/layouts/Layout.astro) 和 [src/styles/](src/styles/) |
| 目录、查找、配图和公式 | [Reader](src/components/Reader/) 和 [Markdown 插件](src/plugins/) |
| 星球插画、开场字幕和播放 | [Sky](src/components/Sky/)、[film.ts](src/components/Sky/story/film.ts) 和 [player.ts](src/components/Sky/story/player.ts) |
| 文章图片、矢量图和分享封面 | [scripts/build/](scripts/build/) |

首次进入首页播放约 30 秒的无声短片，之后可在关于页重播。直接打开文章、带锚点的链接或启用减少动态效果时跳过自动播放。

构建时用本地 Chromium 生成文章封面和 Mermaid 矢量图。可设置 `CHROME_BIN` 或运行 `corepack pnpm exec playwright install chromium --only-shell`。没有 Chromium 时使用站点封面，访客的浏览器会渲染流程图。

[本地字体](public/fonts/)附带 OFL 许可。需要更新中文字形时，安装 `fonttools[woff]` 后运行 `python scripts/fonts.py NotoSansSC.ttf NotoSerifSC.ttf`。可加第三个参数指定 Newsreader Italic 可变字体。
