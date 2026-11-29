import { CalendarClock } from 'lucide-react';
import { defineView } from '../../../app/module';
import { AutomationView } from './AutomationView';

export { AutomationTimeline } from './AutomationTimeline';

declare module '../../../app/module' {
  interface NavTargets {
    automation: Record<never, never>;
  }
}

export const automationView = defineView({
  pages: {
    automation: { component: AutomationView, nav: { label: '定时任务', icon: CalendarClock } },
  },
});
