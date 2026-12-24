"""What window-room.sh runs, in Oubli's container: it drives Oubli's window through its DevTools port."""

import asyncio
import base64
import json
import os
import re
import time

from playwright.async_api import Page, async_playwright

# The window's machine has no microphone: this one plays the recorded question once `say()` is called.
MICROPHONE = """(ogg) => {
  const context = new AudioContext()
  const out = context.createMediaStreamDestination()
  const bytes = Uint8Array.from(atob(ogg), (c) => c.charCodeAt(0))
  const ready = context.decodeAudioData(bytes.buffer)
  navigator.mediaDevices.getUserMedia = async () => out.stream.clone()
  window.say = async () => {
    await context.resume()
    const source = context.createBufferSource()
    source.buffer = await ready
    source.connect(out)
    source.start()
    return source.buffer.duration
  }
}"""
# Every peer connection made from here on, to read what the voices' track receives.
CONNECTIONS = """() => {
  if (window.connections) return
  window.connections = []
  const Original = window.RTCPeerConnection
  window.RTCPeerConnection = class extends Original { constructor(...a) { super(...a); window.connections.push(this) } }
}"""
HEARD = """async () => {
  const found = []
  for (const connection of window.connections ?? []) for (const stat of (await connection.getStats()).values())
    if (stat.type === 'inbound-rtp' && stat.kind === 'audio')
      found.push({ seconds: +stat.totalSamplesDuration.toFixed(1), energy: +stat.totalAudioEnergy.toFixed(4), lost: stat.packetsLost, concealed: stat.concealedSamples })
  return found
}"""
start = time.monotonic()


def say(*words: object) -> None:
    print(f"{time.monotonic() - start:6.1f}", *words, flush=True)


async def picture(page: Page, name: str) -> None:
    jpeg = await page.screenshot(type="jpeg", quality=38)
    print(f"JPEG {name}", base64.b64encode(jpeg).decode(), flush=True)


async def main() -> None:
    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp("http://127.0.0.1:9222")
        pages = [page for context in browser.contexts for page in context.pages]
        page = next(page for page in pages if "surface" not in page.url)
        page.set_default_timeout(60000)
        page.on("console", lambda m: say("console", m.type, m.text[:200]) if m.type == "error" else None)
        page.on("pageerror", lambda e: say("page error", str(e)[:300]))
        email = await page.evaluate("""() => { const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
          return key ? JSON.parse(localStorage.getItem(key))?.user?.email ?? '' : '' }""")
        if email and email != os.environ["OUBLI_EMAIL"]:
            say("someone else is signed in: nothing done")
            return
        if not email:
            await page.evaluate("location.hash = '#signin'")
            await page.wait_for_timeout(2500)
            if await page.get_by_text("Skip", exact=True).count():
                await page.get_by_text("Skip", exact=True).click()
            if await page.get_by_placeholder("Your name").count():
                await page.get_by_role("button", name="Sign in", exact=True).click()
            await page.get_by_placeholder("you@example.com").fill(os.environ["OUBLI_EMAIL"])
            await page.locator("input[type=password]").fill(os.environ["OUBLI_PASSWORD"])
            await page.locator("button[type=submit]").click()
            await page.wait_for_timeout(6000)
        say("signed in as the test account")
        await page.evaluate(CONNECTIONS)
        await page.evaluate(MICROPHONE, os.environ["QUESTION"])
        await page.get_by_role("button", name="Squad").first.click()
        await page.wait_for_timeout(2500)
        await page.get_by_role("button", name="Toggle Squad runs history").click()
        await page.wait_for_timeout(1500)
        await page.get_by_role("button").filter(has_text=os.environ["OUBLI_RUN"]).first.click()
        await page.get_by_text("Outputs", exact=True).first.wait_for()
        say("the run is open")
        await page.get_by_text("Outputs", exact=True).first.click()
        await page.get_by_text("Round Table", exact=True).first.click()
        await page.wait_for_timeout(1500)
        await picture(page, "before")
        await page.get_by_role("button", name=re.compile("Join the room|Join again")).click()
        say("pressed Join")
        status = page.get_by_role("status").last
        last = ""

        async def listen(seconds: float, pictures: dict[int, str]) -> None:
            nonlocal last
            begun = time.monotonic()
            while (spent := time.monotonic() - begun) < seconds:
                now = (await status.text_content() or "").strip()
                if now != last:
                    say("room:", now)
                    last = now
                for due in [at for at in pictures if spent >= at]:
                    await picture(page, pictures.pop(due))
                    say("voices received:", json.dumps(await page.evaluate(HEARD)))
                await page.wait_for_timeout(500)

        await listen(75, {15: "open", 40: "talking", 68: "later"})
        await page.get_by_role("button", name="Speak", exact=True).click()
        say("pressed Speak")
        await listen(9, {5: "welcome"})
        say("said the question, seconds:", await page.evaluate("say()"))
        await listen(45, {8: "asked", 25: "answer"})
        await page.get_by_role("button", name="Just listen", exact=True).click()
        say("pressed Just listen")
        await listen(20, {12: "after"})
        say("TRANSCRIPT", json.dumps(await page.get_by_role("log", name="Transcript").first.inner_text()))
        await page.get_by_role("button", name="Leave", exact=True).click()
        await page.wait_for_timeout(2500)
        await picture(page, "left")


asyncio.run(main())
