import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

// Backups are plain files in a folder that Google Drive for desktop uploads, so the app
// needs no Google sign-in. Each file holds everything in the data folder at that moment.
export const BACKUP_FOLDER = 'Patrimony backups'
const SETTINGS_FILE = 'backup-settings.json'
const TIMEOUT_MS = 10_000
const DETECT_TIMEOUT_MS = 3_000

export const defaultDataDir = () => path.join(process.cwd(), 'data')

// Leaves out the settings above and names with a second dot: the examples and the
// history copies the app makes itself.
const isDataFile = (name) => /^[a-z0-9_-]+\.json$/i.test(name) && name !== SETTINGS_FILE

const BACKUP_NAME = /^patrimony-(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})\.json$/

// Local time, because the name is what you choose a backup by
function stamp(now) {
  const pad = (n) => String(n).padStart(2, '0')
  const date = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
  return `${date}_${[now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join('-')}`
}

// An error whose message is written for the person using the app
export class BackupError extends Error {}

function explain(error, folder) {
  if (error instanceof BackupError) return error.message
  if (error.code === 'ENOENT') return `${folder} can't be found. Check that Google Drive is running and signed in.`
  if (error.code === 'EACCES' || error.code === 'EPERM') return `The app isn't allowed to write to ${folder}.`
  if (error.code === 'ENOSPC') return `There is no space left in ${folder}.`
  return `Writing to ${folder} failed (${error.code ?? error.message}).`
}

