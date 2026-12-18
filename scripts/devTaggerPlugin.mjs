import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

function parseCsvRows(text) {
  const clean = text.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(field)
        field = ''
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++
        row.push(field)
        rows.push(row)
        row = []
        field = ''
      } else if (ch === '\n') {
        row.push(field)
        rows.push(row)
        row = []
        field = ''
      } else {
        field += ch
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  const nonEmpty = rows.filter((r) => !(r.length === 1 && r[0].trim() === ''))
  if (nonEmpty.length === 0) return []
  const headers = nonEmpty[0].map((h) => h.trim())
  return nonEmpty.slice(1).map((cols) => {
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? ''
    })
    return obj
  })
}

function escapeCsvCell(val) {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`
  }
  return val
}

export function devTaggerPlugin() {
  const csvPath = path.resolve(process.cwd(), 'data/csv/card_version_tags.csv')
  const tagsCsvPath = path.resolve(process.cwd(), 'data/csv/tags.csv')
  const buildSeedPath = path.resolve(process.cwd(), 'scripts/build_seed.mjs')

  return {
    name: 'dev-tagger-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/tagger', async (req, res, next) => {
        const url = (req.url || '').split('?')[0]

        if (req.method === 'GET' && url === '/data') {
          try {
            const raw = fs.readFileSync(csvPath, 'utf8')
            const rows = parseCsvRows(raw)
            const tagsRaw = fs.readFileSync(tagsCsvPath, 'utf8')
            const tags = parseCsvRows(tagsRaw)
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ rows, tags }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(err) }))
          }
          return
        }

        if (req.method === 'POST' && url === '/add-tag') {
          try {
            const chunks = []
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            const category = String(body.category ?? '').trim()
            const code = String(body.code ?? '').trim()
            const parentCode = String(body.parent_code ?? '').trim()
            const name = String(body.name ?? '').trim()
            const description = String(body.description ?? '').trim()

            if (!category || !code || !name) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'category, code, name は必須です' }))
              return
            }
            if (!/^[a-z0-9_]+$/.test(code)) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'code は半角英小文字・数字・アンダースコアのみ使用できます' }))
              return
            }

            const existingTags = parseCsvRows(fs.readFileSync(tagsCsvPath, 'utf8'))
            if (existingTags.some((t) => (t.code ?? '').trim() === code)) {
              res.statusCode = 409
              res.end(JSON.stringify({ error: `code "${code}" は既に存在します` }))
              return
            }
            if (parentCode && !existingTags.some((t) => (t.code ?? '').trim() === parentCode)) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: `parent_code "${parentCode}" が存在しません` }))
              return
            }

            const newTag = {
              category,
              code,
              parent_code: parentCode,
              name,
              description,
              variant_slugs: String(body.variant_slugs ?? '').trim(),
            }
            const allTags = [...existingTags, newTag]
            const header = 'category,code,parent_code,name,description,variant_slugs'
            const lines = allTags.map((t) =>
              [
                escapeCsvCell(t.category ?? ''),
                escapeCsvCell(t.code ?? ''),
                escapeCsvCell(t.parent_code ?? ''),
                escapeCsvCell(t.name ?? ''),
                escapeCsvCell(t.description ?? ''),
                escapeCsvCell(t.variant_slugs ?? ''),
              ].join(','),
            )
            const csvText = [header, ...lines].join('\r\n') + '\r\n'
            const bom = Buffer.from([0xef, 0xbb, 0xbf])
            fs.writeFileSync(tagsCsvPath, Buffer.concat([bom, Buffer.from(csvText, 'utf8')]))

            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, tag: newTag, tags: allTags }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(err) }))
          }
          return
        }

        if (req.method === 'POST' && url === '/save') {
          try {
            const chunks = []
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            const header = 'card_slug,season_code,pool_series,tag_code,params_json,timing,mode'
            const lines = body.rows.map((r) =>
              [
                escapeCsvCell(r.card_slug ?? ''),
                escapeCsvCell(r.season_code ?? ''),
                escapeCsvCell(r.pool_series ?? ''),
                escapeCsvCell(r.tag_code ?? ''),
                escapeCsvCell(r.params_json ?? '{}'),
                escapeCsvCell(r.timing ?? ''),
                escapeCsvCell(r.mode ?? ''),
              ].join(','),
            )
            const csvText = [header, ...lines].join('\r\n') + '\r\n'
            const bom = Buffer.from([0xef, 0xbb, 0xbf])
            fs.writeFileSync(csvPath, Buffer.concat([bom, Buffer.from(csvText, 'utf8')]))
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, count: lines.length }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(err) }))
          }
          return
        }

        if (req.method === 'POST' && url === '/rebuild-seed') {
          try {
            const { stdout, stderr } = await execFileAsync(process.execPath, [buildSeedPath], {
              cwd: process.cwd(),
            })
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, stdout, stderr }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(err) }))
          }
          return
        }

        next()
      })
    },
  }
}
