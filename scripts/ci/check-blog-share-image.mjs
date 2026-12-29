import { readFile } from 'node:fs/promises';
import path from 'node:path';

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

// Check the metadata a share crawler sees before hydration, using only files
// shipped by this build. The same asset directory is published at every mount.
export async function checkBlogShareImage(document, { siteUrl, base }, outDir) {
  const html = document.childNodes.find((node) => node.tagName === 'html');
  const head = html?.childNodes.find((node) => node.tagName === 'head');
  const meta = (head?.childNodes ?? [])
    .filter((node) => node.tagName === 'meta')
    .map((node) =>
      Object.fromEntries(node.attrs.map((a) => [a.name, a.value])),
    );
  const image = meta.filter((tag) => tag.property === 'og:image');
  const twitter = meta.filter((tag) => tag.name === 'twitter:image');
  if (
    image.length !== 1 ||
    twitter.length !== 1 ||
    !image[0].content ||
    image[0].content !== twitter[0].content
  ) {
    throw new Error(
      'expected one matching og:image and twitter:image in the head',
    );
  }
  const url = new URL(image[0].content);
  const mount = new URL(base, siteUrl);
  const assets = mount.pathname.replace(/\/$/, '') + '/og/';
  if (url.origin !== mount.origin || !url.pathname.startsWith(assets)) {
    throw new Error(
      `share image is outside ${mount.origin}${assets}: ${url.href}`,
    );
  }
  const asset = decodeURIComponent(url.pathname.slice(assets.length));
  const dir = path.resolve(outDir, 'og');
  const file = path.resolve(dir, asset);
  if (!file.startsWith(dir + path.sep) || !file.endsWith('.png')) {
    throw new Error(`expected a local PNG: ${url.href}`);
  }
  const bytes = await readFile(file);
  if (!bytes.subarray(0, pngSignature.length).equals(pngSignature)) {
    throw new Error(`invalid PNG signature: ${url.href}`);
  }
}
