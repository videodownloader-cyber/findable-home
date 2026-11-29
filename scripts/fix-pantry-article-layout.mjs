import fs from "node:fs";
import { blogPosts } from "../src/data/blogData.js";

const slug = "pantry-organization-categories";
const post = blogPosts.find((item) => item.slug === slug);

if (!post) throw new Error("Article not found.");

let content = post.content;

const tocPattern = /<p><strong>In this guide<\/strong><\/p>\n<ul>([\s\S]*?)<\/ul>/;

if (!tocPattern.test(content)) throw new Error("TOC block not found.");

content = content.replace(
  tocPattern,
  '<nav class="article-toc" aria-label="In this guide">\n<p class="article-toc-title">In this guide</p>\n<ul>$1</ul>\n</nav>'
);

let captionCount = 0;

content = content.replace(
  /<p class="article-image">([\s\S]*?)<\/p><p><em>([\s\S]*?)<\/em><\/p>/g,
  (_, image, caption) => {
    captionCount++;
    return `<figure class="article-figure">${image}<figcaption>${caption}</figcaption></figure>`;
  }
);

if (captionCount !== 3) {
  throw new Error(`Expected 3 image captions; found ${captionCount}.`);
}

content = content.replace(/<h([2-3])>(.*?)<\/h\1>/g, (_, level, heading) => {
  const plain = heading
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "and")
    .replace(/&#39;|&quot;/g, "")
    .replace(/&[^;]+;/g, "");

  const id = plain
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `<h${level} id="${id}">${heading}</h${level}>`;
});

const sourcePath = "src/data/blogData.js";
const source = fs.readFileSync(sourcePath, "utf8");
const oldContent = JSON.stringify(post.content);
const newContent = JSON.stringify(content);

if (!source.includes(oldContent)) {
  throw new Error("Could not safely locate the article content.");
}

fs.writeFileSync(sourcePath, source.replace(oldContent, newContent), "utf8");

console.log("Article content updated.");
console.log("TOC navigation added.");
console.log("3 image captions converted.");
console.log("Heading anchor IDs added.");
