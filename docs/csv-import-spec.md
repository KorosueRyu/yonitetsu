# データインポート用 CSV 仕様書

よに徹（ふるよに徹底攻略）へマスターデータ・タグ・編集データを投入するための CSV フォーマット定義です。
DB の自動採番 ID ではなく `slug` / `code` をキーとして参照する設計のため、表計算ソフトやテキストエディタでそのまま編集できます。

## 共通ルール

- **文字コード**: UTF-8（BOM 有無どちらでも可、改行コード LF 推奨）
- **区切り文字**: カンマ（`,`）、値にカンマや改行を含む場合はダブルクォート（`"`）で囲む（RFC 4180 準拠）
- **NULL 表現**: 空文字（`""` または未入力）は `NULL` として扱う（攻撃ダメージの `-` も空欄にする）
- **真偽値**: `1`（true）/ `0`（false）
- **複数値（パイプ区切り）**: `subtypes` など `|` 区切り列は `reaction|full_power` のように記述（空欄可）
- **JSON 列**: `params_json` や `card_notes_json` は有効な JSON 文字列（空欄なら `NULL`）
- **ファイル配置場所**: `data/csv/` 配下に下記ファイル名で配置（空のヘッダーのみテンプレートは `data/csv_templates/` に配置）
- **投入順序**: 外部キー整合性のため以下の 1 → 14 の順でインポートする（`scripts/import_csv.php` が自動順に処理）

---

## 1. `seasons.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `code` | ○ | string (unique) | シーズン識別子。例: `re-s9-2` |
| `name` | ○ | string | 表示名。例: `再演シーズン9-2` |
| `starts_on` | ○ | YYYY-MM-DD | 開始日。例: `2025-10-01` |
| `is_current` | ○ | `1` / `0` | 現行シーズンなら `1`（全体で1件のみ `1`） |
| `is_unreleased` | - | `1` / `0` | 未実装（プレリリース）シーズンなら `1`（空欄は `0`） |

## 2. `megami.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `slug` | ○ | string (unique) | URL 用識別子。例: `yurina` |
| `name` | ○ | string | メガミ名。例: `ユリナ` |
| `sort_order` | ○ | integer | 一覧の表示順。例: `1` |
| `keyword_ability` | - | string | キーワード能力（例: `決死`, `八相`, `境地`） |

## 3. `megami_variants.csv`

オリジンおよびアナザー版を定義します。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `megami_slug` | ○ | string (FK) | `megami.csv` の `slug` |
| `slug` | ○ | string (unique) | バリアント識別子。例: `yurina`, `yurina-a1` |
| `variant_type` | ○ | `origin` / `another1` / `another2` / `another3` | バリアント種別 |
| `title` | - | string | 異名・冠称。例: `オリジン`, `第一章` |
| `weapon` | ○ | string | 象徴武器。例: `刀`, `古刀`, `心` |
| `role_label` | - | string | 戦術タイプ。例: `近距離高火力` |
| `best_range` | - | string | 得意間合。例: `2〜4` |
| `difficulty` | - | string | 難易度。例: `標準` |
| `set_name` | - | string | 収録セット名。例: `再演：基本セット` |
| `pool_series` | ○ | `re` / `shinmaku` | カードプール系列（再演=`re` / 新幕=`shinmaku`） |
| `released_season_code` | - | string (FK) | 登場シーズン `seasons.code` |
| `lore_intro` | - | string | 設定・紹介（引用時は出典明記） |
| `tarot_image_path` | - | string | メガミタロット画像パス（例: `/images/megami/tarot/tarot_01_yurina.png`） |
| `sd_image_path` | - | string | ちびキャラ画像パス（例: `/images/megami/sd/sd_yurina.png`） |
| `status` | - | `active` / `lore_only` | 表示状態（通常=`active`、設定のみ公開・一覧非表示=`lore_only`） |

## 4. `variant_availability.csv`

フォーマット（起源戦・完全戦・古典戦）ごとの使用可否を定義します。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `variant_slug` | ○ | string (FK) | `megami_variants.csv` の `slug` |
| `season_code` | ○ | string (FK) | `seasons.csv` の `code` |
| `format` | ○ | `kigen` / `kanzen` / `koten` | 起源戦=`kigen`, 完全戦=`kanzen`, 古典戦=`koten` |
| `available` | ○ | `1` / `0` | 使用可なら `1` |

