/**
 * Print the branded SOP as a single continuous PDF page (A4 width, full content height).
 * Nothing is sliced at A4 page breaks.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(__dirname, "EverydayMeds-SCR-SOP.html");
const pdfPath = path.join(__dirname, "EverydayMeds-SCR-SOP-continuous.pdf");
const edge =
  process.env.EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

if (!fs.existsSync(htmlPath)) {
  throw new Error(`Missing ${htmlPath} — run generate-edm-scr-sop.mjs first`);
}

const PX_PER_IN = 96;
const MAX_IN = 200; // PDF / Chromium single-page limit

const browser = await puppeteer.launch({
  executablePath: edge,
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1200, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle0", timeout: 120000 });
  await page.evaluate(() => document.fonts?.ready);

  const heightPx = await page.evaluate(() => {
    const el = document.documentElement;
    return Math.ceil(Math.max(el.scrollHeight, el.offsetHeight, document.body.scrollHeight));
  });

  const contentIn = heightPx / PX_PER_IN;
  const scale = contentIn > MAX_IN ? MAX_IN / contentIn : 1;
  const pageHeightIn = Math.min(contentIn, MAX_IN) + 0.15;

  await page.pdf({
    path: pdfPath,
    printBackground: true,
    width: "210mm",
    height: `${pageHeightIn}in`,
    scale,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
    displayHeaderFooter: false,
    pageRanges: "1",
  });

  const stat = fs.statSync(pdfPath);
  console.log(
    JSON.stringify(
      {
        pdf: pdfPath,
        bytes: stat.size,
        contentHeightPx: heightPx,
        pageHeightIn: Number(pageHeightIn.toFixed(2)),
        scale: Number(scale.toFixed(4)),
        pages: 1,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
