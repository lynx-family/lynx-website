import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { serve } from './fixtures/static-site.mjs';
import { buildBlogSite, locales } from './fixtures/blog-site.mjs';

function trackDocuments(page) {
  const documents = [];
  page.on('response', (response) => {
    const request = response.request();
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      documents.push([response.url(), response.status()]);
    }
  });
  return documents;
}

async function cardPaths(page) {
  const cards = page.locator('[data-tilt-card]');
  await cards.first().waitFor();
  return cards.evaluateAll((nodes) => nodes.map((node) => node.pathname));
}

async function readMetadata(page, html) {
  return page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const values = (selector, attr) =>
      Array.from(doc.querySelectorAll(selector), (node) =>
        node.getAttribute(attr),
      );
    return {
      feeds: values(
        'link[rel="alternate"][type="application/rss+xml"]',
        'href',
      ),
      og: values('meta[property="og:image"]', 'content'),
      twitter: values('meta[name="twitter:image"]', 'content'),
      canonical: values('link[rel="canonical"]', 'href'),
      ogUrl: values('meta[property="og:url"]', 'content'),
    };
  }, html);
}

async function checkPng(png) {
  assert.equal(png.status, 200, png.url);
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal(
    Buffer.from(await png.arrayBuffer())
      .subarray(0, 8)
      .toString('hex'),
    '89504e470d0a1a0a',
  );
}

// Read the shipped HTML before hydration, as feed readers and crawlers do.
async function checkPublication(
  page,
  origin,
  mount,
  revision,
  lang,
  prefix,
  { feedMount = mount, declaredHome = '' } = {},
) {
  const index = prefix + '/blog/';
  const publicBase = 'https://lynxjs.org' + mount;
  const feed = '/rss/blog-rss' + (prefix ? '-zh' : '') + '.xml';
  const feedBase = 'https://lynxjs.org' + feedMount;
  const latest = revision === 'D' ? 'new' : 'old';
  const get = async (path) => {
    const response = await fetch(origin + mount + path, { redirect: 'error' });
    assert.equal(response.status, 200, response.url);
    return response;
  };
  const xml = await (await get(feed)).text();
  const items = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return Array.from(doc.querySelectorAll('item'), (item) => ({
      guid: item.querySelector('guid')?.textContent,
      link: item.querySelector('link')?.textContent,
    }));
  }, xml);
  const slugs = [
    ...(revision === 'D' ? ['new'] : []),
    'old',
    'why',
    'lynxtron',
    ...(lang === 'en' ? ['english-only'] : []),
  ];
  assert.deepEqual(
    items,
    slugs.map((slug) => ({
      guid: index + slug,
      link: feedBase + index + slug,
    })),
  );

  for (const slug of ['index', latest]) {
    const html = await (
      await get(index + (slug === 'index' ? 'index.html' : slug))
    ).text();
    const metadata = await readMetadata(page, html);
    const image =
      slug === 'index'
        ? `/og/covers/${lang}/guide.png`
        : `/og/blog/${lang}/${slug}.png`;
    const declaredUrl =
      'https://lynxjs.org' +
      declaredHome +
      index +
      (slug === 'index' ? '' : slug);
    assert.deepEqual(metadata, {
      feeds: [feedBase + feed],
      og: [publicBase + image],
      twitter: [publicBase + image],
      canonical: [declaredUrl],
      ogUrl: [declaredUrl],
    });
    if (slug === 'index' && feedMount !== mount) {
      const discovery = new URL(metadata.feeds[0]);
      const response = await fetch(origin + discovery.pathname, {
        redirect: 'error',
      });
      assert.equal(response.status, 200, response.url);
      assert.match(await response.text(), /<rss\b/);
    }
    if (slug !== 'index')
      assert.ok(html.includes(`Body ${revision} ${lang} ${slug}`));
    await checkPng(await get(image));
  }
}

