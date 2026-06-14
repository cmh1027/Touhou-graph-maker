import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import GraphView from "./GraphView.jsx";
import CropModal from "./CropModal.jsx";
import * as api from "./api.js";
import { GAMES, AFFILIATIONS, RELATION_TYPES, RELATION_CATEGORIES } from "./constants.js";

const EMPTY_CHAR = { name: "", species: "", games: [], affiliation: "", description: "" };
const EMPTY_EDGE = { source_id: "", target_id: "", rel_type: "FRIEND", category: "원작", bidirectional: false };

export default function App() {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [groups, setGroups] = useState([]);
  const [mode, setMode] = useState("default");

  const [popup, setPopup] = useState(null);            // { node, screenX, screenY }
  const [edgePopup, setEdgePopup] = useState(null);    // { edge, screenX, screenY }
  const [groupPopup, setGroupPopup] = useState(null);  // { node, screenX, screenY }

  const [addingNode, setAddingNode] = useState(false);
  const [newChar, setNewChar] = useState(EMPTY_CHAR);
  const [newCharImage, setNewCharImage] = useState(null);

  const [editingNode, setEditingNode] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_CHAR);
  const [editImage, setEditImage] = useState(null);

  const [editingGroup, setEditingGroup] = useState(null);
  const [editGroupForm, setEditGroupForm] = useState({ description: "" });
  const [editGroupImage, setEditGroupImage] = useState(null);

  const [cropFile, setCropFile] = useState(null);
  const [cropTarget, setCropTarget] = useState(null); // "add" | "edit" | "group"

  const [addingEdge, setAddingEdge] = useState(false);
  const [newEdge, setNewEdge] = useState(EMPTY_EDGE);

  const [editingEdge, setEditingEdge] = useState(null);
  const [editEdgeForm, setEditEdgeForm] = useState({ rel_type: "FRIEND", category: "원작", bidirectional: false });

  const [search, setSearch] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  const [addingAffiliation, setAddingAffiliation] = useState(false);
  const [newAffiliationName, setNewAffiliationName] = useState("");

  const loadGraph = useCallback(async () => {
    const [graphData, groupsData] = await Promise.all([api.fetchGraph(), api.fetchGroups()]);
    setNodes(graphData.nodes);
    setEdges(graphData.edges);
    setGroups(Array.isArray(groupsData) ? groupsData : []);
  }, []);

  useEffect(() => { loadGraph(); }, [loadGraph]);

  useEffect(() => {
    if (editingNode) {
      setEditForm({
        name: editingNode.name || "",
        species: editingNode.species || "",
        games: editingNode.games || [],
        affiliation: editingNode.affiliation || "",
        description: editingNode.description || "",
      });
      setEditImage(null);
    }
  }, [editingNode]);

  useEffect(() => {
    if (editingEdge) setEditEdgeForm({ rel_type: editingEdge.type, category: editingEdge.category || "원작", bidirectional: false });
  }, [editingEdge]);

  useEffect(() => {
    if (editingGroup) {
      setEditGroupForm({ description: editingGroup.description || "" });
      setEditGroupImage(null);
    }
  }, [editingGroup]);

  // Merge constant affiliations with any persisted Group nodes
  const availableAffiliations = useMemo(() => {
    const persisted = groups.filter(g => g.type === "affiliation").map(g => g.name);
    return [...new Set([...AFFILIATIONS, ...persisted])];
  }, [groups]);

  // Enrich group display nodes with persisted data (image, description)
  const { displayNodes, displayEdges } = useMemo(() => {
    if (mode === "default") return { displayNodes: nodes, displayEdges: edges };

    const isGame = mode === "game";
    const groupLookup = new Map(
      groups.filter((g) => g.type === mode).map((g) => [g.name, g])
    );

    const seenGroups = new Map();
    const groupEdges = [];

    nodes.forEach((n) => {
      const vals = isGame ? (n.games || []) : (n.affiliation ? [n.affiliation] : []);
      vals.forEach((g) => {
        if (!seenGroups.has(g)) {
          const persisted = groupLookup.get(g);
          seenGroups.set(g, {
            id: `__grp__${g}`,
            _dbId: persisted?.id || null,
            name: g,
            _nodeType: mode,
            image_url: persisted?.image_url || null,
            description: persisted?.description || "",
          });
        }
        groupEdges.push({
          id: `__ve__${n.id}__${g}`,
          source: n.id,
          target: `__grp__${g}`,
          type: "",
          _virtual: true,
        });
      });
    });

    return {
      displayNodes: [...nodes, ...Array.from(seenGroups.values())],
      displayEdges: [...edges, ...groupEdges],
    };
  }, [nodes, edges, groups, mode]);

  // ── Graph interactions ──────────────────────────────────────────────────────
  const handleSelectNode = (payload) => {
    setEdgePopup(null);
    setGroupPopup(null);
    setSelectedNodeId(payload?.data?.id || null);
    setPopup(payload ? { node: payload.data, screenX: payload.screenX, screenY: payload.screenY } : null);
  };

  // GraphView now sends { data, screenX, screenY } or null
  const handleSelectEdge = (payload) => {
    setPopup(null);
    setGroupPopup(null);
    setEdgePopup(payload ? { edge: payload.data, screenX: payload.screenX, screenY: payload.screenY } : null);
  };

  const handleSelectGroup = (payload) => {
    setPopup(null);
    setEdgePopup(null);
    setGroupPopup(payload ? { node: payload.data, screenX: payload.screenX, screenY: payload.screenY } : null);
  };

  // ── Crop ────────────────────────────────────────────────────────────────────
  const openCrop = (file, target) => { setCropFile(file); setCropTarget(target); };
  const handleCropConfirm = (blob) => {
    const file = new File([blob], "portrait.jpg", { type: "image/jpeg" });
    if (cropTarget === "add") setNewCharImage(file);
    if (cropTarget === "edit") setEditImage(file);
    if (cropTarget === "group") setEditGroupImage(file);
    setCropFile(null); setCropTarget(null);
  };

  // ── Characters ──────────────────────────────────────────────────────────────
  const handleAddNode = async () => {
    if (!newChar.name.trim()) return;
    const created = await api.createNode(newChar);
    if (newCharImage) await api.uploadImage(created.id, newCharImage);
    setAddingNode(false); setNewChar(EMPTY_CHAR); setNewCharImage(null);
    await loadGraph();
  };

  const handleUpdateNode = async () => {
    if (!editForm.name.trim()) return;
    await api.updateNode(editingNode.id, editForm);
    if (editImage) await api.uploadImage(editingNode.id, editImage);
    setEditingNode(null); setEditImage(null);
    await loadGraph();
  };

  const handleDeleteNode = async (id) => {
    await api.deleteNode(id);
    setPopup(null); setEditingNode(null);
    await loadGraph();
  };

  // ── Relationships ───────────────────────────────────────────────────────────
  const handleAddEdge = async () => {
    if (!newEdge.source_id || !newEdge.target_id) return;
    const edgeData = { source_id: newEdge.source_id, target_id: newEdge.target_id, rel_type: newEdge.rel_type, category: newEdge.category };
    await api.createEdge(edgeData);
    if (newEdge.bidirectional) {
      await api.createEdge({ ...edgeData, source_id: edgeData.target_id, target_id: edgeData.source_id });
    }
    setAddingEdge(false); setNewEdge(EMPTY_EDGE);
    await loadGraph();
  };

  const handleUpdateEdge = async () => {
    await api.updateEdge(editingEdge.id, { rel_type: editEdgeForm.rel_type, category: editEdgeForm.category });
    if (editEdgeForm.bidirectional) {
      await api.createEdge({ source_id: editingEdge.target, target_id: editingEdge.source, rel_type: editEdgeForm.rel_type, category: editEdgeForm.category });
    }
    setEditingEdge(null); setEdgePopup(null);
    await loadGraph();
  };

  const handleDeleteEdge = async (id) => {
    await api.deleteEdge(id);
    setEdgePopup(null); setEditingEdge(null);
    await loadGraph();
  };

  // ── Affiliations ────────────────────────────────────────────────────────────
  const handleAddAffiliation = async () => {
    const name = newAffiliationName.trim();
    if (!name) return;
    await api.upsertGroup({ type: "affiliation", name, description: "" });
    setAddingAffiliation(false);
    setNewAffiliationName("");
    await loadGraph();
  };

  // ── Groups ──────────────────────────────────────────────────────────────────
  const handleUpdateGroup = async () => {
    const { _dbId, _nodeType, name } = editingGroup;
    let finalId = _dbId;

    if (!finalId) {
      const created = await api.upsertGroup({ type: _nodeType, name, description: editGroupForm.description });
      finalId = created.id;
    } else {
      await api.updateGroup(finalId, { description: editGroupForm.description });
    }

    if (editGroupImage) await api.uploadGroupImage(finalId, editGroupImage);

    setEditingGroup(null); setEditGroupImage(null);
    await loadGraph();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      {/* Header */}
      <header style={{
        background: "#13131f", borderBottom: "1px solid #44415a",
        padding: "10px 16px", display: "flex", alignItems: "center", gap: 12,
      }}>
        <h1 style={{ fontSize: 18, fontWeight: 700, color: "#c3b1e1" }}>Touhou Knowledge Graph</h1>

        <div style={{ display: "flex", gap: 4, marginLeft: 8 }}>
          {[["default", "Default"], ["game", "By Game"], ["affiliation", "By Affiliation"]].map(([m, label]) => (
            <button key={m} onClick={() => setMode(m)} style={{
              background: mode === m ? "#7c6fcd" : "#1e1e2e",
              color: mode === m ? "#fff" : "#9a91b0",
              border: `1px solid ${mode === m ? "#7c6fcd" : "#44415a"}`,
              borderRadius: 4, fontSize: 12, padding: "4px 10px",
            }}>{label}</button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {/* Search bar */}
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <span style={{ position: "absolute", left: 8, color: "#44415a", fontSize: 13, pointerEvents: "none" }}>⌕</span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search character…"
            style={{
              background: "#1e1e2e", border: "1px solid #44415a", borderRadius: 4,
              padding: "4px 26px 4px 26px", color: "#e8e0f0", fontSize: 12, width: 180,
            }}
          />
          {search && (
            <button onClick={() => setSearch("")}
              style={{ position: "absolute", right: 4, background: "none", color: "#9a91b0", fontSize: 13, padding: "0 3px" }}>
              ✕
            </button>
          )}
        </div>

        <button onClick={() => setAddingNode(true)} style={{ background: "#7c6fcd", color: "#fff" }}>
          + Character
        </button>
        <button onClick={() => setAddingEdge(true)} disabled={nodes.length < 2}
          style={{ background: "#44415a", color: "#e8e0f0" }}>
          + Relationship
        </button>
        <button onClick={() => { setAddingAffiliation(true); setNewAffiliationName(""); }}
          style={{ background: "#44415a", color: "#e8e0f0" }}>
          + Affiliation
        </button>
      </header>

      {/* Graph — full width, no sidebar */}
      <GraphView
        nodes={displayNodes} edges={displayEdges}
        onSelectNode={handleSelectNode}
        onSelectEdge={handleSelectEdge}
        onSelectGroup={handleSelectGroup}
        searchQuery={search}
        pinnedNodeId={selectedNodeId}
        style={{ flex: 1 }}
      />

      {/* Character node popup */}
      {popup && (
        <NodePopup node={popup.node} screenX={popup.screenX} screenY={popup.screenY}
          onEdit={() => { setEditingNode(popup.node); setPopup(null); }}
          onDelete={() => handleDeleteNode(popup.node.id)} />
      )}

      {/* Edge popup */}
      {edgePopup && (
        <EdgePopup
          edge={edgePopup.edge} nodes={nodes}
          screenX={edgePopup.screenX} screenY={edgePopup.screenY}
          onEdit={() => { setEditingEdge(edgePopup.edge); setEdgePopup(null); }}
          onDelete={() => handleDeleteEdge(edgePopup.edge.id)}
          onClose={() => setEdgePopup(null)}
        />
      )}

      {/* Group node popup */}
      {groupPopup && !editingGroup && (
        <GroupPopup
          group={groupPopup.node}
          screenX={groupPopup.screenX} screenY={groupPopup.screenY}
          onEdit={() => { setEditingGroup(groupPopup.node); setGroupPopup(null); }}
          onClose={() => setGroupPopup(null)}
        />
      )}

      {/* ── Add Character ── */}
      {addingNode && (
        <Modal title="Add Character" onClose={() => { setAddingNode(false); setNewChar(EMPTY_CHAR); setNewCharImage(null); }}>
          <ModalField label="Name *" value={newChar.name} onChange={v => setNewChar(f => ({ ...f, name: v }))} />
          <ModalField label="Species" value={newChar.species} onChange={v => setNewChar(f => ({ ...f, species: v }))} />
          <MultiComboField label="Game(s)" values={newChar.games} options={GAMES}
            onChange={v => setNewChar(f => ({ ...f, games: v }))} />
          <ComboField label="Affiliation" value={newChar.affiliation} options={availableAffiliations}
            onChange={v => setNewChar(f => ({ ...f, affiliation: v }))} />
          <ModalField label="Description" value={newChar.description} multiline
            onChange={v => setNewChar(f => ({ ...f, description: v }))} />
          <ImagePicker preview={newCharImage} onPick={file => openCrop(file, "add")} />
          <button onClick={handleAddNode} style={btnPrimary}>Create</button>
        </Modal>
      )}

      {/* ── Edit Character ── */}
      {editingNode && (
        <Modal title="Edit Character" onClose={() => { setEditingNode(null); setEditImage(null); }}>
          <ModalField label="Name *" value={editForm.name} onChange={v => setEditForm(f => ({ ...f, name: v }))} />
          <ModalField label="Species" value={editForm.species} onChange={v => setEditForm(f => ({ ...f, species: v }))} />
          <MultiComboField label="Game(s)" values={editForm.games} options={GAMES}
            onChange={v => setEditForm(f => ({ ...f, games: v }))} />
          <ComboField label="Affiliation" value={editForm.affiliation} options={availableAffiliations}
            onChange={v => setEditForm(f => ({ ...f, affiliation: v }))} />
          <ModalField label="Description" value={editForm.description} multiline
            onChange={v => setEditForm(f => ({ ...f, description: v }))} />
          <ImagePicker current={editingNode.image_url} preview={editImage} onPick={file => openCrop(file, "edit")} />
          <button onClick={handleUpdateNode} style={btnPrimary}>Save</button>
        </Modal>
      )}

      {/* ── Edit Group (Game / Affiliation) ── */}
      {editingGroup && (
        <Modal
          title={`Edit ${editingGroup._nodeType === "game" ? "Game" : "Affiliation"}`}
          onClose={() => { setEditingGroup(null); setEditGroupImage(null); }}>
          <div style={labelStyle}>
            <span>Name</span>
            <div style={{ color: "#e8e0f0", fontSize: 14, fontWeight: "bold", paddingTop: 2 }}>{editingGroup.name}</div>
          </div>
          <ModalField label="Description" value={editGroupForm.description} multiline
            onChange={v => setEditGroupForm(f => ({ ...f, description: v }))} />
          <ImagePicker current={editingGroup.image_url} preview={editGroupImage} onPick={file => openCrop(file, "group")} />
          <button onClick={handleUpdateGroup} style={btnPrimary}>Save</button>
        </Modal>
      )}

      {/* ── Add Relationship ── */}
      {addingEdge && (
        <Modal title="Add Relationship" onClose={() => setAddingEdge(false)}>
          <label style={labelStyle}>From
            <select value={newEdge.source_id} onChange={e => setNewEdge(f => ({ ...f, source_id: e.target.value }))}>
              <option value="">— select —</option>
              {[...nodes].sort((a, b) => a.name.localeCompare(b.name)).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </label>
          <ComboField label="Type" value={newEdge.rel_type} options={RELATION_TYPES}
            onChange={v => setNewEdge(f => ({ ...f, rel_type: v }))} />
          <label style={labelStyle}>To
            <select value={newEdge.target_id} onChange={e => setNewEdge(f => ({ ...f, target_id: e.target.value }))}>
              <option value="">— select —</option>
              {[...nodes].sort((a, b) => a.name.localeCompare(b.name)).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </label>
          <label style={labelStyle}>Category
            <select value={newEdge.category} onChange={e => setNewEdge(f => ({ ...f, category: e.target.value }))}>
              {RELATION_CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: "#9a91b0", cursor: "pointer" }}>
            <input type="checkbox" checked={newEdge.bidirectional}
              onChange={e => setNewEdge(f => ({ ...f, bidirectional: e.target.checked }))}
              style={{ width: "auto", flexShrink: 0 }} />
            Bidirectional (also create reverse)
          </label>
          <button onClick={handleAddEdge} style={btnPrimary}>Create</button>
        </Modal>
      )}

      {/* ── Edit Relationship ── */}
      {editingEdge && (
        <Modal title="Edit Relationship" onClose={() => setEditingEdge(null)}>
          <ComboField label="Type" value={editEdgeForm.rel_type} options={RELATION_TYPES}
            onChange={v => setEditEdgeForm(f => ({ ...f, rel_type: v }))} />
          <label style={labelStyle}>Category
            <select value={editEdgeForm.category} onChange={e => setEditEdgeForm(f => ({ ...f, category: e.target.value }))}>
              {RELATION_CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: "#9a91b0", cursor: "pointer" }}>
            <input type="checkbox" checked={editEdgeForm.bidirectional}
              onChange={e => setEditEdgeForm(f => ({ ...f, bidirectional: e.target.checked }))}
              style={{ width: "auto", flexShrink: 0 }} />
            Also create reverse relationship
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={handleUpdateEdge} style={{ ...btnPrimary, flex: 1, width: "auto" }}>Save</button>
            <button onClick={() => handleDeleteEdge(editingEdge.id)}
              style={{ background: "#5a2a2a", color: "#e06c75", flex: 1, padding: "8px 0", borderRadius: 4 }}>
              Delete
            </button>
          </div>
        </Modal>
      )}

      {/* ── Add Affiliation ── */}
      {addingAffiliation && (
        <Modal title="Add Affiliation" onClose={() => setAddingAffiliation(false)}>
          <ModalField label="Name *" value={newAffiliationName} onChange={setNewAffiliationName} />
          <button onClick={handleAddAffiliation} style={btnPrimary}>Add</button>
        </Modal>
      )}

      {cropFile && (
        <CropModal file={cropFile} onConfirm={handleCropConfirm}
          onCancel={() => { setCropFile(null); setCropTarget(null); }} />
      )}
    </div>
  );
}

// ── Shared components ──────────────────────────────────────────────────────────

function NodePopup({ node, screenX, screenY, onEdit, onDelete }) {
  return (
    <div onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      style={{
        position: "fixed", left: screenX, top: screenY,
        transform: "translate(-50%, calc(-100% - 18px))",
        background: "#1a1a2e", border: "1px solid #7c6fcd", borderRadius: 8,
        padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8,
        zIndex: 50, boxShadow: "0 4px 20px rgba(0,0,0,0.7)", maxWidth: 230, minWidth: 140,
      }}>
      <span style={{ fontSize: 13, fontWeight: "bold", color: "#c3b1e1" }}>{node.name}</span>
      {node.description && (
        <p style={{ fontSize: 11, color: "#9a91b0", margin: 0, lineHeight: 1.5 }}>{node.description}</p>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={onEdit}   style={{ background: "#7c6fcd", color: "#fff",    fontSize: 12, padding: "3px 10px", flex: 1 }}>Edit</button>
        <button onClick={onDelete} style={{ background: "#5a2a2a", color: "#e06c75", fontSize: 12, padding: "3px 10px", flex: 1 }}>Delete</button>
      </div>
    </div>
  );
}

function EdgePopup({ edge, nodes, screenX, screenY, onEdit, onDelete, onClose }) {
  const sourceName = nodes.find(n => n.id === edge.source)?.name || "?";
  const targetName = nodes.find(n => n.id === edge.target)?.name || "?";
  const categoryColor = { "원작": "#c3b1e1", "2차 창작": "#6fcdbd", "밈": "#e06c75" };

  return (
    <div onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      style={{
        position: "fixed", left: screenX, top: screenY,
        transform: "translate(-50%, calc(-100% - 18px))",
        background: "#1a1a2e", border: "1px solid #44415a", borderRadius: 8,
        padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8,
        zIndex: 50, boxShadow: "0 4px 20px rgba(0,0,0,0.7)", minWidth: 180, maxWidth: 260,
      }}>
      <div style={{ fontSize: 12, color: "#9a91b0", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <span style={{ color: "#c3b1e1", fontWeight: "bold" }}>{sourceName}</span>
        <span style={{ color: "#7c6fcd" }}>→</span>
        <span style={{ color: "#c3b1e1", fontWeight: "bold" }}>{targetName}</span>
      </div>
      <div style={{ fontSize: 12 }}>
        <span style={{ color: "#9a91b0" }}>Type: </span>
        <strong style={{ color: "#e8e0f0" }}>{edge.type}</strong>
      </div>
      <div style={{ fontSize: 12 }}>
        <span style={{ color: "#9a91b0" }}>Category: </span>
        <strong style={{ color: categoryColor[edge.category] || "#e8e0f0" }}>{edge.category || "원작"}</strong>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={onEdit}   style={{ background: "#7c6fcd", color: "#fff",    fontSize: 12, padding: "3px 10px", flex: 1 }}>Edit</button>
        <button onClick={onDelete} style={{ background: "#5a2a2a", color: "#e06c75", fontSize: 12, padding: "3px 10px", flex: 1 }}>Delete</button>
        <button onClick={onClose}  style={{ background: "none", border: "1px solid #44415a", color: "#9a91b0", fontSize: 12, padding: "3px 10px" }}>✕</button>
      </div>
    </div>
  );
}

function GroupPopup({ group, screenX, screenY, onEdit, onClose }) {
  const borderColor = group._nodeType === "game" ? "#c3b1e1" : "#6fcdbd";
  const nameColor   = group._nodeType === "game" ? "#c3b1e1" : "#6fcdbd";
  return (
    <div onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      style={{
        position: "fixed", left: screenX, top: screenY,
        transform: "translate(-50%, calc(-100% - 18px))",
        background: "#1a1a2e", border: `1px solid ${borderColor}`, borderRadius: 8,
        padding: "10px 14px", display: "flex", flexDirection: "column", gap: 8,
        zIndex: 50, boxShadow: "0 4px 20px rgba(0,0,0,0.7)", maxWidth: 230, minWidth: 140,
      }}>
      <span style={{ fontSize: 11, color: "#9a91b0", textTransform: "uppercase", letterSpacing: 1 }}>
        {group._nodeType === "game" ? "Game" : "Affiliation"}
      </span>
      <span style={{ fontSize: 13, fontWeight: "bold", color: nameColor }}>{group.name}</span>
      {group.description && (
        <p style={{ fontSize: 11, color: "#9a91b0", margin: 0, lineHeight: 1.5 }}>{group.description}</p>
      )}
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={onEdit}  style={{ background: "#44415a", color: "#e8e0f0", fontSize: 12, padding: "3px 10px", flex: 1 }}>Edit</button>
        <button onClick={onClose} style={{ background: "none", border: "1px solid #44415a", color: "#9a91b0", fontSize: 12, padding: "3px 10px", flex: 1 }}>✕</button>
      </div>
    </div>
  );
}

function ComboField({ label, value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const sorted = [...options].sort((a, b) => a.localeCompare(b));
  const filtered = query
    ? sorted.filter(o => o.toLowerCase().includes(query.toLowerCase()))
    : sorted;

  const handleSelect = (opt) => { onChange(opt); setOpen(false); setQuery(""); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a91b0" }}>
      <span>{label}</span>
      <div style={{ position: "relative" }}>
        <input
          value={open ? query : value}
          onFocus={() => { setOpen(true); setQuery(""); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={e => setQuery(e.target.value)}
          placeholder="Select or type..."
          style={{ width: "100%", boxSizing: "border-box" }}
        />
        {open && (
          <div style={{
            position: "absolute", top: "calc(100% + 2px)", left: 0, right: 0,
            background: "#1e1e2e", border: "1px solid #44415a", borderRadius: 4,
            zIndex: 200, maxHeight: 180, overflowY: "auto",
            boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
          }}>
            {filtered.map(o => (
              <div key={o} onMouseDown={() => handleSelect(o)}
                style={{
                  padding: "7px 10px", cursor: "pointer", fontSize: 13,
                  color: o === value ? "#c3b1e1" : "#e8e0f0",
                  background: o === value ? "#2a1f4a" : "transparent",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "#2a2a4a"; }}
                onMouseLeave={e => { e.currentTarget.style.background = o === value ? "#2a1f4a" : "transparent"; }}
              >{o}</div>
            ))}
            {query && !options.some(o => o.toLowerCase() === query.toLowerCase()) && (
              <div onMouseDown={() => { onChange(query); setOpen(false); setQuery(""); }}
                style={{ padding: "7px 10px", cursor: "pointer", color: "#9a91b0", fontSize: 12, borderTop: "1px solid #44415a" }}>
                Use "{query}"
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MultiComboField({ label, values, onChange, options }) {
  const [input, setInput] = useState("");
  const id = `dl-m-${label}`;

  const sorted = [...options].sort((a, b) => a.localeCompare(b));

  const add = (val) => {
    const t = val.trim();
    if (t && !values.includes(t)) onChange([...values, t]);
    setInput("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 13, color: "#9a91b0" }}>{label}</span>
      {values.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {values.map(v => (
            <span key={v} style={{ background: "#2a1f4a", color: "#c3b1e1", borderRadius: 12, padding: "2px 8px", fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
              {v}
              <button onClick={() => onChange(values.filter(x => x !== v))}
                style={{ background: "none", color: "#9a91b0", padding: "0 1px", fontSize: 14, lineHeight: 1 }}>×</button>
            </span>
          ))}
        </div>
      )}
      <input list={id} value={input}
        onChange={e => { const v = e.target.value; setInput(v); if (sorted.includes(v)) add(v); }}
        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(input); } }}
        placeholder="Select or type, press Enter to add" />
      <datalist id={id}>{sorted.filter(o => !values.includes(o)).map(o => <option key={o} value={o} />)}</datalist>
    </div>
  );
}

function ImagePicker({ current, preview, onPick }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 11, color: "#9a91b0", textTransform: "uppercase" }}>Image</span>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {(preview || current) && (
          <img src={preview ? URL.createObjectURL(preview) : current} alt="portrait"
            style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", border: "2px solid #7c6fcd" }} />
        )}
        <label style={{ cursor: "pointer", background: "#1e1e2e", border: "1px solid #44415a", borderRadius: 4, padding: "5px 10px", fontSize: 12, color: "#c3b1e1" }}>
          {current || preview ? "Replace" : "Choose image"}
          <input type="file" accept="image/*" style={{ display: "none" }}
            onChange={e => { if (e.target.files[0]) { onPick(e.target.files[0]); e.target.value = ""; } }} />
        </label>
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>
      <div style={{ background: "#13131f", border: "1px solid #44415a", borderRadius: 8, padding: 24, width: 390, display: "flex", flexDirection: "column", gap: 12, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 15 }}>{title}</h2>
          <button onClick={onClose} style={{ background: "none", color: "#9a91b0", fontSize: 16 }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalField({ label, value, onChange, multiline = false }) {
  return (
    <label style={labelStyle}>
      {label}
      {multiline
        ? <textarea rows={3} value={value} onChange={e => onChange(e.target.value)} />
        : <input value={value} onChange={e => onChange(e.target.value)} />}
    </label>
  );
}

const labelStyle = { display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a91b0" };
const btnPrimary = { background: "#7c6fcd", color: "#fff", width: "100%", padding: "8px 0", borderRadius: 4 };
