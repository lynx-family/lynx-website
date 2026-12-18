export function shouldShowBlogAuthors(showAuthors = true): boolean {
  try {
    const override = process.env.LYNX_BLOG_SHOW_AUTHORS;
    if (typeof override === 'boolean') return override;
  } catch {
    // A browser build without a process.env define has no process global.
  }
  return showAuthors;
}
