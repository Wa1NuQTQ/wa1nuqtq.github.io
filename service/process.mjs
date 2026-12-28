import { spawn } from 'node:child_process'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { MiB } from './common.mjs'

// Each job has its own process group. Stop descendants (GNM, hair, etc.) as well.
export function run(program, args, { cwd, env, signal, seconds = 120, onLine } = {}) {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      cwd,
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    let diagnostic = ''
    const stop = () => {
      if (!child.pid)
        return
      try {
        process.kill(-child.pid, 'SIGKILL')
      }
      catch (err) {
        if (err.code !== 'ESRCH')
          throw err
      }
    }
    const timer = setTimeout(stop, seconds * 1000)
    signal?.addEventListener('abort', stop, { once: true })
    if (onLine) {
      // Stream complete lines across chunk boundaries without saving the log.
      createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', onLine)
    }
    else {
      child.stdout.setEncoding('utf8').on('data', (chunk) => {
        output = (output + chunk).slice(-MiB)
      })
    }
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      diagnostic = (diagnostic + chunk).slice(-4096)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      if (code === 0 && !signal?.aborted)
        resolve(output)
      else
        reject(Object.assign(new Error('子进程未正常退出。'), { diagnostic }))
    })
  })
}
