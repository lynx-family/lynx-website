import { useLang, usePage } from '@rspress/core/runtime';
import { getLatestBlogIndexPath } from '../../lib/utils';
import { LlmsContainer, LlmsCopyButton, LlmsViewOptions } from '@theme';
import { BlogAvatar, showBlogAuthors } from '../blog-avatar';
import styles from './index.module.less';

export function BlogHeader() {
  const lang = useLang();
  const { page } = usePage();
  const authors = (page.frontmatter?.authors as string[]) ?? [];
  const blogIndexPath = getLatestBlogIndexPath(lang);
  const date = page.frontmatter?.date
    ? new Date(page.frontmatter.date as string)
    : undefined;

  const formattedDate = date
    ? new Intl.DateTimeFormat(lang, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        // Frontmatter dates are calendar days parsed as UTC midnight; keep
        // them from shifting a day in time zones west of UTC.
        timeZone: 'UTC',
      }).format(date)
    : undefined;

  return (
    <>
      <a href={blogIndexPath} className={styles.backLink}>
        ← {lang === 'zh' ? '所有文章' : 'All Posts'}
      </a>
      <div
        className={
          showBlogAuthors
            ? styles.blogHeader
            : `${styles.blogHeader} ${styles.noAuthors}`
        }
      >
        {formattedDate && <span className={styles.date}>{formattedDate}</span>}
        {showBlogAuthors && (
          <BlogAvatar list={authors} className={styles.avatars} />
        )}
        {process.env.ENABLE_LLMS_UI && (
          <LlmsContainer>
            <LlmsCopyButton />
            <LlmsViewOptions />
          </LlmsContainer>
        )}
      </div>
    </>
  );
}
