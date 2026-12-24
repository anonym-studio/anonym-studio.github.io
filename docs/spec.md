# サイト仕様

最終更新: 2026-12-25

## 1. 目的

- ANONYM STUDIO 名義のアプリとウェブサイトの公式サイトを、1つの入口にまとめる。
- 訪問者を、各プロダクトの公式サイトへ案内する。公開リポジトリがあるものはリポジトリへも案内する。
- そのほかのオープンソースを、プロダクトとは別の枠で紹介する。

## 2. 掲載対象

### プロダクト

| 掲載順 | 名称 | リポジトリ | 公式サイト | トップから張るリンク |
| --- | --- | --- | --- | --- |
| 1 | MOTONE | 非公開 | `/motone/`（このリポジトリ） | 公式サイト、マニュアル、プライバシーポリシー |
| 2 | sdedit | 公開 | `/sdedit/ja/`、`/sdedit/en/`（sdedit リポジトリ） | 公式サイト、GitHub リポジトリ、最新リリース |
| 3 | C23 | 非公開 | `/c23/`（このリポジトリ） | 公式サイト、マニュアル、プライバシーポリシー |
| 4 | EMITTER | 公開 | <https://emitter.pages.dev/>（別ホスティング） | ブラウザで開くのみ（リポジトリへのリンクは置かない） |
| 5 | VOLDZ | 非公開 | <https://voldz.pages.dev/>（別ホスティング） | ブラウザで開くのみ |
| 6 | CastMatrix | 非公開 | <https://castmatrix.biz/>（別ホスティング） | 公式サイトのみ |

非公開リポジトリのプロダクトには、リポジトリへのリンクを置かない。

### オープンソース

掲載条件は次のすべてを満たすこと。

- anonym-studio の公開リポジトリである。
- フォークではない。
- ライセンスファイルがある。
- プロダクト欄に載せていない。

現在の掲載: Nano-API-Proxy、Repo-Naut（いずれも MIT）。

条件を満たさない公開リポジトリは個別には載せず、「GitHub ですべての公開リポジトリを見る」から到達できる。

## 3. ページ構成（`index.html`）

| 順 | セクション | アンカー | 内容 |
| --- | --- | --- | --- |
| 1 | ヘッダー | — | スタジオ名、ページ内ナビ、言語切り替え |
| 2 | ヒーロー | — | ワードマーク、一文の説明（日本語表示でも英語のみ）、6プロダクトの目次 |
| 3 | スタジオ紹介の動画 | — | 30秒の動画を画面の幅いっぱいに置く（5プロダクトを紹介。CastMatrix は含まない） |
| 4 | プロダクト | `#products`、`#motone`、`#sdedit`、`#c23`、`#emitter`、`#voldz`、`#castmatrix` | 1件につき1つの帯。名称、見出し、説明、3項目の要点、リンク、画像 |
| 5 | オープンソース | `#oss` | 名称、説明、使用技術、リンクの一覧 |
| 6 | お問い合わせ | `#contact` | メールアドレス |
| 7 | フッター | — | 著作権表示、GitHub、MOTONE と C23 のプライバシーポリシー |

## 4. デザイン

### 方針

スタジオ側の地、文字、ワードマークは無彩色にする。色はプロダクトの配色にだけ使う。

### 色

| 用途 | 変数 | 値 |
| --- | --- | --- |
| 地 | `--ground` | `#e9ebee` |
| 面（オープンソース欄） | `--paper` | `#ffffff` |
| 文字 | `--ink` | `#000000` |
| MOTONE | `--motone` / `--motone-accent` | `#0c0d1f` / `#ff9f0a` |
| sdedit | `--sdedit` / `--sdedit-accent` | `#dcefe9` / `#126f60` |
| C23 | `--c23` / `--c23-accent` | `#000000` / `#38ff70` |
| EMITTER | `--emitter` / `--emitter-accent` | `#16202b` / `#a9d8ec` |
| VOLDZ | `--voldz` / `--voldz-accent` | `#2a100a` / `#ff6b7d` |
| CastMatrix | `--castmatrix` / `--castmatrix-accent` | `#10223a` / `#22d3ee` |

