import type { UnreleasedSdkNotice } from './useSdkSince';

export function UnreleasedSdkDetails({
  notice,
  className,
}: {
  notice: UnreleasedSdkNotice;
  className?: string;
}) {
  return (
    <p className={className}>
      <strong>{notice.heading}</strong> {notice.message}{' '}
      <a
        href="https://github.com/lynx-family/lynx/releases"
        target="_blank"
        rel="noopener noreferrer"
      >
        {notice.linkLabel}
      </a>
    </p>
  );
}
