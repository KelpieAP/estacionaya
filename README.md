# EstacionaYa

[![CI](https://github.com/KelpieAP/estacionaya/actions/workflows/ci.yml/badge.svg)](https://github.com/KelpieAP/estacionaya/actions/workflows/ci.yml)

Paga tu boleto de estacionamiento desde el celular con **CoDi®** vía **pey** a **$0.00 de comisión**, obtén tu QR de salida y levanta la pluma al instante sin hacer fila en cajeros.

- **Demo en vivo:** https://estacionaya.onrender.com
- **Video Demo (YouTube):** https://youtu.be/YMzpDczH3Gg

<!-- HACKATON-CRITERIA-START -->
## Guía rápida para el Jurado (5 Criterios Oficiales · Hackatón México 2026)

> Cada fila enlaza al segundo exacto del video demo (`0:50`) y al archivo de código en este repositorio:

| Criterio Oficial (Peso) | Segundo en Video | Qué demuestra | Evidencia en Código |
| :--- | :---: | :--- | :--- |
| **1. Uso de CoDi® y API de `pey` (30%)** | [`0:08` Generación QR](https://youtu.be/YMzpDczH3Gg?t=8) · [`0:17` Escaneo real](https://youtu.be/YMzpDczH3Gg?t=17) | Generación de QR CoDi® real en producción + escaneo en app bancaria | [server/peyClient.ts](server/peyClient.ts) |
| **2. Impacto y relevancia (25%)** | [`0:00` Problema](https://youtu.be/YMzpDczH3Gg?t=0) · [`0:24` Ahorro 4.06%](https://youtu.be/YMzpDczH3Gg?t=24) | Estacionamientos y plazas eliminan filas en cajeros físicos y ahorran 4.06% en comisiones | [README.md](README.md) |
| **3. Experiencia y diseño (15%)** | [`0:08` Flujo UX](https://youtu.be/YMzpDczH3Gg?t=8) | Selección de boleto, QR CoDi® en 1 clic y apertura visual animada de la pluma de salida | [src/App.tsx](src/App.tsx) |
| **4. Ejecución técnica (15%)** | [`0:24` Webhook e Idempotencia](https://youtu.be/YMzpDczH3Gg?t=24) | Webhook HMAC-SHA256, pase QR de salida con 15 min de tolerancia e idempotencia en SQLite | [server/index.ts](server/index.ts) · [server/db.ts](server/db.ts) |
| **5. Originalidad (15%)** | [`0:00` Propuesta](https://youtu.be/YMzpDczH3Gg?t=0) · [`0:35` Ventajas](https://youtu.be/YMzpDczH3Gg?t=35) | Sustituye cajeros físicos de efectivo por cobro CoDi® directo con apertura automática de pluma | [src/App.tsx](src/App.tsx) |

## Ventajas clave frente a otras propuestas

- **Demo web en 1 clic (sin descargas ni APKs):** funciona directo en cualquier navegador móvil o de escritorio sin instalar apps.
- **Código 100% abierto y auditable:** frontend + backend completos en GitHub con validación de tipos y build en producción.
- **Uso multi-endpoint real de `pey`:** `POST /codi/qr` + `POST /codi/pn` (Push) + Standard Webhooks HMAC-SHA256.
- **Cobros reales a `$0.01 MXN`:** modo jurado activo en producción para validar con cualquier app bancaria de México.
<!-- HACKATON-CRITERIA-END -->

> **Por qué nace:** Los cajeros automáticos de plazas y pensiones suelen trabarse, rechazar billetes grandes o generar filas largas a la salida. EstacionaYa digitaliza el cobro por tiempo de estancia directo al banco del operador con CoDi® y habilita el pase de salida en segundos.

---

## Qué hace

- **Selección por boleto o placa (`?lote=...&boleto=...&vista=conductor`):** muestra tiempo transcurrido, cajón/nivel y tarifa exacta al instante.
- **Cobro CoDi® Push o QR:** genera solicitud bancaria por celular (`POST /codi/pn`) o código QR (`POST /codi/qr`) vía pey con **$0.00 de comisión**; si el teléfono no está ligado a CoDi, permite cambiar a QR en 1 clic.
- **Pase QR de salida con 15 minutos de gracia:** en cuanto se acredita el pago, emite el pase de salida y actualiza el estado en tiempo real vía SSE.
- **Pluma de Salida en vivo:** el operador o lector valida la salida (`POST /api/tickets/:id/validate-exit`) levantando visualmente la pluma de *Cerrada* (rojo) a *Abierta* (verde).
- **Modo Demo `$0.01 MXN` + vista rápida opcional:** permite probar cobros reales de 1 centavo o simular la confirmación desde navegador.

---

## Seguridad e idempotencia

- **Verificación criptográfica de webhooks:** `POST /api/webhooks/pey` valida la firma HMAC de **Standard Webhooks** (`standardwebhooks`) sobre el `rawBody` antes de `express.json()`.
- **Idempotencia atómica en SQLite:** cada transacción queda registrada en `processed_webhooks`; si el webhook llega duplicado, se ignora de forma segura sin volver a cobrar.
- **Privacidad de conductores:** no se almacenan CLABEs bancarias ni credenciales; todas las llaves viven únicamente en variables de entorno del servidor.
- **Sandbox bloqueado en producción:** `/api/tickets/:id/sandbox-confirm` responde `403 Forbidden` cuando hay una API key activa de `api.pey.mx`.

---

## Cómo está hecho

```mermaid
flowchart LR
    Conductor["🚗 Celular del Conductor"] -->|"Elige boleto / Paga CoDi"| API["⚙️ Express + Node 24"]
    Pluma["🚧 Pluma de Salida / Caseta"] <-->|"SSE estado + Validar salida"| API
    API <-->|"Boletos + processed_webhooks"| DB[("🗄️ SQLite")]
    API -->|"POST /codi/pn o /codi/qr"| Pey["💳 API de pey"]
    Pey -->|"Cobra tarifa (0% comisión)"| Banxico["🏦 Red CoDi® Banxico"]
    Pey -->|"Webhook firmado (HMAC)"| Webhook["🔐 POST /api/webhooks/pey"]
    Webhook --> DB
    Webhook -->|"ticket_paid -> QR de Salida"| Conductor
    Webhook -->|"ticket_paid -> Habilita salida"| Pluma
```

---

## Un cobro, paso a paso

```mermaid
sequenceDiagram
    actor C as Conductor
    participant E as EstacionaYa Server
    participant P as API de pey / CoDi®
    actor G as Pluma de Salida

    C->>E: Selecciona boleto ANT-4082 ($0.01 demo) y elige Push o QR
    E->>P: POST /codi/pn o POST /codi/qr (metadata ticketId)
    P-->>E: Devuelve transactionId / qrString
    C->>P: Aprueba el pago en su app bancaria
    P->>E: POST /api/webhooks/pey (Standard Webhooks)
    E->>E: Valida HMAC + marca "paid" + genera QR de Salida (15 min gracia)
    E-->>C: SSE ticket_paid -> Muestra QR de Salida
    G->>E: POST /api/tickets/:id/validate-exit -> PLUMA ABIERTA
```

---

## Lo que sigue (Roadmap)

**Hoy en vivo:** cobro real CoDi® Push y QR, QR de salida con tiempo de gracia, pluma de salida interactiva e idempotencia.

1. **Lectura de placas LPR:** apertura automática sin bajar la ventana para boletos ya liquidados.
2. **Cortesías de tiendas y cines:** validación digital para descontar horas gratis antes de cobrar por CoDi.
3. **Pensiones mensuales automáticas:** cobro recurrente por CoDi Push para locatarios y residentes.

---

## Documentación de pey

- Documentación oficial: https://docs.pey.mx
- Portal de comercio y webhooks: https://portal.pey.mx
- Portal del Hackatón México 2026: https://pey.build

---

## Textos listos para postular y entregar en `pey.build`

### Descripción del Proyecto (máx. 500 palabras)
**EstacionaYa** elimina las filas frente a las maquinitas de cobro en estacionamientos, plazas comerciales y pensiones en México conectando el boleto digital con **CoDi®** vía el API de pey.

### Instrucciones para probar el Proyecto (máx. 1000 palabras)
1. Abre la URL pública de **EstacionaYa** y verifica que **Demo $0.01 MXN** esté encendido.
2. Selecciona cualquier boleto pendiente en el panel izquierdo y elige **Código QR** (para escanear con cualquier app bancaria con CoDi), **Push** o **Simular pago (vista rápida)**.
3. Observa cómo se emite el **Pase QR de Salida** con 15 minutos de gracia y presiona **Validar en pluma** a la derecha para ver levantarse la barrera en vivo.

### Declaración de componentes previos y de terceros (Sección 9)
Construido durante el Hackatón México 2026 usando librerías open-source estándar (`react`, `express`, `tailwindcss`, `lucide-react`, `qrcode`, `standardwebhooks`, `node:sqlite`).

---

## Autoría

Proyecto desarrollado para el **Hackatón México 2026** — creado por **Kelpie Alcalá**.
