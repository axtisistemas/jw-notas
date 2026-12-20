# ✎ JW Notas

Aplicación web para tomar notas y preparar bosquejos y discursos, con la **Traducción del Nuevo Mundo** integrada. Funciona **sin conexión**, se instala en iPhone, iPad, Android, Mac y PC como una app, y **sincroniza** las notas entre dispositivos cuando hay internet.

Se instala en cualquier hosting con **PHP y MySQL/MariaDB** (cPanel, Plesk, HestiaCP, DirectAdmin, un VPS…). Cada persona tiene su usuario y sus notas son privadas.

---

## Funciones

**En celular y iPad**
- Barra de pestañas: **Notas, Carpetas, Buscar, Biblia y Yo** (en iPad, flotante arriba).
- **Deslizar** una nota para moverla, duplicarla, borrarla, marcarla como favorita o prepararla para discurso; deslizar una carpeta para renombrarla, crear subcarpeta o borrarla. Mantener presionado abre el menú completo.
- Barra de formato encima del teclado.

**Notas**
- Carpetas y subcarpetas, favoritas, recientes, papelera y buscador en tus notas y en la Biblia.
- Formato: títulos, negrita, cursiva, subrayado, tachado, listas con viñetas, incisos (1, a, A, i, I) con sub-incisos, pendientes con casilla y bloques de cita.
- Resaltado en 6 colores (estilo JW Library) que se adaptan al modo oscuro.
- Globito al seleccionar texto: colores, negrita, cursiva, subrayado, copiar y cortar.
- Atajos al inicio de un renglón: `#`, `##`, `-`, `1.`, `a)`, `[]`, `>` + espacio.
- **Etiquetas** (`#ilustración`, `#pregunta`) con sugerencias al escribir y un panel flotante para filtrar por etiqueta.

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
Dockerfile           imagen de Docker (PHP 8.3 + Apache)
docker-compose.yml   app + base de datos MariaDB
.env.example         contraseñas para Docker (cópialo como .env)
tools/
  epub_a_biblia.py   genera data/biblia.json.php desde tu EPUB de la TNM
  version.py         cambia el número de versión en todos los archivos
  empaquetar.py      crea los .zip de instalación y de actualización en dist/
CHANGELOG.md         historial; la app lo muestra al ofrecer una actualización
```

> **No se suben a GitHub:** `app/config.php` y `.env` (contraseñas) ni `app/data/biblia.json.php` (texto bíblico con derechos de autor). Están en `.gitignore`.

---

## Instalación

### Requisitos

- **PHP 8.0 o más nuevo** con las extensiones `pdo_mysql`, `mbstring`, `zip` y `curl` (las dos últimas solo para las actualizaciones desde GitHub).
- Una base de datos **MySQL 5.7+ o MariaDB 10.3+**.
- **HTTPS** (certificado SSL). Sin https los celulares no permiten instalar la app ni usarla sin conexión.
- Funciona en la raíz de un dominio o subdominio (`notas.tudominio.com`) o dentro de una carpeta (`tudominio.com/notas`).

### Pasos generales (cualquier hosting)

1. **Crea el sitio** (dominio o subdominio) y activa el **SSL**.
2. **Crea una base de datos** MySQL/MariaDB con su usuario y contraseña. Anótalos: muchos paneles les agregan un prefijo (por ejemplo `usuario_notas`).
3. **Sube el contenido de la carpeta `app/`** a la carpeta pública del sitio (`public_html`, `httpdocs`, `www`…), por el administrador de archivos del panel o por FTP/SFTP. Al terminar debe verse así: `public_html/index.html`, `public_html/api.php`, `public_html/data/…`
4. **Configura:** copia `config.example.php` como **`config.php`** y escribe los datos de la base de datos.
5. **Genera la Biblia** en tu computadora y súbela a la carpeta `data/` del sitio:
   ```bash
   pip install beautifulsoup4 lxml
   python3 tools/epub_a_biblia.py ruta/a/nwt_S.epub
   # crea app/data/biblia.json.php  →  súbelo a public_html/data/
   ```
6. **Instala:** abre `https://tu-dominio/install.php`, crea el usuario **administrador** y después **borra `install.php`**.
7. **Listo:** entra a `https://tu-dominio`. Para instalarla como app: iPhone/iPad → Safari → Compartir → *Agregar a inicio*; Android → Chrome → menú → *Instalar app*; Mac/PC → Chrome o Edge → ícono de instalar en la barra de direcciones.

