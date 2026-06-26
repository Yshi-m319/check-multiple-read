# check-multiple-read

Claude Codeのセッションログ（`~/.claude/projects/**/*.jsonl`）を解析するツール。

- **ビジュアライザー**: セッション内の全ツール呼び出しをガントチャートで可視化し、同じ箇所を読んだ呼び出しをハイライト表示する
- **CLI**: 同じファイルの同じ行範囲を何度も読み込んでいる箇所（無駄なRead）をJSON形式で報告する

## セットアップ

```bash
npm install
```

## ビジュアライザー（`src/server.ts`）

```bash
npx tsx src/server.ts
```

`http://localhost:3000` をブラウザで開く。

### 操作方法

| 操作 | 内容 |
|------|------|
| ドロップダウン | セッションを選択してガントチャートを表示 |
| セルをクリック | 詳細パネルを表示。同じファイル×行範囲に触れた他のセルをハイライト |
| マウスホイール | 時間軸をズームイン/アウト |
| ドラッグ | 時間軸をパン |

### 表示内容

- 横軸: Wall-Clock時間（実時間比例）
- 縦軸: 並列実行のレーン（重なりを避けて横並びに配置）
- 色: Read（青）/ Edit・Write（橙）/ Bash（緑）/ Grep（青緑）/ Task・Agent（紫）/ その他（グレー）

## CLI（`src/cli.ts`）

```bash
# カレントディレクトリの最新セッションを自動検出
npx tsx src/cli.ts

# session-id または .jsonl パスを明示指定
npx tsx src/cli.ts <session-id>
npx tsx src/cli.ts /path/to/session.jsonl

# ファイルに出力
npx tsx src/cli.ts --output report.json
```

JSON形式で無駄なRead（行範囲が重複する読み込みイベント）を出力する。

### 検出ロジック

- `Read`ツールおよび`Bash`内の`cat`/`sed`/`head`/`tail`（ベストエフォートパース）を読み込みイベントとして集計
- 各イベントの行範囲は`Read`の`tool_result`に含まれる実際の行番号（`N\t...`形式）から取得する
- 同じファイルへの複数の読み込みイベント間で行範囲のoverlapを計算し、1行でも重複していれば報告する
- `Edit`/`Write`/`MultiEdit`による直前の書き換えがあった場合は`interveningEditSinceLastRead`にフラグを立てる（除外はしない）

## テスト

```bash
npm test
```
