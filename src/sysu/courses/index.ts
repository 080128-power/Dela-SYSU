import { defineModule } from '../../app/module';
import { implement } from '../../core/protocol/contract';
import { registerPlannerCourses } from '../../modules/learning-planner';
import { coursesContract } from './contract';
import { courseSchema } from './data/schema';
import { listCourses, saveCourse, unregisterCourse } from './main/store';

export { listCourses };

export const sysuCoursesModule = defineModule({
  id: 'sysu-courses',
  schema: courseSchema,
  register() {
    registerPlannerCourses({
      list: listCourses,
      ensure(name, existing) {
        const fields = { code: '', term: '', teacher: '' };
        return saveCourse(
          existing
            ? { ...fields, mode: 'link', projectId: existing }
            : { ...fields, mode: 'create', name },
        ).projectId;
      },
    });
  },
  ipc: implement(coursesContract, {
    list: listCourses,
    save: saveCourse,
    unregister: unregisterCourse,
  }),
});
