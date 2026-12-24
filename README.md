# Plantafari

Aplicación web responsive / PWA para gestión visual de plantas de cannabis en un **plano 2D interactivo** (estilo mesas de bar/restaurante), construida con **Rust (`axum`)**, **SQLite**, **Ferron** y **React + TypeScript (Vite)**.

## Funcionalidades

- **Plano 2D interactivo (mouse y touch):**
  - Múltiples espacios/zonas (carpa vege, carpa flora, patio, secado).
  - Modo **Editar plano** para agregar, arrastrar, redimensionar y rotar paredes, bancadas, luces LED, ventiladores, puertas y etiquetas.
  - Modo **Uso** para arrastrar pines de plantas con mouse o dedo (Pointer Events + pan + pinch-to-zoom) guardando automáticamente `(x, y)` en SQLite.
  - Badges visuales en cada pin: etapa y semana (`V·S3`, `F·S2`), semáforo de cooldown de riego (verde / amarillo / rojo), alerta de poda y alerta de plagas activas.
- **Ficha completa de cada planta:**
  - Genética (cepa, banco, tipo), notas y foto opcional.
  - Contador automático de semanas en etapa + botón rápido **Pasar a Floración** e historial de etapas.
  - Cooldown configurable de riego y cooldown independiente de alimentación/fertilización.
  - Tarjeta destacada **"Lo último que le di de comer"** + historial completo de riegos y comidas.
  - Flag de necesidad de poda/cortes + historial de podas.
  - Registro y seguimiento de plagas/hormigas (`activa` / `controlada` / `resuelta`).
- **Fotoperíodo y SmartLife / Tuya:**
  - Configuración de horas de luz por día (`18/6`, `12/12`, etc.) y horarios ON/OFF por zona con estado actual y cuenta regresiva.
  - Cliente interno en Rust para **Tuya Cloud OpenAPI** con firma `HMAC-SHA256`, caché de token con margen de 15 min, reintento automático ante `1010`/`1107`, ejecución de escenas y control directo de smart switches.
  - Scheduler opcional en `tokio` activable por zona.
  - Funciona 100% normal aunque Tuya no esté configurado.

---

## Estructura del proyecto

```text
plantafari/
├── backend/         # API REST en Rust (axum + rusqlite + reqwest)
├── frontend/        # PWA mobile-first (Vite + React + TypeScript)
├── ferron.kdl       # Reverse proxy (/api -> 127.0.0.1:8080) y estáticos (frontend/dist)
├── .env.example     # Variables de entorno de ejemplo
└── README.md
```

---

## Cómo correrlo localmente

### 1. Configurar variables de entorno (opcional)
```bash
cp .env.example .env
```
*(También podés cargar las credenciales de Tuya/SmartLife desde la sección **Luces → Ajustes** en la app; nunca se exponen en el frontend ni se suben al repo).*

### 2. Compilar el frontend
```bash
cd frontend
npm install
npm run build
```

### 3. Levantar el backend en Rust
```bash
cd backend
cargo run
```
El backend crea automáticamente `./data/plantafari.db` con todas las migraciones y escucha en `http://127.0.0.1:8080`.

### 4. Levantar Ferron
Desde la raíz del repo:
```bash
ferron -c ferron.kdl
```
Abrí **http://localhost:8081** en tu PC (o `http://<IP-de-tu-PC>:8081` desde el celular en la misma red Wi-Fi).

### Desarrollo rápido (hot reload)
En una terminal corré `cargo run` dentro de `backend/` y en otra `npm run dev` dentro de `frontend/` (Vite hace proxy de `/api` hacia `http://127.0.0.1:8080`).
