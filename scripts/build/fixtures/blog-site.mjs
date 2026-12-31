import { execFile } from 'node:child_process';
import { mkdir, readFile, symlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { write } from './static-site.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
export const locales = [
  ['en', ''],
  ['zh', '/zh'],
];

export async function buildBlogSite(
  site,
  base,
  revision,
  { delegate = false, release = false, hiddenLocale, invalidImageRoute } = {},
) {
  await mkdir(site);
  await symlink(
    path.join(root, 'node_modules'),
    path.join(site, 'node_modules'),
    'junction',
  );
  await symlink(path.join(root, 'i18n.json'), path.join(site, 'i18n.json'));
  await write(
    site,
    'routes.ts',
    `
    export * from ${JSON.stringify(path.join(root, 'shared-route-config.ts'))};
    import { resolveSiteRouting } from ${JSON.stringify(path.join(root, 'src/lib/versioning'))};
    export const siteRouting = resolveSiteRouting({
      current_version: '${release ? '4.2' : 'next'}',
      versions: [
        {version_number:'next', type:'developing', docs_link:'${release ? '/next/' : '/'}'},
        {version_number:'4.2', docs_link:'${release ? base : '/4.2/'}'}
      ]
    }, ${JSON.stringify(delegate ? { blogHome: '/' } : {})});
    export const { SITE_ROLE, SITE_BASE, SITE_BASE_PREFIX, BLOG_BASE, BLOG_IS_CROSS_VERSION } = siteRouting;
  `,
  );
  await write(
    site,
    'og.ts',
    `
    import { selectOg as select, OG_BASE as sourceHome } from ${JSON.stringify(path.join(root, 'shared-og-config.ts'))};
    import { SITE_BASE_PREFIX as OG_BASE } from './routes';
    export { OG_BASE };
    export { ogAbsolute, getCover } from ${JSON.stringify(path.join(root, 'shared-og-config.ts'))};
    // Like a host adapter, select images below this host's declared home,
    // independently of the Rspress mount supplied to the theme.
    export function selectOg(pathname: string, lang: string) {
      const image = select(pathname, lang);
      if (pathname === ${JSON.stringify(invalidImageRoute)}) {
        return { ...image, imagePath: '/outside/cover.png' };
      }
      return { ...image, imagePath: OG_BASE + image.imagePath.slice(sourceHome.length) };
    }
  `,
  );
  await write(
    site,
    'rspress.config.mts',
    `
    import site from ${JSON.stringify(path.join(root, 'rspress.config.ts'))};
    import { siteRouting } from './routes';
    import { pluginBlogRss } from ${JSON.stringify(path.join(root, 'scripts/build/plugin-blog-rss.ts'))};
    export default {
      root:'docs', base:${JSON.stringify(base)}, lang:'en', llms:false,
      siteOrigin:site.siteOrigin,
      plugins:[pluginBlogRss(siteRouting, site.siteOrigin)],
      route:{cleanUrls:true, localeRedirect:'never'},
      themeDir:${JSON.stringify(path.join(root, 'theme'))},
      themeConfig:{locales:[{lang:'en',label:'English'},{lang:'zh',label:'Chinese'}]},
      builderConfig:{...site.builderConfig,resolve:{...site.builderConfig.resolve,alias:{
        ...site.builderConfig.resolve.alias,
        '@og-config$':${JSON.stringify(path.join(site, 'og.ts'))},
        '@route-config$':${JSON.stringify(path.join(site, 'routes.ts'))}
      }}}
    };`,
  );
  for (const [lang, prefix] of locales) {
    const docs = 'docs/' + lang;
    await write(
      site,
      docs + '/_nav.json',
      JSON.stringify([{ text: 'Blog', link: '/blog/index' }]),
    );
    await write(
      site,
      docs + '/index.mdx',
      `---
pageType: home
hero:
  badge: Generic
  name: Lynx
  actions:
    - text: Why Lynx
      link: ${prefix}/blog/why
---
# Home`,
    );
    await write(
      site,
      docs + '/blog/index.mdx',
      await readFile(path.join(root, docs, 'blog/index.mdx')),
    );
    await write(
      site,
      docs + '/lynxtron/index.mdx',
      `---
pageType: home
hero:
  badge: Generic
  name: Lynxtron
---
# Lynxtron`,
    );
    const posts = ['lynxtron', 'why', 'old'];
    if (revision === 'D') posts.push('new');
    if (lang === 'en') posts.unshift('english-only');
    posts.push('hidden');
    for (const [i, slug] of posts.entries()) {
      await write(
        site,
        docs + '/blog/' + slug + '.mdx',
        `---
title: ${lang}-${slug}
date: 2026-01-0${i + 1}
blog_hidden: ${lang === hiddenLocale || slug === 'hidden'}
sidebar: false
---
import { BlogHeader } from '@lynx';

<BlogHeader />

Body ${revision} ${lang} ${slug}`,
      );
    }
  }
  await promisify(execFile)(
    process.execPath,
    [
      '--import',
      'tsx',
      path.join(root, 'scripts/og/generate.ts'),
      '--docs-root',
      path.join(site, 'docs'),
    ],
    { cwd: root, timeout: 110000 },
  );
  await promisify(execFile)(
    process.execPath,
    [path.join(root, 'node_modules/@rspress/core/bin/rspress.js'), 'build'],
    { cwd: site, timeout: 110000 },
  );
  return path.join(site, 'doc_build');
}
