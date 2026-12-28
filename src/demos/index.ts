/** 只导入可以公开的最终成片，用 ?url 交给 Astro 生成资源地址。 */
interface Demo {
  id: string
  title: string
  media:
    | { image: string, alt: string }
    | { video: string, poster?: string, captions?: string }
    | { before: string, after: string, alt: string }
}

export const demos: Demo[] = [
  {
    id: 'onecap',
    title: '单张照片重建三维头模',
    media: { video: '/images/OneCap/gnm-turntable.mp4', poster: '/images/OneCap/gnm-turntable.webp' },
  },
]
