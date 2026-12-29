import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { BLOG_BASE } from '@route-config';
import { blogIndexPath, legacyBlogHref } from './blog-routing';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Compatibility helpers for callers targeting the configured blog home.
export function toLatestBlogPath(link?: string) {
  return legacyBlogHref(BLOG_BASE, link || blogIndexPath('en'));
}

export function getLatestBlogIndexPath(lang: string) {
  return BLOG_BASE + blogIndexPath(lang);
}