## 5. `cards.csv`

カードの基本情報およびシーズン・プール別の数値・効果を 1 行で定義します（`(slug, season_code, pool_series)` が複合キー）。変更のないカードは新シーズン行を追加しなくても、前シーズン以前で最新の版が自動的に引き継がれます。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `slug` | ○ | string | URL 用識別子。例: `tsukikage-otoshi` |
| `variant_slug` | ○ | string (FK) | 所属メガミバリアントの `slug` |
| `slot` | ○ | `N1`〜`N7` / `S1`〜`S4` | 通常札枠 / 切札枠 |
| `season_code` | ○ | string (FK) | `seasons.csv` の `code` |
| `pool_series` | ○ | `re` / `shinmaku` | カードプール |
| `name` | ○ | string | カード名。例: `月影落` |
| `reading` | - | string | よみがな。例: `つきかげおとし` |
| `kind` | ○ | `normal` / `trump` / `other` | 通常札=`normal`, 切札=`trump`, その他=`other` |
| `is_extra` | - | `1` / `0` | 追加札なら `1`（空欄は `0`） |
| `obtain_from` | - | string | 追加札の取得元（例: カード名・効果名） |
| `card_type` | ○ | `attack` / `action` / `grant` / `variable` / `other` | 攻撃 / 行動 / 付与 / 不定 / その他 |
| `subtypes` | - | pipe区切り | `reaction`（対応）, `full_power`（全力）, `variable`（不定）, `setup`（設置）, `unblockable`（対応不可）, `terminal`（終端）等 |
| `range_min` | - | integer | 適正間合の最小値（数値がないカードは空欄） |
| `range_max` | - | integer | 適正間合の最大値 |
| `aura_damage` | - | integer | オーラダメージ（`-` は空欄） |
| `life_damage` | - | integer | ライフダメージ（`-` は空欄） |
| `flare_cost` | - | integer | 切札消費フレア |
| `recharge_condition` | - | string | 切札の再起条件（該当なしは空欄） |
| `charge_cost` | - | integer | 付与カードの納（該当なしは空欄） |
| `effect_text` | ○ | string | 効果テキスト |
| `source_ref` | - | string | 出典表記・公式URL等 |
| `image_path` | - | string | 画像パス（例: `/images/cards/01_yurina_o_s_1.png`） |

## 6. `card_bans.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `card_slug` | ○ | string (FK) | 禁止対象の `cards.slug` |
| `season_code` | ○ | string (FK) | `seasons.code` |
| `format` | ○ | `kigen` / `kanzen` / `koten` | 禁止対象フォーマット |
| `reason` | - | string | 禁止理由・補足 |

## 8. `tags.csv`

対策表自動生成および詳細検索に使用するタグマスタです。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `category` | ○ | `reaction_ability` / `condition` / `effect` / `after_attack` / `property` | タグ分類（設計書 5.2 準拠） |
| `code` | ○ | string (unique) | プログラム識別子。例: `negate_attack`, `shift_range`, `move_resource` |
| `name` | ○ | string | 日本語表示名 |
| `description` | - | string | 説明 |

## 9. `card_version_tags.csv`

カード版へのタグ付与です。1枚のカードに複数行付けられます。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `card_slug` | ○ | string (FK) | `cards.slug` |
| `season_code` | ○ | string (FK) | `seasons.code` |
| `pool_series` | ○ | `re` / `shinmaku` | `card_versions` と一致させる |
| `tag_code` | ○ | string (FK) | `tags.code` |
| `params_json` | - | JSON object | タグのパラメータ（下記例参照） |
| `timing` | - | `before_attack` / `on_attack` / `state` | 無効化手段のタイミング区分（効果タグで有効） |

### 主な `tag_code` と `params_json` 規約

