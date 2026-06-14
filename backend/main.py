from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from neo4j import GraphDatabase
from pydantic import BaseModel
from typing import Optional, List
import os, uuid, shutil
from dotenv import load_dotenv

load_dotenv()
os.makedirs("static/images", exist_ok=True)

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.mount("/static", StaticFiles(directory="static"), name="static")

driver = GraphDatabase.driver(
    os.getenv("NEO4J_URI", "bolt://localhost:7687"),
    auth=(os.getenv("NEO4J_USER", "neo4j"), os.getenv("NEO4J_PASSWORD", "password")),
)

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def node_to_dict(node) -> dict:
    # Backward compat: old nodes stored game as a string, new ones use games (list)
    games = node.get("games")
    if games is None:
        old = node.get("game", "")
        games = [old] if old else []
    else:
        games = list(games)
    return {
        "id": node.element_id,
        "name": node.get("name", ""),
        "species": node.get("species", ""),
        "games": games,
        "affiliation": node.get("affiliation") or None,
        "description": node.get("description", ""),
        "image_url": node.get("image_url") or None,
    }


def edge_to_dict(a, rel, b) -> dict:
    return {
        "id": rel.element_id,
        "source": a.element_id,
        "target": b.element_id,
        "type": rel.type,
        "category": rel.get("category", "원작"),
    }


def group_to_dict(node) -> dict:
    return {
        "id": node.element_id,
        "type": node.get("type", ""),
        "name": node.get("name", ""),
        "description": node.get("description", ""),
        "image_url": node.get("image_url") or None,
    }


class CharacterIn(BaseModel):
    name: str
    species: Optional[str] = ""
    games: List[str] = []
    affiliation: Optional[str] = ""
    description: Optional[str] = ""


class RelationshipIn(BaseModel):
    source_id: str
    target_id: str
    rel_type: str
    category: str = "원작"


class RelationshipUpdate(BaseModel):
    rel_type: str
    category: str = "원작"


class GroupIn(BaseModel):
    type: str  # "game" | "affiliation"
    name: str
    description: Optional[str] = ""


class GroupUpdate(BaseModel):
    description: str = ""


# ── Graph ─────────────────────────────────────────────────────────────────────

@app.get("/api/graph")
def get_graph():
    with driver.session() as s:
        nodes = [node_to_dict(r["c"]) for r in s.run("MATCH (c:Character) RETURN c")]
        edges = [
            edge_to_dict(r["a"], r["rel"], r["b"])
            for r in s.run("MATCH (a:Character)-[rel]->(b:Character) RETURN a, rel, b")
        ]
    return {"nodes": nodes, "edges": edges}


# ── Nodes ─────────────────────────────────────────────────────────────────────

@app.post("/api/nodes", status_code=201)
def create_node(char: CharacterIn):
    with driver.session() as s:
        result = s.run(
            "CREATE (c:Character {name:$name,species:$species,games:$games,affiliation:$aff,description:$desc}) RETURN c",
            name=char.name, species=char.species, games=char.games,
            aff=char.affiliation, desc=char.description,
        )
        return node_to_dict(result.single()["c"])


@app.put("/api/nodes/{node_id}")
def update_node(node_id: str, char: CharacterIn):
    with driver.session() as s:
        result = s.run(
            """MATCH (c:Character) WHERE elementId(c)=$id
               SET c.name=$name, c.species=$species, c.games=$games,
                   c.affiliation=$aff, c.description=$desc
               RETURN c""",
            id=node_id, name=char.name, species=char.species, games=char.games,
            aff=char.affiliation, desc=char.description,
        )
        row = result.single()
        if not row:
            raise HTTPException(404, "Character not found")
        return node_to_dict(row["c"])


