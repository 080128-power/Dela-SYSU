import { defineModule } from '../../app/module';
import { registerCommandDomain } from '../../core/capabilities/commands';
import { page, tool, limit, offset } from '../../core/capabilities/domain-tools';
import { implement } from '../../core/protocol/contract';
import { scheduleContract, scheduleRange } from './contract';
import { scheduleSchema } from './data/schema';
import { parseDocumentCalendar } from './main/document-calendar-import';
import { previewCalendar, previewWord } from './main/import';
import { listLessons, removeLesson, saveLessons } from './main/store';
import { publishTodoState, registerTodoCalendar } from '../../modules/todo';
import type { TodoItem } from '../../modules/todo/contract';

export { listLessons };
import skill from './main/skill/SKILL.md?raw';

export const sysuTimetableModule = defineModule({
  id: 'sysu-timetable',
  schema: scheduleSchema,
  ipc: implement(scheduleContract, {
    list: listLessons,
    word: ({ bytes, semesterStart }) => previewWord(bytes, semesterStart),
    text: ({ text, semesterStart }) => parseDocumentCalendar(text, { semesterStart }),
    calendar: ({ format, text, range }) => previewCalendar(format, text, range),
    save: (events) => {
      const result = saveLessons(events);
      if (result.imported) publishTodoState();
      return result;
    },
    remove: (id) => {
      removeLesson(id);
      publishTodoState();
      return undefined;
    },
  }),
  register() {
    registerTodoCalendar('sysu-timetable', '中大课表', () =>
      listLessons({
        rangeStart: '0001-01-01T00:00:00.000Z',
        rangeEnd: '9999-12-31T23:59:59.999Z',
      }).map((event): TodoItem => ({
        id: 'sysu-timetable:' + event.id,
        source: 'sysu-timetable',
        title: event.title,
        notes: [
          event.location && '地点 ' + event.location,
          event.teacher && '老师 ' + event.teacher,
        ]
          .filter(Boolean)
          .join('\n'),
        time: { kind: 'span', start: event.startAt, end: event.endAt },
        status: 'unknown',
        statusLabel: '已导入课程',
        completedAt: null,
        createdAt: event.startAt,
        readAt: event.startAt,
        color: event.color ?? 'blue',
        group: { id: 'sysu-timetable', label: '中大课表' },
        calendarEvent: true,
      })),
    );
    registerCommandDomain({
      name: 'sysu-timetable',
      description: '读取本机已导入的中大课表',
      skill: { name: 'sysu-timetable', files: [{ path: 'SKILL.md', content: skill }] },
      commands: {
        query_lessons: tool(
          '读取已导入的课程。rangeStart 与 rangeEnd 为 UTC ISO 时间，按区间查找有交集的课程。',
          scheduleRange.safeExtend({ offset, limit }),
          ({ rangeStart, rangeEnd, offset, limit }) =>
            page(listLessons({ rangeStart, rangeEnd }), offset, limit),
        ),
      },
    });
  },
});
