import type { BodyOptions } from './body'
import type { Project } from './catalog'
import type { Mode } from './pricing'
import type { HairStyle } from './strands'
import { price } from './pricing.ts'

export interface Balance {
  id: string
  available?: boolean
  project: Project
  remaining: number
  held: number
  paused: boolean
  pending: boolean
  expired: boolean
  expires: number | null
}

export interface Task {
  id: string
  mode: Mode
  cost: number
  stage?: string
  complete?: number
  ref: string
  created: number
  project: Project
  state: 'queued' | 'running' | 'done' | 'failed'
  ahead: number
  elapsed: number
  balance: Balance
  message: string
  expires: number | null
}

export class RequestError extends Error {
  status: number

  constructor(status: number, message?: string) {
    super(message || '连接中断，请检查网络后重试。')
    this.status = status
  }
}

export const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const button = (id: string) => element<HTMLButtonElement>(id)
export const input = (id: string) => element<HTMLInputElement>(id)

export function note(id: string, message = '') {
  const node = element(id)
  if (node.textContent !== message)
    node.textContent = message
  node.hidden = !message
}

export function errorText(error: unknown) {
  return error instanceof RequestError ? error.message : '暂时无法连接，请稍后再试。'
}

export function makeTicket() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2, '0')).join('')
}

async function request(path: string, credential: string, jobId?: string, signal?: AbortSignal, outfit?: string) {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: credential ? { Authorization: `Bearer ${credential}`, ...(jobId && { 'X-Job': jobId }), ...(outfit && { 'X-Outfit': outfit }) } : {},
    credentials: path.startsWith('claim') ? 'same-origin' : 'omit',
    cache: 'no-store',
    redirect: 'error',
    signal: signal || AbortSignal.timeout(20000),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new RequestError(response.status, data?.error)
  }
  return response
}

export interface SceneOptions extends HairStyle { hair: boolean, body: BodyOptions | null }
export type SceneExport = (format: 'blend' | 'fbx', outfit: SceneOptions, signal: AbortSignal) => Promise<Blob>

export function sceneExport(code: string, id: string): SceneExport {
  return async (format, outfit, signal) => {
    const response = await request(`files/scene.${format}`, code, id, signal, JSON.stringify(outfit))
    return response.blob()
  }
}

export interface Account {
  code: string
  balance: Balance | null
}

export function account(action: 'current' | 'claim' | 'use' | 'forget', raw = ''): Promise<Account> {
  const path = action === 'claim' ? 'claim' : `claim/${action}`
  const load = async () => {
    const data = await (await request(path, raw)).json()
    return action === 'forget' ? { code: '', balance: null } : data
  }
  return navigator.locks ? navigator.locks.request('onecap-claim', load) : load()
}

export async function history(code: string): Promise<Task[]> {
  return (await (await request('history', code)).json()).jobs
}
export async function status(code: string, id: string): Promise<Task> {
  return (await request('status', code, id)).json()
}
export async function remove(code: string, id: string) {
  return request('remove', code, id)
}
export async function artifact(code: string, id: string, name: string, signal: AbortSignal, progress?: (value: number) => void) {
  const response = await request(`files/${name}`, code, id, signal)
  return readModel(response, progress)
}

export function readModel(response: Response, progress?: (value: number) => void) {
  // Fetch emits decoded bytes even when Content-Length is the wire size.
  const total = Number(response.headers.get('X-Model-Bytes') ?? response.headers.get('Content-Length'))
  if (!progress || !response.body || !total || typeof TransformStream === 'undefined')
    return response.blob()
  let received = 0
  let last = -1
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk: Uint8Array, controller) {
      received += chunk.length
      const percent = Math.min(100, Math.floor(100 * received / total))
      if (percent !== last)
        progress(last = percent)
      controller.enqueue(chunk)
    },
  }))
  return new Response(stream, { headers: { 'Content-Type': 'model/gltf-binary' } }).blob()
}

export function submit(code: string, project: Project, mode: Mode, files: File[], progress: (percent: number) => void) {
  return new Promise<Task>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/jobs')
    xhr.responseType = 'json'
    xhr.timeout = 420000
    xhr.setRequestHeader('Authorization', `Bearer ${code}`)
    xhr.setRequestHeader('X-Project', project)
    if (project === 'onecap')
      xhr.setRequestHeader('X-Mode', mode)
    xhr.setRequestHeader('X-Points', String(price(project, mode)))
    xhr.setRequestHeader('X-Ticket', makeTicket())
    xhr.setRequestHeader('X-File-Sizes', files.map(file => file.size).join(','))
    xhr.setRequestHeader('X-Consent', project === 'onecap' ? 'authorized,openai-images' : 'authorized')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.floor(event.loaded * 100 / event.total))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.state)
        resolve(xhr.response)
      else
        // A proxy error can arrive after the server has already accepted
        // the task. Check the user's task history instead of resubmitting.
        reject(new RequestError(xhr.response?.error ? xhr.status : 0, xhr.response?.error))
    }
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new RequestError(0))
    xhr.send(new Blob(files, { type: 'application/octet-stream' }))
  })
}
