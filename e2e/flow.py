"""End-to-end check of every control on the page. Run: python -I e2e/flow.py http://localhost:4318/
Exits 1 on the first failed expectation. Headless; never touches another browser."""
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4318/"
fails = []

def expect(cond, what):
    print(("PASS " if cond else "FAIL ") + what)
    if not cond:
        fails.append(what)

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    for w, h in ((1366, 768), (390, 844)):
        ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
        pg = ctx.new_page(); pg.set_default_timeout(5000); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url, wait_until="networkidle"); pg.wait_for_timeout(400)
        tag = f"[{w}]"
        expect(pg.locator(".line").count() == 4, f"{tag} example loads 4 lines")
        expect("changed the answer" in pg.inner_text("#analysis-body h3"), f"{tag} misstep found on load")
        ts = pg.inner_text(".line >> nth=0 >> .typeset")
        expect(ts.replace("\u2212", "-").startswith("5x + 3"), f"{tag} typeset keeps spaces ({ts!r})")
        gap = pg.evaluate("""() => { const c=document.querySelector('#thread .circle'); const bb=c.getBBox(); const sv=document.querySelector('#thread').getBoundingClientRect();
          const row=document.querySelector('.line[data-state=changed]'); const t=document.createRange(); t.selectNodeContents(row.querySelector('.typeset span'));
          const n=document.createRange(); n.selectNodeContents(row.querySelector('.line-no')); const e=sv.left+bb.x;
          return {inner: e+3.25, outer: e-3.25, text: t.getBoundingClientRect().left, num: n.getBoundingClientRect().right} }""")
        expect(gap["inner"] < gap["text"] - 1 and gap["outer"] > gap["num"] + 1, f"{tag} pen loop sits between line number and text {gap}")
        # probe -> stepwise result
        pg.fill("#probe-answer", "abc"); pg.press("#probe-answer", "Enter")
        expect("Type a number" in pg.inner_text("#probe-err"), f"{tag} probe rejects non-numbers")
        expect(pg.input_value("#probe-answer") == "abc", f"{tag} probe keeps the typed value")
        pg.fill("#probe-answer", "17"); pg.press("#probe-answer", "Enter"); pg.wait_for_timeout(300)
        expect("seems to assume that a term" in pg.inner_text("#analysis-body .belief"), f"{tag} belief is one sentence")
        pg.click("text=Show the idea first"); pg.wait_for_timeout(200)
        expect(pg.locator("text=The idea to keep").count() == 1, f"{tag} step 2 shows the idea")
        pg.click("text=Try two more like this"); pg.wait_for_timeout(200)
        expect(pg.locator("text=Work it here").count() == 2, f"{tag} step 3 shows two problems")
        problem = pg.inner_text(".practice li >> nth=0 >> span").replace("\u2212", "-")
        pg.click("text=Work it here >> nth=0"); pg.wait_for_timeout(300)
        expect(pg.input_value(".line >> nth=0 >> input") == problem, f"{tag} Work it here loads the problem ({problem})")
        expect(pg.evaluate("document.activeElement === document.querySelectorAll('.line input')[1]"), f"{tag} focus moves to line 2")
        # own working, then undo after loading an example
        pg.keyboard.type("my own step = 1"); pg.click("#clear"); pg.wait_for_timeout(200)
        pg.keyboard.type("4x - 8 = 12"); pg.keyboard.press("Enter"); pg.keyboard.type("4x = 4"); pg.keyboard.press("Tab"); pg.wait_for_timeout(300)
        pg.select_option("#example", "slip"); pg.wait_for_timeout(300)
        expect(pg.locator("#source button", has_text="Undo").count() == 1, f"{tag} replacing own work offers Undo")
        pg.click("#source button:has-text('Undo')"); pg.wait_for_timeout(300)
        expect(pg.input_value(".line >> nth=1 >> input") == "4x = 4", f"{tag} Undo restores own work")
        # fix flow
        pg.select_option("#example", "move"); pg.wait_for_timeout(300)
        pg.fill("#probe-answer", "17"); pg.press("#probe-answer", "Enter"); pg.wait_for_timeout(300)
        pg.click("text=Fix line 3"); pg.fill(".line >> nth=2 >> input", "3x = 12 - 3"); pg.keyboard.press("Tab"); pg.wait_for_timeout(300)
        expect("Line 3 is fixed" in pg.inner_text("#analysis-body h3"), f"{tag} repair acknowledged, carried lines flagged")
        pg.click("text=Continue from line 4"); pg.keyboard.type("x = 3"); pg.keyboard.press("Tab"); pg.wait_for_timeout(300)
        expect("You fixed line 3" in pg.inner_text("#analysis-body h3"), f"{tag} full repair acknowledged")
        # reload keeps the working on this device
        pg.reload(wait_until="networkidle"); pg.wait_for_timeout(400)
        expect(pg.input_value(".line >> nth=3 >> input") == "x = 3", f"{tag} working restored after reload")
        expect(not errs, f"{tag} no page errors {errs}")
        ctx.close()
    b.close()
sys.exit(1 if fails else 0)
