import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import { blogPosts } from "../src/data/blogData.js";

const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith("--")) ||
  `${process.env.HOME}/Downloads/Article orginal copies/clear-bins-for-pantry-organization.md`;
const write = args.includes("--write");

const slug = "clear-bins-for-pantry-organization";
const draftPath = path.resolve(source);
const outputPath = path.resolve("src/data/blogData.js");
const articleDir = path.resolve("public/images/blog", slug);

if (!fs.existsSync(draftPath)) throw new Error(`Draft not found: ${draftPath}`);

const existingPost = blogPosts.find((post) => post.slug === slug);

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
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function slugify(value) {
  return value.replace(/<[^>]*>/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const title = field("title");
const articleSlug = field("slug").replace(/^\/blog\//, "").replace(/\/$/, "");
const metaDescription = field("meta_description");
const author = field("author");
const published = field("date_published");
const updated = field("date_modified");

if (!title || articleSlug !== slug || !metaDescription ||
    !author || !published || !updated) {
  throw new Error("Missing or unexpected required front matter fields.");
}

const disclosureText = frontMatter.match(
  /^\*\*Affiliate disclosure:\*\*\s*(.+)$/m
)?.[1]?.trim();

if (!disclosureText) throw new Error("Affiliate disclosure not found.");

const disclosure =
  `<p class="affiliate-disclosure"><strong>Affiliate disclosure:</strong> ` +
  `This post contains affiliate links. For more information, see our ` +
  `<a href="/affiliate-disclosure/">Affiliate Disclosure</a> page.</p>`;

const manifestPath = path.join(articleDir, "images.json");
if (!fs.existsSync(manifestPath)) throw new Error("Image manifest not found.");

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const imageFiles = [manifest.featured, ...manifest.supporting];

const expectedFiles = [
  "clear-bins-for-pantry-organization-hero.webp",
  "clear-bin-shelf-fit-taper-diagram.webp",
  "clear-bin-types-by-pantry-job.webp",
  "canned-goods-organizers-comparison.webp",
  "clear-bin-buying-checklist.webp",
];

if (JSON.stringify(imageFiles) !== JSON.stringify(expectedFiles)) {
  throw new Error("Image manifest order or filenames do not match the verified assets.");
}

for (const filename of imageFiles) {
  if (path.basename(filename) !== filename ||
      !filename.endsWith(".webp") ||
      !fs.existsSync(path.join(articleDir, filename))) {
    throw new Error(`Invalid or missing image: ${filename}`);
  }
}

const dimensions = {
  "clear-bin-shelf-fit-taper-diagram.webp": [1122, 1402],
  "clear-bin-types-by-pantry-job.webp": [1536, 1024],
  "canned-goods-organizers-comparison.webp": [1536, 1024],
  "clear-bin-buying-checklist.webp": [1122, 1402],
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
    if (!filename) throw new Error("More image-caption pairs than manifest images.");

    const safeAlt = escapeHtml(alt.trim());
    const safeCaption = caption.trim();
    imageIndex++;

    if (imageIndex === 1) {
      return `<p class="article-hero-caption">${safeCaption}</p>`;
    }

    const [width, height] = dimensions[filename];
    return `<figure class="article-figure"><img src="${imagePrefix}${filename}" alt="${safeAlt}" width="${width}" height="${height}" loading="lazy" decoding="async" /><figcaption>${safeCaption}</figcaption></figure>`;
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
if (tocItems.length !== 7) {
  throw new Error(`Expected seven TOC links; found ${tocItems.length}.`);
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
  return `<${tag} id="${slugify(heading)}">${heading}</${tag}>`;
});

html = html.replace(/<a\b([^>]*?)href="([^"]+)"([^>]*)>/g,
  (whole, before, href, after) => {
    if (/^https:\/\/(?:www\.)?benable\.com\//i.test(href) ||
        /^https:\/\/link\.amazon\//i.test(href)) {
      return `<a${before}href="${href}" target="_blank" rel="nofollow sponsored"${after}>`;
    }

    if (/^https?:\/\//i.test(href)) {
      return `<a${before}href="${href}" target="_blank" rel="noopener"${after}>`;
    }

    return whole;
  }
);

const benableCount = (html.match(/https:\/\/benable\.com\//g) || []).length;
const amazonCount = (html.match(/https:\/\/link\.amazon\//g) || []).length;
const bmcCount = (html.match(/https:\/\/buymeacoffee\.com\//g) || []).length;

const researchCount = [
  "https://www.fda.gov/",
  "https://kingarthurbaking.com/",
  "https://www.americastestkitchen.com/",
].reduce((count, domain) =>
  count + (html.match(new RegExp(domain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 0
);

if (benableCount !== 6) throw new Error(`Expected six Benable links; found ${benableCount}.`);
if (amazonCount !== 7) throw new Error(`Expected seven Amazon links; found ${amazonCount}.`);
if (bmcCount !== 2) throw new Error(`Expected two Buy Me a Coffee links; found ${bmcCount}.`);
if (researchCount !== 3) throw new Error(`Expected three research links; found ${researchCount}.`);

for (const item of tocItems) {
  if (!html.includes(`id="${item[2]}"`)) {
    throw new Error(`TOC target is missing: ${item[2]}`);
  }
}

if (html.includes("/images/pantry/")) {
  throw new Error("An original image path remains in the article.");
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

let updatedSource;

if (existingPost) {
  const oldPost = JSON.stringify(existingPost, null, 2);
  const occurrences = existingSource.split(oldPost).length - 1;

  if (occurrences !== 1) {
    throw new Error(`Expected one exact existing article entry; found ${occurrences}. Nothing written.`);
  }

  updatedSource = existingSource.replace(
    oldPost,
    JSON.stringify(post, null, 2)
  );
} else {
  updatedSource = existingSource.replace(
    /\];\s*$/,
    `,\n${JSON.stringify(post, null, 2)}\n];\n`
  );
}

console.log("IMPORT VALIDATION PASSED");
console.log(`Images: ${imageIndex}/5`);
console.log(`TOC links: ${tocItems.length}/7`);
console.log(`Benable links: ${benableCount}/6`);
console.log(`Amazon affiliate links: ${amazonCount}/7`);
console.log(`Buy Me a Coffee links: ${bmcCount}/2`);
console.log(`Research links: ${researchCount}/3`);
console.log(existingPost ? "Mode: UPDATE EXISTING ARTICLE" : "Mode: ADD NEW ARTICLE");

if (write) {
  fs.writeFileSync(outputPath, updatedSource);
  console.log(existingPost
    ? "ARTICLE UPDATED in src/data/blogData.js"
    : "ARTICLE IMPORTED into src/data/blogData.js");
} else {
  console.log("DRY RUN ONLY — no files changed. Use --write to update.");
}
