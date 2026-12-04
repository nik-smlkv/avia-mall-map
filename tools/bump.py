"""Ставит номер версии ко всем своим css/js, чтобы браузер не показывал старые файлы из кэша. Запускать после правок сайта (запуск из корня репозитория)."""
import re, glob, time, sys
v = sys.argv[1] if len(sys.argv) > 1 else time.strftime('%m%d%H%M')
for p in glob.glob('*.html') + glob.glob('assets/js/*.js'):
    s = open(p, encoding='utf-8').read(); t = s
    if p.endswith('.html'): t = re.sub(r'((?:href|src)="assets/(?:css|js)/[\w.]+\.(?:css|js))(?:\?v=\w+)?"', rf'\1?v={v}"', s)
    else: t = re.sub(r"(from '\./[\w.]+\.js)(?:\?v=\w+)?'", rf"\1?v={v}'", s)
    if t != s: open(p, 'w', encoding='utf-8', newline='').write(t)
print('версия', v)
