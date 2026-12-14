# ふるよに徹底攻略（よに徹）

『桜降る代に決闘を』（ふるよに）の非公式攻略図鑑サイトです。設計書は [`docs/design-doc-v1.md`](docs/design-doc-v1.md) を参照してください。

## 開発サーバーの起動

```powershell
npm install
npm run dev
```

## CSV データの編集・反映

現在 [`data/csv/`](data/csv/) には動作確認用の暫定データ（9柱・10バリアント・110カード・114版）が入っています。
新規入力用の空テンプレート（ヘッダー行のみ全14ファイル）は [`data/csv_templates/`](data/csv_templates/) にあります。

CSV の仕様は [`docs/csv-import-spec.md`](docs/csv-import-spec.md) を参照してください。CSV を編集した後は以下を実行してフロントエンド用データを再生成します：

```powershell
# フロントエンド用バンドル JSON (src/data/seedCatalog.json) を再生成
node scripts/build_seed.mjs

# 対策表自動生成エンジンの検証テストを実行
node --experimental-strip-types scripts/verify_engine.ts

# MySQL へ投入する場合（api/.env に DB 設定済みの場合）
php scripts/import_csv.php
```

## 本番ビルド

```powershell
npm run build
```
