# Entre Pagos

Presupuesto personal por período de cobro. App web estática en español para móvil y escritorio. Los datos empiezan vacíos y se guardan en el navegador.

## Ejecutar

Con Node.js 20 o posterior, desde la raíz del repositorio:

```sh
npm start
```

Abre [http://127.0.0.1:4173](http://127.0.0.1:4173). El proyecto funciona sin instalar paquetes. Para alojarlo, publica `index.html`, `src/` y `assets/` juntos en un servidor estático HTTPS. También funciona en un subdirectorio.

## Lo que incluye

- **Hoy** muestra el disponible hasta el próximo cobro, su desglose, los compromisos y los movimientos recientes. El formulario de gasto enfoca el monto y permite deshacer cambios.
- **Plan** combina categorías fijas, automáticas por prioridad y pausadas. Incluye versiones guardadas por período, reutilización, extras con reparto, deudas, simulación de abonos y proyecciones educativas de inversión.
- **Metas** registra progreso y aportes. Puede vincular un ahorro existente al objetivo sin crear otro movimiento.
- **Actividad** reúne ingresos, gastos, pagos, aportes y planes con filtros y resumen por categoría.
- **Ajustes** ofrece moneda de visualización, frecuencia de cobro, tema, respaldo JSON y borrado con confirmación.

## Decisiones de cálculo

- Cada período comienza en su fecha de cobro y termina el día anterior al siguiente. El calendario inicial es quincenal, con cobros el 15 y al cierre de mes. Cambiarlo reagrupa las transacciones por sus fechas originales.
- Los importes usan enteros en centésimas de CRC o USD. Los fijos sin fecha se reparten entre los cobros reales del mes de inicio. Los fijos con vencimiento se reservan en el período que contiene la fecha. Un pago vinculado reduce la reserva y aparece como gasto en la fecha en que se hizo.
- Un ingreso previsto se usa para distribuir el plan. El saldo operativo se calcula con ingresos recibidos, gastos, ahorros realizados y reservas pendientes. El plan guardado conserva una captura de los importes y las reglas de distribución. Al reutilizarlo se recalculan los importes según el ingreso del nuevo período.
- El ingreso extra es un solo registro. Cuando tiene reparto separado, su porción de deuda queda reservada hasta registrar un abono desde ese mismo extra. Sus ahorros previstos se compensan con el ahorro registrado.
- El tipo de cambio es editable y se aplica solo a las vistas agregadas. El botón de consulta usa [Frankfurter v2](https://frankfurter.dev/es/), gratuito y sin clave. Envía únicamente el par USD/CRC y conserva la fecha de la referencia. El tipo de cambio manual permite trabajar sin esta consulta.

## Pruebas

```sh
npm test
```

Las pruebas unitarias cubren calendario, redondeo, reservas, extras, metas, moneda, respaldos y simulaciones. El recorrido de navegador opcional se ejecuta con el servidor abierto y Python con Playwright y Chromium:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

Define `CHROMIUM_BIN` si usas un Chromium instalado en otra ruta. Define `ENTRE_PAGOS_CAPTURES` para guardar capturas con datos ficticios.

## Estructura y alcance

`src/domain/` contiene fechas, cálculos financieros y persistencia. `src/screens/` contiene las pantallas y los formularios. `src/ui/`, `src/styles/` y `assets/` contienen los componentes, temas y recursos.

Los datos se guardan por navegador y origen, sin sincronización. Los simuladores modelan cuotas, tasas y aportes constantes. Las proyecciones de inversión no afectan el presupuesto. Esta versión web se puede publicar como sitio estático. El empaquetado nativo queda fuera de esta entrega.

Las dos fotografías editoriales se generaron para Entre Pagos. Open Sans © 2010–2011 Google Corporation, distribuida en formato WOFF bajo [Apache 2.0](assets/tipo/LICENSE.txt).

## Capturas con datos ficticios

| Hoy | Registrar gasto | Calendario |
| --- | --- | --- |
| ![Hoy](docs/capturas/hoy.webp) | ![Registrar gasto](docs/capturas/gasto.webp) | ![Calendario](docs/capturas/calendario.webp) |

| Plan | Metas | Actividad |
| --- | --- | --- |
| ![Plan](docs/capturas/plan.webp) | ![Metas](docs/capturas/metas.webp) | ![Actividad](docs/capturas/actividad.webp) |
