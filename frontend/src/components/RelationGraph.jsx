import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactFlow, {
  BaseEdge,
  Background,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlowProvider,
  getBezierPath,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "reactflow";
import "reactflow/dist/style.css";
import { AnimatePresence, motion } from "framer-motion";
import { backdropMotion, getOrigin, originMotion } from "./dialogMotion";
import {
  listCharacters,
  listRelations,
  createRelation,
  updateRelation,
  deleteRelation,
  createCharacter,
  updateCharacter,
  deleteCharacter,
  saveCharacterPosition,
} from "../api/client";
import { useConfirm } from "./ConfirmProvider";

function CharacterNode({ data }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(data.label);
  useEffect(() => setVal(data.label), [data.label]);
  return (
    <div
      className={
        "rf-node" +
        (data.isCenter ? " rf-node-center" : "") +
        (data.pending ? " rf-node-pending" : "")
      }
    >
      {/* 四个固定连接点：上/右/下/左（loose 模式下均可作起点或终点）*/}
      <Handle id="t" type="source" position={Position.Top} />
      <Handle id="r" type="source" position={Position.Right} />
      <Handle id="b" type="source" position={Position.Bottom} />
      <Handle id="l" type="source" position={Position.Left} />
      <button
        className="rf-node-del"
        title="删除人物（含其关系）"
        onClick={(e) => {
          e.stopPropagation();
          data.onDelete();
        }}
      >
        ✕
      </button>
      {editing ? (
        <input
          className="rf-node-input"
          autoFocus
          value={val}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setVal(e.target.value)}
          onBlur={() => {
            setEditing(false);
            const v = val.trim();
            if (v && v !== data.label) data.onRename(v);
            else setVal(data.label);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.target.blur();
            if (e.key === "Escape") {
              setVal(data.label);
              setEditing(false);
            }
          }}
        />
      ) : (
        <div
          className="rf-node-name"
          title="双击改名"
          onDoubleClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
        >
          {data.label}
        </div>
      )}
      {data.role && <div className="rf-node-role">{data.role}</div>}
    </div>
  );
}

const nodeTypes = { character: CharacterNode };

