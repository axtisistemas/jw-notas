# JW Notas — imagen con PHP 8.3 + Apache
FROM php:8.3-apache

# Extensiones: base de datos, ZIP (actualizaciones desde GitHub). curl y mbstring ya vienen incluidas.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libzip-dev unzip \
 && docker-php-ext-install pdo_mysql zip \
 && rm -rf /var/lib/apt/lists/* \
 && a2enmod headers rewrite \
 # Permitir que Apache lea el .htaccess de la app (seguridad y caché)
 && sed -ri 's#<Directory /var/www/>#<Directory /var/www/>#; /<Directory \/var\/www\/>/,/<\/Directory>/ s/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf \
 && { echo 'upload_max_filesize=50M'; echo 'post_max_size=50M'; echo 'memory_limit=256M'; echo 'max_execution_time=180'; echo 'expose_php=Off'; } > /usr/local/etc/php/conf.d/jwnotas.ini \
 && echo 'ServerTokens Prod' > /etc/apache2/conf-enabled/zz-jwnotas.conf

COPY app/ /var/www/html/
# install.php se deja para el primer arranque; config.php no se usa: los datos vienen de variables de entorno
RUN rm -f /var/www/html/config.example.php \
 && chown -R www-data:www-data /var/www/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD php -r 'exit(@file_get_contents("http://127.0.0.1/version.json") ? 0 : 1);'
