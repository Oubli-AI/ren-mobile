# The move, on the new server: a picture of the remote desktop as a phone shows it, through its own web address. Crawl4AI's Chromium
# signs in with laptop.env's password, which isn't printed. The picture is in the log, a JPEG in base64.
name=desktop.$(sed -n 's/^REN_OTHER_HOST=//p' .env)
docker run --rm -i --env-file laptop.env -e NAME="$name" --entrypoint python "$(docker compose config --images crawl4ai)" - <<'PY'
import base64
import os

from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    phone = playwright.devices["Pixel 7"]
    page = browser.new_page(**phone, http_credentials={"username": os.environ.get("CUSTOM_USER", "abc"), "password": os.environ["PASSWORD"]})
    print("the page answers", page.goto(f"https://{os.environ['NAME']}/").status)
    page.wait_for_timeout(15000)
    print(base64.b64encode(page.screenshot(type="jpeg", quality=50)).decode())
PY