### 書体

OS 標準のゴシック体を使う。ワードマーク「ANONYM」はインライン SVG で描くので、環境が違っても形が変わらない。

### 特徴的な動き

ヒーローの目次でプロダクトを指すかフォーカスすると、その欄が広がり、ワードマークの「O」の中にそのプロダクトの色が入る。CSS の `:has()` を使う。未対応のブラウザでは色が入らないだけで、操作はできる。

スタジオ紹介の動画は、見えている間だけ音なしで自動再生する（[動画](#10-トップページの動画)）。そのほかに自動で動く演出は置かない。

### 画面幅と操作

- 56rem 以上: プロダクトの帯と一覧を横並びにする。
- 40rem より広い幅: ヒーローの目次を3列2段にする。
- 40rem 以下: ヒーローの目次を縦に並べ、ナビを2段目に置く。
- キーボード操作時はフォーカス枠を表示し、本文へ移動するリンクを置く。
- 「視差効果を減らす」の設定時は、移動と変形のアニメーションを止める。

## 5. 多言語（日本語、英語）

- 1つの HTML に両方の文言を持ち、`.ja` と `.en` のクラスで出し分ける。
- 初期言語は、URL の `?lang=`、保存済みの設定、ブラウザの言語の順で決める。
- 設定は `localStorage` の `lang` に保存する。MOTONE サイトと共通。
- `data-keep` を付けたリンクには `?lang=` を付けて移動する。
- 画像の差し替えは `data-src-ja` / `data-src-en`、代替テキストは `data-alt-ja` / `data-alt-en` で指定する。
- ページタイトルは `<html>` の `data-title-ja` / `data-title-en` で指定する。
- sdedit の公式サイトは言語ごとに URL が違うので、リンクを2つ書いて出し分ける。
- JavaScript が無効な場合は、両方の言語を表示する。
- 検索エンジンと SNS 向けの情報（description、OG）は日本語を主にする。
- プライバシーポリシーのページは `<meta name="robots" content="noindex">` で検索結果に出さない。`sitemap.xml` にも載せない。クローラーが指定を読めるように、`robots.txt` では拒否しない。

## 6. 技術方針

- 静的な HTML、CSS、JavaScript だけで作る。ビルド手順と依存パッケージはない。
- 外部の書体、スクリプト、画像を読み込まない。アクセス解析も置かない。例外は、EMITTER と VOLDZ の動画で再生を押した時に読み込む YouTube だけ。
- ページ固有の資産は、そのページの `assets/` に置く。トップページは MOTONE のアイコンと画面写真を `motone/assets/` から参照する。

## 7. 画像の出所

| ファイル | 出所 |
| --- | --- |
| `assets/img/sdedit-ja.png`、`sdedit-en.png` | sdedit リポジトリの `assets/img/img05-ja.png`、`img05.png` |
| `assets/img/sdedit-icon.png` | sdedit リポジトリの `assets/img/icon.png` を 128px に縮小 |
| `assets/img/castmatrix.jpg` | CastMatrix 公式サイトの OG 画像を JPEG に変換 |
| `assets/img/emitter-video.jpg`、`voldz-video.jpg` | YouTube の各動画のサムネイル（1280×720） |
| `assets/img/studio-video.jpg` | スタジオ紹介の動画の最初の画面 |
| `assets/img/og.png` | このサイトの OG 画像（1200×630） |
| `assets/icon.svg` | このサイトのファビコン |

## 8. C23 公式サイト（`/c23/`）

| ページ | 内容 |
| --- | --- |
| `index.html` | 紹介と映像、考え方、5つの物質の状態、操作、仕様、サポートとよくある質問 |
| `manual.html` | 起動画面、操作、状態と進化、メニュー、録画、困ったとき |
| `privacy.html` | プライバシーポリシー。`noindex` を指定する |

- 状況は「App Store で公開中」、価格は「無料」と表示する。App Store は日本語表示で <https://apps.apple.com/jp/app/c23/id6843546062>、英語表示で <https://apps.apple.com/us/app/c23-generative-a-v/id6843546062> に向ける（2026-12-07 に公開）。
- リポジトリは非公開なので、リンクを置かない。
- 見た目はアプリの起動画面に合わせる（黒、緑 `#38ff70`、等幅の見出し）。専用の CSS は `c23/assets/style.css`。
- 言語切り替えはトップページの `assets/site.js` を共用する。
- 映像は自動再生しない（音と画面の乱れの演出があるため）。
- hero の背景には、Web デモと同じ生成映像を音なしで流し、黒を重ねる（`assets/hero.js`。描画は `demo/js/` を読み込む）。進化のフラッシュとアノマリーは起こさない。30fps、画面外と非表示のタブでは停止、「視差効果を減らす」では静止画、WebGL2 がなければ黒のまま。何も保存しない。
- `style.css` を変えて HTML の構造も変わるときは、読み込み先の版番号（`?v=`）を上げる（古い CSS のキャッシュで表示が崩れるため）。
- `demo/` は Web 版のテストデモ（iOS 版 v1.0.1 の映像と音の移植）。他のページからリンクせず、`noindex` を指定する。世界はブラウザの `localStorage` に保存する。
- 素材と原稿の元は C23 リポジトリの `docs/assets/`。画面写真は幅 600px の JPEG、映像は幅 540px の H.264（約 8MB）に変換して `c23/assets/` に置く。プライバシーポリシーは `privacy_policy.md` の本文を使う。内容を変えるときは両方を直す。画面写真は起動画面 5 枚（`screens/`）と、ストア用の `store/` から状態ごとに選ぶ。「固体」の写真だけは `store/` に該当がなく、以前のものを使っている。更新原稿は `site_update.md`。マニュアルと FAQ は v1.0.1（`docs/releases/v1.0.1.md`）に合わせた。メニューの画面写真は、v1.0.1 の画面に差し替わる素材がないため載せていない。

MOTONE は 2026-12-08 に App Store で公開された（無料）。日本語表示では <https://apps.apple.com/jp/app/motone/id6842871658>、英語表示では <https://apps.apple.com/us/app/motone/id6842871658> に向ける。

## 9. MOTONE の紹介映像

`motone/index.html` の `#video` に、App Store の審査に提出した実機の映像を載せている。

- 元の映像はリポジトリ外で管理する。冒頭のホーム画面（約2秒）を切り落とし、幅 540px の H.264 に変換して `motone/assets/video/play.mp4` に置く。
- 自動再生しない。
- 差し替えるときは、版の表記、長さ、章の開始時刻（日英）とポスター画像 `motone/assets/img/video-poster.jpg` も直す。

## 10. トップページの動画

| 動画 | 配信 | 再生 |
| --- | --- | --- |
| スタジオ紹介（30秒） | `assets/video/studio-1080.mp4`（9.8MB）、`studio-720.mp4`（5.8MB、幅 48rem 未満） | 半分以上見えている間、音なしで繰り返す |
| EMITTER、VOLDZ（各60秒） | YouTube（`QgwJS_vCeFs`、`mWHv0OiGREI`） | サムネイルを押すと、その場で音ありで再生する |

- 処理は `assets/film.js`。スタジオ紹介の動画は、見えるまで読み込まない。画面の外や非表示のタブでは止め、音を消す。
- 「視差効果を減らす」の設定時と、端末が自動再生を止めた時は、静止画と再生ボタンを表示する。
- YouTube の動画を再生すると、スタジオ紹介は止まる。
- JavaScript が無効な場合は、ブラウザの再生ボタンと、YouTube へのリンクになる。
- 元の動画は `anonym-studio-motion-graphics` リポジトリで作る。変換は `ffmpeg -i 元の動画 -vf scale=1920:-2 -c:v libx264 -crf 30 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart`（720p は `scale=1280:-2`）。
- GitHub Pages の転送量の目安は月 100GB。1080p で約1万回分。

## 11. 範囲外

- ブログ、お知らせ、問い合わせフォーム。
- sdedit と CastMatrix の公式サイトの内容。それぞれの側で管理する。