- `negate_attack`: `{}`（攻撃完全無効）
- `shift_range`: `{"direction": "away" | "toward" | "both", "width": 1}`
- `reduce_damage`: `{"target": "aura" | "life" | "both", "amount": 1}`
- `recover`: `{"target": "aura" | "life", "amount": 1}`
- `requires_flare_min`: `{"min": 5}`
- `requires_aura_max`: `{"max": 1, "label": "八相（オーラ1以下）"}`
- `requires_life_max`: `{"max": 4, "label": "ライフ4以下"}`
- `requires_range_in`: `{"min": 2, "max": 4}`
- `requires_state`: `{"state": "境地", "requirement": "集中力2以上"}`
- `requires_concentration`: `{"min": 1}`
- `requires_hand`: `{"min": 1}`
- `move_resource`: `{"from": "opp_flare", "to": "range", "amount": 1, "summary": "相手のフレアを1つ奪う"}`
  - `from` / `to` の値: `self_aura`, `opp_aura`, `self_flare`, `opp_flare`, `range`, `dust`, `self_life`, `opp_life`, `concentration`
- `grant_to_next_attack`: `{"grant": "unblockable" | "range_expand" | "damage_up", "direction": "far" | "near" | "both", "width": 1, "summary": "距離拡大（遠+1）"}`
- `modify_concentration`: `{"target": "opp" | "self", "delta": -1, "summary": "相手の集中力を1減らす"}`
- `hand_interference`: `{"kind": "discard" | "cover", "amount": 1, "summary": "手札を1枚捨てさせる"}`

## 10. `counter_overrides.csv`

自動生成ロジックの例外・手動上書きです。

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `attack_card_slug` | ○ | string (FK) | 攻撃側の `cards.slug` |
| `attack_season_code` | ○ | string (FK) | 攻撃版の `seasons.code` |
| `attack_pool_series` | ○ | `re` / `shinmaku` | 攻撃版の `pool_series` |
| `reaction_card_slug` | - | string (FK) | 対応側の `cards.slug`（攻撃全体への注記は空欄） |
| `reaction_season_code` | - | string (FK) | 対応版の `seasons.code` |
| `reaction_pool_series` | - | `re` / `shinmaku` | 対応版の `pool_series` |
| `outcome` | ○ | `negate` / `evade` / `reduce` / `ineffective` / `note` | 上書き結果 |
| `note` | ○ | string | 理由・注記 |

## 11. `megami_editorials.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `variant_slug` | ○ | string (FK) | `megami_variants.slug` |
| `season_code` | ○ | string (FK) | `seasons.code` |
| `summary` | - | string | 「一言でいうと」（100字以内） |
| `counter_text` | - | string | 相手にしたときの対策 |
| `usage_text` | - | string | 自分で使うとき |
| `win_condition` | - | string | 主な勝ち筋 |
| `avoid_actions_pipe` | - | pipe区切り | やってはいけないこと（`|`区切り） |
| `deck_check_pipe` | - | pipe区切り | 眼前構築チェック項目（`|`区切り） |
| `card_notes_json` | - | JSON object | `{"card_slug": "一言評価20字"}` |
| `status` | ○ | `draft` / `published` | 公開状態 |

## 12. `card_editorials.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `card_slug` | ○ | string (FK) | `cards.slug` |
| `season_code` | ○ | string (FK) | `seasons.code` |
| `summary` | - | string | 何が起きるか（3行以内） |
| `counter_text` | - | string | 対策補足（受けの判断・遅らせる等） |
| `usage_text` | - | string | 自分で使う場合 |
| `status` | ○ | `draft` / `published` | 公開状態 |

## 13. `rulings.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `card_slug` | - | string (FK) | 関連カード（全体裁定は空欄） |
| `question` | ○ | string | 質問 |
| `answer` | ○ | string | 回答・解説 |
| `source_url` | - | string | 公式FAQ等の出典URL |

## 14. `card_updates.csv`

| 列名 | 必須 | 型 / 許容値 | 説明・例 |
|---|---|---|---|
| `card_slug` | ○ | string (FK) | `cards.slug` |
| `season_code` | ○ | string (FK) | 更新が入った `seasons.code` |
| `note` | ○ | string | 変更内容の要約 |

---

## インポート / 反映コマンド

```powershell
# 1. CSVからフロントエンド用バンドルJSON (src/data/seedCatalog.json) を再生成
node scripts/build_seed.mjs

# 2. MySQLへCSVを投入（api/.env にDB設定済みの場合）
php scripts/import_csv.php
```
