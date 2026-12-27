// Starts Patrimony, opens it in its own window, and stops it when that window closes.
// Run by the desktop shortcut (see create-shortcut.mjs) or with `npm run app`.
import { execFile, spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWindows = process.platform === 'win32'
const FIRST_PORT = 3000
const LAST_PORT = 3010
const START_TIMEOUT_MS = 120_000
const WINDOW_CHECK_MS = 2_000
const CHECKS_BEFORE_STOP = 3 // more than one, so that reloading the page doesn't stop the app

let server = null

function urlFor(port) {
  return `http://localhost:${port}`
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Uses http rather than fetch, which would keep a connection open and look like an open window.
function isPatrimony(port, timeoutMs) {
  return new Promise((resolve) => {
    const request = http.get(urlFor(port), { agent: false, signal: AbortSignal.timeout(timeoutMs) }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => resolve(res.statusCode === 200 && body.includes('Patrimony')))
      res.on('error', () => resolve(false))
    })
    request.on('error', () => resolve(false))
  })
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
    await sleep(300)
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

function openWindow(url) {
  const browser = findBrowser()
  if (!browser) {
    console.log(`Open ${url} in your browser.`)
    return Promise.resolve()
  }
  const profile = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.cache'), 'Patrimony', 'browser')
  const child = spawn(browser, [
    `--app=${url}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-mode',
  ], { stdio: 'ignore', detached: true })
  child.unref()
  return new Promise((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', reject)
  })
}

// An open page holds a connection to the dev server for live updates.
function hasOpenPage(port) {
  return new Promise((resolve) => {
    execFile('netstat', ['-an'], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (error, output) => {
      if (error) return resolve(null)
      const connection = new RegExp(`^\\s*tcp\\S*\\s.*?[.:]${port}\\s+\\S+\\s+ESTABLISHED`, 'im')
      resolve(connection.test(output))
    })
  })
}

// The browser process can't be used for this: Edge can hand the window to another
// process, or keep running in the background after the window has closed.
async function waitUntilPageCloses(port) {
  let seen = false
  let missed = 0
  while (missed < CHECKS_BEFORE_STOP) {
    await sleep(WINDOW_CHECK_MS)
    const open = await hasOpenPage(port)
    if (open) {
      seen = true
      missed = 0
    } else if (open === false && seen) {
      missed++
    }
  }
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
  await openWindow(urlFor(port))
  // If Patrimony was already running, whatever started it also stops it.
  if (server) {
    console.log('Patrimony is running. It stops a few seconds after you close its window.')
    await waitUntilPageCloses(port)
    stopServer()
  }
  process.exit(0)
} catch (error) {
  stopServer()
  showError(`Patrimony could not start.\n\n${error.message}`)
  process.exit(1)
}
