---
name: csv-utf8-bom
description: >-
  Use whenever editing or generating CSV files under data/csv/ or data/csv_templates/.
  Ensures UTF-8 with BOM (0xEF 0xBB 0xBF) is preserved so Japanese Windows Excel opens
  them without mojibake, and rebuilds seedCatalog.json after edits.
---

# CSV UTF-8 BOM 維持手順

このリポジトリの `data/csv/*.csv` および `data/csv_templates/*.csv` は、日本語版 Windows の Excel で文字化けせず開けるよう **UTF-8 with BOM（先頭バイト `EF BB BF`）** で管理されています。

`edit_file` / `write_file` で CSV を編集すると UTF-8 BOM が落ちることがあるため、CSV を編集・作成した際は必ず以下の手順を実行してください。

## 1. BOM の確認・付与

```powershell
node -e "const fs=require('fs'); for (const dir of ['data/csv', 'data/csv_templates']) { for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.csv')) continue; const p=dir+'/'+f; const b=fs.readFileSync(p); if (!(b[0]===0xEF&&b[1]===0xBB&&b[2]===0xBF)) { fs.writeFileSync(p, Buffer.concat([Buffer.from([0xEF,0xBB,0xBF]), b])); console.log('Added BOM:', p); } } }"
```

## 2. 全 CSV の BOM チェック

```powershell
node -e "const fs=require('fs'); for (const dir of ['data/csv', 'data/csv_templates']) { for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.csv')) continue; const b=fs.readFileSync(dir+'/'+f); const ok=b[0]===0xEF&&b[1]===0xBB&&b[2]===0xBF; if (!ok) { console.error('Missing BOM:', dir+'/'+f); process.exitCode=1; } } } console.log('BOM check done');"
```

## 3. シード生成・検証（`data/csv/` 編集時）

```powershell
node scripts/build_seed.mjs
node --experimental-strip-types scripts/verify_engine.ts
```
