// The one place the user reads what just happened (D42).
export function MessageArea({ message }) {
  return <p role="status">{message}</p>
}
