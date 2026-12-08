import { execFileSync } from "child_process";
import { mkdirSync, readdirSync, statSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createWorker } from "tesseract.js";
import { OCR_TEXT_FLOOR, readCardText } from "../lib/card-scan";

const root = "c:/Users/james/Desktop/grandmastertcg app/GrandmasterTCG--main";
const folder = join(tmpdir(), "gm-card-scan");

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function render() {
  mkdirSync(folder, { recursive: true });
  const script = `
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$folder = $env:GM_SCAN_FOLDER
function New-Card([string]$name, [string]$text, [int]$angle, [string]$mode) {
  $bmp = New-Object System.Drawing.Bitmap 1100, 640
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $back = if ($mode -eq "dim") { [System.Drawing.Color]::FromArgb(70,70,70) } else { [System.Drawing.Color]::White }
  $ink = if ($mode -eq "dim") { [System.Drawing.Color]::FromArgb(110,110,110) } else { [System.Drawing.Color]::Black }
  $g.Clear($back)
  $font = New-Object System.Drawing.Font("Arial", [single]54, [System.Drawing.FontStyle]::Bold)
  $brush = New-Object System.Drawing.SolidBrush $ink
  $g.TranslateTransform(550, 320)
  $g.RotateTransform($angle)
  $g.TranslateTransform(-550, -320)
  $g.DrawString($text, $font, $brush, 70, 80)
  if ($mode -eq "glare") {
    $wash = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(180,255,255,255))
    $g.FillRectangle($wash, 60, 150, 980, 36)
    $wash.Dispose()
  }
  $target = $bmp
  if ($mode -eq "blur") {
    $small = New-Object System.Drawing.Bitmap 220, 128
    $sg = [System.Drawing.Graphics]::FromImage($small)
    $sg.DrawImage($bmp, 0, 0, 220, 128)
    $target = New-Object System.Drawing.Bitmap 1100, 640
    $bg = [System.Drawing.Graphics]::FromImage($target)
    $bg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
    $bg.DrawImage($small, 0, 0, 1100, 640)
    $sg.Dispose(); $bg.Dispose(); $small.Dispose()
  }
  $target.Save((Join-Path $folder "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  if ($target -ne $bmp) { $target.Dispose() }
  $g.Dispose(); $bmp.Dispose(); $font.Dispose(); $brush.Dispose()
}
New-Card "clean" "POKEMON\`nPIKACHU\`n25/102" 0 "clear"
New-Card "other-number" "POKEMON\`nYANMA\`n002/182" 0 "clear"
New-Card "accent" "Pokémon\`nÉvoli\`n4/102" 0 "clear"
New-Card "dim" "POKEMON\`nPIKACHU\`n25/102" 0 "dim"
New-Card "blur" "POKEMON\`nPIKACHU\`n25/102" 0 "blur"
New-Card "glare" "POKEMON\`nPIKACHU\`n25/102" 0 "glare"
New-Card "turned" "POKEMON\`nPIKACHU\`n25/102" 90 "clear"
New-Card "restored" "POKEMON\`nPIKACHU\`n25/102" 0 "clear"
`;
  execFileSync("powershell", ["-NoProfile", "-Command", script], { env: { ...process.env, GM_SCAN_FOLDER: folder }, stdio: "inherit" });
}

async function read(worker: Awaited<ReturnType<typeof createWorker>>, name: string) {
  const started = Date.now();
  const result = await worker.recognize(join(folder, `${name}.png`));
  const reading = readCardText(result.data.text);
  return { ms: Date.now() - started, confidence: Math.round(result.data.confidence), text: result.data.text.replace(/\s+/g, " ").trim(), name: reading.name, cardNumber: reading.cardNumber, game: reading.game, edition: reading.edition, finish: reading.finish };
}

async function main() {
  render();
  const started = Date.now();
  const worker = await createWorker("eng", 1, { langPath: `${root}/public/ocr`, gzip: true, cachePath: join(folder, `cache-${Date.now()}`) });
  const loadMs = Date.now() - started;
  const names = ["clean", "other-number", "accent", "dim", "blur", "glare", "turned", "restored"];
  const samples: Record<string, Awaited<ReturnType<typeof read>>> = {};
  for (const name of names) samples[name] = await read(worker, name);
  await worker.terminate();
  const sizes = Object.fromEntries(readdirSync(`${root}/public/ocr`).map((file) => [file, statSync(`${root}/public/ocr/${file}`).size]));
  console.log(JSON.stringify({ loadMs, sizes, samples }, null, 2));
  assert(samples.clean.name === "PIKACHU" && samples.clean.cardNumber === "25/102" && samples.clean.game === "Pokémon" && samples.clean.confidence >= OCR_TEXT_FLOOR, "The clear English fixture is read as Pikachu 25/102 in Pokémon.");
  assert(samples.turned.confidence < OCR_TEXT_FLOOR && samples.accent.name !== "Évoli", "A sideways photograph stays below the text floor, and an accented name is not treated as another OCR language.");
  assert(samples["other-number"].name === "YANMA" && samples["other-number"].cardNumber === "002/182", "A different collector number is read as its own card.");
  assert(samples.restored.name === "PIKACHU" && samples.restored.cardNumber === "25/102", "An upright card remains readable after the rotation control is used.");
  for (const sample of Object.values(samples)) assert(sample.edition === "" && sample.finish === "", "Text recognition does not assign an edition or finish.");
  console.log("card scan ocr checks passed");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
