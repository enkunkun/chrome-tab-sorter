# Tab Sorter

Chrome の全窓のタブを窓ごとに並べ、閉じてよさそうなタブに印を付けてまとめて閉じる拡張機能である。エージェント（Claude Code など）がローカルサーバー経由でタブを窓間移動し、窓ごとにタブグループを作るためにも使う。

## 入れ方

1. Chrome で `chrome://extensions` を開く
2. 右上の「デベロッパー モード」をオンにする
3. 「パッケージ化されていない拡張機能を読み込む」で、このフォルダ（`~/git/chrome-tab-sorter`）を選ぶ

ファイルを直した後は、`chrome://extensions` の Tab Sorter の再読み込みボタンを押す。

## 片付けページ

ツールバーの Tab Sorter のアイコンを押すと、「タブの片付け」が開く。すでに開いていれば、そのタブに切り替えて読み直す。

- 全窓のタブを窓ごとに並べる。窓にタブグループがあれば、その名前と色を見出しに使う
- 次のタブには最初からチェックを入れ、理由を表示する
  - 同じ URL のタブがほかにもある（最後に見た 1 枚を残す）
  - 空のタブ（`chrome://newtab`）
  - Google の検索結果
  - ログイン画面
  - 30 日以上開いていない（`tab.lastAccessed` で判定）
- 行をクリックするとチェックが切り替わる。「チェックしたタブを閉じる」でまとめて閉じる
- 固定タブ、拡張機能のページ、`chrome://extensions` は一覧に出さない

閉じたタブは Chrome の「履歴 > 最近閉じたタブ」から戻せる。ローカルサーバーが動いていれば、閉じたタブの題名と URL が報告ファイルにも残る。

## エージェントからの操作

`tools/sorter_server.py` を起動し、制御ページ `chrome-extension://<拡張機能 ID>/control.html` を開いておく。制御ページは 2 秒ごとにサーバーへ指示を取りに行き、結果を返す。

```sh
python3 tools/sorter_server.py   # 127.0.0.1:8765 で待つ。状態は ~/.cache/chrome-tab-sorter
```

指示は状態フォルダに `cmd.json` として置く。結果は `report-<seq>-<op>.json` に書かれる。

| op | 内容 |
|---|---|
| `dump` | 全窓・全タブ（tabId・windowId・index・pinned・url・title・groupId）を返す |
| `apply` | `moves: [{tabId, expectUrl, toWindowId}]` を 1 枚ずつ移す。URL が変わったタブ・固定タブは飛ばす |
| `label` | `labels: [{windowId, title, color}]` で、窓内の固定でないタブを 1 つのタブグループにまとめる |
| `open_organize` | `windowId` の窓に片付けページを開く |
| `reload` | 拡張機能を読み直す（manifest の変更を反映する） |

例：

```sh
echo '{"op":"dump","seq":1}' > ~/.cache/chrome-tab-sorter/cmd.json
```

## 注意

- 拡張機能の windowId は AppleScript の `id of window` と同じ値だが、cua-driver の window_id とは別の番号である
- 拡張機能はプロファイルごとに入る。別のプロファイルの窓は見えず、動かせない
- Chrome の AppleScript の `move` はタブの中身を移さず、空のタブを作るだけなので使わない
