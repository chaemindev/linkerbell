import { useState, type ReactNode } from "react"
import { Check, ChevronDown, Pencil, Plus, Star, Trash2, X } from "lucide-react"
import { useMyBellTodoStore } from "@/store/useMyBellTodoStore"
import { MyBellTodoWeek } from "./MyBellTodoWeek"
import { getSeoulDateKey } from "@/lib/birthday"
import { getWeekStart, offsetDate } from "@/lib/todoWeek"
import { DndContext, closestCenter, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core"
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { sortableTransition } from "@/lib/dndSortable"
import type { Todo } from "@/store/useMyBellTodoStore"
import { cn } from "@/lib/utils"

type TodoVariant = "day" | "week"

/** 주간·하루 패널은 구조와 무게를 같게 두고, 색과 체크박스 모양으로만 구분한다. */
const accents: Record<
  TodoVariant,
  { panel: string; title: string; meta: string; input: string; add: string; check: string; segOn: string; segOff: string; count: string }
> = {
  week: {
    panel: "border-amber-200/70 bg-amber-50/80",
    title: "text-amber-900",
    meta: "text-amber-700/70",
    input: "border-amber-300 focus:outline-amber-400",
    add: "text-amber-600 enabled:hover:bg-amber-100",
    check: "rounded-full border-amber-300 checked:border-amber-500 checked:bg-amber-500 focus-visible:outline-amber-400",
    segOn: "bg-amber-500",
    segOff: "bg-amber-200",
    count: "text-amber-800",
  },
  day: {
    panel: "border-teal-200/70 bg-teal-50/70",
    title: "text-teal-900",
    meta: "text-teal-700/70",
    input: "border-teal-300 focus:outline-teal-400",
    add: "text-teal-600 enabled:hover:bg-teal-100",
    check: "rounded border-teal-300 checked:border-teal-600 checked:bg-teal-600 focus-visible:outline-teal-400",
    segOn: "bg-teal-600",
    segOff: "bg-teal-200",
    count: "text-teal-800",
  },
}

function SortableTodoRow({ todo, disabled, children }: { todo: Todo; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: todo.id,
    disabled,
    transition: sortableTransition,
  })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group relative flex min-h-9 items-center gap-1 rounded-md px-1.5 text-sm hover:bg-white/70",
        todo.completed ? "text-slate-500" : "text-slate-700",
        !disabled && "cursor-grab touch-manipulation active:cursor-grabbing",
        isDragging && "z-10 bg-white shadow-md",
      )}
      {...(!disabled ? attributes : {})}
      aria-label={disabled ? undefined : `${todo.title} 순서 이동`}
      onMouseDown={(event) => {
        if ((event.target as HTMLElement).closest("button, input, form")) return
        listeners?.onMouseDown?.(event)
      }}
      onTouchStart={(event) => {
        if ((event.target as HTMLElement).closest("button, input, form")) return
        listeners?.onTouchStart?.(event)
      }}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) listeners?.onKeyDown?.(event)
      }}
    >
      {children}
    </li>
  )
}

function TodoProgress({ todos, label, variant }: { todos: Todo[]; label: string; variant: TodoVariant }) {
  if (todos.length === 0) return null
  const accent = accents[variant]
  const completed = todos.filter((todo) => todo.completed).length
  return (
    <span className="ml-auto flex items-center gap-1.5" aria-label={`${label} ${todos.length}개 중 ${completed}개 완료`}>
      <span aria-hidden="true" className="flex gap-0.5">
        {todos.length <= 10 ? (
          todos.map((todo) => (
            <span key={todo.id} data-done={todo.completed} className={cn("todo-panel-seg h-1.5 w-2.5 rounded-full", todo.completed ? accent.segOn : accent.segOff)} />
          ))
        ) : (
          <span className={cn("todo-panel-seg h-1.5 w-16 overflow-hidden rounded-full", accent.segOff)}>
            <span data-done="true" className={cn("todo-panel-seg block h-full rounded-full", accent.segOn)} style={{ width: `${(completed / todos.length) * 100}%` }} />
          </span>
        )}
      </span>
      <span className={cn("todo-panel-count text-[11px] font-medium tabular-nums", accent.count)}>{completed}/{todos.length}</span>
    </span>
  )
}

