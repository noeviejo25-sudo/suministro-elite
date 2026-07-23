# Suministro Elite

App de control de compras multi-negocio (pendientes, comprados, resumen por
negocio/área, histórico semanal y exportación a Excel).

## Estructura del proyecto

```
suministro-elite-app/
├── package.json          # dependencias del backend
├── server.js              # servidor Express + API REST
├── data/
│   └── data.json          # "base de datos" (archivo JSON, se crea solo si no existe)
├── public/                 # frontend (se sirve tal cual, sin build)
│   ├── index.html
│   ├── style.css
│   └── app.js
└── README.md
```

No hay paso de "build" — el frontend es HTML/CSS/JS plano, y el backend es
un servidor Express sencillo. Esto significa que puedes desplegarlo en
cualquier lugar que corra Node.js.

---

## 1. Correrlo en tu computadora (para probar)

Requisitos: tener [Node.js](https://nodejs.org) instalado (versión 18 o
superior).

```bash
cd suministro-elite-app
npm install
npm start
```

Abre `http://localhost:3000` en tu navegador. Ya deberías ver la app
funcionando, guardando datos en `data/data.json`.

---

## 2. Desplegarlo en un servidor real

Tienes varias opciones, de más fácil a más control:

### Opción A — Un servicio administrado (recomendado si no quieres administrar servidores)
Servicios como Render, Railway o Fly.io permiten subir este mismo proyecto
(conectando tu repositorio de GitHub o subiendo el código directo) y ellos
se encargan de correr `npm install && npm start` por ti, dándote una URL
pública (https) lista para compartir con tu equipo. El proceso general es:
1. Sube esta carpeta a un repositorio de GitHub.
2. Conecta ese repositorio en el servicio que elijas.
3. Configura el comando de arranque como `npm start`.
4. Copia la URL pública que te den — esa es la que compartes con tu chef y
   bar chief (funciona igual que el link que usabas antes, pero ahora es
   100% tuyo).

⚠️ Importante: en muchos de estos servicios el sistema de archivos es
**temporal** (se borra en cada actualización). Si usas alguno de estos,
pregunta específicamente por almacenamiento persistente / "persistent
disk" y monta `data/` ahí, o mejor aún, migra a una base de datos real
(ver sección 4).

### Opción B — Tu propio VPS (DigitalOcean, un servidor en tu oficina, etc.)
1. Sube la carpeta completa al servidor (por ejemplo con `scp` o `git clone`).
2. Instala Node.js en el servidor si no lo tiene.
3. Corre `npm install && npm start` — o mejor, usa un gestor de procesos
   como [PM2](https://pm2.keymetrics.io/) para que la app se reinicie sola
   si se cae o si el servidor se reinicia:
   ```bash
   npm install -g pm2
   pm2 start server.js --name suministro-elite
   pm2 save
   pm2 startup
   ```
4. Configura un **reverse proxy** con Nginx para exponerlo en el puerto 80/443
   con tu dominio y HTTPS (recomendado usar [Certbot](https://certbot.eff.org/)
   para el certificado SSL gratis).

Ejemplo básico de configuración de Nginx:
```nginx
server {
    listen 80;
    server_name tu-dominio.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
}
```

---

## 3. Variables de entorno

- `PORT` — puerto en el que corre el servidor (por default 3000). Muchos
  servicios administrados lo configuran automáticamente.

---

## 4. Sobre el almacenamiento de datos

Ahora mismo, todo se guarda en `data/data.json`, un archivo de texto plano
en el propio servidor. Esto es simple y funciona bien para un negocio
pequeño/mediano, pero tiene límites:

- **Sin múltiples servidores**: si algún día despliegas la app en más de un
  servidor a la vez (para repartir carga), cada uno tendría su propio
  archivo y no se sincronizarían entre sí.
- **Backups manuales**: haz copias periódicas de `data/data.json` (por
  ejemplo, un cron job que lo copie a otro lugar cada noche).
- **Concurrencia limitada**: el servidor serializa las escrituras para
  evitar que se corrompan los datos si dos personas capturan al mismo
  tiempo, pero con un volumen muy alto de usuarios simultáneos, esto puede
  volverse un cuello de botella.

Si tu negocio crece (más sucursales, más usuarios, necesitas reportes más
pesados), el siguiente paso natural es migrar la persistencia a una base de
datos real como **SQLite** (para no complicarte con un servidor de base de
datos aparte) o **PostgreSQL** (si ya tienes o quieres infraestructura más
robusta). La API (`/api/...`) no tendría que cambiar desde el punto de
vista del frontend — solo cambiaría cómo `server.js` lee/escribe los datos
internamente.

---

## 5. Seguridad — pendiente antes de usarlo con datos reales de producción

Este proyecto, tal como está, **no tiene autenticación**: cualquiera con la
URL puede ver y modificar los datos. Para un uso interno confiable, antes
de compartir la URL ampliamente considera agregar:
- Un login simple (usuario/contraseña) para tu chef, bar chief, etc.
- HTTPS (ver Nginx + Certbot arriba) para que los datos no viajen en texto
  plano por la red.

Si quieres, puedo ayudarte a agregar autenticación básica en una siguiente
iteración.
