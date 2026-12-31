import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RspressPlugin } from '@rspress/core';
import {
  createFeed,
  getOutputInfo,
  pluginRss,
  type FeedChannel,
} from '@rspress/plugin-rss';
import { Feed } from 'feed';
import { blogFeedPath, isVisibleBlogPost } from '../../src/lib/blog-routing';
import type { SiteRole } from '../../src/lib/versioning';

const blogChannels = [
  { locale: 'en', language: 'en', title: 'Lynx Blog' },
  { locale: 'zh', language: 'zh-CN', title: 'Lynx 博客' },
];

export function pluginBlogRss(
  site: { SITE_ROLE: SiteRole; BLOG_BASE: string },
  siteOrigin: string,
): RspressPlugin {
  // Release builds keep local XML for existing subscribers, but direct new
  // subscriptions and article clicks to the maintained Blog.
  const blogHome =
    site.SITE_ROLE === 'stable' || site.SITE_ROLE === 'archive'
      ? new URL(site.BLOG_BASE + '/', siteOrigin).href
      : undefined;
  const published = new Set<string>();
  const channels = blogChannels.map(
    ({ locale, language, title }): FeedChannel => {
      const filename = path.basename(blogFeedPath(locale));
      const id = path.basename(filename, '.xml');
      return {
        id,
        test: (page) => page.lang === locale && isVisibleBlogPost(page),
        title,
        language,
        item(item, page) {
          if (!blogHome || page.frontmatter.permalink != null) return item;
          return {
            ...item,
            link: new URL(page.routePath.slice(1), blogHome).href,
          };
        },
        output: {
          publicPath: blogHome,
          type: 'rss',
          filename,
          transform(xml) {
            published.add(id);
            return xml;
          },
        },
      };
    },
  );
  const rss = pluginRss({ feed: channels });
  return {
    ...rss,
    async afterBuild(config, isProd) {
      if (!isProd) return;
      published.clear();
      await rss.afterBuild?.(config, isProd);
      // plugin-rss 2.2 only writes channels with items. Keep each index's
      // subscription usable, including when the last visible post was hidden.
      for (const channel of channels) {
        if (published.has(channel.id)) continue;
        const siteUrl = new URL(config.base ?? '/', config.siteOrigin).href;
        const output = getOutputInfo(channel, { siteUrl });
        const feed = new Feed(
          createFeed({ ...channel, link: siteUrl, output }, config),
        );
        const dir = path.resolve(config.outDir ?? 'doc_build', output.dir);
        await mkdir(dir, { recursive: true });
        await writeFile(
          path.join(dir, output.filename),
          output.getContent(feed),
        );
      }
    },
  };
}
