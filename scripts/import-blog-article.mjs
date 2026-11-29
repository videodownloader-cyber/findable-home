import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { blogPosts } from "../src/data/blogData.js";

const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith("--"));

function option(name) {
  return args.find((arg) => arg.startsWith(`--${name}=`))
    ?.slice(name.length + 3);
}

if (!source) {
  throw new Error(
    'Usage: node scripts/import-blog-article.mjs "draft.md" --published=YYYY-MM-DD --updated=YYYY-MM-DD --author="Author Name"'
  );
}

const published = option("published");
const updated = option("updated");
const author = option("author");

if (!published || !updated || !author) {
  throw new Error("Published date, updated date, and author are required.");
}

const validDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

if (!validDate(published) || !validDate(updated)) {
  throw new Error("Dates must be valid YYYY-MM-DD dates.");
}

const draftPath = path.resolve(source);
const outputPath = path.resolve("src/data/blogData.js");

if (!fs.existsSync(draftPath)) {
  throw new Error(`Article draft not found: ${draftPath}`);
}

const markdown = fs.readFileSync(draftPath, "utf8");

function getMeta(label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return markdown.match(
    new RegExp(`^\\*\\*${escaped}:\\*\\*\\s*(.+)$`, "m")
  )?.[1]?.trim() ?? "";
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const title = markdown.match(/^# (.+)$/m)?.[1]?.trim();
const seoTitle = getMeta("SEO title");
const slug = getMeta("URL slug").replace(/^\/blog\//, "").replace(/\/$/, "");
const metaDescription = getMeta("Meta description");
const primaryKeyword = getMeta("Primary keyword");

if (!title || !seoTitle || !slug || !metaDescription || !primaryKeyword) {
  throw new Error("Required article metadata is missing.");
}

if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  throw new Error(`Invalid article slug: ${slug}`);
}

if (blogPosts.some((post) => post.slug === slug)) {
  throw new Error(`An article with slug "${slug}" already exists. Nothing written.`);
}

const articleDir = path.resolve("public/images/blog", slug);
const manifestPath = path.join(articleDir, "images.json");

if (!fs.existsSync(manifestPath)) {
  throw new Error(`Image manifest not found: ${manifestPath}`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

if (
  typeof manifest.featured !== "string" ||
  !Array.isArray(manifest.supporting)
) {
  throw new Error("Invalid images.json manifest.");
}

const imageFiles = [manifest.featured, ...manifest.supporting];

for (const filename of imageFiles) {
  if (
    typeof filename !== "string" ||
    path.basename(filename) !== filename ||
    !filename.endsWith(".webp")
  ) {
    throw new Error(`Invalid image filename in manifest: ${filename}`);
  }

  if (!fs.existsSync(path.join(articleDir, filename))) {
    throw new Error(`Missing article image: ${filename}`);
  }
}

const placeholderPattern = /&#91;image:([^\n]*?)\\\]/g;
const placeholders = [...markdown.matchAll(placeholderPattern)];

if (placeholders.length !== imageFiles.length) {
  throw new Error(
    `Found ${placeholders.length} image placeholders but the manifest contains ${imageFiles.length} images. Nothing written.`
  );
}

const imagePrefix = `/images/blog/${slug}/`;
let imageIndex = 0;

let body = markdown
  .replace(/^# .+\n/, "")
  .replace(
    /^\*\*(?:SEO title|URL slug|Meta description|Primary keyword|Secondary keyword|Affiliate disclosure|Last updated|Published date|Updated date):\*\*.*\n/gm,
    ""
  )
  .replace(/^---\s*$/gm, "")
  .replace(placeholderPattern, () => {
    const filename = imageFiles[imageIndex];
    const alt = placeholders[imageIndex][1].trim();
    const imagePath = `${imagePrefix}${filename}`;
    imageIndex++;

    if (imageIndex === 1) return "";

    return `\n\n<img src="${imagePath}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />\n\n`;
  })
  .trim();

if (imageIndex !== imageFiles.length) {
  throw new Error("Not all image placeholders were processed. Nothing written.");
}

const disclosure =
  '<p class="affiliate-disclosure"><strong>Affiliate disclosure:</strong> This post contains affiliate links. For more information, see our <a href="/affiliate-disclosure/">Affiliate Disclosure</a> page.</p>';

const displayDate = new Date(`${updated}T00:00:00Z`).toLocaleDateString(
  "en-US",
  { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
);

const post = {
  slug,
  title,
  seoTitle,
  metaDescription,
  description: metaDescription,
  image: `${imagePrefix}${manifest.featured}`,
  imageAlt: placeholders[0][1].trim(),
  authorImage: "/images/authors/carolina-wilson.webp",
  datePublished: published,
  dateModified: updated,
  date: displayDate,
  author,
  content: `${disclosure}\n${marked.parse(body)}`,
};

const existingSource = fs.readFileSync(outputPath, "utf8");

if (!/export\s+const\s+blogPosts\s*=\s*\[[\s\S]*\];\s*$/.test(existingSource)) {
  throw new Error("Could not safely identify the blogPosts array. Nothing written.");
}

const updatedSource = existingSource.replace(
  /\];\s*$/,
  `,\n${JSON.stringify(post, null, 2)}\n];\n`
);

if (args.includes("--dry-run")) {
  console.log("DRY RUN PASSED — no files were changed.");
} else {
  fs.writeFileSync(outputPath, updatedSource, "utf8");
  console.log("Article imported successfully.");
}
console.log(`Title: ${title}`);
console.log(`Slug: ${slug}`);
console.log(`Author: ${author}`);
console.log(`Published: ${published}`);
console.log(`Updated: ${updated}`);
console.log(`Images: ${imageFiles.length}`);
console.log("Existing articles preserved.");
