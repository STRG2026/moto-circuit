"""Сквозная проверка интерактивных элементов и адаптивной вёрстки."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        options = {"headless": True, "args": ["--no-sandbox"]}
        if os.getenv("CHROMIUM_PATH"):
            options["executable_path"] = os.environ["CHROMIUM_PATH"]
        browser = p.chromium.launch(**options)
        page = browser.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(url)
        expect(page.locator("#sector-title")).to_have_text("Стартовая прямая")
        expect(page.locator("#zoom-out")).to_be_disabled()
        assert page.locator("#track-svg").evaluate("svg => svg.querySelector('#route-path').getTotalLength()") > 0

        # Проверяем выбор сектора через SVG, клавиатуру, карточки и навигацию.
        page.locator("[data-sector='2'] .sector-pin circle").click()
        expect(page.locator("#sector-title")).to_have_text("Северная дуга")
        expect(page.locator("[data-select-sector='2']")).to_have_attribute("aria-pressed", "true")
        page.locator("[data-sector='3']").focus()
        page.keyboard.press("Enter")
        expect(page.locator("#sector-title")).to_have_text("Связка поворотов")
        page.locator("#next-sector").click()
        expect(page.locator("#sector-title")).to_have_text("Финальная дуга")
        page.locator("#next-sector").click()
        expect(page.locator("#sector-title")).to_have_text("Стартовая прямая")
        page.locator("#previous-sector").click()
        expect(page.locator("#sector-title")).to_have_text("Финальная дуга")
        page.locator("[data-select-sector='1']").click()
        expect(page.locator("#sector-title")).to_have_text("Стартовая прямая")

        # Масштаб, границы изменения и переключатели визуальных слоёв.
        for value in ("120%", "140%", "160%"):
            page.locator("#zoom-in").click()
            expect(page.locator("#zoom-reset")).to_have_text(value)
        expect(page.locator("#zoom-in")).to_be_disabled()
        assert page.locator("#track-svg").get_attribute("viewBox") != "0.00 0.00 760.00 440.00"
        page.locator("#zoom-out").click()
        expect(page.locator("#zoom-reset")).to_have_text("140%")
        page.locator("#zoom-reset").click()
        expect(page.locator("#zoom-out")).to_be_disabled()
        expect(page.locator("#zoom-reset")).to_have_text("100%")
        page.locator("#show-sectors").uncheck()
        expect(page.locator("#track-svg")).to_have_class("no-colors")
        page.locator("#show-sectors").check()
        expect(page.locator("#track-svg")).not_to_have_class("no-colors")
        page.locator("#show-direction").uncheck()
        expect(page.locator("#direction-layer")).to_be_hidden()
        page.locator("#show-direction").check()
        expect(page.locator("#direction-layer")).to_be_visible()

        # Анимация должна изменять положение, останавливаться и завершаться.
        start = page.locator("#rider").get_attribute("transform")
        page.locator("#play").click()
        expect(page.locator("#progress-value")).not_to_have_text("0%", timeout=5000)
        assert page.locator("#rider").get_attribute("transform") != start
        page.locator("#play").click()
        expect(page.locator("#simulation-status")).to_have_text("Демонстрация приостановлена.")
        paused = page.locator("#rider").get_attribute("transform")
        page.wait_for_timeout(180)
        assert page.locator("#rider").get_attribute("transform") == paused
        page.locator("#lap-progress").fill("50")
        expect(page.locator("#progress-value")).to_have_text("50%")
        page.locator("#speed").select_option("2")
        page.locator("#lap-progress").fill("98")
        page.locator("#play").click()
        expect(page.locator("#simulation-status")).to_have_text("Демонстрационный круг завершён.", timeout=5000)
        expect(page.locator("#progress-value")).to_have_text("100%")
        page.locator("#restart").click()
        expect(page.locator("#progress-value")).to_have_text("0%")

        # Проверяем размеры элементов и доступность основных действий на разных экранах.
        for width in (320, 375, 600, 768, 1024, 1440):
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"Переполнение страницы на ширине {width}"
            for selector in ("#track-svg", "#zoom-in", "#next-sector", "#play", "#lap-progress"):
                expect(page.locator(selector)).to_be_visible()
                bounds = page.locator(selector).bounding_box()
                assert bounds["x"] >= -1 and bounds["x"] + bounds["width"] <= width + 1, (selector, width, bounds)
            page.locator("#next-sector").click()
            expect(page.locator("#sector-announcement")).not_to_be_empty()
        assert not errors, errors
        if os.getenv("SCREENSHOT_DIR"):
            target = Path(os.environ["SCREENSHOT_DIR"])
            target.mkdir(parents=True, exist_ok=True)
            page.set_viewport_size({"width": 1440, "height": 1000})
            page.locator("#circuit").scroll_into_view_if_needed()
            page.evaluate("window.scrollTo(0, document.querySelector('#circuit').offsetTop)")
            page.screenshot(path=str(target / "desktop.png"))
            page.set_viewport_size({"width": 375, "height": 950})
            page.evaluate("window.scrollTo(0, document.querySelector('#circuit').offsetTop)")
            page.screenshot(path=str(target / "mobile.png"))
        browser.close()
        print("Все сквозные проверки пройдены на шести ширинах экрана.")
finally:
    server.shutdown()
    server.server_close()