### Dónde está cada cosa según tu panel

<details>
<summary><b>cPanel</b></summary>

| Paso | En cPanel |
|---|---|
| Sitio | **Dominios** → *Crear un nuevo dominio* (o subdominio). La carpeta suele ser `public_html` o `public_html/subdominio`. |
| SSL | **SSL/TLS Status** → *Run AutoSSL*. |
| Base de datos | **Asistente de bases de datos MySQL**: crea la base, el usuario, y dale **Todos los privilegios**. |
| Versión de PHP y extensiones | **Seleccionar versión de PHP** (o *MultiPHP Manager*): elige 8.0+ y marca `pdo_mysql`, `mbstring`, `zip`, `curl`. |
| Subir archivos | **Administrador de archivos** → *Cargar* el zip → clic derecho → *Extraer*. |
</details>

<details>
<summary><b>Plesk</b></summary>

| Paso | En Plesk |
|---|---|
| Sitio | **Sitios web y dominios** → *Añadir dominio* o *Añadir subdominio*. La carpeta suele ser `httpdocs`. |
| SSL | **SSL/TLS Certificates** → *Let's Encrypt*. |
| Base de datos | **Bases de datos** → *Añadir base de datos* (crea también el usuario). |
| Versión de PHP y extensiones | **Configuración de PHP** del dominio: elige 8.0+. Las extensiones `zip` y `curl` normalmente ya vienen activas. |
| Subir archivos | **Administrador de archivos** → *Cargar* el zip → *Extraer archivos*. |
</details>

<details>
<summary><b>HestiaCP</b></summary>

| Paso | En HestiaCP |
|---|---|
| Sitio | **Web** → *Agregar dominio web*. La carpeta es `public_html`. |
| SSL | En el mismo dominio: *Habilitar SSL* con **Let's Encrypt** y *Forzar HTTPS*. |
| Base de datos | **BD** → *Agregar base de datos*. |
| Versión de PHP | En el dominio web: *Backend template* / versión de PHP 8.0+. Si falta `zip`, en el servidor: `apt install php8.x-zip`. |
| Subir archivos | **Administrador de archivos** (o SFTP) → sube y extrae el zip. |
</details>

> **¿Tu servidor usa solo nginx?** El archivo `.htaccess` solo lo lee Apache (cPanel, Plesk y HestiaCP lo usan por defecto). Con nginx la app funciona igual: los archivos sensibles (`config.php`, `lib.php`, `update.php`, la Biblia) ya se protegen solos desde PHP.

### Con Docker

El repositorio trae un `Dockerfile` (PHP 8.3 + Apache con todo lo necesario) y un `docker-compose.yml` que levanta **la app y su base de datos MariaDB** juntas. En Docker no se edita `config.php`: los datos de la base de datos se pasan con variables de entorno.

| Variable | Para qué | Valor por defecto |
|---|---|---|
| `DB_PASS` | Contraseña de la base de datos de la app | `cambia-esta-contraseña` (¡cámbiala!) |
| `DB_ROOT_PASS` | Contraseña de administrador de MariaDB | `cambia-esta-otra-contraseña` |
| `JWNOTAS_PORT` | Puerto donde se abre la app en el servidor | `8080` |

Se crean dos volúmenes: `jwnotas_db` (la base de datos con todas las notas) y `jwnotas_app` (los archivos de la app, para que las actualizaciones desde GitHub se conserven al reiniciar).

<details>
<summary><b>Por consola (docker compose)</b></summary>

