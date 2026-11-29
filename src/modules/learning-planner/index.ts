import { defineModule } from '../../app/module';
import { listSpecialists } from '../../core/agent/specialists';
import { implement } from '../../core/protocol/contract';
import { plannerContract } from './contract';
import { plannerSchema } from './data/schema';
import { registerLearningPlanner } from './main/agent';
export { registerPlannerCourses } from './course-source';
import {
  applyPlanningFile,
  applyPlanningTasks,
  cancelPlanner,
  dismissProposal,
  plannerState,
  runPlanner,
  saveLearningProfile,
  setFollowUp,
  startFollowUp,
} from './main/service';

export function learningSchedule() {
  return { exam: plannerState().profile?.exam ?? '' };
}

export const learningPlannerModule = defineModule({
  id: 'learning-planner',
  schema: plannerSchema,
  register: registerLearningPlanner,
  start: startFollowUp,
  ipc: implement(plannerContract, {
    agents: listSpecialists,
    state: plannerState,
    profile: saveLearningProfile,
    run: ({ request }) => runPlanner(request),
    cancel: cancelPlanner,
    applyFile: applyPlanningFile,
    applyTasks: applyPlanningTasks,
    dismiss: dismissProposal,
    followUp: setFollowUp,
  }),
});
