# anonym-studio.github.io

ANONYM STUDIO の名義でリリースしているアプリとウェブサイトの公式サイトです。GitHub Pages で公開します。

公開 URL: <https://anonym-studio.github.io/>

## 構成

```
.
├── index.html        トップページ（LP）
├── assets/           トップページ用の CSS、JavaScript、画像
├── motone/           MOTONE の公式サイト、マニュアル、プライバシーポリシー
├── latent/           Latent の公式サイト、マニュアル、プライバシーポリシー
├── c23/              C23 の公式サイト、マニュアル、プライバシーポリシー
├── poikago/          ポイかごの公式サイト、マニュアル、プライバシーポリシー
├── docs/             仕様書と運用手順
├── robots.txt
├── sitemap.xml
└── .nojekyll         Jekyll の処理を無効にする
```

`https://anonym-studio.github.io/sdedit/` は [sdedit](https://github.com/anonym-studio/sdedit) リポジトリから公開しています。このリポジトリに `sdedit/` ディレクトリを作らないでください。

## ローカルで確認する

ビルドは不要です。

```bash
python3 -m http.server 8791
```

<http://127.0.0.1:8791/> を開きます。`/sdedit/` は別リポジトリなので、ローカルでは表示できません。

## 公開する

GitHub Pages が `main` ブランチのルートを配信する設定を前提にしています。`main` に push すると反映されます。

## ドキュメント

- [サイト仕様](docs/spec.md)
- [運用手順](docs/operations.md)

このリポジトリは公開されていて、`docs/` も含めてすべてのファイルが誰でも読めます。秘密情報や未公開の情報を置かないでください。