@app.post("/api/nodes/{node_id}/image")
async def upload_image(node_id: str, file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(400, "Unsupported file type")
    filename = f"{uuid.uuid4()}{ext}"
    dest = f"static/images/{filename}"
    with open(dest, "wb") as f:
        shutil.copyfileobj(file.file, f)
    image_url = f"/static/images/{filename}"
    with driver.session() as s:
        result = s.run(
            "MATCH (c:Character) WHERE elementId(c)=$id SET c.image_url=$url RETURN c",
            id=node_id, url=image_url,
        )
        row = result.single()
        if not row:
            os.remove(dest)
            raise HTTPException(404, "Character not found")
        return node_to_dict(row["c"])


@app.delete("/api/nodes/{node_id}")
def delete_node(node_id: str):
    with driver.session() as s:
        row = s.run(
            "MATCH (c:Character) WHERE elementId(c)=$id RETURN c.image_url AS url", id=node_id
        ).single()
        if row and row["url"]:
            path = row["url"].lstrip("/")
            if os.path.exists(path):
                os.remove(path)
        s.run("MATCH (c:Character) WHERE elementId(c)=$id DETACH DELETE c", id=node_id)
    return {"ok": True}


# ── Edges ─────────────────────────────────────────────────────────────────────

@app.post("/api/edges", status_code=201)
def create_edge(rel: RelationshipIn):
    safe_type = "".join(c for c in rel.rel_type if c.isalnum() or c == "_").upper()
    if not safe_type:
        raise HTTPException(400, "Invalid relationship type")
    with driver.session() as s:
        result = s.run(
            f"""MATCH (a:Character) WHERE elementId(a)=$src
                MATCH (b:Character) WHERE elementId(b)=$tgt
                CREATE (a)-[r:{safe_type} {{category:$cat}}]->(b)
                RETURN a, r, b""",
            src=rel.source_id, tgt=rel.target_id, cat=rel.category,
        )
        row = result.single()
        if not row:
            raise HTTPException(404, "One or both characters not found")
        return edge_to_dict(row["a"], row["r"], row["b"])


@app.put("/api/edges/{edge_id}")
def update_edge(edge_id: str, update: RelationshipUpdate):
    safe_type = "".join(c for c in update.rel_type if c.isalnum() or c == "_").upper()
    if not safe_type:
        raise HTTPException(400, "Invalid relationship type")
    with driver.session() as s:
        # Relationship types are immutable in Neo4j — delete and recreate
        row = s.run(
            "MATCH (a)-[r]->(b) WHERE elementId(r)=$id RETURN elementId(a) AS src, elementId(b) AS tgt",
            id=edge_id,
        ).single()
        if not row:
            raise HTTPException(404, "Relationship not found")
        src_id, tgt_id = row["src"], row["tgt"]
        s.run("MATCH ()-[r]->() WHERE elementId(r)=$id DELETE r", id=edge_id)
        result = s.run(
            f"""MATCH (a:Character) WHERE elementId(a)=$src
                MATCH (b:Character) WHERE elementId(b)=$tgt
                CREATE (a)-[r:{safe_type} {{category:$cat}}]->(b)
                RETURN a, r, b""",
            src=src_id, tgt=tgt_id, cat=update.category,
        )
        return edge_to_dict(*result.single().values())


@app.delete("/api/edges/{edge_id}")
def delete_edge(edge_id: str):
    with driver.session() as s:
        s.run("MATCH ()-[r]->() WHERE elementId(r)=$id DELETE r", id=edge_id)
    return {"ok": True}


# ── Groups (Game / Affiliation nodes) ─────────────────────────────────────────

@app.get("/api/groups")
def get_groups():
    with driver.session() as s:
        return [group_to_dict(r["g"]) for r in s.run("MATCH (g:Group) RETURN g")]


@app.post("/api/groups", status_code=201)
def upsert_group(group: GroupIn):
    with driver.session() as s:
        result = s.run(
            """MERGE (g:Group {type:$type, name:$name})
               SET g.description=$desc
               RETURN g""",
            type=group.type, name=group.name, desc=group.description,
        )
        return group_to_dict(result.single()["g"])


@app.put("/api/groups/{group_id}")
def update_group(group_id: str, update: GroupUpdate):
    with driver.session() as s:
        result = s.run(
            "MATCH (g:Group) WHERE elementId(g)=$id SET g.description=$desc RETURN g",
            id=group_id, desc=update.description,
        )
        row = result.single()
        if not row:
            raise HTTPException(404, "Group not found")
        return group_to_dict(row["g"])


@app.post("/api/groups/{group_id}/image")
async def upload_group_image(group_id: str, file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(400, "Unsupported file type")
    filename = f"{uuid.uuid4()}{ext}"
    dest = f"static/images/{filename}"
    with open(dest, "wb") as f_out:
        shutil.copyfileobj(file.file, f_out)
    image_url = f"/static/images/{filename}"
    with driver.session() as s:
        result = s.run(
            "MATCH (g:Group) WHERE elementId(g)=$id SET g.image_url=$url RETURN g",
            id=group_id, url=image_url,
        )
        row = result.single()
        if not row:
            os.remove(dest)
            raise HTTPException(404, "Group not found")
        return group_to_dict(row["g"])
