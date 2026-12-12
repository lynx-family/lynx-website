import { useState } from 'react';
import { useRelease, type SdkReleaseSectionProps } from './use-release';
import { platforms, type Platform } from './model';
import { messages } from './messages';
import { filterInventory } from './selectors';
import { ArtifactTable } from './ArtifactTable';
import {
  FilterButtons,
  ReleaseCaption,
  ReleaseSection,
  SearchField,
} from './ReleaseParts';
import styles from './SdkRelease.module.scss';

export function SdkReleaseArtifacts({ series }: SdkReleaseSectionProps) {
  const { view, lang } = useRelease(series);
  const t = messages[lang].artifacts;
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');
  const visible = platform === 'all' ? platforms : [platform];
  const query = search.trim().toLowerCase();
  const groups = filterInventory(view.inventory, lang, visible, query);
  return (
    <ReleaseSection>
      <SearchField label={t.search} value={search} onChange={setSearch} />
      <FilterButtons
        label={t.platform}
        options={[
          { value: 'all', label: t.all },
          ...platforms.map((value) => ({ value, label: value })),
        ]}
        value={platform}
        onChange={setPlatform}
      />
      {groups.length === 0 && (
        <p role="status" className={styles.noResults}>
          {t.empty}{' '}
          <button type="button" onClick={() => setSearch('')}>
            {t.clear}
          </button>
        </p>
      )}
      {groups.map((group) => (
        <ArtifactTable
          key={group.title.en}
          group={group}
          lang={lang}
          platforms={visible}
          distribution={view.distribution}
          query={query}
        />
      ))}
      <ReleaseCaption>
        {platforms.map((platform) => {
          const namespace = view.distribution[platform].namespace;
          return namespace ? (
            <span key={platform}>
              {namespace.label[lang]}: <code>{namespace.value}</code>.{' '}
            </span>
          ) : null;
        })}
        {t.dash}
      </ReleaseCaption>
    </ReleaseSection>
  );
}
