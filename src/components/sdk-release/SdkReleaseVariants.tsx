import { useState } from 'react';
import { platforms } from './model';
import type { Variant } from './view-model';
import { useRelease, type SdkReleaseSectionProps } from './use-release';
import { messages } from './messages';
import { versionCohorts, type VersionCohort } from './selectors';
import { FilterButtons, ReleaseCaption, ReleaseSection } from './ReleaseParts';
import styles from './SdkRelease.module.scss';

function RuntimeCohort({ cohort }: { cohort: VersionCohort }) {
  return (
    <div
      className={
        cohort.track === 'development' ? styles.devCohort : styles.cohort
      }
    >
      <strong>{cohort.version}</strong>
      <ul>
        {cohort.names.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  );
}

export function SdkReleaseVariants({ series }: SdkReleaseSectionProps) {
  const { view, lang } = useRelease(series);
  const [variant, setVariant] = useState<Variant>(
    view.development ? 'development' : 'formal',
  );
  const t = messages[lang].variants;
  return (
    <ReleaseSection>
      {view.development && (
        <FilterButtons
          label={t.label}
          options={[
            { value: 'formal', label: t.formal },
            { value: 'development', label: t.development },
          ]}
          value={variant}
          onChange={setVariant}
        />
      )}
      <div className={styles.columns}>
        {platforms.map((platform) => (
          <div className={styles.column} key={platform}>
            <h4>{platform}</h4>
            {versionCohorts(view, platform, variant).map((cohort) => (
              <RuntimeCohort
                key={`${cohort.track}:${cohort.version}`}
                cohort={cohort}
              />
            ))}
          </div>
        ))}
      </div>
      {view.engines.map((engine) => (
        <div
          className={styles.engine}
          key={`${engine.name}:${engine.version}:${engine.platforms.join()}`}
        >
          <span>{t.engine}</span>{' '}
          <strong>
            {engine.name} · {engine.version}
            {engine.platforms.length < platforms.length &&
              ` (${engine.platforms.join(' / ')})`}
          </strong>
        </div>
      ))}
      <ReleaseCaption>{t.selection}</ReleaseCaption>
      {view.relationships.alignments
        .filter((a) => a.track === variant)
        .map((a) => (
          <ReleaseCaption key={a.source + ':' + a.from}>
            <a href={a.source}>
              {a.from} {a.version}
            </a>{' '}
            {t.alignment} {a.targets.join(' · ')}.
          </ReleaseCaption>
        ))}
    </ReleaseSection>
  );
}
