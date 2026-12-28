import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { serve, write } from './fixtures/static-site.mjs';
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
  const archive = await buildBlogSite(
    path.join(tmp, 'archive'),
    '/4.2/',
    'Archive',
    {
      archive: true,
    },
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
  const archiveOrigin = await serve(t, [
    ['/4.2/', archive],
    ['/next/', d],
  ]);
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
        await page.goto(origin + '/4.2' + index + 'old');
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

    const feed = '/rss/blog-rss' + (prefix ? '-zh' : '') + '.xml';
    await write(
      a,
      feed,
      `<rss><channel><item><title>Root ${lang}</title><guid>${index}old</guid></item></channel></rss>`,
    );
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
          await badge
            .getByText(override ? 'Root ' + lang : lang + '-new')
            .waitFor();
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

  // Publish D at root without rebuilding or changing the original D mount.
  await t.test(
    'both mounts serve their own articles when Root catches up',
    async (t) => {
      const published = await buildBlogSite(
        path.join(tmp, 'published'),
        '/',
        'D',
      );
      const origin = await serve(t, [
        ['/next/', d],
        ['/', published],
      ]);
      for (const [lang, prefix] of locales) {
        for (const mount of ['', '/next']) {
          const article = origin + mount + prefix + '/blog/new';
          const response = await fetch(article, { redirect: 'error' });
          assert.equal(response.status, 200);
          assert.ok((await response.text()).includes(`Body D ${lang} new`));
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
    },
  );
});