interface TodoPanelProps {
  variant: TodoVariant
  title: string
  meta: string
  todos: Todo[]
  label: string
  placeholder: string
  onAdd: (title: string) => void
  /** 지정하면 헤더를 눌러 접고 펼칠 수 있고, 상태를 이 키로 localStorage에 기억한다. */
  collapseStorageKey?: string
}

function readCollapsed(key?: string) {
  if (!key || typeof window === "undefined") return false
  try {
    return window.localStorage.getItem(key) === "1"
  } catch {
    return false
  }
}

function TodoPanel({ variant, title, meta, todos, label, placeholder, onAdd, collapseStorageKey }: TodoPanelProps) {
  const accent = accents[variant]
  const headingId = `mybell-${variant}-todos`
  const bodyId = `${headingId}-body`
  const [collapsed, setCollapsed] = useState(() => readCollapsed(collapseStorageKey))
  const { toggleTodo, renameTodo, deleteTodo, moveTodo } = useMyBellTodoStore()
  const [draft, setDraft] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  return (
    <section aria-labelledby={headingId} data-variant={variant} className={cn("todo-panel rounded-lg border p-3", accent.panel)}>
      {collapseStorageKey ? (
        <h3 id={headingId} className={cn(!collapsed && "mb-2")}>
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={() => {
              const next = !collapsed
              setCollapsed(next)
              try {
                window.localStorage.setItem(collapseStorageKey, next ? "1" : "0")
              } catch {
                // 저장에 실패해도 화면 상태만 바뀌면 충분하다.
              }
            }}
            className="flex w-full items-center gap-1.5 rounded px-0.5 text-left"
          >
            <span className={cn("todo-panel-title text-sm font-bold", accent.title)}>{title}</span>
            <span className={cn("todo-panel-meta text-[11px] font-normal tabular-nums", accent.meta)}>{meta}</span>
            <TodoProgress todos={todos} label={label} variant={variant} />
            <ChevronDown
              aria-hidden="true"
              className={cn("todo-panel-chevron size-4 shrink-0 transition-transform", accent.meta, todos.length === 0 && "ml-auto", collapsed && "-rotate-90")}
            />
          </button>
        </h3>
      ) : (
        <div className="mb-2 flex items-center gap-1.5 px-0.5">
          <h3 id={headingId} className={cn("todo-panel-title text-sm font-bold", accent.title)}>{title}</h3>
          <span className={cn("todo-panel-meta text-[11px] tabular-nums", accent.meta)}>{meta}</span>
          <TodoProgress todos={todos} label={label} variant={variant} />
        </div>
      )}
      <div id={bodyId} hidden={collapsed}>
        {todos.length > 0 && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={({ active, over }) => {
              if (over && active.id !== over.id) moveTodo(String(active.id), String(over.id))
            }}
          >
            <SortableContext items={todos.map((todo) => todo.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-0.5">
                {todos.map((todo) => (
                  <SortableTodoRow key={todo.id} todo={todo} disabled={todos.length < 2 || editingId !== null}>
                    {editingId === todo.id ? (
                      <form
                        className="flex w-full items-center gap-1"
                        onSubmit={(event) => {
                          event.preventDefault()
                          if (!editTitle.trim()) return
                          renameTodo(todo.id, editTitle)
                          setEditingId(null)
                        }}
                      >
                        <input
                          autoFocus
                          aria-label="할 일 내용 수정"
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape" && !event.nativeEvent.isComposing) setEditingId(null)
                          }}
                          className="min-w-0 flex-1 rounded border border-teal-200 bg-white px-2 py-1 text-slate-700 focus:outline-teal-400"
                        />
                        <button type="submit" disabled={!editTitle.trim()} aria-label="수정 저장" className="rounded p-1 text-teal-600 hover:bg-teal-50 disabled:opacity-40">
                          <Check className="size-4" />
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} aria-label="수정 취소" className="rounded p-1 text-slate-500 hover:bg-slate-100">
                          <X className="size-4" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5">
                          <span className="relative flex size-4 shrink-0 items-center justify-center">
                            <input
                              type="checkbox"
                              aria-label={todo.title}
                              className={cn("todo-panel-check peer size-full cursor-pointer appearance-none border bg-white", accent.check)}
                              checked={todo.completed}
                              onChange={() => toggleTodo(todo.id)}
                            />
                            <Check aria-hidden="true" strokeWidth={3} className="pointer-events-none absolute size-3 text-white opacity-0 peer-checked:opacity-100" />
                          </span>
                          <span className={cn("min-w-0 break-words", todo.completed && "line-through")}>{todo.title}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5 transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                          <button
                            type="button"
                            aria-label={`${todo.title} 수정`}
                            onClick={() => {
                              setEditTitle(todo.title)
                              setEditingId(todo.id)
                            }}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-teal-50 hover:text-teal-600"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`${todo.title} 삭제`}
                            onClick={() => {
                              if (window.confirm(`"${todo.title}" 할 일을 삭제할까요?`)) deleteTodo(todo.id)
                            }}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </SortableTodoRow>
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
        <form
          className="mt-1 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!draft.trim()) return
            onAdd(draft)
            setDraft("")
          }}
        >
          <input
            aria-label={`새 ${label}`}
            placeholder={placeholder}
            className={cn(
              "todo-panel-input h-8 min-w-0 flex-1 rounded-md border border-dashed bg-white/60 px-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-solid",
              accent.input,
            )}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label={`${label} 추가`}
            disabled={!draft.trim()}
            className={cn("todo-panel-add flex size-8 shrink-0 items-center justify-center rounded-md disabled:text-slate-400", accent.add)}
          >
            <Plus aria-hidden="true" className="size-5" />
          </button>
        </form>
      </div>
    </section>
  )
}

function shortDate(dateKey: string) {
  return `${Number(dateKey.slice(5, 7))}.${Number(dateKey.slice(8))}`
}

export function MyBellTodoList() {
  const { todos: allTodos, addTodo } = useMyBellTodoStore()
  const [selectedDate, setSelectedDate] = useState(() => getSeoulDateKey())
  const today = getSeoulDateKey()
  const weekStart = getWeekStart(selectedDate)
  const isThisWeek = weekStart === getWeekStart(today)
  const isToday = selectedDate === today
  const todos = allTodos.filter((todo) => todo.date === selectedDate && todo.scope !== "week")
  const weekTodos = allTodos.filter((todo) => todo.date === weekStart && todo.scope === "week")
  const completed = todos.filter((todo) => todo.completed).length
  const percent = todos.length ? (completed / todos.length) * 100 : 0
  const weekday = "일월화수목금토"[new Date(selectedDate).getUTCDay()]

  return (
    <section aria-labelledby="mybell-todos" className="min-w-0 space-y-3">
      <header className="todo-heading flex flex-wrap items-center gap-2 px-1">
        <Star aria-hidden="true" className="size-5 shrink-0 fill-yellow-300 text-yellow-500" />
        <h2 id="mybell-todos" className="text-base font-bold text-slate-800">오늘의 할 일</h2>
        {/* <span aria-live="polite" className="text-xs font-medium tabular-nums text-slate-500">
          {completed} / {todos.length} 완료
        </span> */}
        <div
          role="progressbar"
          aria-label="할 일 완료율"
          aria-valuenow={Math.round(percent)}
          className="todo-progress ml-auto h-1.5 w-1/5 overflow-hidden rounded-full bg-slate-200"
        >
          <div className="todo-progress-bar h-full rounded-full bg-yellow-400 transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      </header>
      <div className="christmas-link-card space-y-3 rounded-xl bg-white/90 p-4">
        <MyBellTodoWeek
          selectedDate={selectedDate}
          todos={allTodos}
          onSelect={(date) => {
            if (date !== selectedDate) setSelectedDate(date)
          }}
        />
        <TodoPanel
          key={`week-${weekStart}`}
          variant="week"
          title={isThisWeek ? "이번 주 할 일" : "주간 할 일"}
          meta={`${shortDate(weekStart)} – ${shortDate(offsetDate(weekStart, 4))}`}
          todos={weekTodos}
          label="주간 할 일"
          placeholder={isThisWeek ? "+ 이번 주에 할 일 추가" : "+ 주간 할 일 추가"}
          onAdd={(title) => addTodo(title, weekStart, "week")}
          collapseStorageKey="mybell-week-todos-collapsed"
        />
        <TodoPanel
          key={`day-${selectedDate}`}
          variant="day"
          title={isToday ? "오늘 할 일" : `${weekday}요일 할 일`}
          meta={`${shortDate(selectedDate)} (${weekday})`}
          todos={todos}
          label="할 일"
          placeholder={isToday ? "+ 오늘 할 일 추가" : "+ 할 일 추가"}
          onAdd={(title) => addTodo(title, selectedDate)}
        />
      </div>
    </section>
  )
}
