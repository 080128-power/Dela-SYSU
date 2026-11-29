import { createClient } from '../../../core/protocol/contract';
import { campusContract, type SourceSummary } from '../contract';

export const campus = createClient(campusContract, window.dela?.bridge);
export const selectClass =
  'min-h-8 w-full min-w-0 rounded-control border border-line bg-surface px-2 text-sm text-ink';
export const sourceGrades = {
  A: 'A · 学校或学院官网',
  B: 'B · 官方办事平台',
  C: 'C · 用户提供的资料',
  D: 'D · 尚未核实',
} as const;
export const formatCampusDate = (instant: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(instant));
export function effectiveStatus(source: SourceSummary) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  if (source.expired) return '已过期';
  if (source.effective && source.effective > today) return '尚未生效';
  return source.expires ? '期限至 ' + source.expires : '有效期未标注';
}
