export const projectIcons = { onecap: 'cube', swiftcap: 'scan', eyegaze: 'eye' } as const

export const paths = {
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',
  moon: 'M20.9 14.15A9.1 9.1 0 0 1 9.85 3.1a9.13 9.13 0 1 0 11.05 11.05ZM17 3v6m-3-3h6',
  eye: 'M1.8 12C4.6 7.3 8.3 5.2 12 5.2S19.4 7.3 22.2 12C19.4 16.7 15.7 18.8 12 18.8S4.6 16.7 1.8 12Zm13.5 0a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0Z',
  scan: 'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M7 9v1m10-1v1m-5-1v4.5h-1.5m-2 2.5a6.4 6.4 0 0 0 7 0',
  full: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4',
  open: 'M3 10V5a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v3M2 10h20l-2 10H4Z',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  wallet: 'M20 9V6H5a2 2 0 0 1-.2-4H17v4M3 4v14a2 2 0 0 0 2 2h15v-5m1-5h-5a2.5 2.5 0 1 0 0 5h5ZM16.5 12.5h.1',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2.5M12 17h.01',
  photo: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM3 17l5-5 4 4 5-6 4 5M9.5 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  play: 'M7 5v14l11-7Z',
  pause: 'M8 5v14M16 5v14',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  next: 'm9 5 7 7-7 7',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  cube: 'm12 2 9 5v10l-9 5-9-5V7Zm0 20V12l9-5m-9 5L3 7',
  compare: 'M12 3v18M8 9l-3 3 3 3m8-6 3 3-3 3',
  spin: 'M8 6C-2 7-1 16 12 16S26 7 16 6m-7 6 4 4-4 4',
  face: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM8 14a4.5 4.5 0 0 0 8 0M8.4 9.1v1m7.2-1v1',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  video: 'M3 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM16 10l6-4v12l-6-4',
  camera: 'M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm13 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  settings: 'M4 7h4m4 0h8M4 17h8m4 0h4M8 7a2 2 0 1 1 4 0 2 2 0 0 1-4 0Zm4 10a2 2 0 1 1 4 0 2 2 0 0 1-4 0Z',
  layers: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  close: 'm6 6 12 12m0-12L6 18',
  check: 'M4 12l5 5L20 6',
  lock: 'M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v3',
} as const

export function icon(name: keyof typeof paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('icon', `icon-${name}`)
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}
