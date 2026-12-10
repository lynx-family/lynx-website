import {
  Box,
  Braces,
  CodeXml,
  Layers,
  Server,
  Type,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { Fragment } from 'react';
import { messages } from './messages';
import { useRelease, type SdkReleaseSectionProps } from './use-release';
import { ReleaseSection } from './ReleaseParts';
import styles from './SdkRelease.module.scss';

const categoryIcons: Record<string, LucideIcon> = {
  runtime: Box,
  service: Server,
  devtool: CodeXml,
  tool: Wrench,
  element: Layers,
  engine: Braces,
  library: Type,
};

export function SdkReleaseOverview({ series }: SdkReleaseSectionProps) {
  const { view, lang } = useRelease(series);
  const t = messages[lang].overview;
  return (
    <ReleaseSection>
      <div className={styles.overview}>
        {view.overview.map(({ family, groups }) => {
          const FamilyIcon = family === 'sdk' ? Box : Layers;
          return (
            <section key={family} data-family={family}>
              <header>
                {!import.meta.env.SSG_MD && (
                  <FamilyIcon size={24} strokeWidth={1.7} aria-hidden="true" />
                )}
                <div>
                  <h3>{t[family]}</h3>
                  <p>{t[`${family}Description`]}</p>
                </div>
              </header>
              <div className={styles.overviewGroups}>
                {groups.map(({ category, title, items }) => {
                  const Icon = categoryIcons[category];
                  return (
                    <div
                      key={category}
                      data-category={category}
                      className={styles.overviewGroup}
                    >
                      {!import.meta.env.SSG_MD && (
                        <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                      )}
                      <h4>{title[lang]}</h4>
                      <p>
                        {items.map((item, i) => (
                          <Fragment key={item.id}>
                            {i > 0 && ' '}
                            <span>
                              {item.name[lang]}
                              {i < items.length - 1 && ' ·'}
                            </span>
                          </Fragment>
                        ))}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </ReleaseSection>
  );
}
