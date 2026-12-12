"""ビルド:
  dist/hirekoto-motion-lab.html … 1ファイル版（AIモデルはインターネットから読み込む）
  dist/web/                      … 院内サーバー版（AIモデル同梱・オフライン・ホーム画面に追加できる）
JavaScript は esbuild で古いブラウザ（Android Chrome 64以降 / iOS Safari 14以降）向けに変換する。
"""
import base64, pathlib, shutil, subprocess, sys
here = pathlib.Path(__file__).parent
dist = here.parent / 'dist'
dist.mkdir(exist_ok=True)
ESB = here / 'node_modules' / '.bin' / 'esbuild'
TARGET = 'chrome64,safari15,firefox68,edge79'  # safari13/14 はesbuild側の制約のため15指定（13以降で動く構文のみ使用）

def js(name):
    src = (here / name).read_text(encoding='utf-8')
    if ESB.exists():
        r = subprocess.run([str(ESB), '--loader=js', f'--target={TARGET}', '--charset=utf8'], input=src.encode('utf-8'), capture_output=True)
        if r.returncode != 0:
            sys.exit(f'esbuild error in {name}:\n' + r.stderr.decode())
        src = r.stdout.decode('utf-8')
    else:
        print('esbuild が見つからないので変換せずに入れます（npm install で入ります）', file=sys.stderr)
    return src.replace('</script', '<\\/script')

html = (here / 'index.html').read_text(encoding='utf-8')
uri = lambda f: 'data:image/png;base64,' + base64.b64encode((here / f).read_bytes()).decode()
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + (here / 'styles.css').read_text(encoding='utf-8') + '\n</style>')
html = html.replace("window.HK_IMG={dragon:'dragon_s.png',bone:'bone_s.png'};", f"window.HK_IMG={{dragon:'{uri('dragon_s.png')}',bone:'{uri('bone_s.png')}'}};")
html = html.replace('<link rel="apple-touch-icon" href="dragon_s.png">', f'<link rel="apple-touch-icon" href="{uri("icon-192.png")}">')
for name in ['tests.js', 'pose.js', 'gait.js', 'app.js']:
    html = html.replace(f'<script src="{name}"></script>', '<script>\n' + js(name) + '\n</script>')
single = dist / 'hirekoto-motion-lab.html'
single.write_text(html, encoding='utf-8')
print(single, single.stat().st_size, 'bytes')

mp_src = here / 'vendor' / 'mediapipe'
web = dist / 'web'
if mp_src.exists():
    if web.exists(): shutil.rmtree(web)
    web.mkdir()
    # 院内向けツールなので、検索エンジンには載せない
    web_html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">', 1)
    (web / 'index.html').write_text(web_html, encoding='utf-8')
    (web / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf-8')
    (web / '.nojekyll').write_text('', encoding='utf-8')
    for f in ['manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png']:
        shutil.copy(here / f, web / f)
    shutil.copytree(mp_src, web / 'mediapipe')
    size = sum(f.stat().st_size for f in web.rglob('*') if f.is_file())
    print(web, f'{size/1e6:.1f} MB')
else:
    print('vendor/mediapipe がないので院内サーバー版は作りませんでした', file=sys.stderr)
