"""掲示用ポスター（1ファイル・オフライン）を dist/hirekoto-poster.html に作る"""
import base64, pathlib
here = pathlib.Path(__file__).parent
root = here.parent
uri = lambda p: 'data:image/png;base64,' + base64.b64encode(p.read_bytes()).decode()
h = (here / 'poster.html').read_text(encoding='utf-8')
h = h.replace('IMG_DRAGON', uri(root / 'app' / 'dragon_s.png')).replace('IMG_BONE', uri(root / 'app' / 'bone_s.png'))
h = h.replace('QRCODE_LIB', (here / 'qrcode.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
out = root / 'dist' / 'hirekoto-poster.html'
out.write_text(h, encoding='utf-8')
print(out, out.stat().st_size)
