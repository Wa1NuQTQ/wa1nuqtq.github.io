import { getImage } from 'astro:assets'

const photos = import.meta.glob<ImageMetadata>('./media/angle-*.webp', { eager: true, import: 'default' })
const positions = [[0, 0], [-21, 0], [21, 0], [-38, 0], [38, 0], [-56, 0], [56, 0], [0, 17]]

export const views = Promise.all(positions.map(async ([angle, pitch], index) => {
  const photo = photos[`./media/angle-${index}.webp`]
  const thumb = await getImage({ src: photo, width: 224, format: 'webp', quality: 88 })
  return { angle, pitch, thumb: thumb.src, full: photo.src }
}))
