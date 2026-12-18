import puppeteer from "puppeteer-core";

const CHROME_PATH =
  process.env.CHROME_PATH ??
  "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE_URL = process.env.URL ?? "http://localhost:5173";

const onlyIndex = process.argv.indexOf("--only");
const only = onlyIndex === -1 ? null : process.argv[onlyIndex + 1];

const assert = (condition, detail) => {
  if (!condition) {
    throw new Error(
      typeof detail === "string" ? detail : JSON.stringify(detail),
    );
  }
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const checks = [
  {
    name: "foundation: paper background",
    run: async (page) => {
      // The intro starts as a dark blueprint and turns to paper.
      await page.waitForFunction(() => document.documentElement.dataset.theme !== "dark", { timeout: 10000 });
      await sleep(1000);
      const bg = await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      );
      assert(bg === "rgb(250, 250, 248)", bg);
    },
  },
  {
    name: "foundation: fonts loaded",
    run: async (page) => {
      // fonts.check() returns true for unknown families, so load() each one
      // and treat an empty result as missing.
      const missing = await page.evaluate(async () => {
        const fonts = ['16px "Geist"', '500 48px "Geist"', '700 48px "Doto"', 'italic 32px "Instrument Serif"'];
        const loaded = await Promise.all(
          fonts.map((font) => document.fonts.load(font)),
        );
        return fonts.filter((_, index) => loaded[index].length === 0);
      });
      assert(missing.length === 0, `missing: ${missing.join(", ")}`);
    },
  },
  ...[360, 390, 1440, 1920].map((width) => ({
    name: `foundation: no horizontal scroll @${width}`,
    viewport: { width, height: 900 },
    run: async (page) => {
      const [scrollWidth, innerWidth] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        window.innerWidth,
      ]);
      assert(scrollWidth <= innerWidth, `${scrollWidth} > ${innerWidth}`);
    },
  })),
  {
    name: "foundation: section ids",
    run: async (page) => {
      // GSAP wraps a pinned section in a .pin-spacer div.
      const ids = await page.$$eval(
        "main > section, main > .pin-spacer > section",
        (sections) => sections.map((section) => section.id),
      );
      const expected = [
        "prologue",
        "author",
        "samira-travel",
        "smilework",
        "akar",
        "epilogue",
      ];
      assert(JSON.stringify(ids) === JSON.stringify(expected), ids);
    },
  },
];

const browser = await puppeteer.launch({
  executablePath: CHROME_PATH,
  headless: true,
});

let failed = 0;

for (const check of checks.filter((c) => !only || c.name.includes(only))) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  try {
    await page.setViewport(check.viewport ?? { width: 1440, height: 900 });
    if (check.reducedMotion) {
      await page.emulateMediaFeatures([
        { name: "prefers-reduced-motion", value: "reduce" },
      ]);
    }
    await page.goto(BASE_URL, { waitUntil: "networkidle0" });
    await check.run(page);
    assert(errors.length === 0, `page errors: ${errors.join(" | ")}`);
    console.log(`PASS ${check.name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${check.name}: ${error.message}`);
  } finally {
    await page.close();
  }
}

await browser.close();
process.exit(failed ? 1 : 0);
