// Static v1 audit for heysuraj.com: links, anchors, metadata, naming, sitemap.
// No network and no browser needed; runs locally and in the layout workflow.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, normalize } from "node:path";

const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === ".git" || name === "node_modules" || name === "layout-screenshots") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}
const pages = walk(".").filter(p => !p.startsWith("pico-service") && !p.startsWith("assets"));
check(pages.length === 14, `expected 14 public HTML pages, found ${pages.length}`);

const idsByPage = new Map();
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  idsByPage.set(normalize(page), new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])));
  check(/<html[^>]+lang="en"/.test(html), `${page}: missing lang="en"`);
  check(html.includes('name="viewport"'), `${page}: missing viewport`);
  check(/<title>[^<]+<\/title>/.test(html), `${page}: missing title`);
  check(html.includes('name="description"'), `${page}: missing meta description`);
  check((html.match(/<h1[\s>]/g) || []).length === 1, `${page}: expected exactly one h1`);
  for (const img of html.matchAll(/<img\b[^>]*>/g))
    check(img[0].includes("alt="), `${page}: img without alt: ${img[0].slice(0, 100)}`);
  for (const a of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g))
    check(a[0].includes("noopener"), `${page}: target=_blank without noopener`);
  for (const ld of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(ld[1]); } catch { fails.push(`${page}: invalid JSON-LD`); }
  }
  // Internal links and assets must exist; anchors must resolve.
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|data:|mailto:|tel:)/.test(url)) continue;
    const [pathPart, frag] = url.split("#");
    const clean = pathPart.split("?")[0];
    let target;
    if (!clean) target = normalize(page);
    else if (clean.startsWith("/")) target = normalize(clean.slice(1) || "index.html");
    else target = normalize(join(dirname(page), clean));
    if (target.endsWith("/")) target += "index.html";
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
    check(existsSync(target), `${page}: broken internal reference ${url}`);
    if (frag && idsByPage.has(target))
      check(idsByPage.get(target).has(frag), `${page}: missing anchor ${url}`);
  }
}

// Naming: both names kept, distinction explained, structured data agrees.
const home = readFileSync("index.html", "utf8");
const about = readFileSync("about/index.html", "utf8");
for (const [label, text] of [["index.html", home], ["about/index.html", about]]) {
  check(text.includes("Suraj Singh"), `${label}: founder name Suraj Singh missing`);
  check(text.includes("Suraj Kumar"), `${label}: professional name Suraj Kumar missing`);
  check(/professional name|professionally/.test(text), `${label}: naming distinction not explained`);
}
check(home.includes('"name":"Suraj Singh"'), "index.html: JSON-LD Person name is not Suraj Singh");
check(home.includes('"alternateName":["Suraj Kumar","Hey Suraj"]'), "index.html: JSON-LD alternateName missing Suraj Kumar");
check(!home.includes("lazyplex.com/wp-content"), "index.html: hero/OG still depends on external WordPress upload");
check(existsSync("assets/suraj-portrait.webp") && existsSync("assets/suraj-portrait.avif"), "local portrait assets missing");
check(home.includes("<noscript>"), "index.html: no noscript fallback for JS sections");

// Known dead external project link must not return.
check(!readFileSync("assets/app.js", "utf8").includes("lp-leados.onrender.com"),
  "assets/app.js: dead LeadOS Render URL is linked again");

// Deployment files.
check(readFileSync("CNAME", "utf8").trim() === "heysuraj.com", "CNAME is not heysuraj.com");
check(readFileSync("robots.txt", "utf8").includes("Sitemap: https://heysuraj.com/sitemap.xml"), "robots.txt sitemap pointer missing");
JSON.parse(readFileSync("site.webmanifest", "utf8"));
const sitemap = readFileSync("sitemap.xml", "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
check(sitemapUrls.length === 13, `sitemap: expected 13 URLs, found ${sitemapUrls.length}`);
for (const url of sitemapUrls) {
  const path = url.replace("https://heysuraj.com/", "");
  const file = path === "" ? "index.html" : join(path, "index.html");
  check(existsSync(file), `sitemap URL has no page: ${url}`);
}
check(!sitemap.includes("404"), "sitemap must not list the 404 page");

// Pico asset versions consistent across pages.
const versions = new Set();
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  for (const m of html.matchAll(/pico\.(?:css|js)\?v=(\d+)/g)) versions.add(m[1]);
}
check(versions.size === 1, `inconsistent Pico asset versions: ${[...versions].join(",")}`);

if (fails.length) {
  fails.forEach(f => console.error("FAIL " + f));
  console.error(`\nSITE AUDIT: ${fails.length} issue(s)`);
  process.exit(1);
}
console.log(`SITE AUDIT PASS: ${pages.length} pages, ${sitemapUrls.length} sitemap URLs, links/anchors/metadata/naming OK`);
