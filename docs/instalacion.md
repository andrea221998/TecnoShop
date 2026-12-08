# Instalación de TecnoShop

Guía para descargar el proyecto, crear la base de datos y correr el backend (Flask) y el frontend (Angular) en un computador local. Tarea T62.

## 1. Requisitos

| Programa | Versión | Para qué |
| --- | --- | --- |
| Git | cualquiera reciente | Descargar el repositorio |
| Python | 3.11 o superior | API en Flask (`backend/`) |
| Node.js | 22 o superior (incluye npm) | Interfaz en Angular (`frontend/`) |

Para comprobarlos, en una terminal:

```bash
git --version
python --version   # en macOS o Linux puede ser python3
node --version
```

## 2. Descargar el proyecto

```bash
git clone https://gitlab.com/Juandevb/tecnoshop.git
cd tecnoshop
```

## 3. Backend (API en Flask)

Todos los comandos de esta sección se ejecutan dentro de `backend/`.

### 3.1 Entorno virtual e instalación

```bash
cd backend
python -m venv .venv
```

Activar el entorno:

| Sistema | Comando |
| --- | --- |
| Windows (PowerShell) | `.venv\Scripts\Activate.ps1` |
| Windows (cmd) | `.venv\Scripts\activate.bat` |
| macOS o Linux | `source .venv/bin/activate` |

Luego instalar las dependencias (Flask, flask-cors, flask-jwt-extended y pytest):

```bash
pip install -r requirements.txt
```

### 3.2 Crear la base de datos

La base de datos es un archivo SQLite que se crea en `backend/instance/tecnoshop.db` (esa carpeta no se sube al repositorio).

```bash
flask --app app init-db
```

Este comando **borra y vuelve a crear** las tablas desde `app/schema.sql`. Después hay que cargar los artículos:

```bash
python -c "import sqlite3; c=sqlite3.connect('instance/tecnoshop.db'); c.executescript(open('datos_prueba.sql', encoding='utf-8').read())"
```

`datos_prueba.sql` es el catálogo de prueba para desarrollo. Para comprobar que la base cumple R07 (al menos 20 artículos, 5 por categoría, sin campos vacíos):

```bash
python verificar_bd.py
```

Devuelve "código de salida 0" si todo está bien.

### 3.3 Encender la API

```bash
flask --app app run
```

La API queda en <http://localhost:5000>. Para comprobarla, abrir <http://localhost:5000/api/salud> en el navegador: debe responder con un JSON de estado.

### 3.4 Pruebas del backend

```bash
pytest
```

## 4. Frontend (Angular)

En **otra** terminal, dentro de `frontend/`:

```bash
cd frontend
npm install
npm start
```

Abrir <http://localhost:4200>. `npm start` usa `proxy.conf.json`, que reenvía las peticiones `/api` a Flask en el puerto 5000.

### 4.1 Datos de prueba o API real

`npm start` usa `frontend/src/environments/environment.development.ts`. El interruptor se cambia en ese archivo:

| Valor de `usarDatosDePrueba` | Qué pasa |
| --- | --- |
| `true` | El catálogo, el inicio de sesión y el carrito se simulan en el navegador. No hace falta encender Flask. Usuario de prueba: `demo@tecnoshop.com` / `Demo1234`. |
| `false` | Todo se pide a la API real. Flask debe estar encendido (sección 3.3) y hay que crear una cuenta en **Registrarse**. |

Después de cambiar el valor, detener `npm start` (Ctrl+C) y volver a ejecutarlo.

`environment.ts` (sin `.development`) es para la versión compilada con `npm run build` y siempre usa la API real.

### 4.2 Pruebas del frontend

```bash
npm test -- --watch=false
```

## 5. Problemas frecuentes

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| "No se pudo cargar el catálogo" | Flask apagado con `usarDatosDePrueba: false` | Encender la API (3.3) o volver a `true` |
| `flask: command not found` | El entorno virtual no está activo | Activarlo (3.1) |
| `no such table: articulos` | La base no se creó o se borró | Ejecutar de nuevo 3.2 |
| El puerto 4200 o 5000 está ocupado | Otra copia del proyecto sigue corriendo | Cerrarla o usar `npm start -- --port 4300` |
| `npm install` falla | Versión de Node menor a 22 | Actualizar Node.js |
