#!/usr/bin/env node
/**
 * IndexNow — zgłoszenie zmienionych adresów do Bing / Yandex / Seznam / Naver.
 * (Google nie obsługuje IndexNow; dla Google służy Search Console.)
 *
 * SEO P0-B5. Uruchamiać RĘCZNIE, dopiero PO wdrożeniu na produkcję —
 * zgłaszanie adresów, których nie ma jeszcze na produkcji, to zgłoszenie 404.
 *
 * Użycie:
 *   node scripts/indexnow.mjs --dry-run                 # pokaż, co poszłoby
 *   node scripts/indexnow.mjs /dla-spoldzielni /wiedza  # konkretne adresy
 *   node scripts/indexnow.mjs --from scripts/indexnow-urls.txt
 *
 * Bez argumentów bierze listę z scripts/indexnow-urls.txt.
 * Limit IndexNow: 10 000 adresów na żądanie.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "www.net4zero.pl";
const KEY = "2435588422ab416080ad19a9e9b2c758";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const fromIdx = argv.indexOf("--from");
const listFile = fromIdx !== -1 ? argv[fromIdx + 1] : join(here, "indexnow-urls.txt");

let paths = argv.filter((a) => !a.startsWith("--") && a !== argv[fromIdx + 1]);

if (paths.length === 0) {
  try {
    paths = readFileSync(listFile, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  } catch {
    console.error(`Brak adresów: podaj je w argumentach albo utwórz ${listFile}`);
    process.exit(1);
  }
}

const urlList = paths.map((p) => {
  const url = p.startsWith("http") ? p : `https://${HOST}${p.startsWith("/") ? p : "/" + p}`;
  const parsed = new URL(url);
  if (parsed.host !== HOST) {
    console.error(`Odrzucone — obcy host: ${url}`);
    process.exit(1);
  }
  return parsed.toString();
});

if (urlList.length === 0) {
  console.error("Lista adresów jest pusta.");
  process.exit(1);
}
if (urlList.length > 10000) {
  console.error(`IndexNow przyjmuje max 10 000 adresów, podano ${urlList.length}.`);
  process.exit(1);
}

const payload = { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList };

console.log(`IndexNow → ${ENDPOINT}`);
console.log(`host: ${HOST}`);
console.log(`keyLocation: ${KEY_LOCATION}`);
console.log(`adresów: ${urlList.length}`);
urlList.forEach((u) => console.log("  " + u));

if (dryRun) {
  console.log("\n--dry-run: nic nie wysłano.");
  process.exit(0);
}

const keyCheck = await fetch(KEY_LOCATION).catch(() => null);
if (!keyCheck || !keyCheck.ok) {
  console.error(`\nPlik klucza nie odpowiada pod ${KEY_LOCATION} (${keyCheck ? keyCheck.status : "brak odpowiedzi"}).`);
  console.error("Wdróż go na produkcję, zanim zgłosisz adresy.");
  process.exit(1);
}

const res = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(payload),
});

console.log(`\nOdpowiedź: ${res.status} ${res.statusText}`);
const body = await res.text();
if (body) console.log(body);

// 200 = przyjęte, 202 = przyjęte, klucz w weryfikacji
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
