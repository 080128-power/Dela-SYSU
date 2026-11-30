import { useState } from 'react';
import { isQaImageName, qaImageCount, qaImageLimit } from '../qa-contract';
import { Alert } from '../../../ui/alert';
import { Button } from '../../../ui/button';
import { Input } from '../../../ui/input';

export function qaImagePayload(files: File[]) {
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
}

export function QaImagePicker({
  label,
  files,
  disabled,
  onChange,
}: {
  label: string;
  files: File[];
  disabled: boolean;
  onChange(files: File[]): void;
}) {
  const [problem, setProblem] = useState(false);
  return (
    <div className="space-y-2">
      <label className="grid gap-1 text-sm">
        {label}
        <Input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled}
          onChange={(event) => {
            const chosen = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (!chosen.length) return;
            if (
              chosen.length > qaImageCount ||
              chosen.some(
                ({ name, size }) =>
                  !isQaImageName(name) || name.length > 150 || !size || size > qaImageLimit,
              )
            ) {
              setProblem(true);
              return;
            }
            setProblem(false);
            onChange(chosen);
          }}
        />
      </label>
      <p className="text-xs text-ink-3">
        PNG、JPG 或 WebP，最多 3 张，每张 5 MB。重新选择会替换已选图片。
      </p>
      {problem && <Alert role="alert">请选择符合格式和大小要求的图片，文件名最多 150 字。</Alert>}
      {!!files.length && (
        <ul className="space-y-1">
          {files.map((file, index) => (
            <li key={index} className="flex items-center justify-between gap-2 text-sm">
              <span className="wrap-anywhere">{file.name}</span>
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled}
                aria-label={'移除 ' + file.name}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                移除
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
