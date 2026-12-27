import type { APIRoute } from 'astro'
import sharp from 'sharp'

// Only generated in the build output. The original textures stay in public/images/Walnut.
export function getStaticPaths() {
  return Object.entries({ night: 640, luna: 448, dawn: 192 }).map(([name, width]) => ({
    params: { name },
    props: { width },
  }))
}

export const GET: APIRoute = async ({ params, props }) => {
  const data = await sharp(`public/images/Walnut/${params.name}.webp`)
    .resize(props.width)
    .webp({ quality: 72 })
    .toBuffer()
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } })
}
