import { Fragment } from 'react';
import type { Platform } from './model';
import { messages, type Locale } from './messages';
import type {
  ArtifactView,
  CapabilityRow,
  InventoryGroup,
  ReleaseView,
} from './view-model';
import { matchesSubspec } from './selectors';
import styles from './SdkRelease.module.scss';

function PackageDetails({
  artifact: a,
  lang,
  query,
}: {
  artifact: ArtifactView;
  lang: Locale;
  query: string;
}) {
  const t = messages[lang].artifacts;
  const name = (
    <a className={styles.package} href={a.versions[0].source} title={a.name}>
      {a.displayName ?? a.name}
    </a>
  );
  const lists = a.subspecLists?.flatMap((l) =>
    l.names.map(
      (n) =>
        `${a.name}/${n}${a.subspecLists!.length > 1 ? ` (${l.versions.join(', ')})` : ''}`,
    ),
  );
  const events = a.submissions?.map((e) => (
    <Fragment key={`${e.version}:${e.source}`}>
      {' '}
      <a href={e.source}>{e.version}</a>
    </Fragment>
  ));
  if (import.meta.env.SSG_MD)
    return (
      <>
        {a.kind === 'bundled' && `${t.includedIn} `}
        {name} · {a.versions.map((v) => v.version).join(', ')}
        {a.description && <>; {a.description[lang]}</>}
        {!!lists?.length && (
          <>
            ; {t.subspecs}: {lists.join(', ')}
          </>
        )}
        {!!events?.length && (
          <>
            ; {t.submission}:{events}
          </>
        )}
      </>
    );
  return (
    <>
      {a.kind === 'bundled' && <small>{t.includedIn} </small>}
      {name}
      {a.versions.map((v) => (
        <span
          key={v.version}
          className={
            v.track === 'development' ? styles.devVersion : styles.version
          }
        >
          {v.version}
        </span>
      ))}
      {a.description && <small>{a.description[lang]}</small>}
      {!!lists?.length && (
        <details open={matchesSubspec(a, query)}>
          <summary>{t.subspecs}</summary>
          {lists.map((n) => (
            <small key={n}>{n}</small>
          ))}
        </details>
      )}
      {!!events?.length && (
        <details className={styles.notice}>
          <summary>{t.submission}</summary>
          {events}
        </details>
      )}
    </>
  );
}

function ArtifactCell({
  row,
  platform,
  lang,
  query,
}: {
  row: CapabilityRow;
  platform: Platform;
  lang: Locale;
  query: string;
}) {
  const entries = row.artifacts[platform] ?? [];
  return (
    <td className={entries.length ? undefined : styles.empty}>
      {!import.meta.env.SSG_MD && (
        <span className={styles.mobilePlatform}>{platform}</span>
      )}
      <div>
        {entries.length
          ? entries.map((a, i) => (
              <Fragment key={`${a.kind}:${a.name}:${i}`}>
                {i > 0 && (import.meta.env.SSG_MD ? '; ' : <br />)}
                <PackageDetails artifact={a} lang={lang} query={query} />
              </Fragment>
            ))
          : '—'}
      </div>
    </td>
  );
}
export function ArtifactTable({
  group,
  lang,
  platforms,
  distribution,
  query,
}: {
  group: InventoryGroup;
  lang: Locale;
  platforms: readonly Platform[];
  distribution: ReleaseView['distribution'];
  query: string;
}) {
  const t = messages[lang].artifacts;
  return (
    <div className={styles.inventoryGroup}>
      <h3>{group.title[lang]}</h3>
      <table
        className={`${styles.inventory} rp-not-doc`}
        aria-label={`${t.title} · ${group.title[lang]}`}
      >
        <thead>
          <tr>
            <th scope="col">{t.component}</th>
            {platforms.map((platform) => (
              <th key={platform} scope="col">
                {platform} <small>{distribution[platform].channel}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group.rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.name[lang]}</th>
              {platforms.map((platform) => (
                <ArtifactCell
                  key={platform}
                  row={row}
                  platform={platform}
                  lang={lang}
                  query={query}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
