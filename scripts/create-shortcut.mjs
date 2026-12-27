// Puts a Patrimony shortcut on the Windows desktop. Run with `npm run shortcut`.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32') {
  console.error('The desktop shortcut is for Windows. Use "npm run app" instead.')
  process.exit(1)
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// WindowStyle 7 starts the console minimised. Paths go through the environment to avoid quoting problems.
const script = `
$ErrorActionPreference = 'Stop'
$file = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Patrimony.lnk'
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
$shortcut.TargetPath = $env:PATRIMONY_NODE
$shortcut.Arguments = '"' + (Join-Path $env:PATRIMONY_ROOT 'scripts\\launch.mjs') + '"'
$shortcut.WorkingDirectory = $env:PATRIMONY_ROOT
$shortcut.IconLocation = Join-Path $env:PATRIMONY_ROOT 'src\\app\\favicon.ico'
$shortcut.Description = 'Patrimony wealth dashboard'
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Output "Created $file"
`

const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], {
  env: { ...process.env, PATRIMONY_NODE: process.execPath, PATRIMONY_ROOT: root },
  stdio: 'inherit',
})
if (result.error) console.error(result.error.message)
process.exit(result.status ?? 1)
