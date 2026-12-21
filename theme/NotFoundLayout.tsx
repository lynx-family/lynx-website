import { Navigate, useLocation, useSite } from '@rspress/core/runtime';
import { NotFoundLayout as DefaultNotFoundLayout } from '@rspress/core/theme-original';
import { resolveSectionHref } from '@/lib/site-paths';

export default function NotFoundLayout() {
  const { site } = useSite();
  const { pathname, search, hash } = useLocation();
  const to = resolveSectionHref(site.base, pathname + search + hash);
  return to ? <Navigate to={to} replace /> : <DefaultNotFoundLayout />;
}
