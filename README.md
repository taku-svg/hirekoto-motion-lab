# HIREKOTO MOTION LAB — ソースコード（source ブランチ）

公開中のアプリ（main ブランチ / GitHub Pages）を作るための元のファイルです。

## 更新の手順
1. `app/` のファイル（tests.js, app.js, styles.css など）を修正する
2. ビルドする
   ```
   cd app
   npm install          # 初回だけ（esbuild が入る）
   python3 build.py     # ../dist/web/ にアプリができる
   python3 ../poster/build_poster.py   # ポスター（../dist/hirekoto-poster.html）
   ```
3. `dist/web/` の中身と `dist/hirekoto-poster.html`（poster.html という名前で）を main ブランチに置いて push する
4. 1〜2分で https://taku-svg.github.io/hirekoto-motion-lab/ に反映される

## 注意
- 患者データ（localStorage のキー `hk_patient`, `hk_records`, `hk_gait`）の形を変えるときは、古い形も読めるようにして、記録が消えないようにする
- 更新のたびに `app/sw.js` の `CACHE` の名前を変える（例: hirekoto-v6 → v7）。オフライン用に保存された古いファイルが入れ替わる
