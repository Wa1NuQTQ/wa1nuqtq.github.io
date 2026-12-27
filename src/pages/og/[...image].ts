import type { APIRoute } from 'astro'
import sharp from 'sharp'
import { getPosts } from '@/utils/content'

// Keep each share URL usable in development and on builds without Chromium.
// scripts/build/render.ts replaces the fallback with the article's own cover.
export async function getStaticPaths() {
  return (await getPosts()).map(post => ({ params: { image: `${post.id}.png` } }))
}

const banner = sharp('public/images/Walnut/banner.jpg').png().toBuffer()
export const GET: APIRoute = async () => new Response(new Uint8Array(await banner), {
  headers: { 'Content-Type': 'image/png' },
})
