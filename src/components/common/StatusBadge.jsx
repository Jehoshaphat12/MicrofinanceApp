export default function StatusBadge({ status }) {
  // Design-system pill: solid tint + border, 11px bold (matches .m-badge-status)
  const s = String(status || "inactive").toLowerCase();
  return <span className={`m-badge-status ${s}`}>{status}</span>;
}
