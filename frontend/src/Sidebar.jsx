export function EdgeSidebar({ edge, nodes = [], onEdit, onDelete, onClose }) {
  if (!edge) return null;

  const categoryColor = {
    "원작": "#c3b1e1",
    "2차 창작": "#6fcdbd",
    "밈": "#e06c75",
  };

  const sourceName = nodes.find((n) => n.id === edge.source)?.name || "?";
  const targetName = nodes.find((n) => n.id === edge.target)?.name || "?";

  return (
    <aside style={sidebarStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 16 }}>Relationship</h2>
        <button onClick={onClose} style={{ background: "none", color: "#9a91b0" }}>✕</button>
      </div>

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
        <div style={{ background: "#0d0d1a", borderRadius: 6, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ color: "#9a91b0", fontSize: 11, textTransform: "uppercase", letterSpacing: 1 }}>From</div>
          <div style={{ color: "#c3b1e1", fontWeight: "bold" }}>{sourceName}</div>
        </div>

        <div style={{ textAlign: "center", fontSize: 12, color: "#7c6fcd", fontWeight: "bold", letterSpacing: 1 }}>
          ↓ {edge.type || "—"} ↓
        </div>

        <div style={{ background: "#0d0d1a", borderRadius: 6, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ color: "#9a91b0", fontSize: 11, textTransform: "uppercase", letterSpacing: 1 }}>To</div>
          <div style={{ color: "#c3b1e1", fontWeight: "bold" }}>{targetName}</div>
        </div>

        <div style={{ color: "#9a91b0" }}>
          Category:{" "}
          <strong style={{ color: categoryColor[edge.category] || "#e8e0f0" }}>
            {edge.category || "원작"}
          </strong>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={onEdit} style={{ background: "#7c6fcd", color: "#fff", flex: 1, padding: "6px 0" }}>
          Edit
        </button>
        <button onClick={() => onDelete(edge.id)} style={{ background: "#5a2a2a", color: "#e06c75", flex: 1, padding: "6px 0" }}>
          Delete
        </button>
      </div>
    </aside>
  );
}

const sidebarStyle = {
  width: 220,
  background: "#13131f",
  borderLeft: "1px solid #44415a",
  padding: 16,
  display: "flex",
  flexDirection: "column",
};
