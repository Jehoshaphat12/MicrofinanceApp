import { fmtCur } from "../../utils/formatters";

export default function ReportRow({ label, value }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
      <span style={{ fontSize: 14, color: "#6b7280" }}>{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>{fmtCur(value)}</span>
    </div>
  );
}