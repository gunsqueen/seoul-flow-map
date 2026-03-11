function StatusMessage({ title, message, action }) {
  return (
    <div className="status-card">
      <strong>{title}</strong>
      <p>{message}</p>
      {action ? <code>{action}</code> : null}
    </div>
  )
}

export default StatusMessage
