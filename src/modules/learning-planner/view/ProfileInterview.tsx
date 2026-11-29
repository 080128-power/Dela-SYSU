import { useState, type FormEvent } from 'react';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { Field } from '../../../ui/field';
import { Input } from '../../../ui/input';
import { Textarea } from '../../../ui/textarea';
import { levels, type LearningProfile } from '../contract';

const blank: LearningProfile = {
  level: 'undergraduate',
  school: '',
  program: '',
  goal: '',
  hours: 5,
  exam: '',
  preferences: '',
};
const prompts = {
  undergraduate: { goal: '这学期最想学好哪门课？', exam: '考试日期、题型或学分要求' },
  masters: { goal: '这学期准备推进哪项课题或课程？', exam: '开题、文献阅读或课程考核安排' },
  doctorate: { goal: '接下来要完成哪个研究里程碑？', exam: '论文、实验、组会或会议截止日期' },
};

export function ProfileInterview({
  value,
  remembered,
  busy,
  save,
  cancel,
}: {
  value: LearningProfile | null;
  remembered: Partial<Pick<LearningProfile, 'level' | 'school' | 'program'>>;
  busy: boolean;
  save: (profile: LearningProfile) => void;
  cancel?: () => void;
}) {
  const [draft, setDraft] = useState(value ?? { ...blank, ...remembered });
  const [step, setStep] = useState(
    !value && remembered.level && remembered.school && remembered.program ? 1 : 0,
  );
  const set = <K extends keyof LearningProfile>(key: K, field: LearningProfile[K]) =>
    setDraft((profile) => ({ ...profile, [key]: field }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step < 2) setStep(step + 1);
    else save(draft);
  };
  return (
    <Card variant="surface" className="grid gap-4">
      <div>
        <h2 className="font-semibold">
          {['先了解你的学习阶段', prompts[draft.level].goal, '还有什么需要考虑？'][step]}
        </h2>
        <p className="mt-1 text-sm text-ink-2">学习档案 · 第 {step + 1} / 3 步</p>
        {!value && Object.keys(remembered).length > 0 && (
          <p className="mt-1 text-sm text-ink-2">已填入你确认过的记忆，可以返回前一步修改。</p>
        )}
      </div>
      <form className="grid gap-4" onSubmit={submit}>
        {step === 0 && (
          <>
            <fieldset className="flex flex-wrap gap-4 text-sm text-ink">
              <legend className="mb-2 font-medium">学段</legend>
              {(Object.entries(levels) as [LearningProfile['level'], string][]).map(
                ([level, label]) => (
                  <label className="inline-flex items-center gap-2" key={level}>
                    <input
                      type="radio"
                      name="level"
                      checked={draft.level === level}
                      onChange={() => set('level', level)}
                    />
                    {label}
                  </label>
                ),
              )}
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="学校">
                <Input
                  aria-label="学校"
                  required
                  maxLength={100}
                  value={draft.school}
                  onChange={(event) => set('school', event.target.value)}
                />
              </Field>
              <Field label="专业与年级（可一并填写学院）">
                <Input
                  aria-label="专业与年级"
                  required
                  maxLength={150}
                  value={draft.program}
                  onChange={(event) => set('program', event.target.value)}
                />
              </Field>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <Field label="当前目标">
              <Textarea
                aria-label="当前目标"
                required
                maxLength={500}
                value={draft.goal}
                onChange={(event) => set('goal', event.target.value)}
              />
            </Field>
            <Field label="每周可安排的小时数">
              <Input
                aria-label="每周可安排的小时数"
                required
                type="number"
                min={1}
                max={90}
                value={draft.hours || ''}
                onChange={(event) => set('hours', Number(event.target.value))}
              />
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            <Field label={prompts[draft.level].exam + '（可选）'}>
              <Textarea
                aria-label="关键日期或考核"
                maxLength={300}
                value={draft.exam}
                onChange={(event) => set('exam', event.target.value)}
              />
            </Field>
            <Field label="学习偏好、优势与薄弱环节（可选）">
              <Textarea
                aria-label="学习偏好"
                maxLength={500}
                value={draft.preferences}
                onChange={(event) => set('preferences', event.target.value)}
              />
            </Field>
          </>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => setStep(step - 1)} type="button" disabled={busy}>
              上一步
            </Button>
          ) : cancel ? (
            <Button variant="ghost" onClick={cancel} type="button">
              取消编辑
            </Button>
          ) : null}
          <Button
            type="submit"
            disabled={
              busy ||
              (step === 0 && (!draft.school.trim() || !draft.program.trim())) ||
              (step === 1 && (!draft.goal.trim() || !draft.hours))
            }
          >
            {busy ? '正在保存…' : step < 2 ? '继续' : '保存学习档案'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
