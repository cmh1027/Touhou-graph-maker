const BASE = "/api";

export async function fetchGraph() {
  const res = await fetch(`${BASE}/graph`);
  return res.json();
}

export async function createNode(data) {
  const res = await fetch(`${BASE}/nodes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function updateNode(id, data) {
  const res = await fetch(`${BASE}/nodes/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function deleteNode(id) {
  await fetch(`${BASE}/nodes/${id}`, { method: "DELETE" });
}

export async function createEdge(data) {
  const res = await fetch(`${BASE}/edges`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function updateEdge(id, data) {
  const res = await fetch(`${BASE}/edges/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function deleteEdge(id) {
  await fetch(`${BASE}/edges/${id}`, { method: "DELETE" });
}

export async function uploadImage(nodeId, file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/nodes/${nodeId}/image`, {
    method: "POST",
    body: form,
  });
  return res.json();
}

export async function fetchGroups() {
  const res = await fetch(`${BASE}/groups`);
  return res.json();
}

export async function upsertGroup(data) {
  const res = await fetch(`${BASE}/groups`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function updateGroup(id, data) {
  const res = await fetch(`${BASE}/groups/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function uploadGroupImage(groupId, file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/groups/${groupId}/image`, {
    method: "POST",
    body: form,
  });
  return res.json();
}
