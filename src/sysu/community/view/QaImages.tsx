import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '../../../ui/button';
import { openLightbox } from '../../../ui/lightbox';
import type { QaImageAttachment } from '../qa-contract';

function QaImage({
  file,
  origin,
  saving,
  save,
}: {
  file: QaImageAttachment;
  origin: string;
  saving: boolean;
  save(file: QaImageAttachment): void;
}) {
  const [failed, setFailed] = useState(false);
  const url = new URL('/v1/qa/images/' + file.id, origin).href;
  return (
    <li className="min-w-0 space-y-1">
      {failed ? (
        <p className="text-xs text-ink-3">暂时无法显示图片，可以尝试下载查看。</p>
      ) : (
        <button
          type="button"
          className="block w-fit max-w-full cursor-zoom-in overflow-hidden rounded-control border border-line bg-inset"
          aria-label={'查看大图 ' + file.name}
          onClick={() => openLightbox(url, file.name)}
        >
          <img
            src={url}
            alt={file.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            className="block min-h-8 max-h-80 max-w-full object-contain"
            onError={() => setFailed(true)}
          />
        </button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="max-w-full"
        disabled={saving}
        onClick={() => save(file)}
      >
        <Download />
        <span className="truncate">{file.name}</span>
      </Button>
    </li>
  );
}

export function QaImages({
  files,
  origin,
  saving,
  save,
}: {
  files: QaImageAttachment[];
  origin: string;
  saving: boolean;
  save(file: QaImageAttachment): void;
}) {
  if (!files.length) return null;
  return (
    <ul className="grid min-w-0 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
      {files.map((file) => (
        <QaImage key={origin + '/' + file.id} {...{ file, origin, saving, save }} />
      ))}
    </ul>
  );
}
