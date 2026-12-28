import { useLocation } from '@rspress/core/runtime';
import { useEffect } from 'react';
import {
  resolveClientRedirect,
  useApplyClientRedirect,
  type ClientRedirectRule,
} from './oss/index';

// Consumer owns the lookup and priority; there is only one navigation effect.
export default function HostRedirect({
  redirects,
}: {
  redirects: ClientRedirectRule[];
}) {
  const location = useLocation();
  const apply = useApplyClientRedirect();
  useEffect(() => {
    if (location.pathname !== '/api/old') {
      apply(resolveClientRedirect(location, redirects));
      return;
    }
    let current = true;
    void import('./bookmarks.json').then(({ default: bookmarks }) => {
      if (current)
        apply(
          resolveClientRedirect(location, {
            navigation: 'document',
            to: bookmarks['/api/old'],
          }),
        );
    });
    return () => {
      current = false;
    };
  }, [location, redirects, apply]);
  return null;
}
