# check-multiple-read

Claude Codeのセッションログ（`~/.claude/projects/**/*.jsonl`）を解析し、同じファイルの同じ行範囲を何度も読み込んでいる箇所（無駄なRead）を検出するCLI。

## 使い方

```bash
npm install

# カレントディレクトリの最新セッションを自動検出
npx tsx src/cli.ts

# session-id または .jsonl パスを明示指定
npx tsx src/cli.ts <session-id>
npx tsx src/cli.ts /path/to/session.jsonl

# ファイルに出力
npx tsx src/cli.ts --output report.json
```

## 検出ロジック

- `Read`ツールおよび`Bash`内の`cat`/`sed`/`head`/`tail`（ベストエフォートパース）を読み込みイベントとして集計
- 各イベントの行範囲は、`Read`の`tool_result`に含まれる実際の行番号（`N\t...`形式）から取得する
- 同じファイルへの複数の読み込みイベント間で行範囲のoverlapを計算し、1行でも重複していれば報告する
- `Edit`/`Write`/`MultiEdit`による直前の書き換えがあった場合は`interveningEditSinceLastRead`にフラグを立てる（除外はしない）

## テスト

```bash
npm test
```
