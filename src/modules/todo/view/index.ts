import { CircleCheckBig } from 'lucide-react';
import { defineView } from '../../../app/module';
import { markTodoRead, TodoView } from './TodoView';

export { TodoView, useTodoState } from './TodoView';
export { todoFinished } from '../contract';

export const todoView = defineView({
  pages: {
    todo: {
      component: TodoView,
      nav: { label: '待办与日程', icon: CircleCheckBig },
      open: ({ todoId }) => {
        if (todoId) markTodoRead(todoId);
      },
    },
  },
  notices: { todo: { label: 'TODO', icon: CircleCheckBig } },
});
