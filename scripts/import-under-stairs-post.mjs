import { readFile, writeFile } from "node:fs/promises";
import { marked } from "marked";

const source =
  `${process.env.HOME}/Downloads/Under-Stairs Pantry Ideas — Final Edit (Findable Home).md`;

const target = "src/data/blogData.js";

const markdown = await readFile(source, "utf8");
const existing = await readFile(target, "utf8");

if (!existing.includes("export const blogPosts = [];")) {
  throw new Error(
    "blogData.js is no longer empty. Stopped to protect existing posts."
  );
}

const metadataEnd = markdown.indexOf("\n---\n");

if (metadataEnd === -1) {
  throw new Error("Could not find the article metadata separator.");
}

let body = markdown.slice(metadataEnd + 5);

const imagePaths = [
  "/images/blog/under-stairs-pantry-ideas.webp",
  "/images/blog/under-stair-pantry-stepped-shelving-diagram.webp",
  "/images/blog/open-bin-vs-airtight-container-pantry-diagram.webp",
];

const imageAlts = [
  "Under-stairs pantry with wooden shelves, baskets, food containers, and warm lighting",
  "Stepped pantry shelving diagram showing different shelf heights beneath a staircase",
  "Comparison of an open snack bin and an airtight container for pantry storage",
];

let imageIndex = 0;

body = body.replace(/&#91;image:\s*(.*?)\\\]/gs, () => {
  const index = imageIndex++;

  if (index === 0) return "";

  if (index >= imagePaths.length) {
    throw new Error("More image placeholders were found than expected.");
  }

  return `<figure class="my-8"><img src="${imagePaths[index]}" alt="${imageAlts[index]}" loading="lazy" class="w-full rounded-xl" /><figcaption class="text-sm text-center text-base-content/70 mt-2">${imageAlts[index]}</figcaption></figure>`;
});

if (imageIndex !== 3) {
  throw new Error(`Expected 3 image placeholders; found ${imageIndex}.`);
}

const html = await marked.parse(body);

const post = {
  slug: "under-stairs-pantry-ideas",
  title: "9 Under-Stairs Pantry Ideas on a Budget (Renter-Friendly Options Included)",
  seoTitle: "9 Under-Stairs Pantry Ideas on a Budget (Renter-Friendly)",
  metaDescription: "Explore 9 budget-friendly under-stairs pantry ideas, including renter-friendly storage and closet conversions. Measure first and buy only what you need.",
  description: "Explore practical, budget-friendly ways to turn awkward under-stairs space into useful pantry storage, including renter-friendly options.",
  image: imagePaths[0],
  imageAlt: imageAlts[0],
  date: "October 22, 2026",
  author: "Findable Home",
  content: html,
};

await writeFile(
  target,
  `export const blogPosts = ${JSON.stringify([post], null, 2)};\n`
);

console.log("Article added to src/data/blogData.js");
console.log(`Slug: /blog/${post.slug}`);
console.log(`Image placeholders processed: ${imageIndex}`);
console.log("Affiliate links are preserved from the Markdown source.");
