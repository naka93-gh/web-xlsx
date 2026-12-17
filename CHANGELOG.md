# Changelog

## 1.0.1

Excel等で作成した実ファイルとの互換性の修正。

- 1904年基準のブックで、日付が約4年ずれることがある問題を修正した（拡張情報にも`workbookPr`があるブックで発生）
- シートの参照IDが`r:id`以外の接頭辞で書かれたブックを、`sheet-not-found`にせず読めるようにした
- セル内改行の`\r\n`を、XMLの仕様に従って`\n`に統一した（例: `"a\r\nb"` → `"a\nb"`）
- Excelの特殊文字表記`_xHHHH_`を、対応する文字に変換するようにした（例: `"a_x0009_b"` → `"a\tb"`）。`build`は、この表記に見える文字列を、読み直しても変わらない形で書き出す

## 1.0.0

Ver.1.0.0 公開。

## 0.4.0

書き出しのエラー戻り値を read と統一。

- **破壊的変更**: `build` の戻り値を `Promise<Uint8Array>` から `Promise<BuildResult>`（`{ ok: false; error: FileError } | { ok: true; data: Uint8Array }`）に変更した。read の `ParseResult` と対称の Result 型で、失敗を例外でなく戻り値で扱う。成功時は `result.data` がバイト列
- **破壊的変更**: 対応 Node を `>=22.0.0` に引き上げた（Node 20 が 2026-04-30 EOL のため）。技術下限は 20.12 のままだが lifecycle 判断で現役 LTS に絞る
- スキーマの `prop` 重複は throw でなく `ok: false`（`code: 'invalid-option'`）で返すようにした。エラー型は read と共通の `FileError`
- `web-xlsx/write` から `BuildResult` / `FileError` / `FileErrorCode` を公開した
- `InferRow` がスキーマの `prop` widen で行の型を全列 union に潰す問題を修正した。スキーマは `defineSchema(...)` で定義するとリテラルが保たれ正しく推論される。`defineSchema` を `web-xlsx` / `web-xlsx/write` から公開した

## 0.3.1

実ファイル互換性のバグ修正と入力検証の強化。

## 0.3.0

第2引数の再設計、ヘッダー無しモードの追加、スキーマ検証の強化。

- **破壊的変更**: `parse` / `parseFile` / `build` の第2引数を `{ schema?, options? }` に変更し、`schema` と `options` を分離した
- `parse` / `parseFile` に `options.header: false` を追加した。ヘッダーを解決せず、各行を位置で取り込む `Cell[][]` で返す（`schema` とは型で排他）
- ファイルエラーを 2 種追加した。スキーマの必須列がヘッダーに無ければ `missing-column`、`parseFile` の読み込み失敗は `read-failed` で返す
- スキーマの型変換を厳密化した。`defaultValue` は列の `type` に対応する型に限定（外れるとコンパイルエラー）、`type: 'number'` は 10 進表記のみ受理、`type: 'string'` が日付セルを受けると ISO 8601 文字列になる

## 0.2.0

日付の TZ 解釈オプションと堅牢性の強化。

- 日付の `utc` オプションを追加（`parse` / `build`）。既定はローカル壁時計で 0.1.0 と互換、`true` で UTC 固定。読み書きで揃えれば往復一致する
- スキーマの `validate` が例外を投げても `parse` を止めず、その行を `errors` に落とすようにした
- 異常系のファズ／プロパティテストを追加し、壊れた入力でも `parse` が throw しないことを保証
- CI を Node 20.19 / 22 / 24 マトリクス化し、バンドルサイズ上限（gzip 10KB）を CI で強制

## 0.1.0

初回リリース。xlsx を型付きスキーマで読み書きする、依存ゼロ・極小ライブラリ。

- `parse` / `parseFile` で xlsx をネイティブ型（string / number / boolean / Date）の行として読む
- スキーマで列を検証・型付けし、`InferRow` で行型を推論。検証に落ちた行は `errors` に分離
- `sheet` / `headerRow` / `range` / `skipEmptyRows` オプション、ZIP 爆弾対策の `limits`
- 失敗は例外でなく Result 型（`ParseResult`）で返す
- `web-xlsx/write` の `build` で行データを xlsx バイト列に書き出す（スキーマ共用・既定スタイル付き）
- 読み（`.`）と書き（`./write`）をサブパス分割。Web 標準の `CompressionStream` / `DecompressionStream` を利用