test('Blog navigation across builds', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'blog-navigation-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const a = await buildBlogSite(path.join(tmp, 'a'), '/', 'A');
  const d = await buildBlogSite(path.join(tmp, 'd'), '/next/', 'D');
  const delegated = await buildBlogSite(
    path.join(tmp, 'delegated'),
    '/next/',
    'D',
    {
      delegate: true,
    },
  );
  const stable = await buildBlogSite(path.join(tmp, 'stable'), '/', 'Stable', {
    release: true,
  });
  const archive = await buildBlogSite(
    path.join(tmp, 'archive'),
    '/4.2/',
    'Archive',
    {
      release: true,
      invalidImageRoute: '/blog/why',
    },
  );
  const archiveToRoot = await buildBlogSite(
    path.join(tmp, 'archive-to-root'),
    '/4.2/',
    'Archive',
    { release: true, delegate: true },
  );
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  t.after(() => browser.close());

  const standalone = await serve(t, [
    ['/next/', d],
    ['/', a],
  ]);
  const delegatedOrigin = await serve(t, [
    ['/next/', delegated],
    ['/', a],
  ]);
  const stableOrigin = await serve(t, [
    ['/next/', d],
    ['/', stable],
  ]);
  const archiveToRootOrigin = await serve(t, [
    ['/4.2/', archiveToRoot],
    ['/', a],
  ]);
  const archiveOrigin = await serve(t, [
    ['/4.2/', archive],
    ['/next/', d],
  ]);
  await t.test(
    'an invalid host image leaves the article readable without image tags',
    async (t) => {
      const page = await browser.newPage();
      t.after(() => page.close());
      const response = await page.goto(archiveOrigin + '/4.2/blog/why');
      assert.equal(response.status(), 200);
      const html = await response.text();
      assert.ok(html.includes('Body Archive en why'));
      const metadata = await readMetadata(page, html);
      assert.deepEqual(metadata.og, []);
      assert.deepEqual(metadata.twitter, []);
      assert.deepEqual(metadata.canonical, ['https://lynxjs.org/4.2/blog/why']);
      // A client transition must also clear the previous article's image.
      await page.goto(archiveOrigin + '/4.2/zh/blog/why');
      const images = page.locator(
        'head meta[property="og:image"], head meta[name="twitter:image"]',
      );
      assert.equal(await images.count(), 2);
      await page
        .locator('a[rel="alternate"][lang="en"]')
        .first()
        .evaluate((link) => link.click());
      await page.getByText('Body Archive en why').waitFor();
      await images.first().waitFor({ state: 'detached' });
    },
  );

  await t.test(
    'a non-blog cover keeps its host URL on a different mount',
    async (t) => {
      const page = await browser.newPage();
      t.after(() => page.close());
      const html = await (await fetch(standalone + '/next/zh/')).text();
      const metadata = await readMetadata(page, html);
      assert.deepEqual(metadata.og, [
        'https://lynxjs.org/og/covers/zh/guide.png',
      ]);
    },
  );
  for (const [lang, prefix] of locales) {
    const index = prefix + '/blog/';
    const local = '/next' + index;
    const other = prefix ? 'en' : 'zh';
    const alternateSelector = 'a[rel="alternate"][lang="' + other + '"]';
    const backName = prefix ? '所有文章' : 'All Posts';
    await t.test(
      `archive translations stay local and All Posts opens the maintained list (${lang})`,
      async (t) => {
        const origin = archiveOrigin;
        const page = await browser.newPage();
        t.after(() => page.close());
        const article = await page.goto(origin + '/4.2' + index + 'old');
        const metadata = await readMetadata(page, await article.text());
        const image = `/4.2/og/blog/${lang}/old.png`;
        assert.deepEqual(metadata.og, ['https://lynxjs.org' + image]);
        assert.deepEqual(metadata.twitter, metadata.og);
        await checkPng(await fetch(origin + image, { redirect: 'error' }));
        await page.getByText(`Body Archive ${lang} old`).waitFor();
        const translated = '/4.2' + (prefix ? '' : '/zh') + '/blog/old';
        const alternate = page.locator(alternateSelector).first();
        assert.equal(await alternate.getAttribute('href'), translated);
        const back = page.getByRole('link', { name: backName });
        assert.equal(await back.getAttribute('href'), local);
        await alternate.evaluate((link) => link.click());
        await page.waitForURL(origin + translated);
        await page.getByText(`Body Archive ${other} old`).waitFor();
        await page.goto(origin + '/4.2' + index + 'old');
        await back.click();
        await page.waitForURL(origin + local);
        await page
          .locator('[data-tilt-card][href="' + local + 'new"]')
          .waitFor();
      },
    );

    await t.test(
      `local feeds and share images before Root catches up (${lang})`,
      async (t) => {
        const page = await browser.newPage();
        t.after(() => page.close());
        await checkPublication(page, standalone, '', 'A', lang, prefix);
        await checkPublication(page, standalone, '/next', 'D', lang, prefix);
        await checkPublication(
          page,
          delegatedOrigin,
          '/next',
          'D',
          lang,
          prefix,
        );
      },
    );
    await t.test(
      `release XML and images stay local while discovery and item links follow Blog Home (${lang})`,
      async (t) => {
        const page = await browser.newPage();
        t.after(() => page.close());
        for (const [origin, revision, mount, feedMount] of [
          [stableOrigin, 'Stable', '', '/next'],
          [archiveOrigin, 'Archive', '/4.2', '/next'],
          [archiveToRootOrigin, 'Archive', '/4.2', ''],
        ]) {
          await checkPublication(page, origin, mount, revision, lang, prefix, {
            feedMount,
            declaredHome: mount,
          });
        }
      },
    );
    const feed = '/rss/blog-rss' + (prefix ? '-zh' : '') + '.xml';
    assert.equal((await fetch(standalone + index + 'new')).status, 404);
    await t.test(
      `delegated Mainline pins stay local without fetching RSS (${lang})`,
      async (t) => {
        const page = await browser.newPage();
        t.after(() => page.close());
        const feeds = [];
        page.on('request', (request) => {
          if (request.url().includes('/rss/')) feeds.push(request.url());
        });
        await page.goto(delegatedOrigin + '/next' + prefix + '/lynxtron/');
        await page.locator('.rp-home-hero__badge[role="link"]').click();
        await page.waitForURL(delegatedOrigin + local + 'lynxtron');
        await page.getByText(`Body D ${lang} lynxtron`).waitFor();
        assert.deepEqual(feeds, []);
      },
    );

    for (const [mode, origin] of [
      ['local', standalone],
      ['delegated', delegatedOrigin],
    ]) {
      const override = mode === 'delegated';
      const home = origin + '/next' + prefix + '/';
      await t.test(
        `${mode} latest badge and fixed CTA (${lang})`,
        async (t) => {
          const page = await browser.newPage();
          t.after(() => page.close());
          const badge = page.locator('.rp-home-hero__badge');
          const requests = [];
          const documents = trackDocuments(page);
          page.on('request', (request) => {
            if (request.url().includes('/rss/')) requests.push(request.url());
          });
          await page.goto(origin + prefix + '/');
          await badge.getByText(lang + '-old').waitFor();
          await page.goto(home);
          await badge.getByText(lang + (override ? '-old' : '-new')).waitFor();
          assert.deepEqual(requests, override ? [origin + feed] : []);
          documents.length = 0;
          await badge.click();
          await page.waitForURL(
            origin + (override ? index + 'old' : local + 'new'),
          );
          await page
            .getByText(override ? `Body A ${lang} old` : `Body D ${lang} new`)
            .waitFor();

          assert.deepEqual(
            documents,
            override ? [[origin + index + 'old', 200]] : [],
          );

          await page.goto(home);
          const why = page.getByText('Why Lynx', { exact: true }).first();
          assert.equal(await why.getAttribute('href'), local + 'why');
          await why.click();
          await page.waitForURL(origin + local + 'why');
          await page.getByText(`Body D ${lang} why`).waitFor();

          if (override) {
            await page.route(origin + feed, (route) =>
              route.fulfill({ status: 503 }),
            );
            await page.goto(home);
            await badge
              .getByText(prefix ? '阅读最新博客' : 'Read the Latest Blog')
              .waitFor();
            await badge.click();
            await page.waitForURL(origin + index);
            assert.ok((await cardPaths(page)).includes(index + 'old'));
          }
        },
      );

      await t.test(
        `${mode} navbar opens the correct list (${lang})`,
        async (t) => {
          const page = await browser.newPage();
          t.after(() => page.close());
          await page.goto(home);
          const nav = page
            .locator('a.rp-nav-menu__item__container[href*="/blog"]')
            .first();
          const entry = override ? index : local;
          assert.equal(await nav.getAttribute('href'), entry);
          const documents = trackDocuments(page);
          await nav.click();
          await page.waitForURL(origin + entry);
          assert.deepEqual(documents, override ? [[origin + index, 200]] : []);
          const hrefs = await cardPaths(page);
          assert.ok(hrefs.includes(entry + 'old'));
          assert.equal(hrefs.includes(entry + 'new'), !override);
        },
      );

      await t.test(
        `${mode} navigation: cards, translations and All Posts (${lang})`,
        async (t) => {
          const context = await browser.newContext();
          t.after(() => context.close());
          const page = await context.newPage();
          await page.goto(origin + local);
          const cards = page.locator('[data-tilt-card]');
          const hrefs = await cardPaths(page);
          const alternate = await page
            .locator(alternateSelector)
            .first()
            .getAttribute('href');
          assert.equal(
            alternate.replace(/\/$/, ''),
            prefix ? '/next/blog' : '/next/zh/blog',
          );
          assert.equal(
            hrefs.includes('/next/blog/english-only'),
            lang === 'en',
          );
          assert.ok(!hrefs.includes('/next/zh/blog/english-only'));
          assert.ok(!hrefs.includes(local + 'hidden'));
          const card = cards.first();
          assert.equal(await card.getAttribute('href'), local + 'new');
          const response = await fetch(origin + local + 'new', {
            redirect: 'error',
          });
          assert.equal(response.status, 200);
          assert.ok((await response.text()).includes(`Body D ${lang} new`));
          const tab = await context.newPage();
          await tab.goto(origin + (await card.getAttribute('href')));
          await tab.getByText(`Body D ${lang} new`).waitFor();
          await tab.close();
          const documents = trackDocuments(page);
          await card.click();
          await page.getByText(`Body D ${lang} new`).waitFor();
          assert.deepEqual(documents, [[origin + local + 'new', 200]]);
          const back = page.getByRole('link', { name: backName });
          assert.equal(await back.getAttribute('href'), local);
          await back.click();
          await page.waitForURL(origin + local);
        },
      );
    }
  }

  await t.test(
    'a localized index can advertise a feed before its first visible post',
    async (t) => {
      const dir = await buildBlogSite(
        path.join(tmp, 'empty-zh'),
        '/next/',
        'A',
        { hiddenLocale: 'zh' },
      );
      const origin = await serve(t, [['/next/', dir]]);
      const page = await browser.newPage();
      t.after(() => page.close());
      for (const [lang, prefix] of locales) {
        await page.goto(origin + '/next' + prefix + '/blog/');
        const discovery = await page
          .locator('head link[type="application/rss+xml"]')
          .getAttribute('href');
        const feed = new URL(discovery);
        assert.equal(
          feed.pathname,
          '/next/rss/blog-rss' + (prefix ? '-zh' : '') + '.xml',
        );
        const res = await fetch(origin + feed.pathname, { redirect: 'error' });
        assert.equal(res.status, 200, feed.pathname);
        const channel = await page.evaluate(
          (xml) => {
            const doc = new DOMParser().parseFromString(xml, 'application/xml');
            return {
              version: doc.documentElement.getAttribute('version'),
              language: doc.querySelector('rss > channel > language')
                ?.textContent,
              title: doc.querySelector('rss > channel > title')?.textContent,
              items: [
                ...doc.querySelectorAll('rss > channel > item > title'),
              ].map((n) => n.textContent),
            };
          },
          await res.text(),
        );
        assert.deepEqual(
          channel,
          lang === 'zh'
            ? {
                version: '2.0',
                language: 'zh-CN',
                title: 'Lynx 博客',
                items: [],
              }
            : {
                version: '2.0',
                language: 'en',
                title: 'Lynx Blog',
                items: ['en-old', 'en-why', 'en-lynxtron', 'en-english-only'],
              },
        );
      }
    },
  );

  // Publish D at root without rebuilding or changing the original D mount.
  await t.test(
    'Root can publish and roll back without changing the original Next build',
    async (t) => {
      const published = await buildBlogSite(
        path.join(tmp, 'published'),
        '/',
        'D',
      );
      const mounts = [
        ['/next/', d],
        ['/', published],
      ];
      const origin = await serve(t, mounts);
      const probe = await browser.newPage();
      t.after(() => probe.close());
      for (const [lang, prefix] of locales) {
        for (const mount of ['', '/next']) {
          const article = origin + mount + prefix + '/blog/new';
          await checkPublication(probe, origin, mount, 'D', lang, prefix);
          const page = await browser.newPage();
          await page.goto(origin + mount + prefix + '/');
          await page
            .locator('.rp-home-hero__badge')
            .getByText(lang + '-new')
            .click();
          await page.waitForURL(article);
          await page.close();
        }
      }
      mounts[1][1] = a;
      for (const [lang, prefix] of locales) {
        await checkPublication(probe, origin, '', 'A', lang, prefix);
        await checkPublication(probe, origin, '/next', 'D', lang, prefix);
        assert.equal((await fetch(origin + prefix + '/blog/new')).status, 404);
      }
    },
  );
});
