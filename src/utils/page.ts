import { base } from '@/config'

export function getPageInfo(path: string) {
  const section = path.slice(base.length).split('/')[1]
  return {
    isHome: !section,
    isPost: section === 'posts' || section === 'tags',
    isDemos: section === 'demos',
    isAbout: section === 'about',
  }
}
