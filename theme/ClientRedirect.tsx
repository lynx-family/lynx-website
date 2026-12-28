import { useLocation } from '@rspress/core/runtime';
import { useEffect } from 'react';
import { useApplyClientRedirect } from './hooks/use-apply-client-redirect';
import {
  resolveClientRedirect,
  type ClientRedirectRule,
} from './utils/resolve-client-redirect';

/** Client fallback for old bookmarks that reach the app instead of an HTTP redirect. */
export default function ClientRedirect({
  redirects,
}: {
  redirects: readonly ClientRedirectRule[];
}) {
  // useLocation omits the router basename; navigate adds it back for internal paths.
  const location = useLocation();
  const apply = useApplyClientRedirect();
  useEffect(() => {
    apply(resolveClientRedirect(location, redirects));
  }, [location, redirects, apply]);
  return null;
}
