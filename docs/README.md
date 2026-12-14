# 設計資料 (docs)

本プロジェクト（`yonitetsu`）の設計資料・仕様書を配置するディレクトリです。

> [!NOTE]
> `docs/` 配下のファイルは GitHub Actions（`.github/workflows/deploy.yml`）のデプロイ対象（`dist/`・`api/`）には含まれません。

## 配置例・推奨構成

必要に応じてファイルやサブディレクトリを追加してください。

- `requirements.md` — 要件定義・機能一覧
- `architecture.md` — システム構成・技術選定・デプロイ構成
- `database.md` — DB 設計・テーブル定義（`sql/schema.sql` と対応）
- `api.md` — API 仕様（エンドポイント・リクエスト/レスポンス）
- `ui.md` — 画面設計・遷移図・ワイヤーフレーム
- `adr/` — 設計判断記録（Architecture Decision Records）
- `assets/` — 図表・画像ファイル（`.png`, `.svg`, `.drawio` など）
