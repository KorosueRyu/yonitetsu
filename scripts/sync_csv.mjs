/**
 * data/csv/*.csv および data/csv_templates/*.csv を検査し、
 * Shift_JIS で保存されたものや BOM なしのものを UTF-8 with BOM に変換してから
 * scripts/build_seed.mjs を実行するスクリプト。
 *
 * Usage: npm run sync-csv
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const TARGET_DIRS = [
  path.join(ROOT, 'data', 'csv'),
  path.join(ROOT, 'data', 'csv_templates'),
]
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf])

function hasBom(buf) {
  return buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
}

function tryDecodeUtf8(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return null
  }
}

let convertedCount = 0
let bomAddedCount = 0

for (const dir of TARGET_DIRS) {
  if (!fs.existsSync(dir)) continue
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.csv')) continue
    const fullPath = path.join(dir, file)
    const buf = fs.readFileSync(fullPath)
    const relPath = path.relative(ROOT, fullPath)

    const utf8Text = tryDecodeUtf8(buf)
    if (utf8Text !== null) {
      if (!hasBom(buf)) {
        fs.writeFileSync(fullPath, Buffer.concat([UTF8_BOM, buf]))
        console.log(`[BOM付与] ${relPath}`)
        bomAddedCount++
      }
    } else {
      const sjisText = new TextDecoder('shift_jis').decode(buf)
      fs.writeFileSync(fullPath, Buffer.concat([UTF8_BOM, Buffer.from(sjisText, 'utf8')]))
      console.log(`[Shift_JIS -> UTF-8 BOM] ${relPath}`)
      convertedCount++
    }
  }
}

if (convertedCount === 0 && bomAddedCount === 0) {
  console.log('全CSVファイルはすでに UTF-8 with BOM です。')
}

execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build_seed.mjs')], {
  cwd: ROOT,
  stdio: 'inherit',
})