```bash
git clone https://github.com/axtisistemas/jw-notas.git
cd jw-notas
cp .env.example .env        # y cambia las contraseñas dentro de .env
docker compose up -d --build
```

Después:

```bash
# 1) Copia la Biblia generada con tools/epub_a_biblia.py al contenedor
docker cp app/data/biblia.json.php jwnotas:/var/www/html/data/
docker exec jwnotas chown www-data:www-data /var/www/html/data/biblia.json.php

# 2) Abre http://IP-DEL-SERVIDOR:8080/install.php, crea el administrador y luego borra install.php:
docker exec jwnotas rm /var/www/html/install.php
```
</details>

<details>
<summary><b>Con Portainer</b></summary>

1. **Stacks → Add stack**, nombre: `jwnotas`.
2. *Build method*: **Repository**.
   - *Repository URL*: `https://github.com/axtisistemas/jw-notas`
   - *Repository reference*: `refs/heads/main`
   - *Compose path*: `docker-compose.yml`
3. En **Environment variables** agrega `DB_PASS`, `DB_ROOT_PASS` y, si quieres otro puerto, `JWNOTAS_PORT`.
4. **Deploy the stack.**
5. Sube la Biblia desde la consola del servidor (por SSH) con el comando `docker cp` de la sección anterior.
6. Abre `http://IP-DEL-SERVIDOR:8080/install.php`, crea el administrador y luego, en **Containers → jwnotas → Console**, ejecuta `rm /var/www/html/install.php`.

Si prefieres no conectar Portainer a GitHub: construye la imagen una vez por consola (`docker compose build`) y en Portainer usa *Web editor* pegando el `docker-compose.yml`, quitando la línea `build: .` (se usará la imagen `jwnotas:latest` ya construida).
</details>

<details>
<summary><b>Otros (Synology, Unraid, CasaOS, TrueNAS, Dockge…)</b></summary>

Todos aceptan un archivo *compose*: crea un proyecto o *stack* nuevo con el contenido de `docker-compose.yml`, define las variables `DB_PASS` y `DB_ROOT_PASS`, y sigue los pasos de la Biblia y de `install.php` de arriba. En **Synology** es *Container Manager → Proyecto → Crear*; en **Unraid**, con el plugin *Docker Compose Manager*.
</details>

**HTTPS en Docker:** la app abre en `http://…:8080`. Para usarla desde el celular, instalarla como app y trabajar sin conexión necesitas **https**: ponla detrás de tu proxy inverso (Nginx Proxy Manager, Traefik, Caddy, Cloudflare Tunnel…) apuntando a ese puerto, con un dominio como `notas.tudominio.com`.

**Actualizar en Docker:** usa la sección **🔄 Actualizaciones** de la app (igual que en un hosting). Volver a construir la imagen *no* cambia los archivos del volumen `jwnotas_app`; si alguna vez quieres empezar desde la imagen nueva, borra solo ese volumen (las notas están en `jwnotas_db` y no se pierden) y vuelve a copiar la Biblia.

---

## Actualizaciones desde GitHub

En la app, como administrador: **menú de tu nombre → 🔄 Actualizaciones**.

| Modo | Qué hace |
|---|---|
| **Automática** | Al abrir la app un administrador, si hay versión nueva se instala sola. |
| **Preguntar** *(predeterminado)* | Muestra qué cambió y pregunta si instalar. |
| **Solo avisar** | Muestra un aviso; instalas cuando quieras. |
| **Manual** | Solo revisa cuando presionas *Buscar actualizaciones*. |

- El repositorio es **público**, así que no hace falta ninguna clave. Si instalas desde un repositorio **privado** (por ejemplo, una copia tuya), en *Opciones avanzadas* puedes poner el repositorio, la rama y una clave de GitHub (*Fine-grained token* con permiso **Contents: Read-only**).
- Antes de instalar se guarda un **respaldo** de los archivos, fuera de la carpeta pública cuando el hosting lo permite (si no, en `data/respaldos`, protegida). Desde la misma sección se puede **regresar a la versión anterior**.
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
