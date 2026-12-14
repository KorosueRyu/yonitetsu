# 画像配置ディレクトリ（`public/images/`）

メガミ図鑑・カード図鑑で参照する画像ファイルの配置場所です。
Vite ビルド時はこのまま `dist/images/` へコピーされ、`/images/...` のパスで配信されます。

## ディレクトリ構成

| ディレクトリ | 用途 | ファイル名例 | CSV での指定先 |
|---|---|---|---|
| `cards/` | 通常札・切札のカード画像 | `01_yurina_o_s_1.png` | `card_versions.csv` の `image_path` |
| `megami/tarot/` | メガミタロット画像 | `tarot_01_yurina.png` | `megami_variants.csv` の `tarot_image_path` |
| `megami/sd/` | ちびキャラ（SD）画像 | `sd_yurina.png` | `megami_variants.csv` の `sd_image_path` |

## CSV 指定例

- `card_versions.csv` (`image_path`): `/images/cards/01_yurina_o_s_1.png`
- `megami_variants.csv` (`tarot_image_path`): `/images/megami/tarot/tarot_01_yurina.png`
- `megami_variants.csv` (`sd_image_path`): `/images/megami/sd/sd_yurina.png`

> [!NOTE]
> 権利面の規約（設計書 第8章）に配慮し、解説・対策欄（`editorial`）が `published` でないページでは画像を表示しない設計になっています。
