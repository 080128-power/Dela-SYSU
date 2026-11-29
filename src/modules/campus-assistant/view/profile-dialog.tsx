import { useState, type FormEvent } from 'react';
import { Button } from '../../../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import { ErrorText } from '../../../ui/error-text';
import { Input } from '../../../ui/input';
import { campusLevels, campusProfile, type CampusProfile } from '../contract';
import { selectClass } from './client';

const identity = [
  ['institution', '学校全称'],
  ['department', '学院'],
  ['program', '专业'],
  ['grade', '年级'],
] as const;

export function ProfileDialog({
  profile,
  busy,
  error,
  close,
  save,
}: {
  profile: CampusProfile;
  busy: boolean;
  error: string | null;
  close: () => void;
  save: (profile: CampusProfile) => void;
}) {
  const [problem, setProblem] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    const domains = (key: string) =>
      text(key)
        .split(/[,，、\s]+/)
        .filter(Boolean);
    const value = campusProfile.safeParse({
      ...Object.fromEntries(identity.map(([key]) => [key, text(key)])),
      level: text('level') || null,
      officialDomains: domains('officialDomains'),
      serviceDomains: domains('serviceDomains'),
      reminders: form.get('reminders') !== null,
    });
    if (!value.success) {
      setProblem('请填写有效的学校信息。官方来源使用域名，以逗号分隔，例如 sysu.edu.cn。');
      return;
    }
    setProblem('');
    save(value.data);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>校园档案</DialogTitle>
          <DialogDescription>提供学校和学段可帮助助手核对通知是否适用。</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-3" onSubmit={submit}>
          <div className="grid gap-2 sm:grid-cols-2">
            {identity.map(([key, label]) => (
              <label key={key} className="grid gap-1 text-sm">
                {label}
                <Input
                  name={key}
                  defaultValue={profile[key]}
                  maxLength={180}
                  placeholder={key === 'institution' ? '例如中山大学' : '选填'}
                />
              </label>
            ))}
          </div>
          <label className="grid gap-1 text-sm">
            学段
            <select name="level" className={selectClass} defaultValue={profile.level ?? ''}>
              <option value="">未填写</option>
              {campusLevels.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
          <details className="rounded-card border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">官方来源域名</summary>
            <p className="mt-2 text-xs text-ink-2">
              填写中山大学会带入中大官网与办事平台。其他学校可自行配置。
            </p>
            <div className="mt-3 grid gap-2">
              <label className="grid gap-1 text-sm">
                学校和学院官网
                <Input name="officialDomains" defaultValue={profile.officialDomains.join(', ')} />
              </label>
              <label className="grid gap-1 text-sm">
                官方办事平台
                <Input name="serviceDomains" defaultValue={profile.serviceDomains.join(', ')} />
              </label>
            </div>
          </details>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="reminders" defaultChecked={profile.reminders} />
            Dela 运行时提醒即将到期或一周未更新的事务
          </label>
          {(problem || error) && <ErrorText>{problem || error}</ErrorText>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>
              取消
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存校园档案'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
