#!/usr/bin/env python3
"""
Genera app/data/biblia.json.php a partir del EPUB de la Traducción del Nuevo Mundo
(edición de estudio en español, archivo "nwt_S.epub" descargado de jw.org).

Uso:
    pip install beautifulsoup4 lxml
    python3 tools/epub_a_biblia.py ruta/al/nwt_S.epub

El archivo resultante NO se sube a GitHub (está en .gitignore): el texto bíblico
tiene derechos de autor. Súbelo directamente a tu servidor, en public_html/data/.
"""
import glob, json, os, re, sys, tempfile, warnings, zipfile

try:
    from bs4 import BeautifulSoup, NavigableString, Tag
except ImportError:
    sys.exit("Falta BeautifulSoup. Instala con:  pip install beautifulsoup4 lxml")
try:
    from bs4 import XMLParsedAsHTMLWarning
    warnings.filterwarnings("ignore", category=XMLParsedAsHTMLWarning)
except ImportError:
    pass

PRIMER_LIBRO = 1001061105   # Génesis en el EPUB nwt_S
NUM_LIBROS = 66


def leer_libros(carpeta):
    def orden(f):
        m = re.search(r'-split(\d+)', f)
        return int(m.group(1)) if m else 1

    libros = []
    for doc in range(PRIMER_LIBRO, PRIMER_LIBRO + NUM_LIBROS):
        archivos = sorted([f for f in glob.glob(os.path.join(carpeta, f'{doc}*.xhtml')) if 'extracted' not in f], key=orden)
        if not archivos:
            sys.exit(f"No encontré el libro {doc - PRIMER_LIBRO + 1} en el EPUB. ¿Es la edición nwt_S en español?")
        nombre, capitulos = None, {}
        for f in archivos:
            s = BeautifulSoup(open(f, encoding='utf-8').read(), 'lxml')
            if nombre is None:
                nombre = re.sub(r'\s+\d+$', '', s.title.text.strip())
            estado, buf = {'v': None}, {}

            def rec(n):
                if isinstance(n, NavigableString):
                    if estado['v']:
                        buf.setdefault(estado['v'], []).append(str(n))
                    return
                if not isinstance(n, Tag):
                    return
                cls = n.get('class') or []
                if n.name == 'span' and n.get('id', '').startswith('chapter'):
                    m = re.match(r'chapter(\d+)_verse(\d+)$', n['id'])
                    if m:
                        estado['v'] = (int(m.group(1)), int(m.group(2)))
                    return
                if n.name == 'a' and n.get('epub:type') == 'noteref':
                    return  # llamadas a notas
                if n.name == 'sup' or 'w_ch' in cls or 'w_navigation' in cls:
                    return  # números de versículo/capítulo y navegación
                if n.name in ('aside', 'section') or 'footnote' in ' '.join(cls):
                    return
                if n.name == 'strong' and n.find('sup'):
                    return
                for c in n.children:
                    rec(c)
                if n.name in ('p', 'div', 'li', 'br') and estado['v']:
                    buf.setdefault(estado['v'], []).append(' ')

            rec(s.body)
            for (c, v), partes in buf.items():
                capitulos.setdefault(c, {})[v] = re.sub(r'\s+', ' ', ''.join(partes)).strip()
        caps = [[capitulos[c].get(v, '') for v in range(1, max(capitulos[c]) + 1)] for c in sorted(capitulos)]
        libros.append({'n': nombre, 'c': caps})
        print(f"  {nombre}: {len(caps)} capítulos")
    return libros


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    epub = sys.argv[1]
    destino = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'app', 'data', 'biblia.json.php')
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(epub) as z:
            z.extractall(tmp)
        oebps = os.path.join(tmp, 'OEBPS')
        libros = leer_libros(oebps if os.path.isdir(oebps) else tmp)
    total = sum(len(v) for b in libros for v in b['c'])
    os.makedirs(os.path.dirname(os.path.abspath(destino)), exist_ok=True)
    with open(destino, 'w', encoding='utf-8') as f:
        f.write("<?php http_response_code(403); exit; ?>\n")   # si alguien lo abre directo, el servidor no muestra nada
        f.write(json.dumps(libros, ensure_ascii=False, separators=(',', ':')))
    print(f"\nListo: {len(libros)} libros, {total} versículos → {os.path.abspath(destino)}")


if __name__ == '__main__':
    main()