function withTimeout(promise, ms, onTimeout) {
  let timer
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      try { resolve(onTimeout()) } catch (error) { reject(error) }
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function isFolder(folder) {
  try {
    return (await fs.stat(folder)).isDirectory()
  } catch {
    return false
  }
}

export async function readSettings(dataDir = defaultDataDir()) {
  try {
    return JSON.parse(await fs.readFile(path.join(dataDir, SETTINGS_FILE), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

function writeSettings(settings, dataDir) {
  return fs.writeFile(path.join(dataDir, SETTINGS_FILE), JSON.stringify(settings, null, 2))
}

// Google Drive for desktop shows up as its own drive letter, or as a folder in the home
// folder when it mirrors files. 'Meine Ablage' is its name on a German system.
export async function findDriveFolders() {
  const names = ['My Drive', 'Meine Ablage']
  const places = [os.homedir()]
  if (process.platform === 'win32') {
    for (const letter of 'GHIJKLMNOPQRSTUVWXYZDEF') places.push(`${letter}:\\`)
  }
  const found = []
  const search = Promise.all(
    places.flatMap((place) => names.map(async (name) => {
      const folder = path.join(place, name)
      if (await isFolder(folder)) found.push(folder)
    }))
  )
  // A disconnected network drive can take long to answer
  await withTimeout(search, DETECT_TIMEOUT_MS, () => null)
  return [...found]
}

async function dataFiles(dataDir) {
  return (await fs.readdir(dataDir)).filter(isDataFile)
}

async function writeBackup(folder, now, dataDir) {
  const files = {}
  for (const name of await dataFiles(dataDir)) {
    const text = await fs.readFile(path.join(dataDir, name), 'utf8')
    try {
      files[name] = JSON.parse(text)
    } catch {
      throw new BackupError(`data/${name} can't be read, so no backup was made.`)
    }
  }
  if (!files['wealth.json']) throw new BackupError('There is no data to back up yet.')

  // The chosen folder itself is never created: if Google Drive is not running, that could
  // make an ordinary folder that is never uploaded.
  if (!(await isFolder(folder))) throw Object.assign(new Error(), { code: 'ENOENT' })
  const target = path.join(folder, BACKUP_FOLDER)
  if (!(await isFolder(target))) await fs.mkdir(target)

  const file = `patrimony-${stamp(now)}.json`
  const text = JSON.stringify({ app: 'patrimony', version: 1, savedAt: now.toISOString(), files }, null, 2)
  const partial = path.join(target, `${file}.partial`)
  await fs.writeFile(partial, text)
  await fs.rename(partial, path.join(target, file))
  return file
}

// Never throws: the caller has already saved, and a failed backup must not undo that.
// The outcome is stored, so the app keeps showing a failure until a backup succeeds.
export async function runBackup({ now = new Date(), dataDir = defaultDataDir(), timeoutMs = TIMEOUT_MS, write = writeBackup } = {}) {
  let folder
  const record = async (outcome) => {
    const settings = await readSettings(dataDir)
    const result = { at: now.toISOString(), ...outcome }
    // The folder can have been changed or turned off while a slow backup was running
    if (settings.folder !== folder) return result
    await writeSettings({
      ...settings,
      last: result,
      ...(outcome.ok && { lastSuccess: result.at }),
    }, dataDir)
    return result
  }
  try {
    folder = (await readSettings(dataDir)).folder
    if (!folder) return null
    const backup = write(folder, now, dataDir).then(
      (file) => record({ ok: true, file }),
      (error) => record({ ok: false, error: explain(error, folder) })
    )
    return await withTimeout(backup, timeoutMs, () =>
      record({ ok: false, error: `${folder} did not respond. Check that Google Drive is running.` }))
  } catch (error) {
    console.error('Backup failed:', error)
    return { at: now.toISOString(), ok: false, error: 'The backup settings could not be read or saved.' }
  }
}

export async function setFolder(input, dataDir = defaultDataDir()) {
  const folder = String(input ?? '').trim().replace(/^"(.*)"$/, '$1')
  if (!folder) {
    await writeSettings({}, dataDir)
    return
  }
  if (!path.isAbsolute(folder)) throw new BackupError('Enter the full path of the folder, such as G:\\My Drive.')
  // A copy beside the original would be lost with it, and could end up in the public repository
  const fromApp = path.relative(path.dirname(dataDir), folder)
  if (!fromApp.startsWith('..') && !path.isAbsolute(fromApp)) {
    throw new BackupError('Choose a folder outside the Patrimony folder.')
  }
  if (!(await isFolder(folder))) throw new BackupError(explain({ code: 'ENOENT' }, folder))
  await writeSettings({ folder }, dataDir)
}

// Newest first. Reads only the names, because opening a file makes Google Drive download it.
export async function listBackups(folder) {
  let names
  try {
    names = await fs.readdir(path.join(folder, BACKUP_FOLDER))
  } catch {
    return []
  }
  return names
    .map((file) => ({ file, match: BACKUP_NAME.exec(file) }))
    .filter(({ match }) => match)
    .map(({ file, match: [, date, h, m, s] }) => ({ file, savedAt: `${date}T${h}:${m}:${s}` }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

export async function restoreBackup(file, { now = new Date(), dataDir = defaultDataDir() } = {}) {
  const { folder } = await readSettings(dataDir)
  if (!folder || !BACKUP_NAME.test(file)) throw new BackupError('Choose a backup from the list.')

  let files
  try {
    const backup = JSON.parse(await fs.readFile(path.join(folder, BACKUP_FOLDER, file), 'utf8'))
    files = backup.app === 'patrimony' && backup.version === 1 ? backup.files : null
  } catch {
    files = null
  }
  const wealth = files?.['wealth.json']
  const complete = wealth?.cash?.accounts && wealth.isa?.holdings && wealth.pension?.holdings
    && wealth.property?.primaryResidence && wealth.liabilities?.mortgage
  if (!complete || !Object.keys(files).every(isDataFile)) {
    throw new BackupError('This backup can\'t be read. Nothing was changed.')
  }

  // Copied as they are, so that even a damaged file can be looked at later
  const current = await dataFiles(dataDir)
  const keptIn = `before-restore-${stamp(now)}`
  if (current.length > 0) {
    await fs.mkdir(path.join(dataDir, keptIn), { recursive: true })
    for (const name of current) await fs.copyFile(path.join(dataDir, name), path.join(dataDir, keptIn, name))
  }
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(dataDir, name), JSON.stringify(content, null, 2))
  }
}

export async function backupStatus(dataDir = defaultDataDir()) {
  const { folder = null, last = null, lastSuccess = null } = await readSettings(dataDir)
  return withTimeout(
    (async () => ({
      folder,
      last,
      lastSuccess,
      suggestions: folder ? [] : await findDriveFolders(),
      backups: folder ? await listBackups(folder) : [],
    }))(),
    TIMEOUT_MS,
    () => ({ folder, last, lastSuccess, suggestions: [], backups: [] })
  )
}
