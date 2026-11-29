import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { Button } from '../../../ui/button';
import { ErrorText } from '../../../ui/error-text';
import { Input } from '../../../ui/input';
import { Switch } from '../../../ui/switch';
import { companionPatch, companionPetIds, type CompanionPrefs } from '../contract';
import { PetArt, petNames } from './pet-art';

const settings = [
  { id: 'alwaysOnTop', title: '保持置顶' },
  { id: 'visibleOnLaunch', title: 'Dela 启动后显示桌面伙伴' },
  { id: 'activityEnabled', title: '提醒休息' },
  { id: 'waterEnabled', title: '提醒喝水' },
  { id: 'coursesEnabled', title: '提醒即将开始的课程' },
  { id: 'todosEnabled', title: '提醒 30 分钟内到期的待办' },
] as const;
const numbers = [
  { id: 'size', label: '角色尺寸', min: 72, max: 168, unit: '像素' },
  { id: 'opacity', label: '窗口不透明度', min: 45, max: 100, unit: '%' },
  { id: 'activityMinutes', label: '连续活跃', min: 1, max: 240, unit: '分钟' },
  { id: 'waterMinutes', label: '喝水间隔', min: 1, max: 240, unit: '分钟' },
  { id: 'spacingMinutes', label: '两条提醒最短间隔', min: 1, max: 30, unit: '分钟' },
] as const;

export function CompanionSettings({
  prefs,
  openAtLogin,
  pending,
  save,
  login,
  recenter,
}: {
  prefs: CompanionPrefs;
  openAtLogin: boolean;
  pending: boolean;
  save: (prefs: Partial<CompanionPrefs>) => void;
  login: (enabled: boolean) => void;
  recenter: () => void;
}) {
  const [draft, setDraft] = useState(prefs);
  const [invalid, setInvalid] = useState('');
  const [course, setCourse] = useState(prefs.courseMinutes.join(', '));
  function submit(event: FormEvent) {
    event.preventDefault();
    const courseMinutes = course.split(/[,，、]/).map((part) => Number(part.trim()));
    const result = companionPatch.safeParse({
      ...Object.fromEntries(settings.map(({ id }) => [id, draft[id]])),
      ...Object.fromEntries(numbers.map(({ id }) => [id, draft[id]])),
      courseMinutes: [...new Set(courseMinutes)],
    });
    if (!result.success) {
      setInvalid('请按标注范围填写。课程提醒可填一个或两个分钟数，例如 15, 5。');
      return;
    }
    setInvalid('');
    save(result.data);
  }
  return (
    <div className="grid gap-4">
      <fieldset className="grid min-w-0 grid-cols-4 gap-1.5">
        <legend className="mb-2 font-semibold">选择桌宠</legend>
        {companionPetIds.map((pet) => {
          const selected = prefs.pet === pet;
          return (
            <Button
              key={pet}
              type="button"
              variant="outline"
              className="companion-pet-option"
              aria-pressed={selected}
              aria-disabled={pending}
              onClick={() => {
                if (!pending && !selected) save({ pet });
              }}
            >
              <span className="companion-pet-preview">
                <PetArt pet={pet} />
              </span>
              {petNames[pet]}
              {selected && <Check className="companion-pet-check size-3.5" aria-hidden="true" />}
            </Button>
          );
        })}
      </fieldset>
      <form noValidate onSubmit={submit} className="grid gap-3" aria-label="伙伴偏好">
        {settings.map(({ id, title }) => (
          <label key={id} className="flex items-center justify-between gap-3 text-sm">
            <span>{title}</span>
            <Switch
              aria-label={title}
              checked={draft[id]}
              disabled={pending}
              onCheckedChange={(value) => setDraft({ ...draft, [id]: value })}
            />
          </label>
        ))}
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
          {numbers.map(({ id, label, min, max, unit }) => (
            <label className="grid gap-1 text-xs" key={id}>
              {label}
              <Input
                className="w-full"
                type="number"
                min={min}
                max={max}
                disabled={pending}
                value={Number.isNaN(draft[id]) ? '' : draft[id]}
                onChange={(event) => setDraft({ ...draft, [id]: event.target.valueAsNumber })}
              />
              <span className="text-ink-2">
                {min}–{max} {unit}
              </span>
            </label>
          ))}
          <label className="grid gap-1 text-xs">
            上课前提醒（分钟）
            <Input
              className="w-full"
              value={course}
              disabled={pending}
              onChange={(event) => setCourse(event.target.value)}
            />
            <span className="text-ink-2">1–120，可填两次，用逗号分隔</span>
          </label>
        </div>
        {invalid && <ErrorText>{invalid}</ErrorText>}
        <Button type="submit" disabled={pending}>
          保存伙伴设置
        </Button>
      </form>
      <div className="grid gap-3 border-t border-line pt-3">
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>开机启动 Dela</span>
          <Switch
            aria-label="开机启动 Dela"
            checked={openAtLogin}
            disabled={pending}
            onCheckedChange={login}
          />
        </label>
        <Button variant="outline" size="sm" onClick={recenter} disabled={pending}>
          移回主屏右下角
        </Button>
        <p className="text-xs text-ink-2">
          计时只使用系统空闲时长。收起桌面伙伴后，仍可从托盘打开。隐藏会暂停生活提醒。
        </p>
      </div>
    </div>
  );
}
