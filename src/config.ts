const name = 'Walnut'

export const themeConfig = {
  site: {
    title: name,
    author: name,
    subtitle: '计算机视觉与游戏开发笔记',
    description: `我是 ${name}，在研究人脸重建。这里有我的计算机视觉笔记、项目和游戏开发记录。`,
    url: 'https://wa1nuqtq.github.io',
    base: '/',
    favicon: '/favicon/walnut.svg',
    bio: ['研究计算机视觉，主要做人脸重建。', '喜欢玩游戏，偶尔也自己做一个。'],
  },
  footer: {
    startYear: 2026,
    links: [
      { name: 'RSS', url: '/rss.xml' },
      { name: 'GitHub', url: 'https://github.com/Wa1NuQTQ' },
      { name: 'Email', url: '2188726251@qq.com' },
    ],
  },
  reduceMotion: false,
  color: {
    mode: 'auto',
    light: {
      primary: 'oklch(27% 0.047 258)',
      secondary: 'oklch(38% 0.032 258)',
      background: 'oklch(98.6% 0.006 85)',
      highlight: 'oklch(84% 0.103 62 / 0.52)',
    },
    dark: {
      primary: 'oklch(93.5% 0.014 85)',
      secondary: 'oklch(83% 0.022 254)',
      background: 'oklch(20.5% 0.032 258)',
      highlight: 'oklch(75% 0.1 64 / 0.31)',
    },
  },
}

export const base = themeConfig.site.base.replace(/\/$/, '')
