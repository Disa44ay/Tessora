import { dueFromLocal, localParts, reminderCount, sortTasks, statusOf } from '../lib/tasks.js'
import { add, list, softDelete, update } from '../models/repo.js'

// To-do screens call these (ROADMAP Task 6). A rejected case returns { status: 'rejected', reason } with a stable reason;
// the screen turns the reason into a message (D42).
const rejected = (reason) => ({ status: 'rejected', reason })
const isGone = (e) => e.message === 'This entry no longer exists.'
const blank = (title) => typeof title !== 'string' || !title.trim()

export async function addTask({ title, day, time }) {
  if (blank(title)) return rejected('blank_title')
  const due = dueFromLocal(day, time)
  if (due.reason) return rejected(due.reason)
  return { status: 'saved', task: await add('tasks', { title, due, done: false }) }
}

// Title, day and time can change; a field left out stays as saved. done is not touched here.
export async function editTask(id, { title, day, time }) {
  const current = (await list('tasks')).find((t) => t.id === id)
  if (!current) return rejected('no_task')
  const patch = {}
  if (title !== undefined) {
    if (blank(title)) return rejected('blank_title')
    patch.title = title
  }
  if (day !== undefined || time !== undefined) {
    const old = localParts(current.due)
    const due = dueFromLocal(day === undefined ? old.day : day, time === undefined ? old.time : time)
    if (due.reason) return rejected(due.reason)
    patch.due = due
  }
  try {
    return { status: 'saved', task: await update('tasks', id, patch) }
  } catch (e) {
    if (isGone(e)) return rejected('no_task')
    throw e
  }
}

// A not-done item can still be ticked (D22). Nothing is written when the value is already set.
export async function setDone(id, done) {
  const current = (await list('tasks')).find((t) => t.id === id)
  if (!current) return rejected('no_task')
  if (current.done === done) return { status: 'saved', task: current }
  try {
    return { status: 'saved', task: await update('tasks', id, { done }) }
  } catch (e) {
    if (isGone(e)) return rejected('no_task')
    throw e
  }
}

// The screen asks "Confirm delete?" first (core rule 4).
export async function deleteTask(id) {
  try {
    await softDelete('tasks', id)
    return { status: 'deleted' }
  } catch (e) {
    if (isGone(e)) return rejected('no_task')
    throw e
  }
}

// The list in screen order, each with its status, and how many pending to-dos are due now or earlier (the reminder on open).
export async function loadTasks(now) {
  const all = await list('tasks')
  return { tasks: sortTasks(all, now).map((t) => ({ ...t, status: statusOf(t, now) })), reminder: reminderCount(all, now) }
}
