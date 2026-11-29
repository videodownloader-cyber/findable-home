import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { blogPosts } from "../src/data/blogData.js";

const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith("--"));
if (!source) throw new Error("Provide the Markdown draft path.");

const draftPath = path.resolve(source);
const outputPath = path.resolve("src/data/blogData.js");
if (!fs.existsSync(draftPath)) throw new Error("Draft file not found.");

const markdown = fs.readFileSync(draftPath, "utf8");
const match = markdown.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
if (!match) throw new Error("YAML front matter not found.");

const frontMatter = match[1];
let body = match[2];

function field(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const value = frontMatter.match(new RegExp(`^${escaped}:\\s*(.*)$`, "m"))?.[1]?.trim();
  return value?.replace(/^["']|["']$/g, "") ?? "";
}

const title = field("title");
const slug = field("slug").replace(/^\/blog\//, "").replace(/\/$/, "");
const metaDescription = field("meta_description");
const author = field("author");
const published = field("date_published");
const updated = field("date_modified");

if (!title || !slug || !metaDescription || !author || !published || !updated) {
  throw new Error("A required front matter field is missing.");
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  throw new Error(`Invalid slug: ${slug}`);
}
if (blogPosts.some((post) => post.slug === slug)) {
  throw new Error(`Article "${slug}" already exists. Nothing written.`);
}

const disclosureText = frontMatter.match(/^\*\*Affiliate disclosure:\*\*\s*(.+)$/m)?.[1]?.trim();
if (!disclosureText) throw new Error("Affiliate disclosure not found in front matter.");

const disclosureBody = disclosureText.replace(
  /Affiliate Disclosure page\.?$/,
  '<a href="/affiliate-disclosure/">Affiliate Disclosure</a> page.'
);
const disclosure = `<p class="affiliate-disclosure"><strong>Affiliate disclosure:</strong> ${disclosureBody}</p>`;

const articleDir = path.resolve("public/images/blog", slug);
const manifestPath = path.join(articleDir, "images.json");
if (!fs.existsSync(manifestPath)) throw new Error("Image manifest not found.");

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const imageFiles = [manifest.featured, ...manifest.supporting];
if (imageFiles.length !== 4) throw new Error("Expected one featured image and three supporting images.");

for (const filename of imageFiles) {
  if (
    typeof filename !== "string" ||
    path.basename(filename) !== filename ||
    !filename.endsWith(".webp") ||
    !fs.existsSync(path.join(articleDir, filename))
  ) {
    throw new Error(`Invalid or missing image: ${filename}`);
  }
}

const imagePattern = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const images = [...body.matchAll(imagePattern)];
if (images.length !== imageFiles.length) {
  throw new Error(`Expected ${imageFiles.length} Markdown images; found ${images.length}.`);
}

const imagePrefix = `/images/blog/${slug}/`;
let imageIndex = 0;

body = body.replace(imagePattern, (_, alt) => {
  const filename = imageFiles[imageIndex];
  const imageUrl = `${imagePrefix}${filename}`;
  const html = imageIndex === 0
    ? ""
    : `<p class="article-image"><a href="${imageUrl}" target="_blank" rel="noopener noreferrer"><img src="${imageUrl}" alt="${alt.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" loading="lazy" decoding="async" /></a></p>`;
  imageIndex++;
  return html;
});

body = body.replace(/^\s*#\s+[^\n]+\n+/, "").trim();

const displayDate = new Date(`${updated}T00:00:00Z`).toLocaleDateString(
  "en-US",
  { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
);

const post = {
  slug,
  title,
  seoTitle: field("seo_title") || title,
  metaDescription,
  description: metaDescription,
  image: `${imagePrefix}${manifest.featured}`,
  imageAlt: images[0][1].trim(),
  authorImage: "/images/authors/carolina-wilson.webp",
  datePublished: published,
  dateModified: updated,
  date: displayDate,
  author,
  content: `${disclosure}\n${marked.parse(body)}`,
};

const existingSource = fs.readFileSync(outputPath, "utf8");
if (!/export\s+const\s+blogPosts\s*=\s*\[[\s\S]*\];\s*$/.test(existingSource)) {
  throw new Error("Could not safely identify the blogPosts array.");
}

const updatedSource = existingSource.replace(
  /\];\s*$/,
  `,\n${JSON.stringify(post, null, 2)}\n];\n`
);

console.log("IMPORT CHECK PASSED — no files changed.");
console.log(`Title: ${title}`);
console.log(`Slug: ${slug}`);
console.log(`Author: ${author}`);
console.log(`Published: ${published}`);
console.log(`Images: ${imageFiles.length} verified`);
console.log("Affiliate disclosure: preserved once");
console.log("Existing articles: unchanged");

if (!args.includes("--dry-run")) {
  fs.writeFileSync(outputPath, updatedSource, "utf8");
  console.log("Article imported into src/data/blogData.js.");
}
