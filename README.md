# Entre Pagos

Presupuesto personal por período de cobro. App web instalable en español con una sola interfaz pensada para el celular. Los datos empiezan vacíos y se guardan en el navegador.

## Publicar desde GitHub

GitHub Pages ya está configurado para publicar la raíz de `main`. Al incorporar cambios a `main`, espera a que termine [pages build and deployment](https://github.com/alvaroporras2002-coder/budgetpro/actions).

Luego abre [Entre Pagos](https://alvaroporras2002-coder.github.io/budgetpro/) desde el celular. Puedes usarla directamente en el navegador o guardarla en la pantalla de inicio:

- **Android, Chrome** · Menú ⋮ → **Añadir a pantalla de inicio** o **Instalar aplicación**.
- **iPhone, Safari** · **Compartir** → **Añadir a pantalla de inicio**. Si aparece, activa **Abrir como app web** antes de agregarla.

Después de la primera carga completa, puedes registrar gastos y consultar el presupuesto sin conexión. La consulta del tipo de cambio necesita internet. Los datos se mantienen en el navegador o la instalación que los guardó. Usa el respaldo JSON para moverlos a otro dispositivo.

## Configura tu perfil la primera vez

La bienvenida aparece automáticamente una sola vez, al abrir la app por primera vez. Pregunta por tu cobro, los gastos fijos, los gastos variables ya realizados y lo que quieres priorizar entre cobros. El último paso muestra el presupuesto antes de guardar. Puedes elegir **Ahora no** y abrir el recorrido más tarde desde **Hoy → Configurar mi presupuesto** mientras el presupuesto siga vacío, o desde **Ajustes → Configurar mi perfil**. Si ya tienes movimientos, el perfil conserva tus cobros y muestra los fijos registrados. La información se guarda en el dispositivo. Si confirmas **Ajustes → Borrar todos mis datos**, la bienvenida vuelve a empezar.

## Cómo organizar tu cobro

1. En **Hoy → Registrar cobro**, escribe lo recibido y elige si ese monto corresponde a una semana, una quincena o un mes. Antes de confirmar verás el reparto.
2. Registra tus obligaciones habituales una vez en **Plan → Gasto fijo**. En **Hoy → Gasto** también puedes guardar un pago y convertirlo en una obligación para los próximos cobros.
3. Los gastos fijos y las cuotas tienen prioridad. El resto se reparte según los pesos editables de las categorías. Por defecto son 4 para alimentación, 3 para transporte, 2 para salidas y 3 para ahorro. Las categorías pausadas quedan fuera.
4. En **Plan → Inversión y consejos**, encuentras tres niveles, recursos de SUGEVAL e Investor.gov y un simulador con escenarios de pérdida. El presupuesto nunca transfiere dinero por su cuenta.

## Lo que incluye

- **Hoy** muestra el disponible hasta el próximo cobro, su desglose, los compromisos y los movimientos recientes. El formulario de gasto enfoca el monto y permite deshacer cambios.
- **Plan** combina categorías fijas, automáticas por prioridad y pausadas. Incluye versiones guardadas por período, reutilización, extras con reparto, deudas, simulación de abonos y proyecciones educativas de inversión.
- **Metas** registra progreso y aportes. Puede vincular un ahorro existente al objetivo sin crear otro movimiento.
- **Actividad** reúne ingresos, gastos, pagos, aportes y planes con filtros y resumen por categoría.
- **Ajustes** ofrece moneda de visualización, frecuencia de cobro, tema, respaldo JSON y borrado con confirmación.

## Paleta y movimiento

La app usa verdes esmeralda y bosque en sus dos temas, con dorado para los hitos de ahorro. Las metas destacan al llegar al 25, 50, 75 y 100 %. Las microanimaciones siguen la preferencia de movimiento reducido del sistema.

## Decisiones de cálculo

- Cada período comienza en su fecha de cobro y termina el día anterior al siguiente. El calendario inicial es quincenal, con cobros el 15 y al cierre de mes. Al cambiar de frecuencia, el nuevo calendario parte del día del cambio. Las fechas y los períodos anteriores quedan en el historial.
- Los importes usan enteros en centésimas de CRC o USD. Los fijos sin fecha se reparten entre los cobros reales del mes de inicio. Los fijos mensuales con vencimiento se reservan en el período que contiene la fecha. Los gastos semanales o quincenales se prorratean por los días que cubre cada pago. Un pago vinculado reduce la reserva y aparece como gasto en la fecha en que se hizo.
- Un ingreso previsto se usa para distribuir el plan. El saldo operativo se calcula con ingresos recibidos, gastos, ahorros realizados y reservas pendientes. El plan guardado conserva una captura de los importes y las reglas de distribución. Al reutilizarlo se recalculan los importes según el ingreso del nuevo período.
- El ingreso extra es un solo registro. Cuando tiene reparto separado, su porción de deuda queda reservada hasta registrar un abono desde ese mismo extra. Sus ahorros previstos se compensan con el ahorro registrado.
- El tipo de cambio es editable y se aplica solo a las vistas agregadas. El botón de consulta usa [Frankfurter v2](https://frankfurter.dev/es/), gratuito y sin clave. Envía únicamente el par USD/CRC y conserva la fecha de la referencia. El tipo de cambio manual permite trabajar sin esta consulta.

## Desarrollo y pruebas

Con Node.js 20 o posterior, ejecuta:

```sh
npm test
npm start
```

La app de desarrollo abre en [http://127.0.0.1:4173](http://127.0.0.1:4173) y funciona sin instalar paquetes. Al cambiar recursos de la app, actualiza el número del caché en `sw.js` y agrega a su lista los archivos nuevos requeridos para abrir sin conexión.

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

Las fotografías editoriales se generaron para Entre Pagos. Open Sans © 2010–2011 Google Corporation, distribuida en formato WOFF bajo [Apache 2.0](assets/tipo/LICENSE.txt).

## Capturas con datos ficticios

| Hoy | Registrar gasto | Calendario |
| --- | --- | --- |
| ![Hoy](docs/capturas/hoy.webp) | ![Registrar gasto](docs/capturas/gasto.webp) | ![Calendario](docs/capturas/calendario.webp) |

| Plan | Metas | Actividad |
| --- | --- | --- |
| ![Plan](docs/capturas/plan.webp) | ![Metas](docs/capturas/metas.webp) | ![Actividad](docs/capturas/actividad.webp) |
