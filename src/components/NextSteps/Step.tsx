import { useLang, withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import styles from './Step.module.scss';
import { getLangPrefix } from '@route-config';

interface StepProps {
  href: string;
  title: string;
  description: string;
}

const Step = (props: StepProps) => {
  const href = useUrl(props.href);

  if (import.meta.env.SSG_MD) {
    return (
      <li>
        <Link href={href}>{props.title}</Link>
        {props.description && <>: {props.description}</>}
      </li>
    );
  }

  return (
    <Link className={styles.step} href={href}>
      <p className={styles.title}>
        <span>{props.title}</span>
        <svg
          className={styles.arrow}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 8h10M9 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </p>
      <p className={styles.description}>{props.description}</p>
    </Link>
  );
};

function useUrl(url: string) {
  const lang = useLang();
  const langPrefix = getLangPrefix(lang);

  return withBase(`${langPrefix}${url}`);
}

export { Step };
export type { StepProps };
