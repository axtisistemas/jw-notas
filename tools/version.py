#!/usr/bin/env python3
"""
Cambia el número de versión en todos los lugares donde se usa.
Uso:  python3 tools/version.py 1.2.1
Actualiza: app/version.json, APP_V en app/app.js, los ?v= de app/index.html y el caché de app/sw.js.
(Los ?v= hacen que ninguna caché del servidor, Cloudflare o navegador sirva archivos viejos.)
"""
import os, re, sys
if len(sys.argv) != 2 or not re.fullmatch(r'\d+\.\d+\.\d+', sys.argv[1]):
    sys.exit(__doc__)
V = sys.argv[1]
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app')
def edit(name, fn):
    p = os.path.join(A, name); s = open(p, encoding='utf-8').read(); open(p, 'w', encoding='utf-8').write(fn(s))
edit('index.html', lambda s: re.sub(r'(app\.css|app\.js|manifest\.webmanifest)(\?v=[^"]*)?"', lambda m: f'{m.group(1)}?v={V}"', s))
edit('app.js', lambda s: re.sub(r"const APP_V = '[^']*';", f"const APP_V = '{V}';", s, count=1))
edit('sw.js', lambda s: re.sub(r"\?v=[0-9.]+", f"?v={V}", re.sub(r"const CACHE = '[^']*';", f"const CACHE = 'jwnotas-{V}';", s)))
open(os.path.join(A, 'version.json'), 'w').write('{ "version": "%s" }\n' % V)
print('Versión', V)
