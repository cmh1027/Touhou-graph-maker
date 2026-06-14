import { useEffect, useRef } from "react";
import cytoscape from "cytoscape";

const CY_STYLE = [
  // ── Character nodes ──────────────────────────────────────────────────────
  {
    selector: "node:not([_nodeType])",
    style: {
      label: "data(name)",
      "background-color": "#7c6fcd",
      color: "#fff",
      "font-size": 12,
      "text-valign": "bottom",
      "text-margin-y": 4,
      width: 60,
      height: 60,
      "border-width": 2,
      "border-color": "#44415a",
      shape: "ellipse",
      "background-image": (ele) => {
        const url = ele.data("image_url");
        if (!url) return "none";
        return url.startsWith("http") ? url : window.location.origin + url;
      },
      "background-fit": "cover",
      "background-clip": "node",
    },
  },
  {
    selector: "node[image_url]:not([_nodeType])",
    style: {
      "background-color": "#1e1e2e",
      "border-width": 3,
      "border-color": "#7c6fcd",
    },
  },
  // ── Group nodes (game / affiliation) — circular, label below ─────────────
  {
    selector: "node[_nodeType]",
    style: {
      label: "data(name)",
      shape: "ellipse",
      width: 72,
      height: 72,
      "font-size": 11,
      "font-weight": "bold",
      "text-valign": "bottom",
      "text-margin-y": 4,
      "background-image": "none",
    },
  },
  {
    selector: "node[_nodeType='game']",
    style: {
      "background-color": "#2a1a4e",
      "border-color": "#c3b1e1",
      "border-width": 2,
      color: "#c3b1e1",
    },
  },
  {
    selector: "node[_nodeType='affiliation']",
    style: {
      "background-color": "#1a3040",
      "border-color": "#6fcdbd",
      "border-width": 2,
      color: "#6fcdbd",
    },
  },
  // Group nodes with images — circular portrait
  {
    selector: "node[_nodeType][image_url]",
    style: {
      "background-image": (ele) => {
        const url = ele.data("image_url");
        if (!url) return "none";
        return url.startsWith("http") ? url : window.location.origin + url;
      },
      "background-fit": "cover",
      "background-clip": "node",
      "background-color": "#1e1e2e",
      "border-width": 3,
    },
  },
  // ── Selected node ────────────────────────────────────────────────────────
  {
    selector: "node:selected",
    style: { "border-color": "#e06c75", "border-width": 4 },
  },
  // ── Regular edges ────────────────────────────────────────────────────────
  {
    selector: "edge:not([_virtual])",
    style: {
      label: "data(type)",
      "curve-style": "bezier",
      "target-arrow-shape": "triangle",
      "line-color": "#44415a",
      "target-arrow-color": "#44415a",
      color: "#9a91b0",
      "font-size": 8,
      "text-background-opacity": 0,
    },
  },
  {
    selector: "edge[category='2차 창작']",
    style: { "line-style": "dashed" },
  },
  {
    selector: "edge[category='밈']",
    style: { "line-style": "dotted" },
  },
  // ── Virtual group-membership edges ──────────────────────────────────────
  {
    selector: "edge[_virtual]",
    style: {
      label: "",
      "curve-style": "bezier",
      "target-arrow-shape": "triangle",
      "line-color": "#3a3060",
      "target-arrow-color": "#3a3060",
      "line-style": "dashed",
      "line-dash-pattern": [4, 4],
      opacity: 0.45,
      width: 1,
    },
  },
  // ── Selected edge ────────────────────────────────────────────────────────
  {
    selector: "edge:selected",
    style: {
      "line-color": "#e06c75",
      "target-arrow-color": "#e06c75",
      color: "#e06c75",
    },
  },
  // ── Dimmed / highlighted ─────────────────────────────────────────────────
  {
    selector: ".dimmed",
    style: { opacity: 0.08, "z-index": 0 },
  },
  {
    selector: ".highlighted",
    style: { "z-index": 999 },
  },
];

export default function GraphView({ nodes, edges, onSelectNode, onSelectEdge, onSelectGroup, searchQuery, pinnedNodeId }) {
  const containerRef = useRef(null);
  const cyRef = useRef(null);

  useEffect(() => {
    const cy = cytoscape({
      container: containerRef.current,
      style: CY_STYLE,
      layout: { name: "cose", animate: false },
      elements: [],
    });
    cyRef.current = cy;

    cy.on("tap", "node", (e) => {
      const data = e.target.data();
      const { pageX, pageY } = e.originalEvent;

      cy.elements().addClass("dimmed").removeClass("highlighted");
      e.target.addClass("highlighted").removeClass("dimmed");
      e.target.connectedEdges().addClass("highlighted").removeClass("dimmed");
      e.target.connectedEdges().connectedNodes().addClass("highlighted").removeClass("dimmed");

      if (data._nodeType) {
        onSelectGroup?.({ data, screenX: pageX, screenY: pageY });
        return;
      }
      onSelectNode({ data, screenX: pageX, screenY: pageY });
    });

    cy.on("tap", "edge", (e) => {
      const data = e.target.data();
      if (data._virtual) return;

      cy.elements().addClass("dimmed").removeClass("highlighted");
      e.target.addClass("highlighted").removeClass("dimmed");
      e.target.connectedNodes().addClass("highlighted").removeClass("dimmed");

      const { pageX, pageY } = e.originalEvent;
      // Pass both edge data and the click position so App can show a popup
      onSelectEdge({ data, screenX: pageX, screenY: pageY });
    });

    cy.on("tap", (e) => {
      if (e.target === cy) {
        cy.elements().removeClass("dimmed highlighted");
        onSelectNode(null);
        onSelectEdge(null);
        onSelectGroup?.(null);
      }
    });

    return () => cy.destroy();
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.elements().remove();
    cy.add([
      ...nodes.map((n) => ({ group: "nodes", data: { ...n } })),
      ...edges.map((e) => ({ group: "edges", data: { ...e } })),
    ]);
    cy.layout({
      name: "cose",
      animate: true,
      animationDuration: 500,
      nodeOverlap: 20,
      idealEdgeLength: 120,
    }).run();
  }, [nodes, edges]);

  // Merged highlight effect: search takes priority over pinned node.
  // Depends on nodes/edges so it re-runs after graph elements are refreshed.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    const q = (searchQuery || "").toLowerCase().trim();

    if (q) {
      const matches = cy.nodes().filter(
        (n) => !n.data("_nodeType") && (n.data("name") || "").toLowerCase().includes(q)
      );
      cy.elements().addClass("dimmed").removeClass("highlighted");
      matches.forEach((node) => {
        node.addClass("highlighted").removeClass("dimmed");
        node.connectedEdges().addClass("highlighted").removeClass("dimmed");
        node.connectedEdges().connectedNodes().addClass("highlighted").removeClass("dimmed");
      });
      return;
    }

    if (pinnedNodeId) {
      const pinned = cy.getElementById(pinnedNodeId);
      if (pinned.length) {
        cy.elements().addClass("dimmed").removeClass("highlighted");
        pinned.addClass("highlighted").removeClass("dimmed");
        pinned.connectedEdges().addClass("highlighted").removeClass("dimmed");
        pinned.connectedEdges().connectedNodes().addClass("highlighted").removeClass("dimmed");
        return;
      }
    }

    cy.elements().removeClass("dimmed highlighted");
  }, [searchQuery, pinnedNodeId, nodes, edges]);

  return <div ref={containerRef} style={{ flex: 1, height: "100%", background: "#0d0d1a" }} />;
}
