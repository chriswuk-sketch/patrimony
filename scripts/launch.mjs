// Updates and starts Patrimony, opens it in its own window, and stops it when that window closes.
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
const TAKEOVER_CHECK_MS = 15_000
const UPDATE_TIMEOUT_MS = 20_000

let server = null
const openPages = new Set()
let pageSeen = false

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

function git(args, options = {}) {
  return spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    // Fail rather than wait for a sign-in that nobody can see.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    ...options,
  })
}

// Fetches the latest version from GitHub. Returns true if the code changed.
// Any problem leaves the current version in place. Only a fast-forward is allowed, and git
// refuses one that would overwrite local edits. The figures in data/ are ignored by git.
function update() {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'])
  if (branch.status !== 0) {
    console.log('Skipping the update: git is not available here.')
    return false
  }
  if (branch.stdout.trim() !== 'master') {
    console.log(`Skipping the update: you are on the branch ${branch.stdout.trim()}, not master.`)
    return false
  }

  console.log('Checking for updates...')
  // No pipes, because a stalled download could hold them open past the timeout.
  const fetched = git(['fetch', '--quiet', 'origin', 'master'], { stdio: 'ignore', timeout: UPDATE_TIMEOUT_MS })
  if (fetched.status !== 0) {
    console.log('Could not reach GitHub, so this is the version you already have.')
    return false
  }
  const before = git(['rev-parse', 'HEAD']).stdout
  const merged = git(['merge', '--ff-only', 'FETCH_HEAD'])
  if (merged.status !== 0) {
    showMessage(
      'There is an update, but changes made in the Patrimony folder are blocking it. ' +
      `Opening the version you already have.\n\n${merged.stderr.trim()}`,
      { wait: false },
    )
    return false
  }
  return git(['rev-parse', 'HEAD']).stdout !== before
}

// Continues in the updated launcher, since this process is still running the old one.
function relaunch() {
  console.log('Updated to the latest version.')
  server = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PATRIMONY_SKIP_UPDATE: '1' },
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.once('exit', (code) => resolve(code ?? 1))
  })
}

// After an update the installed packages can be missing or out of date.
function installPackagesIfNeeded() {
  const installed = path.join(root, 'node_modules', '.package-lock.json')
  const wanted = path.join(root, 'package-lock.json')
  if (fs.existsSync(installed) && fs.statSync(installed).mtimeMs >= fs.statSync(wanted).mtimeMs) return

  // --no-save leaves package-lock.json alone, so it can't block the next update.
  console.log('Installing packages. This can take a minute...')
  const result = spawnSync('npm install --no-save', { cwd: root, stdio: 'inherit', shell: true })
  if (result.status !== 0) throw new Error('Installing packages failed. Run "npm install" in the Patrimony folder to see why.')
  // npm leaves this file untouched when nothing changed, which would repeat the install every time.
  if (fs.existsSync(installed)) fs.utimesSync(installed, new Date(), new Date())
}

// Pages report here when they open and close (see src/components/LauncherLink.jsx).
function listenForPages() {
  return new Promise((resolve, reject) => {
    const listener = http.createServer((request, response) => {
      const [, event, id] = request.url.split('/')
      if (request.method === 'POST' && event === 'open') {
        openPages.add(id)
        pageSeen = true
      }
      if (request.method === 'POST' && event === 'close') openPages.delete(id)
      response.writeHead(204).end()
    })
    listener.once('error', reject)
    listener.listen(0, '127.0.0.1', () => resolve(listener.address().port))
  })
}

async function startServer(port) {
  const next = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next')
  // The dev server needs no rebuild after a code update. Binding to localhost
  // keeps the figures off the local network.
  server = spawn(process.execPath, [next, 'dev', '-H', 'localhost', '-p', String(port)], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PATRIMONY_LAUNCHER_PORT: String(await listenForPages()) },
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

const browserProfile = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.cache'), 'Patrimony', 'browser')

function openWindow(url) {
  const browser = findBrowser()
  if (!browser) {
    console.log(`Open ${url} in your browser.`)
    return Promise.resolve()
  }
  const child = spawn(browser, [
    `--app=${url}`,
    `--user-data-dir=${browserProfile}`,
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

// Covers a page that is still loading, for example during a slow reload.
function hasConnection(port) {
  return new Promise((resolve) => {
    execFile('netstat', ['-an'], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (error, output) => {
      if (error) return resolve(false)
      const connection = new RegExp(`^\\s*tcp\\S*\\s.*?[.:]${port}\\s+\\S+\\s+ESTABLISHED`, 'im')
      resolve(connection.test(output))
    })
  })
}

// Edge and Chrome keep this file in the profile folder only while they are running.
function isBrowserRunning() {
  const file = path.join(browserProfile, isWindows ? 'lockfile' : 'SingletonLock')
  return fs.lstatSync(file, { throwIfNoEntry: false }) !== undefined
}

// A lost connection doesn't mean the window closed: an open page can lose it for a while,
// for example when the PC sleeps. So wait until every page has said it closed, or until the
// browser has exited (which covers a crash). The browser exiting can't be the only test,
// because Edge can keep running in the background after its window closes.
async function waitUntilPageCloses(port) {
  let browserSeen = false
  let missed = 0
  while (missed < CHECKS_BEFORE_STOP) {
    await sleep(WINDOW_CHECK_MS)
    const browserRunning = isBrowserRunning()
    browserSeen ||= browserRunning
    const closed = (pageSeen && openPages.size === 0) || (browserSeen && !browserRunning)
    missed = closed && !(await hasConnection(port)) ? missed + 1 : 0
  }
}

function showMessage(message, { wait }) {
  console.error(message)
  if (!isWindows) return
  const args = [
    '-NoProfile', '-Command',
    "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($env:PATRIMONY_MESSAGE, 'Patrimony')",
  ]
  const options = { env: { ...process.env, PATRIMONY_MESSAGE: message }, windowsHide: true, stdio: 'ignore' }
  if (wait) spawnSync('powershell.exe', args, options)
  else spawn('powershell.exe', args, options).once('error', () => {})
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
    if (!process.env.PATRIMONY_SKIP_UPDATE && update()) process.exit(await relaunch())
    installPackagesIfNeeded()
    await startServer(port)
  }
  await openWindow(urlFor(port))
  // If Patrimony was already running, whatever started it also stops it. That can happen
  // just as this window opens, if the previous one was closed a moment ago.
  if (!server) {
    await sleep(TAKEOVER_CHECK_MS)
    if (!(await isPortInUse(port))) await startServer(port)
  }
  if (server) {
    console.log('Patrimony is running. It stops a few seconds after you close its window.')
    await waitUntilPageCloses(port)
    stopServer()
  }
  process.exit(0)
} catch (error) {
  stopServer()
  showMessage(`Patrimony could not start.\n\n${error.message}`, { wait: true })
  process.exit(1)
}
