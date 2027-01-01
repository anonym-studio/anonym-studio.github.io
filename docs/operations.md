# 運用手順

## プロダクトを追加する

1. `index.html` の `ul.works` に目次の項目を足す。
2. `#products` の中に `section.product` を足す。既存の帯を複製し、`id`、クラス、文言、リンク、画像を差し替える。
3. `assets/style.css` に色の変数、目次の色、`.hole` の色、帯の配色を足す。
4. [spec.md](spec.md) の掲載対象、色、画像の出所を更新する。
5. 目次の項目が増えると横幅が足りなくなる。4件以上にする場合は `.works` の並べ方を見直す。

## オープンソースを追加する

[掲載条件](spec.md#オープンソース) を確認してから、`index.html` の `ul.repos` に次の形で足す。

```html
<li>
  <h3>名称</h3>
  <div>
    <p class="ja">説明。</p>
    <p class="en" lang="en">Description.</p>
    <p class="tech">使用技術</p>
  </div>
  <p class="links">
    <a href="https://github.com/anonym-studio/名称" aria-label="名称 — GitHub">GitHub</a>
  </p>
</li>
```

MIT 以外のライセンスを載せる場合は、欄の説明文「いずれも MIT ライセンスです」（日英とも）を直し、項目ごとにライセンス名を書く。

## 状況が変わったときに直す場所

| 出来事 | 直す場所 |
| --- | --- |
| MOTONE の App Store の URL や価格が変わった | `index.html` と `motone/index.html` の App Store ボタン、「状況」、`.status` |
| MOTONE の版が大きく変わった | `motone/index.html` の映像、版の表記、章の時刻 |
| C23 の App Store の URL や価格が変わった | `index.html` と `c23/index.html` の App Store ボタン、「状況」「価格」、`.status` |
| C23 の操作や仕様が変わった | `c23/index.html`、`c23/manual.html`、必要なら `c23/privacy.html` と画面写真 |
| Latent が公開された、価格が決まった | `index.html` と `latent/index.html` の「状況」、`.status`、ダウンロードのリンク、よくある質問。`latent/manual.html` の冒頭と「Mac の準備」 |
| Latent の操作や仕様が変わった | `latent/index.html`、`latent/manual.html`、必要なら `latent/privacy.html` と管理画面の写真 |
| sdedit の正式名称が決まった | `index.html` の名称、リンク、代替テキスト。「名称は仮です」を削除。`assets/img/og.png` |
| sdedit が正式版になった、対応 OS やライセンスが変わった | `index.html` の sdedit の要点 |
| sdedit の画面が大きく変わった | `assets/img/sdedit-*.png` を差し替える |
| ポイかごが公開された | `index.html` と `poikago/index.html` の「状況」、App Store のリンク |
| ポイかごの操作や仕様が変わった | `poikago/index.html`、`poikago/manual.html`、必要なら `poikago/privacy.html` と画面写真 |
| CastMatrix の対象、提供形態、URL が変わった | `index.html` の CastMatrix の帯 |
| EMITTER の操作、対応環境、見た目が変わった | `index.html` の EMITTER の帯、`assets/img/emitter-video.jpg`、YouTube の動画 |
| VOLDZ の操作、対応環境、URL、見た目が変わった | `index.html` の VOLDZ の帯、`assets/img/voldz-video.jpg`、YouTube の動画。原稿は voldz リポジトリの `docs/site/` |
| 公開リポジトリを非公開にした、削除した | `index.html` の該当項目とリンク |
| スタジオ紹介の動画を差し替えた | `assets/video/`、`assets/img/studio-video.jpg`（[仕様](spec.md#10-トップページの動画)） |
| ページを追加、削除した | `sitemap.xml`。プライバシーポリシーは載せず、ページに `noindex` を指定する |

価格やバージョン番号のように頻繁に変わる値は、トップページに書かず、各公式サイトに任せる。MOTONE の「無料」は例外として書いている。

## 公開前の確認

- [ ] 日本語と英語の両方で表示し、切り替えられる
- [ ] 幅 375px で横スクロールが出ない
- [ ] Tab キーだけで全リンクに到達でき、フォーカス位置が見える
- [ ] 追加、変更したリンクが開ける
- [ ] 非公開リポジトリへのリンクや、秘密情報が含まれていない

## 公開後の確認

- [ ] <https://anonym-studio.github.io/> が更新されている
- [ ] <https://anonym-studio.github.io/motone/> と <https://anonym-studio.github.io/motone/privacy.html> が開ける（アプリの申請に使う URL）
- [ ] <https://anonym-studio.github.io/latent/> と <https://anonym-studio.github.io/latent/privacy.html> が開ける
- [ ] <https://anonym-studio.github.io/c23/> と <https://anonym-studio.github.io/c23/privacy.html> が開ける
- [ ] <https://anonym-studio.github.io/poikago/>、`/poikago/#support`、<https://anonym-studio.github.io/poikago/privacy.html> が開ける（アプリの申請に使う URL）
- [ ] <https://anonym-studio.github.io/sdedit/> が開ける
