// Starts Patrimony, opens it in its own window, and stops it when that window closes.
// Run by the desktop shortcut (see create-shortcut.mjs) or with `npm run app`.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWindows = process.platform === 'win32'
const FIRST_PORT = 3000
const LAST_PORT = 3010
const START_TIMEOUT_MS = 120_000

let server = null

function urlFor(port) {
  return `http://localhost:${port}`
}

async function isPatrimony(port, timeoutMs = 5_000) {
  try {
    const res = await fetch(urlFor(port), { signal: AbortSignal.timeout(timeoutMs) })
    return res.ok && (await res.text()).includes('Patrimony')
  } catch {
    return false
  }
}

function canConnect(port, host) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host })
    const finish = (result) => {
      socket.destroy()
      resolve(result)
    }
    socket.setTimeout(1_000, () => finish(false))
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}

async function isPortInUse(port) {
  const results = await Promise.all([canConnect(port, '127.0.0.1'), canConnect(port, '::1')])
  return results.includes(true)
}

// Reuse Patrimony if it is already running, otherwise take the first free port.
async function choosePort() {
  let freePort = null
  for (let port = FIRST_PORT; port <= LAST_PORT; port++) {
    if (await isPortInUse(port)) {
      if (await isPatrimony(port, 30_000)) return { port, running: true }
    } else {
      freePort ??= port
    }
  }
  if (freePort === null) throw new Error(`Ports ${FIRST_PORT} to ${LAST_PORT} are all in use.`)
  return { port: freePort, running: false }
}

// After a `git pull` the installed packages can be missing or out of date.
function installPackagesIfNeeded() {
  const installed = path.join(root, 'node_modules', '.package-lock.json')
  const wanted = path.join(root, 'package-lock.json')
  if (fs.existsSync(installed) && fs.statSync(installed).mtimeMs >= fs.statSync(wanted).mtimeMs) return

  console.log('Installing packages. This can take a minute...')
  const result = spawnSync('npm install', { cwd: root, stdio: 'inherit', shell: true })
  if (result.status !== 0) throw new Error('Installing packages failed. Run "npm install" in the Patrimony folder to see why.')
  // npm leaves this file untouched when nothing changed, which would repeat the install every time.
  if (fs.existsSync(installed)) fs.utimesSync(installed, new Date(), new Date())
}

async function startServer(port) {
  const next = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next')
  // The dev server needs no rebuild after a code update. Binding to localhost
  // keeps the figures off the local network.
  server = spawn(process.execPath, [next, 'dev', '-H', 'localhost', '-p', String(port)], {
    cwd: root,
    stdio: 'inherit',
  })
  let failed = false
  server.once('error', () => { failed = true })
  server.once('exit', () => { failed = true })

  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (failed) throw new Error('The app stopped while starting. Run "npm run app" in the Patrimony folder to see why.')
    if (await isPatrimony(port, 60_000)) return
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error('The app did not start within two minutes.')
}

function stopServer() {
  if (!server || server.exitCode !== null) return
  // Next.js runs a child process, so on Windows the whole tree has to be stopped.
  if (isWindows) spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill('SIGTERM')
}

function findBrowser() {
  if (process.env.PATRIMONY_BROWSER) return process.env.PATRIMONY_BROWSER
  if (!isWindows) return null
  const folders = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
  const programs = ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe']
  return programs
    .flatMap((program) => folders.map((folder) => path.join(folder, program)))
    .find((file) => fs.existsSync(file)) ?? null
}

// Resolves to true once the window has been closed, or false if that can't be known.
function openWindow(url) {
  const browser = findBrowser()
  if (!browser) {
    console.log(`Open ${url} in your browser.`)
    return Promise.resolve(false)
  }
  // A separate profile gives the window its own browser process, so its exit means the window closed.
  const profile = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.cache'), 'Patrimony', 'browser')
  const openedAt = Date.now()
  const child = spawn(browser, [
    `--app=${url}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-mode',
  ], { stdio: 'ignore' })
  return new Promise((resolve, reject) => {
    child.once('error', reject)
    // An immediate exit means the window was handed to a browser process that was already running.
    child.once('exit', () => resolve(Date.now() - openedAt > 3_000))
  })
}

function showError(message) {
  console.error(message)
  if (!isWindows) return
  spawnSync('powershell.exe', [
    '-NoProfile', '-Command',
    "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($env:PATRIMONY_ERROR, 'Patrimony')",
  ], { env: { ...process.env, PATRIMONY_ERROR: message }, windowsHide: true })
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    stopServer()
    process.exit(0)
  })
}

try {
  process.title = 'Patrimony'
  const { port, running } = await choosePort()
  if (!running) {
    installPackagesIfNeeded()
    await startServer(port)
  }
  const closed = await openWindow(urlFor(port))
  if (closed) stopServer()
  else if (server) console.log('Patrimony is running. Close this window to stop it.')
} catch (error) {
  stopServer()
  showError(`Patrimony could not start.\n\n${error.message}`)
  process.exitCode = 1
}
