# check-multiple-read

Claude Codeのセッションログ（`~/.claude/projects/**/*.jsonl`）を解析するツール。
詳細な使い方は[README.md](README.md)を参照。本ファイルは実装作業に必要な内部知識をまとめる。

## 全体構成: 2つのエントリポイントが解析コアを共有

| エントリポイント | 役割 | 使うデータモデル |
|---|---|---|
| [src/cli.ts](src/cli.ts) | 無駄なRead検出をJSONで出力するCLI（旧機能） | [src/types.ts](src/types.ts)の`ReadEvent`/`MutationEvent` 経由 [src/jsonlParser.ts](src/jsonlParser.ts) |
| [src/server.ts](src/server.ts) | セッションをガントチャートで可視化するWebサーバー（新機能） | [src/eventModel.ts](src/eventModel.ts)の`ToolCallEvent` 経由 `parseAllEvents` |

**2つのデータモデルが並存している点に注意**: `ReadEvent`系は「読み込みイベントのみ」を扱い重複検出に特化、`ToolCallEvent`系は「全ツール呼び出し」を保持し可視化に使う。新機能追加時にどちらを拡張すべきか迷ったら、CLI（JSON報告）向けなら前者、可視化サーバー向けなら後者。両者の行範囲overlap判定の核（2区間が重なるか/何行重なるか）は[src/lineRange.ts](src/lineRange.ts)に共通化済み。[src/overlap.ts](src/overlap.ts)は区間マージによる和集合カバレッジ判定、[src/highlightEngine.ts](src/highlightEngine.ts)はUnion-Findによるグルーピングと、その上のロジックは用途別に異なるため統合していない。

## 主要ファイルの役割

- [src/jsonlParser.ts](src/jsonlParser.ts) / [src/eventModel.ts](src/eventModel.ts) — jsonlの`tool_use`/`tool_result`行をパースする2つの実装（用途別、上記参照）
- [src/bashFileReadParser.ts](src/bashFileReadParser.ts) — `Bash`内の`cat`/`sed -n`/`head`/`tail`コマンド文字列からファイル読み込み範囲をベストエフォートで抽出
- [src/sessionLocator.ts](src/sessionLocator.ts) — CLI用。cwdから`~/.claude/projects/<encoded-cwd>/`配下の最新セッションjsonlを解決
- [src/lineRange.ts](src/lineRange.ts) — 2行範囲の重複判定（`intersectionLength`/`rangesIntersect`）の共通実装
- [src/overlap.ts](src/overlap.ts) — `ReadEvent`同士の行範囲重複を区間マージで判定（CLI用）
- [src/highlightEngine.ts](src/highlightEngine.ts) — `ToolCallEvent`同士のファイル×行範囲重複をUnion-Findでグルーピング（サーバー用、ハイライト機能）
- [src/laneLayout.ts](src/laneLayout.ts) — ガントチャートの並列実行レーン割当（区間スケジューリングの貪欲法）
- [src/sessionTitle.ts](src/sessionTitle.ts) — jsonl内の`ai-title`行からセッションタイトルを抽出
- [src/frontend/](src/frontend/) — Vanilla TS + SVGのフロントエンド（フレームワーク不使用、`gantt.ts`が描画本体、`detail.ts`が詳細パネル、`app.ts`がエントリ）。サーバー側で`esbuild`によりオンザフライでバンドルされる（[src/server.ts](src/server.ts)の`buildFrontend`）

## セッションjsonlの構造（重要な前提）

- 1行1JSON。`message.content`配列に`tool_use`（`id`/`name`/`input`）と`tool_result`（`tool_use_id`/`content`）が入る
- `tool_use`の親メッセージのtimestampが開始時刻、対応する`tool_result`のtimestampが終了時刻として使える
- 並列ツール呼び出しは同一開始時刻・異なる終了時刻で記録される（[ai-doc/2026-06-26-visualization-tool-decisions.md](ai-doc/2026-06-26-visualization-tool-decisions.md)で検証済み）
- `Read`の`tool_result`には実際の行番号が`N\t...`形式で含まれており、要求した範囲ではなく実際に返った範囲を取得するのに使う
- セッションディレクトリのエンコード規則: cwdの`/`と`.`を`-`に置換（[src/sessionLocator.ts](src/sessionLocator.ts)の`encodeProjectDir`）

## 開発コマンド

```bash
npm test              # vitest run（*.test.tsはソースファイルと同階層）
npm run server        # ビジュアライザー起動（http://localhost:3000）
npm start             # CLI実行
```

依存は最小限（`tsx`/`esbuild`/`vitest`/`typescript`のみ）に保つ方針。新規ライブラリ追加は[ai-doc/](ai-doc/)の技術選定方針（後述）と矛盾しないか確認する。

## 設計方針・技術選定の背景

[ai-doc/2026-06-26-visualization-tool-decisions.md](ai-doc/2026-06-26-visualization-tool-decisions.md)に`/grill-me`で決定した技術選定とその理由・見直し条件が記録されている。特に以下は「まだそうしていない」が「条件付きで再検討予定」の項目なので、安易に実装してしまわないこと:

- フロントエンドはVanilla TS+SVGのまま（Reactは状態管理が複雑化するまで導入しない）
- サーバーはNode標準`http`のまま（ルート/ミドルウェアが増えるまでExpressは導入しない）
- リアルタイム更新（`fs.watch`+SSE）は未実装（進行中セッション監視ニーズが出るまで不要）

## このCLAUDE.mdの継続改善

実装中に得た非自明な知識（ハマった前提、設計判断の理由、ファイル間の依存関係など）はこのファイルに追記する。大きめの設計判断をした場合は[ai-doc/](ai-doc/)に決定ログを残し、ここから参照する。

セッションの終わりや大きな変更の後は `/update-claude-md` を実行して、このファイルが現状と食い違っていないか確認・更新すること。
