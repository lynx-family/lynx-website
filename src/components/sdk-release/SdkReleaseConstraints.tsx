import { Fragment } from 'react';
import { messages } from './messages';
import { platforms } from './model';
import { useRelease, type SdkReleaseSectionProps } from './use-release';
import { ReleaseSection } from './ReleaseParts';
import styles from './SdkRelease.module.scss';

export function SdkReleaseConstraints({ series }: SdkReleaseSectionProps) {
  const { view, lang } = useRelease(series);
  const { hosts, independent } = view.relationships;
  const t = messages[lang].constraints;
  return (
    <ReleaseSection>
      {!!hosts.length && (
        <section className={styles.constraintGroup}>
          <h4>{t.host}</h4>
          <p>{t.hostDetail}</p>
          <table className={styles.requirements} aria-label={t.host}>
            <thead>
              <tr>
                <th scope="col">{t.when}</th>
                <th scope="col">{t.declare}</th>
                <th scope="col">{t.example}</th>
              </tr>
            </thead>
            <tbody>
              {hosts.map((h) => (
                <tr key={`${h.feature.en}:${h.coordinate}`}>
                  <th scope="row">
                    <a href={h.source}>{h.feature[lang]}</a>
                  </th>
                  <td>
                    <code>{h.coordinate}</code>
                  </td>
                  <td>
                    <a href={h.example.source}>{h.example.version}</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {!!independent.length && (
        <section className={styles.constraintGroup}>
          <h4>{t.independent}</h4>
          <p>{t.independentDetail.replace('{patch}', view.patch)}</p>
          <table
            className={`${styles.requirements} ${styles.platformRequirements}`}
            aria-label={t.independent}
          >
            <thead>
              <tr>
                <th scope="col">{t.consumer}</th>
                <th scope="col">{t.component}</th>
                {platforms.map((p) => (
                  <th scope="col" key={p}>
                    {p}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {independent.map((row) => (
                <tr key={`${row.from}:${row.to}`}>
                  <th scope="row">{row.from}</th>
                  <td>{row.to}</td>
                  {platforms.map((p) => (
                    <td key={p} data-platform={p}>
                      {row.versions[p]?.map((v, i) => (
                        <Fragment key={v.value}>
                          {i > 0 ? ', ' : ''}
                          <a href={v.source} title={v.declaration}>
                            {v.value}
                          </a>
                        </Fragment>
                      )) ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </ReleaseSection>
  );
}
