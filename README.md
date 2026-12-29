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
- [演示页](src/pages/demos.astro)展示 [OneCap、SwiftCap 和 EyeGaze 的效果](src/demos/index.ts)。构建时设置 `PUBLIC_DEMO_URL` 即可从各自的演示跳转到对应工作台。领码、上传、预览和取件在[独立服务](service/README.md)完成，用 `corepack pnpm demo:build` 单独构建。
- 课程作业和运行说明保存在本地的 `assignments/` 和 `docs/assignments.md`，构建网站时无需下载。

### 插图和视频

正文用 Markdown 写，图片尺寸、加载方式和排版由网站处理。最简单的写法是 `![说明](/images/项目名/图片.webp)`。如果需要单独的图注，在图片下一行写斜体，里面可以放课件链接。

```md
![L1 和 L2 的单位等距线](/images/CS231/02-classification/p31-distance.png)
*线上每一点到原点的距离都是 1。 [第 2 讲 · p.31](https://cs231n.stanford.edu/slides/2025/lecture_2.pdf#page=31)*
```

连续写几张图会并排显示，空一行就另起一组。每张图后可各写一行图注，两张图也可以共用最后一行图注。[OneCap](src/content/posts/projects/OneCap.md) 还用到了两种写法。

```md
![左侧打光](/images/OneCap/light-left.webp) ↔ ![右侧打光](/images/OneCap/light-right.webp)
*拖动分界线，比较光照方向。*

[![头模旋转一周](/images/OneCap/turntable.webp)](/images/OneCap/turntable.mp4)
```

两张同尺寸、同机位的图之间加 `↔` 就能拖动对比。视频用封面链接到 MP4，网址末尾加 `#loop` 可静音循环。普通 Markdown 阅读器会显示原图和可点击的封面。

## 维护网站

| 想改的内容 | 对应位置 |
| --- | --- |
| 名字、简介、配色和联系链接 | [src/config.ts](src/config.ts) |
| 首页、文章、演示和关于页 | [src/pages/](src/pages/)、[自我介绍](src/content/about.md) 和 [遥远的挥手](src/content/story.md) |
| 全站布局和样式 | [Layout.astro](src/layouts/Layout.astro) 和 [src/styles/](src/styles/) |
| 目录、查找、配图和公式 | [Reader](src/components/Reader/) 和 [Markdown 插件](src/plugins/) |
| 星球插画、开场字幕和播放 | [Sky](src/components/Sky/)、[film.ts](src/components/Sky/story/film.ts) 和 [player.ts](src/components/Sky/story/player.ts) |
| 文章图片、矢量图和分享封面 | [scripts/build/](scripts/build/) |

首次进入首页播放约 30 秒的无声短片，之后可在关于页重播。直接打开文章、带锚点的链接或启用减少动态效果时跳过自动播放。

构建时用本地 Chromium 生成文章封面和 Mermaid 矢量图。可设置 `CHROME_BIN` 或运行 `corepack pnpm exec playwright install chromium --only-shell`。没有 Chromium 时使用站点封面，访客的浏览器会渲染流程图。

[本地字体](public/fonts/)附带 OFL 许可。需要更新中文字形时，安装 `fonttools[woff]` 后运行 `python scripts/fonts.py NotoSansSC.ttf NotoSerifSC.ttf`。可加第三个参数指定 Newsreader Italic 可变字体。
