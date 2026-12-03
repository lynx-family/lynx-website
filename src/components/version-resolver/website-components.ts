import { createVersionComponents } from './components';
import { websiteVersionRegistry } from './registry';
import { createWebsiteVersionResolver } from './website';
import type { WebsiteVersionData } from './website';

/** Create once per content context at module scope, using retained bindings. */
export function createWebsiteVersionComponents(
  versionData: WebsiteVersionData,
) {
  return createVersionComponents(
    createWebsiteVersionResolver(versionData),
    websiteVersionRegistry.label,
  );
}
