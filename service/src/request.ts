import type { Project } from './catalog'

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

async function request(path: string, credential: string, signal?: AbortSignal) {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: credential ? { Authorization: `Bearer ${credential}` } : {},
    credentials: path === 'claim' || path === 'claim/forget' ? 'same-origin' : 'omit',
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

export async function claim(): Promise<{ code: string, balance: Balance }> {
  const load = async () => (await request('claim', '')).json()
  // Let the first tab save its cookie before the second asks for a code.
  return navigator.locks ? navigator.locks.request('onecap-claim', load) : load()
}

export async function forgetCode(code: string) {
  await request('claim/forget', code)
}

export async function verify(code: string): Promise<Balance> {
  return (await request('code', code)).json()
}
export async function status(ticket: string): Promise<Task> {
  return (await request('status', ticket)).json()
}
export async function remove(ticket: string) {
  await request('remove', ticket)
}
export async function artifact(ticket: string, name: string, signal: AbortSignal) {
  return (await request(`files/${name}`, ticket, signal)).blob()
}

export function submit(code: string, project: Project, ticket: string, files: File[], progress: (percent: number) => void) {
  return new Promise<Task>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/jobs')
    xhr.responseType = 'json'
    xhr.timeout = 420000
    xhr.setRequestHeader('Authorization', `Bearer ${code}`)
    xhr.setRequestHeader('X-Project', project)
    xhr.setRequestHeader('X-Ticket', ticket)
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
        // the task. Keep the same receipt until its status is known.
        reject(new RequestError(xhr.response?.error ? xhr.status : 0, xhr.response?.error))
    }
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new RequestError(0))
    xhr.send(new Blob(files, { type: 'application/octet-stream' }))
  })
}
