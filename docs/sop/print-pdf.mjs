/**
 * Print SOP HTML to PDF.
 *   node print-pdf.mjs a4 <html> <pdf>
 *   node print-pdf.mjs continuous <html> <pdf>
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || "a4";
const htmlPath = path.resolve(__dirname, process.argv[3] || "EverydayMeds-SCR-SOP.html");
const pdfPath = path.resolve(__dirname, process.argv[4] || "EverydayMeds-SCR-SOP.pdf");
const edge =
  process.env.EDGE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

if (!fs.existsSync(htmlPath)) throw new Error(`Missing ${htmlPath}`);

const PX_PER_IN = 96;
const MAX_IN = 200;

const browser = await puppeteer.launch({
  executablePath: edge,
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--no-default-browser-check"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle0", timeout: 180000 });
  await page.evaluate(() => document.fonts?.ready);

  if (mode === "continuous") {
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
    console.log(JSON.stringify({ mode, pdf: pdfPath, heightPx, scale, pageHeightIn }, null, 2));
  } else {
    await page.pdf({
      path: pdfPath,
      printBackground: true,
      format: "A4",
      margin: { top: "12mm", right: "11mm", bottom: "14mm", left: "11mm" },
      displayHeaderFooter: false,
    });
    const bytes = fs.readFileSync(pdfPath);
    const text = bytes.toString("latin1");
    const counts = [...text.matchAll(/\/Count\s+(\d+)/g)].map((m) => Number(m[1]));
    console.log(
      JSON.stringify(
        { mode, pdf: pdfPath, bytes: fs.statSync(pdfPath).size, pages: counts.length ? Math.max(...counts) : null },
        null,
        2,
      ),
    );
  }
} finally {
  await browser.close();
}
