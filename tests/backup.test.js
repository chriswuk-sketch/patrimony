import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { BACKUP_FOLDER, backupStatus, restoreBackup, runBackup, setFolder } from '../src/lib/backup.js'

const example = JSON.parse(fs.readFileSync(new URL('../data/wealth.example.json', import.meta.url), 'utf8'))
const NOW = new Date(2026, 0, 31, 9, 5, 7)
const FILE = 'patrimony-2026-01-31_09-05-07.json'

function setUp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patrimony-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dataDir = path.join(root, 'app', 'data')
  const drive = path.join(root, 'My Drive')
  fs.mkdirSync(dataDir, { recursive: true })
  fs.mkdirSync(drive)
  const write = (name, content) => fs.writeFileSync(path.join(dataDir, name), JSON.stringify(content))
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'))
  write('wealth.json', example)
  write('history.json', { history: [{ month: 'Jan 2026', netWorth: 1 }] })
  return { root, dataDir, drive, write, read }
}

test('nothing is written until a folder is chosen', async (t) => {
  const { dataDir } = setUp(t)
  assert.equal(await runBackup({ now: NOW, dataDir }), null)
})

test('a backup holds every data file, but not examples, copies or its own settings', async (t) => {
  const { dataDir, drive, write } = setUp(t)
  write('later-addition.json', { a: 1 })
  write('wealth.example.json', {})
  write('history.backup-2026.json', {})
  await setFolder(drive, dataDir)
  assert.deepEqual(await runBackup({ now: NOW, dataDir }), { at: NOW.toISOString(), ok: true, file: FILE })
  assert.deepEqual(fs.readdirSync(path.join(drive, BACKUP_FOLDER)), [FILE])
  const saved = JSON.parse(fs.readFileSync(path.join(drive, BACKUP_FOLDER, FILE), 'utf8'))
  assert.deepEqual(Object.keys(saved.files).sort(), ['history.json', 'later-addition.json', 'wealth.json'])
  const status = await backupStatus(dataDir)
  assert.deepEqual(status.backups, [{ file: FILE, savedAt: '2026-01-31T09:05:07' }])
  assert.equal(status.lastSuccess, NOW.toISOString())
})

test('a missing Drive folder is reported and not created, and the last good date is kept', async (t) => {
  const { dataDir, drive } = setUp(t)
  await setFolder(drive, dataDir)
  await runBackup({ now: NOW, dataDir })
  fs.rmSync(drive, { recursive: true })
  const result = await runBackup({ now: new Date(2026, 1, 28), dataDir })
  assert.equal(result.ok, false)
  assert.match(result.error, /can't be found/)
  assert.equal(fs.existsSync(drive), false)
  const status = await backupStatus(dataDir)
  assert.equal(status.last.ok, false)
  assert.equal(status.lastSuccess, NOW.toISOString())
})

test('a Drive that does not answer does not hold up the save', async (t) => {
  const { dataDir, drive } = setUp(t)
  await setFolder(drive, dataDir)
  const result = await runBackup({ now: NOW, dataDir, timeoutMs: 20, write: () => new Promise(() => {}) })
  assert.match(result.error, /did not respond/)
})

test('folders that would not protect the data are refused', async (t) => {
  const { dataDir, drive } = setUp(t)
  await assert.rejects(setFolder('My Drive', dataDir), /full path/)
  await assert.rejects(setFolder(dataDir, dataDir), /outside/)
  await assert.rejects(setFolder(path.join(drive, 'nope'), dataDir), /can't be found/)
})

test('restoring brings the figures back and keeps a copy of the replaced ones', async (t) => {
  const { dataDir, drive, write, read } = setUp(t)
  await setFolder(drive, dataDir)
  await runBackup({ now: NOW, dataDir })
  write('wealth.json', { broken: true })
  write('history.json', { history: [] })
  await restoreBackup(FILE, { now: NOW, dataDir })
  assert.deepEqual(read('wealth.json'), example)
  assert.equal(read('history.json').history.length, 1)
  assert.deepEqual(read('before-restore-2026-01-31_09-05-07/wealth.json'), { broken: true })
})

test('restoring works when the data files are gone', async (t) => {
  const { dataDir, drive, read } = setUp(t)
  await setFolder(drive, dataDir)
  await runBackup({ now: NOW, dataDir })
  fs.rmSync(dataDir, { recursive: true })
  fs.mkdirSync(dataDir)
  await setFolder(drive, dataDir)
  await restoreBackup(FILE, { now: NOW, dataDir })
  assert.deepEqual(read('wealth.json'), example)
})

test('a damaged backup, or a file name from elsewhere, changes nothing', async (t) => {
  const { dataDir, drive, read } = setUp(t)
  await setFolder(drive, dataDir)
  await runBackup({ now: NOW, dataDir })
  const file = path.join(drive, BACKUP_FOLDER, FILE)
  const good = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const bad of ['{"app":', '{}', JSON.stringify({ ...good, files: { ...good.files, '../x.json': {} } })]) {
    fs.writeFileSync(file, bad)
    await assert.rejects(restoreBackup(FILE, { now: NOW, dataDir }), /Nothing was changed/)
  }
  await assert.rejects(restoreBackup('../wealth.json', { now: NOW, dataDir }), /from the list/)
  assert.deepEqual(read('wealth.json'), example)
})
