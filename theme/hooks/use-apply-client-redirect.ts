import {
  normalizeHref,
  pathnameToRouteService,
  useLocation,
  useNavigate,
  useSite,
} from '@rspress/core/runtime';
import { useCallback } from 'react';
import type { ClientRedirectTarget } from '../utils/resolve-client-redirect';

/** Apply a resolved bookmark target using the current host's router or document. */
export function useApplyClientRedirect() {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const { site } = useSite();
  const cleanUrls = site.route?.cleanUrls;
  return useCallback(
    (target: ClientRedirectTarget | undefined) => {
      if (!target) return;
      if (target.navigation === 'document') {
        const url = new URL(target.href, window.location.origin);
        if (
          (url.protocol === 'https:' || url.protocol === 'http:') &&
          url.href !== window.location.href
        ) {
          window.location.replace(url.href);
        }
        return;
      }
      const { to } = target;
      const page = cleanUrls ? pathnameToRouteService(to.pathname) : undefined;
      const targetPath = page ? normalizeHref(page.path, true) : to.pathname;
      if (targetPath !== pathname || to.search !== search || to.hash !== hash) {
        void navigate({ ...to, pathname: targetPath }, { replace: true });
      }
    },
    [pathname, search, hash, navigate, cleanUrls],
  );
}
