import Icon from "./Icon";

export default function Toast({ msg, type }) {
  return (
    <div style={{
      position: "fixed", bottom: 24, right: 24, zIndex: 9999,
      background: type === "error" ? "#ef4444" : "#10b981",
      color: "#fff", padding: "12px 20px", borderRadius: 10,
      fontWeight: 600, fontSize: 14, boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
      display: "flex", alignItems: "center", gap: 8,
      animation: "slideIn 0.3s ease",
    }}>
      <Icon name={type === "error" ? "x" : "check"} size={16} />
      {msg}
    </div>
  );
}