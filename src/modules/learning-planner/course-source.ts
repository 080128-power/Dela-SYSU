export interface PlannerCourses {
  list(): {
    items: { projectId: string; name: string }[];
    available: { id: string; name: string }[];
  };
  ensure(name: string, existing?: string): string;
}

let source: PlannerCourses | undefined;

export function registerPlannerCourses(adapter: PlannerCourses): void {
  source = adapter;
}

export function plannerCourses(): PlannerCourses {
  if (!source) throw new Error('当前校园版本尚未连接课程工作区');
  return source;
}
