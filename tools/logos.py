"""Логотипы крупных арендаторов с официального плана центра → белые PNG для карты и размеры в logos.js.
Рамки даны в пикселях плана, уменьшенного до ширины 2017. Есть файл от арендатора — положите его вместо вырезанного и поправьте размер в logos.js."""
from PIL import Image
import numpy as np, os, json
BOX = {0: '''green 600 1415 945 1540;d-and-f 720 630 875 710;sela 490 692 655 745;megatop 1185 285 1360 352;pole-kvetak 838 312 970 334
inlek 440 898 492 980;mila 633 865 755 905;caprice 1370 752 1493 795;modi 995 1090 1092 1128''',
       1: '''zarina 530 615 745 655;love-republic 1145 538 1176 790;yos 1375 688 1487 730;pizhon 1378 924 1432 994;befree 400 1185 612 1245'''}
K, UP, out, meta = 2560 / 2017, 4, 'assets/img/logos', {}
os.makedirs(out, exist_ok=True)
for n, t in BOX.items():
    im = Image.open(f'assets/plans/floor{n}.jpg').convert('RGB')
    for l in t.replace('\n', ';').split(';'):
        k, *b = l.split(); c = im.crop([round(int(v) * K) for v in b]); c = c.resize((c.width * UP, c.height * UP), Image.LANCZOS)
        a = np.asarray(c).astype(float).min(2); cov = np.clip((250 - a) / (250 - np.percentile(a, 2)), 0, 1)
        cov = np.clip((cov - 0.42) * 2.6 + 0.5, 0, 1)                      # при таком увеличении края снова становятся чёткими
        ys, xs = np.where(cov > 0.5); cov = cov[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        o = np.full(cov.shape + (4,), 255, 'uint8'); o[..., 3] = cov * 255
        i = Image.fromarray(o); s = min(1, 1100 / max(i.size)); i = i.resize((round(i.width * s), round(i.height * s)), Image.LANCZOS)
        i.save(f'{out}/{k}.png', optimize=True); meta[k] = round(i.width / i.height, 3)
open('assets/js/logos.js', 'w', encoding='utf-8', newline='').write('// Белые логотипы в assets/img/logos: отношение ширины к высоте. Собирает tools/logos.py\nexport const LOGOS = ' + json.dumps(meta) + ';\n')
print(len(meta), sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) // 1024, 'КБ')
