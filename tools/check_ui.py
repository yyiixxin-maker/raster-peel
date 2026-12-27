"""Optional browser smoke test. Run against the final standalone HTML."""

from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    errors = []
    with sync_playwright() as api:
        browser = api.chromium.launch()
        page = browser.new_page(viewport={"width": 1350, "height": 935})
        page.on(
            "request",
            lambda req: errors.append(req.url) if req.url.startswith("http") else None,
        )
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto((ROOT / "docs/index.html").as_uri(), wait_until="networkidle")
        canvas = page.locator("#sceneCanvas")
        bounds = canvas.bounding_box()
        assert page.locator("#attributes").is_visible()
        assert page.locator("#samples button").count() == 4
        assert page.locator(".win").count() == 1
        page.locator("#samples button").nth(3).click()
        canvas.click(position={"x": 12, "y": 12})
        assert page.locator("#empty").is_visible()
        canvas.press("ArrowRight")
        x, y = (bounds[k] for k in ("x", "y"))
        page.mouse.move(x + 100, y + 100)
        page.mouse.down()
        page.mouse.move(x + 230, y + 158, steps=4)
        page.mouse.up()
        page.locator("#reset").click()
        page.locator("#language").click()
        assert page.locator("h1").inner_text() == "Pixel inspector"
        colors = set()
        for mode in ("depth", "overdraw", "normal", "wire", "color"):
            page.locator(f'[data-pass="{mode}"]').click()
            assert page.locator("#heat").is_visible() == (mode == "overdraw")
            colors.add(page.locator("#rgb").inner_text())
        assert len(colors) >= 4
        page.locator("#aa").uncheck()
        assert page.locator("#samples button").count() == 1
        page.locator("#scene").select_option("courtyard")
        assert page.locator("#persp").is_visible()
        before = canvas.screenshot()
        page.locator("#persp").uncheck()
        assert canvas.screenshot() != before
        page.locator("#file").set_input_files(ROOT / "models/buoy.obj")
        page.wait_for_function("document.getElementById('scene').value === 'obj'")
        assert "16 triangles" in page.locator("#counter").inner_text()
        page.locator("#file").set_input_files(
            {"name": "bad.obj", "mimeType": "text/plain", "buffer": b"v nan 0 1"}
        )
        page.locator("#error").get_by_text("Import failed", exact=False).wait_for()
        assert "16 triangles" in page.locator("#counter").inner_text()
        with page.expect_download() as result:
            page.locator("#export").click()
        assert result.value.path().read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
        for width in [320, 390, 420, 580, 830, 1024, 1366]:
            page.set_viewport_size({"width": width, "height": 800})
            page.wait_for_function(
                "document.documentElement.scrollWidth<=innerWidth", timeout=3000
            )
        assert not errors, errors
        browser.close()
        print("Offline controls, trace, OBJ, PNG and responsive checks passed.")


if __name__ == "__main__":
    main()
