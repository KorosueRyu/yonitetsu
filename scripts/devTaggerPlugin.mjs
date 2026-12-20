import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

function decodeCsvBuffer(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('shift_jis').decode(buf)
  }
}

function parseCsvWithHeaders(text) {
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
  if (nonEmpty.length === 0) return { headers: [], rows: [] }
  const headers = nonEmpty[0].map((h) => h.trim())
  const data = nonEmpty.slice(1).map((cols) => {
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? ''
    })
    return obj
  })
  return { headers, rows: data }
}

function parseCsvRows(text) {
  return parseCsvWithHeaders(text).rows
}

function writeCsvWithBom(filePath, headers, rows) {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',')
  const lines = rows.map((r) => headers.map((h) => escapeCsvCell(String(r[h] ?? ''))).join(','))
  const csvText = [headerLine, ...lines].join('\r\n') + '\r\n'
  const bom = Buffer.from([0xef, 0xbb, 0xbf])
  fs.writeFileSync(filePath, Buffer.concat([bom, Buffer.from(csvText, 'utf8')]))
}

async function readJsonBody(req) {
  const chunks = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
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
  const cardsCsvPath = path.resolve(process.cwd(), 'data/csv/cards.csv')
  const modesCsvPath = path.resolve(process.cwd(), 'data/csv/card_version_modes.csv')
  const buildSeedPath = path.resolve(process.cwd(), 'scripts/build_seed.mjs')

  return {
    name: 'dev-tagger-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/tagger', async (req, res, next) => {
        const url = (req.url || '').split('?')[0]

        if (req.method === 'GET' && url === '/data') {
          try {
            const raw = decodeCsvBuffer(fs.readFileSync(csvPath))
            const rows = parseCsvRows(raw)
            const tagsRaw = decodeCsvBuffer(fs.readFileSync(tagsCsvPath))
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

            const existingTags = parseCsvRows(decodeCsvBuffer(fs.readFileSync(tagsCsvPath)))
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

        if (req.method === 'POST' && url === '/save-card') {
          try {
            const body = await readJsonBody(req)
            const slug = String(body.slug ?? '').trim()
            const seasonCode = String(body.season_code ?? '').trim()
            const poolSeries = String(body.pool_series ?? '').trim()
            if (!slug || !seasonCode || !poolSeries) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'slug, season_code, pool_series は必須です' }))
              return
            }

            const { headers, rows } = parseCsvWithHeaders(decodeCsvBuffer(fs.readFileSync(cardsCsvPath)))
            let updated = false
            const nextRows = rows.map((r) => {
              if (
                (r.slug ?? '').trim() === slug &&
                (r.season_code ?? '').trim() === seasonCode &&
                (r.pool_series ?? '').trim() === poolSeries
              ) {
                updated = true
                return {
                  ...r,
                  ...(body.is_extra !== undefined ? { is_extra: String(body.is_extra) } : {}),
                  ...(body.card_type !== undefined ? { card_type: String(body.card_type) } : {}),
                  ...(body.subtypes !== undefined ? { subtypes: String(body.subtypes) } : {}),
                  ...(body.ranges !== undefined ? { ranges: String(body.ranges) } : {}),
                  ...(body.aura_damage !== undefined ? { aura_damage: String(body.aura_damage) } : {}),
                  ...(body.life_damage !== undefined ? { life_damage: String(body.life_damage) } : {}),
                  ...(body.flare_cost !== undefined ? { flare_cost: String(body.flare_cost) } : {}),
                  ...(body.recharge_condition !== undefined
                    ? { recharge_condition: String(body.recharge_condition) }
                    : {}),
                  ...(body.charge_cost !== undefined ? { charge_cost: String(body.charge_cost) } : {}),
                  ...(body.effect_text !== undefined ? { effect_text: String(body.effect_text) } : {}),
                  ...(body.counter_text !== undefined ? { counter_text: String(body.counter_text) } : {}),
                }
              }
              return r
            })
            if (!updated) {
              res.statusCode = 404
              res.end(JSON.stringify({ error: `対象カードが見つかりません: ${slug}::${seasonCode}::${poolSeries}` }))
              return
            }
            writeCsvWithBom(cardsCsvPath, headers, nextRows)
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: String(err) }))
          }
          return
        }

        if (req.method === 'POST' && url === '/save-mode') {
          try {
            const body = await readJsonBody(req)
            const cardSlug = String(body.card_slug ?? '').trim()
            const seasonCode = String(body.season_code ?? '').trim()
            const poolSeries = String(body.pool_series ?? '').trim()
            const mode = String(body.mode ?? '').trim()
            if (!cardSlug || !seasonCode || !poolSeries || !mode) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'card_slug, season_code, pool_series, mode は必須です' }))
              return
            }

            const { headers, rows } = parseCsvWithHeaders(decodeCsvBuffer(fs.readFileSync(modesCsvPath)))
            let updated = false
            const nextRows = rows.map((r) => {
              if (
                (r.card_slug ?? '').trim() === cardSlug &&
                (r.season_code ?? '').trim() === seasonCode &&
                (r.pool_series ?? '').trim() === poolSeries &&
                (r.mode ?? '').trim() === mode
              ) {
                updated = true
                return {
                  ...r,
                  ...(body.card_type !== undefined ? { card_type: String(body.card_type) } : {}),
                  ...(body.subtypes !== undefined ? { subtypes: String(body.subtypes) } : {}),
                  ...(body.ranges !== undefined ? { ranges: String(body.ranges) } : {}),
                  ...(body.aura_damage !== undefined ? { aura_damage: String(body.aura_damage) } : {}),
                  ...(body.life_damage !== undefined ? { life_damage: String(body.life_damage) } : {}),
                  ...(body.charge_cost !== undefined ? { charge_cost: String(body.charge_cost) } : {}),
                  ...(body.effect_text !== undefined ? { effect_text: String(body.effect_text) } : {}),
                  ...(body.counter_text !== undefined ? { counter_text: String(body.counter_text) } : {}),
                }
              }
              return r
            })
            if (!updated) {
              res.statusCode = 404
              res.end(JSON.stringify({ error: `対象モードが見つかりません: ${cardSlug}::${seasonCode}::${poolSeries}::${mode}` }))
              return
            }
            writeCsvWithBom(modesCsvPath, headers, nextRows)
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true }))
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
