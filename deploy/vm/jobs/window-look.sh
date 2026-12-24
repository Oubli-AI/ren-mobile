# Read only: what the server's Oubli window shows (its pages, whether someone is signed in, one picture as base64 JPEG),
# through the DevTools port Oubli's own `cloud` browser target uses, with the Playwright that Oubli's image carries.
docker exec -i emrys-ren-1 python - <<'PY'
import asyncio, base64
from playwright.async_api import async_playwright

async def main() -> None:
    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp("http://127.0.0.1:9222")
        pages = [page for context in browser.contexts for page in context.pages]
        for page in pages:
            print("page", page.url.split("?")[0][:120])
        shell = next(page for page in pages if page.url.startswith("ron-app://shell") and "surface" not in page.url)
        print("signed in:", await shell.evaluate("Object.keys(localStorage).filter(k => /^sb-.*-auth-token$/.test(k)).length"))
        print("size:", await shell.evaluate("[innerWidth, innerHeight]"))
        print("JPEG", base64.b64encode(await shell.screenshot(type="jpeg", quality=45)).decode())

asyncio.run(main())
PY
