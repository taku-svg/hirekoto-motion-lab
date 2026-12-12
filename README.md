# HIREKOTO MOTION LAB

愛友会 リハビリテーション科で使う、評価テストと動作解析のWebアプリです（科内専用・非商用）。

- アプリ: `index.html`（このリポジトリの GitHub Pages のURLで開く）
- 掲示用ポスター: `poster.html`（QRコードはアプリのURLから自動で作られる）

## データの扱い
- 患者の記録と動画は、**各端末のブラウザの中だけ**に保存されます。このサイトやGitHubに送られることはありません。
- 患者の氏名は入力しません（匿名IDを使う）。
- このサイトにあるのはアプリ本体だけです。

## 含まれているもの
- `mediapipe/`: Google MediaPipe Tasks Vision（姿勢推定）とモデル。Apache License 2.0（`mediapipe/LICENSE.txt`）
- `poster.html` の中のQRコード生成: qrcode-generator（Kazuhiko Arase, MIT License）
- QR Code は株式会社デンソーウェーブの登録商標です。

このアプリは医療機器ではありません。結果は評価の補助として使い、臨床所見と合わせて判断してください。
