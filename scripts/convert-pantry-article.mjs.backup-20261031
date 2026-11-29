import fs from "node:fs";
import { marked } from "marked";

const source = `${process.env.HOME}/Downloads/Pantry Ideas Under Stairs — New Article.md`;
const output = "src/data/blogData.js";

if (!fs.existsSync(source)) {
  throw new Error(`Article draft not found: ${source}`);
}

const markdown = fs.readFileSync(source, "utf8");

function meta(label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return markdown.match(new RegExp(`^\\*\\*${escaped}:\\*\\*\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
}

const title = markdown.match(/^# (.+)$/m)?.[1]?.trim();
const seoTitle = meta("SEO title");
const slug = meta("URL slug").replace(/^\/blog\//, "");
const metaDescription = meta("Meta description");

const imageFiles = [
  "pantry-ideas-under-stairs-organized-shelving.webp",
  "under-stairs-pantry-rolling-cart.webp",
  "under-stairs-pantry-with-battery-lights.webp",
  "pantry-shelf-with-tiered-canned-goods.webp",
  "under-stairs-vertical-tray-storage.webp",
  "under-stairs-snack-storage-clear-bins.webp",
  "under-stairs-pantry-adjustable-shelving.webp",
  "under-stairs-pull-out-pantry-drawers.webp",
  "clear-pantry-containers-for-dry-goods.webp",
];

const placeholders = [];
let remaining = markdown;
while (remaining.includes("&#91;image:")) {
  const start = remaining.indexOf("&#91;image:");
  const end = remaining.indexOf("\\]", start);
  if (end === -1) throw new Error("An image placeholder is missing its closing \\]. No output written.");
  const alt = remaining.slice(start + "&#91;image:".length, end).trim();
  placeholders.push([remaining.slice(start, end + 2), alt]);
  remaining = remaining.slice(end + 2);
}

if (!title || !seoTitle || !slug || !metaDescription) {
  throw new Error("Missing required article metadata. No output written.");
}

if (placeholders.length !== 10) {
  throw new Error(`Expected 10 image placeholders (hero + 9 supporting); found ${placeholders.length}. No output written.`);
}

for (const filename of imageFiles) {
  if (!fs.existsSync(`public/images/blog/${filename}`)) {
    throw new Error(`Missing supporting image: ${filename}. No output written.`);
  }
}

if (!fs.existsSync("public/images/blog/pantry-ideas-under-stairs-hero.webp")) {
  throw new Error("Hero image is missing. No output written.");
}

let body = markdown
  .replace(/^# .+\n/, "")
  .replace(/^\*\*(?:SEO title|URL slug|Meta description|Primary keyword|Affiliate disclosure|Last updated):\*\*.*\n/gm, "")
  .replace(/^---\s*$/gm, "")
  .trim();

let index = 0;
body = body.replace(/&#91;image:[^\n]*?\\\]/g, (match) => {
  const alt = match
    .slice("&#91;image:".length, -2)
    .trim();

  const current = index++;

  if (current === 0) return "";

  const filename = imageFiles[current - 1];
  const safeAlt = alt
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  return `\n\n![${safeAlt}](/images/blog/${filename})\n\n`;
});

if (index !== 10) {
  throw new Error(`Expected to replace 10 image markers; replaced ${index}. No output written.`);
}
const disclosure = '<p class="affiliate-disclosure"><strong>Affiliate disclosure:</strong> This post contains affiliate links. For more information, see our <a href="/affiliate-disclosure/">Affiliate Disclosure</a> page.</p>';

const post = {
  slug,
  title,
  seoTitle,
  metaDescription,
  description: "Explore nine practical under-stairs pantry ideas for small budgets and rental homes, with measuring guidance and flexible storage options.",
  image: "/images/blog/pantry-ideas-under-stairs-hero.webp",
  imageAlt: placeholders[0][1].trim(),
  date: "REPLACE WITH ACTUAL UPDATE DATE",
  author: "REPLACE WITH ACTUAL AUTHOR NAME",
  content: `${disclosure}\n${marked.parse(body)}`,
};

const outputText = `export const blogPosts = ${JSON.stringify([post], null, 2)};\n`;
fs.writeFileSync(output, outputText);

console.log(`Created ${output}`);
console.log(`Article: ${title}`);
console.log(`Slug: ${slug}`);
console.log(`Supporting images: ${imageFiles.length}`);
console.log("Author and date are placeholders. Do not deploy until replaced.");
