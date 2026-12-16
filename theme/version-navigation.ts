import { sdkSeriesFromPin } from '@/lib/versioning';

type SiteRole = 'stable' | 'development' | 'archive' | 'mainline';

// Both mainline mounts share the declared home, including at /next/.
function siteRole(current: string, homePrefix: string): SiteRole {
  if (current === 'next') return homePrefix === '' ? 'mainline' : 'development';
  return homePrefix === '' ? 'stable' : 'archive';
}

export function versionNavigation(
  current: string,
  homePrefix: string,
  pin: string,
) {
  const role = siteRole(current, homePrefix);
  const series = sdkSeriesFromPin(pin);
  const local = role === 'archive' || role === 'mainline';
  const selected = role === 'mainline' ? 'current' : current;
  return {
    role,
    selected,
    series,
    guideLabel: role === 'development' ? current : series,
    menuSource: local ? null : '/next/version.json',
    versions(versions: string[]) {
      const rows = [...new Set(versions)].filter(
        (v) =>
          v !== '3.2' &&
          v !== '3.3' &&
          (v === 'next' ? !local : /^\d+\.\d+$/.test(v)),
      );
      // Promotion can precede publication in the shared list.
      if (!rows.includes(selected))
        rows.splice(rows[0] === 'next' ? 1 : 0, 0, selected);
      // /next reaches the maintained guide before cutover and after rollback.
      if (role === 'archive') rows.unshift('next');
      return rows;
    },
  };
}
