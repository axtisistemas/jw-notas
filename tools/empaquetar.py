#!/usr/bin/env python3
"""
Crea los paquetes para subir al servidor, en la carpeta dist/:
  - JW Notas instalacion X.Y.Z.zip   → todo lo de app/ (sin config.php ni la Biblia)
  - JW Notas actualizacion X.Y.Z.zip → solo los archivos que cambian en cada versión
Uso:  python3 tools/empaquetar.py
"""
import json, os, zipfile
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A = os.path.join(R, 'app'); D = os.path.join(R, 'dist'); os.makedirs(D, exist_ok=True)
V = json.load(open(os.path.join(A, 'version.json')))['version']
EXCLUIR = {'config.php', os.path.join('data', 'biblia.json.php')}
ACTUALIZACION = ['index.html', 'app.js', 'app.css', 'sw.js', 'manifest.webmanifest', 'version.json', 'api.php', 'lib.php', 'update.php', '.htaccess']
inst = os.path.join(D, f'JW Notas instalacion {V}.zip')
with zipfile.ZipFile(inst, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(A):
        for f in files:
            rel = os.path.relpath(os.path.join(base, f), A)
            if rel not in EXCLUIR and f != '.DS_Store':
                z.write(os.path.join(base, f), rel)
upd = os.path.join(D, f'JW Notas actualizacion {V}.zip')
with zipfile.ZipFile(upd, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in ACTUALIZACION:
        z.write(os.path.join(A, f), f)
print('Creados:\n ', inst, '\n ', upd)
