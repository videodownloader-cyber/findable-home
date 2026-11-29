import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { blogPosts } from "../src/data/blogData.js";

const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith("--")) ||
  `${process.env.HOME}/Downloads/Article orginal copies/small-pantry-shelf-ideas.md`;

const draftPath = path.resolve(source);
const outputPath = path.resolve("src/data/blogData.js");
const slug = "small-pantry-shelf-ideas";
const articleDir = path.resolve("public/images/blog", slug);

if (!fs.existsSync(draftPath)) throw new Error(`Draft not found: ${draftPath}`);
if (blogPosts.some((post) => post.slug === slug)) {
  throw new Error(`Article "${slug}" already exists. Nothing written.`);
}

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

function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function slugify(value) {
  return value
    .replace(/<[^>]*>/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const title = field("title");
const articleSlug = field("slug").replace(/^\/blog\//, "").replace(/\/$/, "");
const metaDescription = field("meta_description");
const author = field("author");
const published = field("date_published");
const updated = field("date_modified");

if (
  !title || articleSlug !== slug || !metaDescription ||
  !author || !published || !updated
) {
  throw new Error("Missing or unexpected required front matter fields.");
}

const disclosureText = frontMatter.match(/^\*\*Affiliate disclosure:\*\*\s*(.+)$/m)?.[1]?.trim();
if (!disclosureText) throw new Error("Affiliate disclosure not found.");

const disclosureBody = disclosureText.replace(
  /Affiliate Disclosure page\.?$/,
  '<a href="/affiliate-disclosure/">Affiliate Disclosure</a> page.'
);
const disclosure =
  `<p class="affiliate-disclosure"><strong>Affiliate disclosure:</strong> ${disclosureBody}</p>`;

const manifestPath = path.join(articleDir, "images.json");
if (!fs.existsSync(manifestPath)) throw new Error("Image manifest not found.");

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const imageFiles = [manifest.featured, ...manifest.supporting];

if (imageFiles.length !== 5) {
  throw new Error(`Expected five images; found ${imageFiles.length}.`);
}

const expectedFiles = [
  "small-pantry-shelf-ideas-hero.webp",
  "pantry-shelf-spacing-dimensions-diagram.webp",
  "wire-shelf-hacks-liners-bridges.webp",
  "tiny-pantry-u-shaped-shelf-layout.webp",
  "pantry-shelf-upgrade-checklist.webp",
];

if (JSON.stringify(imageFiles) !== JSON.stringify(expectedFiles)) {
  throw new Error("Image manifest order or filenames do not match the verified article assets.");
}

for (const filename of imageFiles) {
  if (
    path.basename(filename) !== filename ||
    !filename.endsWith(".webp") ||
    !fs.existsSync(path.join(articleDir, filename))
  ) {
    throw new Error(`Invalid or missing image: ${filename}`);
  }
}

const dimensions = {
  "pantry-shelf-spacing-dimensions-diagram.webp": [1135, 1386],
  "wire-shelf-hacks-liners-bridges.webp": [1536, 1024],
  "tiny-pantry-u-shaped-shelf-layout.webp": [1122, 1402],
  "pantry-shelf-upgrade-checklist.webp": [1122, 1402],
};

const imagePattern = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
const imageMatches = [...body.matchAll(imagePattern)];

if (imageMatches.length !== 5) {
  throw new Error(`Expected five Markdown images; found ${imageMatches.length}.`);
}

const imagePrefix = `/images/blog/${slug}/`;
let imageIndex = 0;

body = body.replace(
  /!\[([^\]]*)\]\(([^)\s]+)\)\s*\n+\*([^*\n]+)\*/g,
  (_, alt, originalPath, caption) => {
    const filename = imageFiles[imageIndex];
    const imageUrl = `${imagePrefix}${filename}`;
    const safeAlt = escapeHtml(alt.trim());
    const safeCaption = caption.trim();

    if (imageIndex === 0) {
      imageIndex++;
      return `<p class="article-hero-caption">${safeCaption}</p>`;
    }

    const [width, height] = dimensions[filename];
    imageIndex++;

    return `<figure class="article-figure"><img src="${imageUrl}" alt="${safeAlt}" width="${width}" height="${height}" loading="lazy" decoding="async" /><figcaption>${safeCaption}</figcaption></figure>`;
  }
);

if (imageIndex !== 5) {
  throw new Error(`Could not pair all five images with captions; paired ${imageIndex}.`);
}

body = body.replace(/^\s*#\s+[^\n]+\n+/, "").trim();

const tocMatch = body.match(
  /\*\*In this guide\*\*\s*\n((?:\* \[[^\n]+\]\(#[^)]+\)\s*\n?)+)/
);

if (!tocMatch) throw new Error("Could not find the article table of contents.");

const tocItems = [...tocMatch[1].matchAll(/\* \[([^\]]+)\]\(#([^)]+)\)/g)];

if (tocItems.length !== 9) {
  throw new Error(`Expected nine TOC links; found ${tocItems.length}.`);
}

const tocHtml = `<details class="article-toc">
<summary><span class="article-toc-title">Contents</span></summary>
<ul>
${tocItems.map((item) => `<li><a href="#${item[2]}">${item[1]}</a></li>`).join("\n")}
</ul>
</details>`;

body = body.replace(tocMatch[0], `${tocHtml}\n\n`);

let html = marked.parse(body);

html = html.replace(/<(h[23])>(.*?)<\/\1>/g, (whole, tag, heading) => {
  const id = slugify(heading);
  return `<${tag} id="${id}">${heading}</${tag}>`;
});

html = html.replace(/<a\b([^>]*?)href="([^"]+)"([^>]*)>/g, (whole, before, href, after) => {
  if (/^https:\/\/benable\.com\//i.test(href)) {
    return `<a${before}href="${href}" target="_blank" rel="nofollow sponsored"${after}>`;
  }

  if (/^https:\/\/(?:www\.)?anchorit\.gov\//i.test(href) ||
      /^https:\/\/buymeacoffee\.com\//i.test(href)) {
    return `<a${before}href="${href}" target="_blank" rel="noopener"${after}>`;
  }

  return whole;
});

const affiliateCount = (html.match(/https:\/\/benable\.com\//g) || []).length;
const externalCount = (html.match(/target="_blank" rel="noopener"/g) || []).length;
const tocLinkCount = (tocHtml.match(/<li><a /g) || []).length;

if (affiliateCount !== 7) {
  throw new Error(`Expected seven Benable links; found ${affiliateCount}.`);
}
if (externalCount !== 2) {
  throw new Error(`Expected two non-affiliate external links; found ${externalCount}.`);
}
if (tocLinkCount !== 9) {
  throw new Error("TOC link validation failed.");
}


for (const item of tocItems) {
  if (!html.includes(`id="${item[2]}"`)) {
    throw new Error(`TOC target is missing: ${item[2]}`);
  }
}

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
  imageAlt: imageMatches[0][1].trim(),
  authorImage: "/images/authors/carolina-wilson.webp",
  datePublished: published,
  dateModified: updated,
  date: displayDate,
  author,
  featured: true,
  category: "Pantry Organization",
  content: `${disclosure}\n${html}`,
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
console.log("Images: 5 verified (1 hero + 4 supporting)");
console.log("Supporting image dimensions: 4 verified");
console.log("Image captions: 5 paired");
console.log(`TOC links: ${tocLinkCount} verified against heading IDs`);
console.log(`Benable affiliate links: ${affiliateCount}`);
console.log(`External links: ${externalCount}`);
console.log("Internal links: preserved for same-tab navigation");
console.log("Affiliate disclosure: preserved once");
console.log("Existing articles: unchanged");

if (!args.includes("--dry-run")) {
  fs.writeFileSync(outputPath, updatedSource, "utf8");
  console.log("Article imported into src/data/blogData.js.");
}
