export interface ScopedSnapshotManifest {
  scope: string;
  snapshot: string;
  /** Descriptive applicability, independent of the confirmed binding values. */
  appliesTo: Record<string, string>;
  /** Retained content directory, relative to the manifest. */
  content: string;
  /** Retained version JSON inside content, relative to the manifest. */
  bindings: string;
  /** Clean public routes (including locale) mapped to files relative to content. */
  entries: Record<string, string>;
  /** Explicit destinations outside this snapshot, without the site's base. */
  sharedRoutes?: string[];
}

export interface ScopedSnapshot {
  readonly scope: string;
  readonly snapshot: string;
  readonly appliesTo: Readonly<Record<string, string>>;
  readonly pages: readonly {
    readonly routePath: string;
    readonly filepath: string;
  }[];
  readonly context: {
    readonly root: string;
    readonly versionFile: string;
  };
}

/** Load and validate a retained Markdown corpus at site configuration time. */
export function loadScopedSnapshot(manifestFile: string): ScopedSnapshot;
