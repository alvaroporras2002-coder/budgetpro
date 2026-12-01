"""Smoke and interaction tests for the locally served app."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


URL = os.environ.get("ENTRE_PAGOS_URL", "http://127.0.0.1:4173")
CHROMIUM = os.environ.get("CHROMIUM_BIN")
CAPTURES = os.environ.get("ENTRE_PAGOS_CAPTURES")
KEY = "entre-pagos:v1"


def capture(page, name):
    if CAPTURES:
        Path(CAPTURES).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(CAPTURES) / f"{name}.png"), animations="disabled")


def field(page, name):
    return page.locator(f"#sheet [name='{name}']")


def sheet(page, title):
    expect(page.locator("#sheet")).to_be_visible()
    expect(page.locator("#sheet-title")).to_have_text(title)


def action(page, name, scope="#sheet"):
    page.locator(scope).get_by_role("button", name=name, exact=True).click()


def data(page):
    return json.loads(page.evaluate("(key) => localStorage.getItem(key)", KEY))


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=CHROMIUM, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 390, "height": 844},
                                is_mobile=True, has_touch=True, timezone_id="America/Costa_Rica")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.clock.set_fixed_time(datetime(2028, 2, 17, 18, tzinfo=timezone.utc))
        page.goto(URL)
        sheet(page, "Organiza tu próximo cobro")
        action(page, "Ahora no")
        action(page, "Registrar cobro", "#app")
        sheet(page, "Registrar cobro")
        field(page, "amount").fill("240000")
        field(page, "frequency").select_option("semi")
        expect(page.locator("[data-pay-preview]")).to_contain_text("Ahorro sugerido")
        action(page, "Organizar mi pago")
        expect(page.locator("#sheet")).to_be_hidden()
        expect(page.locator(".hero-amount")).to_contain_text("180")
        action(page, "Editar cobro", "#app")
        action(page, "Organizar mi pago")
        expect(page.locator("#sheet")).to_be_hidden()
        assert len(data(page)["incomes"]) == 1
        page.locator("nav").get_by_text("Plan", exact=True).click()
        page.get_by_role("button", name="Vivienda", exact=False).click()
        action(page, "Editar categoría")
        field(page, "amount").fill("85000")
        field(page, "due").select_option("20")
        action(page, "Guardar")
        expect(page.locator("#sheet")).to_be_hidden()
        action(page, "Guardar plan", "#app")
        action(page, "Actualizar plan guardado", "#app")
        assert len(data(page)["plans"]) == 1
        page.locator("nav").get_by_text("Hoy", exact=True).click()
        expect(page.locator(".hero-amount")).to_contain_text("116")
        page.locator(".item-row", has_text="Vivienda").click()
        action(page, "Registrar pago")
        sheet(page, "Registrar pago")
        expect(field(page, "amount")).to_be_focused()
        field(page, "amount").fill("25000")
        page.locator("#sheet form").evaluate("""form => {
          form.requestSubmit()
          form.requestSubmit()
        }""")
        sheet(page, "Vivienda")
        assert len(data(page)["transactions"]) == 1
        expect(page.locator("#sheet").get_by_text("60", exact=False).first).to_be_visible()
        expect(page.locator(".hero-amount")).to_contain_text("116")
        page.locator("#sheet .item-row").click()
        sheet(page, "Editar movimiento")
        field(page, "amount").fill("90000")
        action(page, "Guardar")
        expect(page.locator("#sheet")).to_be_hidden()
        expect(page.locator(".hero-amount")).to_contain_text("111")
        page.get_by_role("button", name="Deshacer").click()
        expect(page.locator(".hero-amount")).to_contain_text("116")
        assert data(page)["transactions"][0]["amount"]["minor"] == 2500000

        action(page, "Gasto", "#app")
        sheet(page, "Registrar gasto")
        field(page, "amount").fill("12300")
        field(page, "category").select_option("food")
        expect(field(page, "amount")).to_have_attribute("inputmode", "decimal")
        capture(page, "02-gasto")
        page.locator("#sheet summary", has_text="Más opciones").click()
        page.set_viewport_size({"width": 390, "height": 405})
        save = page.locator("#sheet").get_by_role("button", name="Guardar", exact=True)
        expect(save).to_be_in_viewport()
        field(page, "date").fill("2028-02-12")
        expect(page.locator("[data-date-feedback]")).to_contain_text("Se guardará en el período")
        field(page, "date").fill("2028-02-17")
        field(page, "note").fill("Mercado")
        save.click()
        expect(page.locator("#sheet")).to_be_hidden()
        page.set_viewport_size({"width": 390, "height": 844})
        expect(page.locator(".hero-amount")).to_contain_text("103")
        page.reload()
        expect(page.locator(".hero-amount")).to_contain_text("103")
        capture(page, "01-hoy")
        page.locator(".period-current").click()
        sheet(page, "Calendario de cobros")
        expect(page.locator("#sheet")).to_contain_text("29 de febrero")
        capture(page, "03-calendario")
        page.go_back()
        expect(page.locator("#sheet")).to_be_hidden()

        page.locator("nav").get_by_text("Plan", exact=True).click()
        capture(page, "04-plan")
        action(page, "Ingresos extra", "#app")
        action(page, "Ingreso extra")
        field(page, "name").fill("Proyecto")
        field(page, "amount").fill("10000")
        field(page, "mode").select_option("split")
        field(page, "rule").select_option("wealth")
        action(page, "Guardar")
        sheet(page, "Proyecto")
        action(page, "Cerrar")
        assert data(page)["extras"][0]["allocation"]["saving"] == 700000
        page.locator("nav").get_by_text("Hoy", exact=True).click()
        expect(page.locator(".hero-amount")).to_contain_text("106")

        page.locator("nav").get_by_text("Metas", exact=True).click()
        action(page, "Meta", "#app")
        field(page, "name").fill("Fondo de respaldo")
        field(page, "target").fill("100000")
        field(page, "initial").fill("15000")
        field(page, "deadline").fill("2028-06-30")
        action(page, "Guardar")
        sheet(page, "Fondo de respaldo")
        action(page, "Aporte")
        field(page, "amount").fill("7500")
        action(page, "Guardar")
        sheet(page, "Fondo de respaldo")
        expect(page.locator("#sheet progress")).to_have_attribute("value", "0.225")
        action(page, "Cerrar")
        capture(page, "05-metas")
        page.locator("nav").get_by_text("Actividad", exact=True).click()
        expect(page.get_by_text("Mercado", exact=False)).to_have_count(0)
        expect(page.get_by_text("Fondo de respaldo", exact=True)).to_be_visible()
        capture(page, "06-actividad")
        page.get_by_role("button", name="Aportes", exact=True).click()
        expect(page.get_by_text("Fondo de respaldo", exact=True)).to_be_visible()
        expect(page.get_by_text("Proyecto", exact=True)).to_have_count(0)
        page.get_by_text("Fondo de respaldo", exact=True).click()
        action(page, "Eliminar")
        action(page, "Eliminar")
        expect(page.locator("#sheet")).to_be_hidden()
        page.get_by_role("button", name="Deshacer").click()
        expect(page.get_by_text("Fondo de respaldo", exact=True)).to_be_visible()

        page.locator("nav").get_by_text("Plan", exact=True).click()
        action(page, "Deudas", "#app")
        action(page, "Deuda")
        field(page, "name").fill("Préstamo")
        field(page, "payment").fill("10000")
        field(page, "balance").fill("60000")
        field(page, "apr").fill("0")
        action(page, "Guardar")
        sheet(page, "Deudas")
        action(page, "Simular abono")
        field(page, "extra").fill("10000")
        expect(page.locator("[data-debt-result]")).to_contain_text("6 meses")
        expect(page.locator("[data-debt-result]")).to_contain_text("3 meses")
        action(page, "Atrás")
        sheet(page, "Deudas")
        action(page, "Cerrar")

        page.route("https://api.frankfurter.dev/v2/rate/USD/CRC", lambda route: route.fulfill(
            json={"base": "USD", "quote": "CRC", "date": "2028-02-16", "rate": 500},
            headers={"Access-Control-Allow-Origin": "*"}))
        action(page, "Ajustes", "#app")
        page.locator("#sheet").get_by_role("button", name="Moneda y tipo de cambio", exact=False).click()
        field(page, "currency").select_option("USD")
        action(page, "Consultar referencia")
        expect(page.locator("[data-rate-source]")).to_contain_text("Frankfurter")
        expect(field(page, "rate")).to_have_value("500")
        action(page, "Confirmar moneda")
        expect(page.locator("#sheet")).to_be_hidden()
        assert data(page)["settings"]["currency"] == "USD"
        assert data(page)["incomes"][0]["amount"]["currency"] == "CRC"
        action(page, "Ajustes", "#app")
        field(page, "theme").select_option("dark")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        action(page, "Cerrar")
        page.locator("nav").get_by_text("Hoy", exact=True).click()
        capture(page, "07-oscuro")

        for width in [320, 360, 390, 430, 1440]:
            page.set_viewport_size({"width": width, "height": 880})
            for tab in ["Hoy", "Plan", "Metas", "Actividad"]:
                page.locator("nav").get_by_text(tab, exact=True).click()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, tab)
        page.evaluate("document.documentElement.style.fontSize = '22px'")
        page.set_viewport_size({"width": 320, "height": 780})
        page.locator("nav").get_by_text("Hoy", exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.evaluate("document.documentElement.style.fontSize = ''")
        action(page, "Gasto", "#app")
        expect(field(page, "amount")).to_be_focused()
        page.keyboard.press("Escape")
        expect(page.locator("#sheet")).to_be_hidden()

        action(page, "Ajustes", "#app")
        before = data(page)
        page.locator("input[type=file]").set_input_files({"name": "bad.json", "mimeType": "application/json", "buffer": b'{}'})
        expect(page.get_by_role("alert")).to_contain_text("versión")
        assert data(page) == before
        page.locator("input[type=file]").set_input_files(
            {"name": "backup.json", "mimeType": "application/json", "buffer": json.dumps(before).encode()})
        sheet(page, "Importar respaldo")
        action(page, "Cancelar")
        sheet(page, "Ajustes")
        assert data(page) == before
        with page.expect_download() as download:
            action(page, "Exportar JSON")
        assert download.value.suggested_filename.endswith(".json")

        action(page, "Cerrar")
        page.evaluate("Storage.prototype.setItem = function () { throw Error('blocked') }")
        action(page, "Gasto", "#app")
        field(page, "amount").fill("2")
        field(page, "category").select_option("food")
        action(page, "Guardar")
        sheet(page, "Registrar gasto")
        expect(page.get_by_role("alert")).to_contain_text("No se guardó")
        assert data(page) == before
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    main()
