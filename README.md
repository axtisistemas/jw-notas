# ✎ JW Notas

Aplicación web para tomar notas y preparar bosquejos y discursos, con la **Traducción del Nuevo Mundo** integrada. Funciona **sin conexión**, se instala en iPhone, iPad, Android, Mac y PC como una app, y **sincroniza** las notas entre dispositivos cuando hay internet.

Servidor propio en PHP + MariaDB (pensado para **HestiaCP**). Cada persona tiene su usuario y sus notas son privadas.

---

## Funciones

**Notas**
- Carpetas y subcarpetas, favoritas, recientes, papelera y buscador en todas las notas.
- Formato: títulos, negrita, cursiva, subrayado, tachado, listas con viñetas, incisos (1, a, A, i, I) con sub-incisos, pendientes con casilla y bloques de cita.
- Resaltado en 6 colores (estilo JW Library) que se adaptan al modo oscuro.
- Globito al seleccionar texto: colores, negrita, cursiva, subrayado, copiar y cortar.
- Atajos al inicio de un renglón: `#`, `##`, `-`, `1.`, `a)`, `[]`, `>` + espacio.
- **Etiquetas** (`#ilustración`, `#pregunta`) con sugerencias y filtro en la barra lateral.

**Biblia**
- Las citas se detectan solas (`Juan 3:16`, `Sal. 37:29`, `1 Cor. 13:4-7`, `Rom. 8:20, 21; 12:2`) con abreviaturas en español.
- Al pasar el cursor o tocar una cita se ve el texto; se puede insertar, copiar o abrir el capítulo.
- Lector de la Biblia por libro y capítulo.

**Discursos**
- 🎤 **Modo discurso:** al bloquear una nota se agranda la letra, se esconde todo lo demás y la pantalla no se apaga.
- ⏱ **Cronómetro** y **cuenta regresiva** (amarillo al último minuto, rojo al pasarse).

**Archivos**
- Importar notas en **Markdown** (`.md`) o texto; también arrastrando el archivo o pegando el texto.
- Exportar una nota como Markdown, texto o archivo de JW Notas. Respaldo completo e importación.
- Impresión limpia (solo título y contenido).

**Servidor**
- Usuarios y panel de administración (crear, desactivar, cambiar contraseña, borrar).
- Funciona sin conexión (service worker + IndexedDB) y sincroniza al reconectarse; si una nota se editó en dos lugares, se guarda una copia para no perder nada.
- 🔄 **Actualizaciones desde GitHub:** el administrador ve cuando hay versión nueva y la app se actualiza sola (ver abajo).
- La base de datos se actualiza sola cuando una versión lo necesita.

---

## Estructura del repositorio

```
app/                 ← lo que se sube a public_html del servidor
  index.html, app.js, app.css, sw.js, manifest.webmanifest
  api.php            API: sesión, sincronización, administración, actualizaciones
  lib.php            base de datos y migraciones automáticas
  update.php         actualizaciones desde GitHub
  install.php        instalación (crear tablas y administrador); se borra después
  config.example.php copia como config.php con los datos de tu base de datos
  data/              aquí va biblia.json.php (no está en el repositorio)
  icons/
tools/
  epub_a_biblia.py   genera data/biblia.json.php desde tu EPUB de la TNM
  version.py         cambia el número de versión en todos los archivos
  empaquetar.py      crea los .zip de instalación y de actualización en dist/
CHANGELOG.md         historial; la app lo muestra al ofrecer una actualización
```

> **No se suben a GitHub:** `app/config.php` (contraseña de la base de datos) ni `app/data/biblia.json.php` (texto bíblico con derechos de autor). Ambos están en `.gitignore`.

---

## Instalación en HestiaCP

Requisitos: PHP 8.0 o más nuevo con las extensiones `pdo_mysql`, `zip` y `curl`; MariaDB/MySQL; SSL (https).

1. **Web → Agregar dominio**, por ejemplo `jwnotas.tudominio.com`, con **SSL Let's Encrypt** y *Forzar HTTPS*.
2. **BD → Agregar base de datos** y anota nombre, usuario y contraseña.
3. Sube el contenido de la carpeta **`app/`** a `public_html`.
4. Copia `config.example.php` como **`config.php`** y escribe los datos de la base de datos.
5. Genera la Biblia en tu computadora y súbela a `public_html/data/`:
   ```bash
   pip install beautifulsoup4 lxml
   python3 tools/epub_a_biblia.py ruta/a/nwt_S.epub
   # crea app/data/biblia.json.php
   ```
6. Abre `https://tu-dominio/install.php`, crea el usuario **administrador** y **borra `install.php`**.
7. Entra a `https://tu-dominio`. Para instalarla como app: en iPhone/iPad, Safari → Compartir → *Agregar a inicio*; en Android/Chrome, menú → *Instalar app*.

---

## Actualizaciones desde GitHub

En la app, como administrador: **menú de tu nombre → 🔄 Actualizaciones**.

| Modo | Qué hace |
|---|---|
| **Automática** | Al abrir la app un administrador, si hay versión nueva se instala sola. |
| **Preguntar** *(predeterminado)* | Muestra qué cambió y pregunta si instalar. |
| **Solo avisar** | Muestra un aviso; instalas cuando quieras. |
| **Manual** | Solo revisa cuando presionas *Buscar actualizaciones*. |

- Mientras el repositorio sea **privado**, la app necesita una **clave de GitHub (token)**: *Settings → Developer settings → Personal access tokens → Fine-grained tokens*, acceso **solo a este repositorio** con permiso **Contents: Read-only**. Si el repositorio se hace público, la clave ya no hace falta.
- Antes de instalar se guarda un **respaldo** de los archivos (en la carpeta `private/` del dominio si existe). Desde la misma sección se puede **regresar a la versión anterior**.
- Nunca se tocan `config.php`, la Biblia ni `install.php`. Las notas están en la base de datos y no se ven afectadas.

### Publicar una versión nueva

```bash
python3 tools/version.py 1.3.1     # cambia el número en todos los archivos
# agrega lo nuevo arriba en CHANGELOG.md, con el título "## [1.3.1] - fecha"
git commit -am "1.3.1: descripción" && git push
```

En cuanto se sube a la rama `main`, la app la detecta (revisa como máximo cada 30 minutos, o al momento con *Buscar actualizaciones*). Los dispositivos de los usuarios toman la versión nueva solos la próxima vez que abran la app con internet.

Para instalar o actualizar a mano sin GitHub: `python3 tools/empaquetar.py` crea en `dist/` el paquete de instalación y el de actualización.

---

## Créditos

Diseñado con ❤️ por **Axel Emmanuel Gutiérrez Gómez** — **AXTI Sistemas**.

> “Hay más felicidad en dar que en recibir”. — Hechos 20:35, TNM

© 2026 AXTI Sistemas. Todos los derechos reservados.

---

<p align="center">Diseñado con <span style="color:red">❤</span> por <a href="https://www.axti.mx">AXTI Sistemas</a></p>
