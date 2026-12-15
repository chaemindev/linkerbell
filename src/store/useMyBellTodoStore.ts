import { getSeoulDateKey } from "@/lib/birthday"
import { arrayMove } from "@dnd-kit/sortable"
import { create } from "zustand"
import { persist } from "zustand/middleware"

export interface Todo {
  date: string
  id: string
  title: string
  completed: boolean
  /** "week"이면 주간 할 일이며 date는 그 주의 월요일 날짜 키다. */
  scope?: "week"
}

interface TodoStore {
  todos: Todo[]
  addTodo: (title: string, date: string, scope?: Todo["scope"]) => void
  toggleTodo: (id: string) => void
  renameTodo: (id: string, value: string) => void
  deleteTodo: (id: string) => void
  moveTodo: (id: string, overId: string) => void
}

const storageKey = "mybell-todos"

export const useMyBellTodoStore = create<TodoStore>()(
  persist(
    (set) => ({
      todos: [],
      addTodo: (value, date, scope) => {
        const title = value.trim()
        if (!title) return
        const todo: Todo = { id: crypto.randomUUID(), title, date, completed: false, ...(scope && { scope }) }
        set((state) => ({ todos: [...state.todos, todo] }))
      },
      renameTodo: (id, value) => {
        const title = value.trim()
        if (!title) return
        set((state) => ({
          todos: state.todos.map((todo) => todo.id === id ? { ...todo, title } : todo),
        }))
      },
      deleteTodo: (id) => set((state) => ({
        todos: state.todos.filter((todo) => todo.id !== id),
      })),
      moveTodo: (id, overId) =>
        set((state) => {
          const from = state.todos.findIndex((todo) => todo.id === id)
          const to = state.todos.findIndex((todo) => todo.id === overId)
          if (
            from < 0 ||
            to < 0 ||
            state.todos[from].date !== state.todos[to].date ||
            state.todos[from].scope !== state.todos[to].scope
          ) return state
          return { todos: arrayMove(state.todos, from, to) }
        }),
      toggleTodo: (id) =>
        set((state) => ({
          todos: state.todos.map((todo) =>
            todo.id === id ? { ...todo, completed: !todo.completed } : todo,
          ),
        })),
    }),
    {
      name: storageKey,
      version: 1,
      partialize: ({ todos }) => ({ todos }),
      migrate: (persisted) => {
        const { todos } = persisted as { todos: (Omit<Todo, "date"> & { date?: string })[] }
        const today = getSeoulDateKey()
        return { todos: todos.map((todo) => ({ ...todo, date: todo.date ?? today })) }
      },
    },
  ),
)

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey && event.newValue) {
      void useMyBellTodoStore.persist.rehydrate()
    }
  })
}