// 自定义关系边：每条边有独立曲率（避免同方向多条线挤在一起），
// 标签用 HTML 渲染（无背景框、随主题变色、可纵向错开避免文字重叠）。
function RelEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
  data,
}) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: data?.curvature ?? 0.25,
  });
  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} />
      {label && (
        <EdgeLabelRenderer>
          <div
            className="rf-edge-label"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${
                labelY + (data?.labelDy || 0)
              }px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const edgeTypes = { rel: RelEdge };

// 径向布局：主角强制居中，其余节点按连接边数分配到不同半径的同心圆上环绕分布。
function computeRadialLayout(chars, rels) {
  const degree = {};
  for (const r of rels) {
    if (r.from_character_id) degree[r.from_character_id] = (degree[r.from_character_id] || 0) + 1;
    if (r.to_character_id) degree[r.to_character_id] = (degree[r.to_character_id] || 0) + 1;
  }
  const center =
    chars.find((c) => (c.role || "").includes("主角")) || chars[0] || null;
  const others = chars.filter((c) => !center || c.id !== center.id);
  const maxDeg = Math.max(1, ...others.map((c) => degree[c.id] || 0));
  const n = others.length;
  const pos = {};
  if (center) pos[center.id] = { x: 0, y: 0 };
  // 更大的半径，给连线留出更多空间，减少挤压
  const minR = 300;
  const maxR = 620;
  others.forEach((c, i) => {
    const deg = degree[c.id] || 0;
    // 边越多 → 半径越小（离主角越近）
    const r = n <= 1 ? minR : maxR - (deg / maxDeg) * (maxR - minR);
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2; // 从正上方开始等分
    pos[c.id] = { x: Math.round(Math.cos(angle) * r), y: Math.round(Math.sin(angle) * r) };
  });
  return { pos, centerId: center ? center.id : null };
}

function GraphInner({ projectId, onError }) {
  const confirm = useConfirm();
  const rf = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [labelEdit, setLabelEdit] = useState(null); // {source,target,ids,value,origin}
  const [pendingSource, setPendingSource] = useState(null); // 点击建立关系：第一个节点
  const relsRef = useRef([]);
  const centerIdRef = useRef(null);

  // 布局/数据变化后重新取景，让整张图（主角居中、其余环绕）落在画布内
  function refit() {
    setTimeout(() => rf.fitView({ padding: 0.28, duration: 400 }), 260);
  }

  const posRef = useRef({});

  const buildNodes = useCallback(
    (chars, pos, centerId) =>
      chars.map((c) => ({
        id: String(c.id),
        type: "character",
        position: pos[c.id] || { x: 0, y: 0 },
        data: {
          label: c.name,
          role: c.role,
          isCenter: c.id === centerId,
          pending: false,
          onDelete: () => removeCharacter(c.id),
          onRename: (name) => renameCharacter(c.id, name),
        },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // 按两节点相对位置选择连接侧（目标在右→右侧出、在下→下侧出…），让线从固定几个点集中发出
  function pickHandles(sp, tp) {
    const dx = tp.x - sp.x;
    const dy = tp.y - sp.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? { s: "r", t: "l" } : { s: "l", t: "r" };
    }
    return dy >= 0 ? { s: "b", t: "t" } : { s: "t", t: "b" };
  }

  // 同一对人物(方向相同)的多条关系合并成一条边，标签用「、」连接，避免文字重叠
  const buildEdges = useCallback((rels, pos) => {
    const groups = new Map();
    for (const r of rels) {
      if (!r.from_character_id || !r.to_character_id) continue;
      const key = `${r.from_character_id}->${r.to_character_id}`;
      if (!groups.has(key)) {
        groups.set(key, {
          source: String(r.from_character_id),
          target: String(r.to_character_id),
          labels: [],
          ids: [],
        });
      }
      const g = groups.get(key);
      const lbl = r.relation_label || r.relation;
      if (lbl) g.labels.push(lbl);
      g.ids.push(r.id);
    }
    const list = [...groups.values()];
    // 同一起点的多条边：给不同曲率 + 纵向错开标签，避免线和文字挤在一起
    const bySource = new Map();
    list.forEach((g) => {
      if (!bySource.has(g.source)) bySource.set(g.source, []);
      bySource.get(g.source).push(g);
    });
    for (const arr of bySource.values()) {
      const n = arr.length;
      arr.forEach((g, i) => {
        const centeredIdx = i - (n - 1) / 2; // 以 0 为中心对称展开
        g.curvature = 0.28 + centeredIdx * 0.16;
        g.labelDy = centeredIdx * 22;
      });
    }
    return list.map((g) => {
      const sp = pos?.[g.source] || { x: 0, y: 0 };
      const tp = pos?.[g.target] || { x: 0, y: 0 };
      const h = pickHandles(sp, tp);
      return {
        id: g.ids.join("_"),
        type: "rel",
        source: g.source,
        target: g.target,
        sourceHandle: h.s,
        targetHandle: h.t,
        label: g.labels.join("、"),
        data: { ids: g.ids, curvature: g.curvature ?? 0.28, labelDy: g.labelDy ?? 0 },
        markerEnd: { type: MarkerType.ArrowClosed },
      };
    });
  }, []);

  async function fetchData() {
    const [chars, rels] = await Promise.all([
      listCharacters(projectId),
      listRelations(projectId),
    ]);
    relsRef.current = rels;
    return { chars, rels };
  }

  // 首次载入：径向布局 + 取景
  async function initialLoad() {
    try {
      const { chars, rels } = await fetchData();
      const { pos, centerId } = computeRadialLayout(chars, rels);
      centerIdRef.current = centerId;
      posRef.current = pos;
      setNodes(buildNodes(chars, pos, centerId));
      setEdges(buildEdges(rels, pos));
      refit();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  // 增量刷新：保留已有节点位置（含拖拽）+ 不重新取景 → 缩放/位移不被重置。
  // 新增的人物放到当前节点群中心附近；新增/删除关系只更新边。
  async function refreshData() {
    try {
      const { chars, rels } = await fetchData();
      const cur = rf.getNodes();
      const posMap = {};
      cur.forEach((n) => {
        posMap[n.id] = n.position;
      });
      const pts = Object.values(posMap);
      const centroid = pts.length
        ? {
            x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
            y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
          }
        : { x: 0, y: 0 };
      const centerId = (chars.find((c) => (c.role || "").includes("主角")) || chars[0] || {}).id;
      const pos = {};
      chars.forEach((c) => {
        pos[c.id] =
          posMap[String(c.id)] || {
            x: centroid.x + (Math.random() * 160 - 80),
            y: centroid.y + (Math.random() * 160 - 80),
          };
      });
      centerIdRef.current = centerId;
      posRef.current = pos;
      setNodes(buildNodes(chars, pos, centerId));
      setEdges(buildEdges(rels, pos));
      // 不调用 refit()，react-flow 会保留当前 zoom/pan
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  useEffect(() => {
    initialLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const onNodeDragStop = useCallback(
    (_, node) => {
      saveCharacterPosition(projectId, Number(node.id), node.position.x, node.position.y).catch(
        (e) => onError(e.friendlyMessage)
      );
    },
    [projectId, onError]
  );

  // 打开关系标注弹窗（已有关系则并入同一条边编辑，否则新建）
  function openRelationEditor(source, target) {
    if (source === target) return;
    const existing = relsRef.current.filter(
      (r) =>
        String(r.from_character_id) === source &&
        String(r.to_character_id) === target
    );
    setLabelEdit({
      source,
      target,
      ids: existing.map((r) => r.id),
      value: existing.map((r) => r.relation_label || r.relation).filter(Boolean).join("、"),
      origin: getOrigin(),
    });
  }

  // 方式一：拖拽 Handle 连线
  const onConnect = useCallback((params) => {
    openRelationEditor(params.source, params.target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 方式二（主推）：点一个节点 → 再点另一个节点 → 建立关系
  const onNodeClick = useCallback(
    (_, node) => {
      setPendingSource((prev) => {
        if (!prev) return node.id; // 选中第一个
        if (prev === node.id) return null; // 再点自己 = 取消
        openRelationEditor(prev, node.id); // 选中第二个 → 弹窗
        return null;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const onPaneClick = useCallback(() => setPendingSource(null), []);

  async function renameCharacter(id, name) {
    try {
      await updateCharacter(projectId, id, { name });
      await refreshData();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function addNode() {
    try {
      await createCharacter(projectId, { name: "新角色" });
      await refreshData();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  // 高亮「待连接」的第一个节点
  useEffect(() => {
    setNodes((ns) =>
      ns.map((n) => ({ ...n, data: { ...n.data, pending: n.id === pendingSource } }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSource]);

  const onEdgeClick = useCallback((_, edge) => {
    setLabelEdit({
      source: edge.source,
      target: edge.target,
      ids: edge.data?.ids || [],
      value: edge.label || "",
      origin: getOrigin(),
    });
  }, []);

  async function removeCharacter(id) {
    const ok = await confirm({
      title: "删除人物",
      message: "删除该人物节点及其所有关系连线？此操作不可恢复。",
    });
    if (!ok) return;
    try {
      await deleteCharacter(projectId, id);
      await refreshData();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function submitLabel() {
    const value = labelEdit.value.trim();
    try {
      const ids = labelEdit.ids || [];
      if (ids.length) {
        // 合并：第一条存全部标签，多余的删掉
        await updateRelation(projectId, ids[0], { relation_label: value });
        for (const extra of ids.slice(1)) await deleteRelation(projectId, extra);
      } else {
        await createRelation(projectId, {
          from_character_id: Number(labelEdit.source),
          to_character_id: Number(labelEdit.target),
          relation_label: value,
        });
      }
      setLabelEdit(null);
      await refreshData();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function removeEdge() {
    try {
      for (const id of labelEdit.ids || []) await deleteRelation(projectId, id);
      setLabelEdit(null);
      await refreshData();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  const empty = useMemo(() => nodes.length === 0, [nodes]);
  const isEdit = (labelEdit?.ids || []).length > 0;

  return (
    <div className="graph-wrap">
      <div className="graph-toolbar">
        <button className="primary" onClick={addNode}>
          + 新建角色
        </button>
        <span className="graph-tip">
          {pendingSource
            ? "已选中一个节点，点击另一个节点即可建立关系（点空白处取消）"
            : "点击一个节点，再点另一个节点即可建立关系；也可拖拽节点四周的连接点连线"}
        </span>
      </div>
      {empty && (
        <div className="graph-empty muted">
          还没有人物。点「+ 新建角色」在画布上创建，或在「章节写作」里用 🪄 AI 提取。
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onEdgeClick={onEdgeClick}
        connectionMode={ConnectionMode.Loose}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        minZoom={0.2}
        fitView
        fitViewOptions={{ padding: 0.28 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={18} />
        <Controls />
      </ReactFlow>

      <AnimatePresence>
        {labelEdit && (
          <motion.div
            className="modal-backdrop"
            onClick={() => setLabelEdit(null)}
            {...backdropMotion}
          >
            <motion.div
              className="modal confirm-modal"
              onClick={(e) => e.stopPropagation()}
              {...originMotion(labelEdit.origin)}
            >
              <h2>{isEdit ? "编辑关系" : "新建关系"}</h2>
              <div className="field" style={{ marginTop: 10 }}>
                <label>关系标签（多个关系用「、」连接）</label>
                <input
                  autoFocus
                  value={labelEdit.value}
                  placeholder="师徒 / 仇人 / 暗恋…"
                  onChange={(e) =>
                    setLabelEdit({ ...labelEdit, value: e.target.value })
                  }
                  onKeyDown={(e) => e.key === "Enter" && submitLabel()}
                />
              </div>
              <div className="modal-actions">
                {isEdit && (
                  <button className="left danger" onClick={removeEdge}>
                    删除连线
                  </button>
                )}
                <button onClick={() => setLabelEdit(null)}>取消</button>
                <button className="primary" onClick={submitLabel}>
                  保存
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function RelationGraph(props) {
  // ReactFlowProvider 提供 useReactFlow（setCenter 等）能力
  return (
    <ReactFlowProvider>
      <GraphInner {...props} />
    </ReactFlowProvider>
  );
}
