# CSV 文字コードルール

- `data/csv/*.csv` および `data/csv_templates/*.csv` は **UTF-8 with BOM（`EF BB BF`）** を維持すること（Excel での文字化け防止）。
- ファイルを編集・作成した後は、必ず BOM が付いていることを確認し、欠落していれば付与すること（`csv-utf8-bom` スキル参照）。
