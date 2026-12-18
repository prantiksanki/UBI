// What a page shows when there is nothing to show yet: say what is missing and what to do.
export default function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <section className="card empty-state">
      <span className="empty-icon"><Icon size={26} /></span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </section>
  )
}
