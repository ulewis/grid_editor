(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SAMPLE = `<inventario>
    <producto id="P01">
        <nombre>Teclado</nombre>
        <stock>12</stock>
    </producto>
    <producto id="P02">
        <nombre>Monitor</nombre>
        <stock>5</stock>
    </producto>
    <producto id="P03">
        <nombre>Mouse</nombre>
        <stock>20</stock>
    </producto>
</inventario>`;
  const state = {
    doc: null,
    name: "sin-titulo.xml",
    dirty: false,
    node: null,
    collapsed: new Set(),
    tables: [],
    tableId: null,
    selected: new Set(),
    history: [],
    hi: -1,
    filter: "",
    sort: null,
    page: 1,
    pageSize: 100,
    compare: "",
    compareName: "",
    xsd: "",
    theme: "light",
    search: "",
  };
  const storage = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch {}
    },
  };
  state.theme = storage.get("nexo-xml-theme") || "light";
  const ids = [
    "emptyPasteBtn",
    "copyBtn",
    "pasteBtn",
    "pasteDialog",
    "pasteEditor",
    "pasteMessage",
    "cancelPasteBtn",
    "processPasteBtn",
    "openBtn",
    "saveBtn",
    "undoBtn",
    "redoBtn",
    "validateBtn",
    "themeBtn",
    "fileInput",
    "fileStatus",
    "outlinePanel",
    "collectionsPanel",
    "treeView",
    "tableList",
    "sidebarStats",
    "structuredView",
    "tableView",
    "sourceView",
    "xpathView",
    "xsdView",
    "diffView",
    "structuredSubtitle",
    "structuredSearch",
    "expandAllBtn",
    "collapseAllBtn",
    "structuredEmpty",
    "structuredScroll",
    "structuredGrid",
    "emptyOpenBtn",
    "loadSampleBtn",
    "gridTitle",
    "gridSubtitle",
    "gridSearch",
    "addRowBtn",
    "duplicateRowBtn",
    "deleteRowBtn",
    "tableCollectionBar",
    "gridWrap",
    "dataGrid",
    "gridFooter",
    "selectionStatus",
    "prevPageBtn",
    "nextPageBtn",
    "pageStatus",
    "pageSizeSelect",
    "sourceEditor",
    "lineNumbers",
    "prettyBtn",
    "minifyBtn",
    "applySourceBtn",
    "sourceMessage",
    "xpathInput",
    "runXpathBtn",
    "xpathSummary",
    "xpathResults",
    "openXsdBtn",
    "xsdFileInput",
    "runXsdBtn",
    "xsdEditor",
    "xsdStatus",
    "xsdCount",
    "xsdResults",
    "openCompareBtn",
    "compareFileInput",
    "runDiffBtn",
    "diffMeta",
    "diffResults",
    "inspectorEmpty",
    "inspector",
    "inspectorPath",
    "nodeNameInput",
    "nodeTextInput",
    "applyInspectorBtn",
    "attributeList",
    "addAttributeBtn",
    "addChildBtn",
    "duplicateNodeBtn",
    "deleteNodeBtn",
    "statusLeft",
    "wellFormedStatus",
    "nodeCountStatus",
    "sizeStatus",
    "dropOverlay",
    "toastHost",
  ];
  const e = {};
  ids.forEach((id) => (e[id] = $(id)));
  function toast(msg, type = "info") {
    const d = document.createElement("div");
    d.className = "toast " + type;
    d.textContent = msg;
    e.toastHost.append(d);
    setTimeout(() => d.remove(), 3000);
  }
  function parseXml(text) {
    const d = new DOMParser().parseFromString(text, "application/xml");
    const pe = d.querySelector("parsererror");
    if (pe) throw new Error((pe.textContent || "XML incorrecto").replace(/\s+/g, " ").trim());
    return d;
  }
  function serialize() {
    return state.doc ? new XMLSerializer().serializeToString(state.doc) : "";
  }
  function pretty(xml) {
    try {
      const declaration = (String(xml).match(/^\s*(<\?xml[^?]*\?>)/i) || [])[1] || "";
      const doc = parseXml(xml),
        indent = "    ";
      const escText = (v) =>
        String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const escAttr = (v) =>
        escText(v)
          .replace(/"/g, "&quot;")
          .replace(/\n/g, "&#10;")
          .replace(/\r/g, "&#13;")
          .replace(/\t/g, "&#9;");
      const openTag = (node) =>
        "<" +
        node.nodeName +
        [...node.attributes].map((a) => " " + a.name + '="' + escAttr(a.value) + '"').join("") +
        ">";
      const emptyTag = (node) =>
        "<" +
        node.nodeName +
        [...node.attributes].map((a) => " " + a.name + '="' + escAttr(a.value) + '"').join("") +
        "/>";
      const fmt = (node, depth) => {
        const pad = indent.repeat(depth);
        if (node.nodeType === Node.COMMENT_NODE) return pad + "<!--" + node.nodeValue + "-->";
        if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE)
          return pad + "<?" + node.target + (node.data ? " " + node.data : "") + "?>";
        if (node.nodeType !== Node.ELEMENT_NODE) return "";
        // Conservar el contenido mixto, los espacios de las hojas y los bloques CDATA.
        if (
          !node.children.length ||
          node.getAttribute("xml:space") === "preserve" ||
          [...node.childNodes].some((n) => n.nodeType === 4 || (n.nodeType === 3 && n.nodeValue.trim()))
        ) {
          return pad + new XMLSerializer().serializeToString(node);
        }
        const children = [...node.childNodes].filter(
          (n) => !(n.nodeType === Node.TEXT_NODE && !n.nodeValue.trim()),
        );

        if (!children.length) return pad + emptyTag(node);

        const lines = [pad + openTag(node)];
        for (const child of children) {
          if (
            child.nodeType === Node.ELEMENT_NODE ||
            child.nodeType === Node.COMMENT_NODE ||
            child.nodeType === Node.PROCESSING_INSTRUCTION_NODE
          ) {
            const rendered = fmt(child, depth + 1);
            if (rendered) lines.push(rendered);
          } else if (
            (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) &&
            child.nodeValue.trim()
          ) {
            lines.push(indent.repeat(depth + 1) + escText(child.nodeValue.trim()));
          }
        }
        lines.push(pad + "</" + node.nodeName + ">");
        return lines.join("\n");
      };
      const body = [...doc.childNodes]
        .map((n) => (n === doc.documentElement ? fmt(n, 0) : new XMLSerializer().serializeToString(n)))
        .join("\n");
      return declaration ? declaration + "\n" + body : body;
    } catch {
      return xml;
    }
  }
  function esc(v) {
    return String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  }
  function directText(el) {
    return [...el.childNodes]
      .filter((n) => n.nodeType === 3 || n.nodeType === 4)
      .map((n) => n.nodeValue)
      .join("")
      .trim();
  }
  function setDirectText(el, v) {
    [...el.childNodes].filter((n) => n.nodeType === 3 || n.nodeType === 4).forEach((n) => n.remove());
    if (v !== "") el.insertBefore(state.doc.createTextNode(v), el.firstChild);
  }
  function validName(s) {
    return /^[A-Za-z_][\w.:-]*$/.test(s);
  }
  function pathOf(el) {
    if (!el) return "";
    const out = [];
    let n = el;
    while (n && n.nodeType === 1) {
      let i = 1,
        p = n.previousElementSibling;
      while (p) {
        if (p.nodeName === n.nodeName) i++;
        p = p.previousElementSibling;
      }
      const count = n.parentElement
        ? [...n.parentElement.children].filter((x) => x.nodeName === n.nodeName).length
        : 1;
      out.unshift(n.nodeName + (count > 1 ? `[${i}]` : ""));
      n = n.parentElement;
    }
    return "/" + out.join("/");
  }
  function findByPath(path) {
    if (!state.doc || !path) return null;
    try {
      return state.doc.evaluate(path, state.doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null)
        .singleNodeValue;
    } catch {
      return null;
    }
  }
  function bytes(n) {
    return n < 1024
      ? `${n} B`
      : n < 1048576
        ? `${(n / 1024).toFixed(1)} KB`
        : `${(n / 1048576).toFixed(2)} MB`;
  }
  function snapshot(label) {
    if (!state.doc) return;
    const xml = serialize();
    if (state.history[state.hi]?.xml === xml) return;
    state.history = state.history.slice(0, state.hi + 1);
    state.history.push({ xml, label });
    if (state.history.length > 80) state.history.shift();
    state.hi = state.history.length - 1;
    updateUndo();
  }
  function changed(label, keepPath = state.node ? pathOf(state.node) : null) {
    state.dirty = true;
    snapshot(label);
    refresh(keepPath);
    e.statusLeft.textContent = label;
  }
  function undo() {
    if (state.hi <= 0) return;
    state.hi--;
    restore("Deshacer");
  }
  function redo() {
    if (state.hi >= state.history.length - 1) return;
    state.hi++;
    restore("Rehacer");
  }
  function restore(prefix) {
    try {
      state.doc = parseXml(state.history[state.hi].xml);
      state.node = null;
      state.selected.clear();
      state.dirty = true;
      refresh();
      e.statusLeft.textContent = `${prefix}: ${state.history[state.hi].label}`;
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function updateUndo() {
    e.undoBtn.disabled = state.hi <= 0;
    e.redoBtn.disabled = state.hi < 0 || state.hi >= state.history.length - 1;
  }
  function detectTables() {
    const out = [];
    let id = 0;
    if (!state.doc?.documentElement) return out;
    const walk = (p) => {
      const groups = new Map();
      [...p.children].forEach((c) => {
        if (!groups.has(c.nodeName)) groups.set(c.nodeName, []);
        groups.get(c.nodeName).push(c);
      });
      for (const [name, rows] of groups)
        if (rows.length > 1)
          out.push({ id: "t" + id++, parent: p, rowName: name, rows, path: pathOf(p) + "/" + name });
      [...p.children].forEach(walk);
    };
    walk(state.doc.documentElement);
    if (!out.length && state.doc.documentElement.children.length)
      out.push({
        id: "t0",
        parent: state.doc.documentElement,
        rowName: "*",
        rows: [...state.doc.documentElement.children],
        path: pathOf(state.doc.documentElement) + "/*",
      });
    return out;
  }
  function currentTable() {
    return state.tables.find((t) => t.id === state.tableId) || state.tables[0] || null;
  }
  function siblingIndex(node) {
    if (!node.parentElement) return null;
    const same = [...node.parentElement.children].filter((n) => n.nodeName === node.nodeName);
    return same.length > 1 ? same.indexOf(node) + 1 : null;
  }
  function elementSummary(node) {
    const children = [...node.children];
    if (!children.length) return directText(node);
    const leafs = children
      .filter((c) => !c.children.length)
      .slice(0, 3)
      .map((c) => `${c.nodeName}: ${directText(c)}`)
      .filter(Boolean);
    return (
      leafs.join(" · ") ||
      `${children.length} ${children.length === 1 ? "elemento hijo" : "elementos hijos"}`
    );
  }
  function nodeMatches(node, q) {
    if (!q) return false;
    q = q.toLowerCase();
    if (node.nodeName.toLowerCase().includes(q) || directText(node).toLowerCase().includes(q))
      return true;
    for (const a of node.attributes)
      if (a.name.toLowerCase().includes(q) || a.value.toLowerCase().includes(q)) return true;
    return false;
  }
  function renderStructured() {
    const has = !!state.doc?.documentElement;
    e.structuredEmpty.classList.toggle("hidden", has);
    e.structuredScroll.classList.toggle("hidden", !has);
    e.structuredGrid.innerHTML = "";
    if (!has) return;
    e.structuredSubtitle.textContent = `${state.name} · ${state.doc.querySelectorAll("*").length} ${state.doc.querySelectorAll("*").length === 1 ? "elemento" : "elementos"}`;
    const root = document.createElement("div");
    root.className = "sg-root";
    root.append(makeStructuredNode(state.doc.documentElement, 0));
    e.structuredGrid.append(root);
    if (state.node) {
      const target = e.structuredGrid.querySelector(`[data-path="${CSS.escape(pathOf(state.node))}"]`);
      if (target) target.classList.add("selected");
    }
  }
  function makeStructuredNode(node, depth) {
    const p = pathOf(node),
      kids = [...node.children],
      leaf = !kids.length,
      collapsed = state.collapsed.has(p);
    const wrap = document.createElement("div");
    wrap.className =
      "sg-node" +
      (collapsed ? " collapsed" : "") +
      (state.node === node ? " selected" : "") +
      (nodeMatches(node, state.search) ? " match" : "");
    wrap.dataset.path = p;
    const head = document.createElement("div");
    head.className = "sg-head";
    const toggle = document.createElement("button");
    toggle.className = "sg-toggle" + (leaf ? " spacer" : "");
    toggle.textContent = collapsed ? "▶" : "▼";
    toggle.title = collapsed ? "Expandir" : "Contraer";
    toggle.onclick = (ev) => {
      ev.stopPropagation();
      collapsed ? state.collapsed.delete(p) : state.collapsed.add(p);
      renderStructured();
    };
    const name = document.createElement("div");
    name.className = "sg-name";
    name.innerHTML = `&lt;${esc(node.nodeName)}&gt;${siblingIndex(node) ? ` <span class="sg-index">#${siblingIndex(node)}</span>` : ""}`;
    const value = document.createElement("div");
    value.className = "sg-value-wrap";
    if (leaf) {
      const input = document.createElement("input");
      input.className = "sg-value";
      input.value = directText(node);
      input.title = "Editar valor";
      input.onfocus = () => selectNode(node, false);
      input.onchange = () => {
        setDirectText(node, input.value);
        changed(`Editar <${node.nodeName}>`, p);
      };
      input.onkeydown = (ev) => {
        if (ev.key === "Enter") input.blur();
      };
      value.append(input);
    } else {
      const sum = document.createElement("div");
      sum.className = "sg-summary";
      sum.textContent = elementSummary(node);
      value.append(sum);
    }
    const actions = document.createElement("div");
    actions.className = "sg-actions";
    actions.innerHTML =
      '<button class="sg-action" title="Añadir hijo">＋</button><button class="sg-action" title="Duplicar">⧉</button><button class="sg-action" title="Eliminar">×</button>';
    const [add, dup, del] = actions.children;
    add.onclick = (ev) => {
      ev.stopPropagation();
      selectNode(node, false);
      addChild();
    };
    dup.onclick = (ev) => {
      ev.stopPropagation();
      duplicateNode(node);
    };
    del.onclick = (ev) => {
      ev.stopPropagation();
      deleteNode(node);
    };
    head.append(toggle, name, value, actions);
    head.onclick = (ev) => {
      if (!ev.target.closest("input,button")) selectNode(node, false);
    };
    wrap.append(head);
    if (node.attributes.length) {
      const attrs = document.createElement("div");
      attrs.className = "sg-attrs";
      [...node.attributes].forEach((attr) => {
        const row = document.createElement("div");
        row.className = "sg-attr";
        const n = document.createElement("div");
        n.className = "sg-attr-name";
        n.textContent = "@" + attr.name;
        const input = document.createElement("input");
        input.className = "sg-attr-value";
        input.value = attr.value;
        input.onfocus = () => selectNode(node, false);
        input.onchange = () => {
          node.setAttribute(attr.name, input.value);
          changed(`Editar @${attr.name}`, p);
        };
        row.append(n, input);
        attrs.append(row);
      });
      wrap.append(attrs);
    }
    if (kids.length) {
      const children = document.createElement("div");
      children.className = "sg-children";
      kids.forEach((k) => children.append(makeStructuredNode(k, depth + 1)));
      wrap.append(children);
    }
    return wrap;
  }
  function expandAll() {
    state.collapsed.clear();
    renderStructured();
  }
  function collapseAll() {
    state.collapsed.clear();
    if (state.doc)
      state.doc.querySelectorAll("*").forEach((n) => {
        if (n.children.length && n !== state.doc.documentElement) state.collapsed.add(pathOf(n));
      });
    renderStructured();
  }
  function renderTree() {
    e.treeView.innerHTML = "";
    if (!state.doc?.documentElement) {
      e.treeView.innerHTML = '<div class="empty-mini">Abre un archivo XML.</div>';
      return;
    }
    e.treeView.append(makeTreeNode(state.doc.documentElement));
  }
  function makeTreeNode(node) {
    const wrap = document.createElement("div");
    wrap.className = "tree-node";
    const row = document.createElement("div");
    row.className = "tree-row" + (state.node === node ? " selected" : "");
    const tg = document.createElement("span");
    tg.className = "tree-toggle";
    tg.textContent = node.children.length ? "▾" : "";
    const tag = document.createElement("span");
    tag.className = "tree-tag";
    tag.textContent = "<" + node.nodeName + ">";
    const tx = document.createElement("span");
    tx.className = "tree-text";
    const s = elementSummary(node);
    tx.textContent = s ? " " + s.slice(0, 26) : "";
    row.append(tg, tag, tx);
    row.onclick = () => {
      selectNode(node);
      switchView("structured");
      ensureVisible(node);
    };
    wrap.append(row);
    if (node.children.length) {
      const ch = document.createElement("div");
      ch.className = "tree-children";
      [...node.children].forEach((k) => ch.append(makeTreeNode(k)));
      wrap.append(ch);
    }
    return wrap;
  }
  function ensureVisible(node) {
    let p = node.parentElement;
    while (p) {
      state.collapsed.delete(pathOf(p));
      p = p.parentElement;
    }
    renderStructured();
    requestAnimationFrame(() => {
      const el = e.structuredGrid.querySelector(`[data-path="${CSS.escape(pathOf(node))}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  function renderTables() {
    e.tableList.innerHTML = "";
    e.tableCollectionBar.innerHTML = "";
    if (!state.tables.length) {
      e.tableList.innerHTML = '<div class="empty-mini">No se detectaron colecciones.</div>';
      e.tableCollectionBar.innerHTML = '<span class="empty-mini">No se detectaron colecciones.</span>';
      renderTableGrid();
      return;
    }
    state.tables.forEach((t) => {
      const make = (compact = false) => {
        const b = document.createElement(compact ? "button" : "div");
        b.className = compact
          ? "collection-chip" + (t.id === state.tableId ? " active" : "")
          : "table-item" + (t.id === state.tableId ? " active" : "");
        b.innerHTML = compact
          ? `${esc(t.rowName)} · ${t.rows.length}`
          : `<div class="table-item-name"><span>&lt;${esc(t.rowName)}&gt;</span><span class="table-count">${t.rows.length}</span></div><div class="table-item-path">${esc(t.path)}</div>`;
        b.onclick = () => {
          state.tableId = t.id;
          state.page = 1;
          state.selected.clear();
          renderTables();
          renderTableGrid();
          switchView("table");
        };
        return b;
      };
      e.tableList.append(make(false));
      e.tableCollectionBar.append(make(true));
    });
    renderTableGrid();
  }
  function tableColumns(rows) {
    const m = new Map();
    for (const r of rows) {
      for (const a of r.attributes) {
        const k = "@" + a.name;
        if (!m.has(k)) m.set(k, { key: k, kind: "attr", name: a.name });
      }
      for (const c of r.children) {
        const same = [...r.children].filter((x) => x.nodeName === c.nodeName);
        const kind = c.children.length || same.length > 1 ? "complex" : "child";
        if (!m.has(c.nodeName)) m.set(c.nodeName, { key: c.nodeName, kind, name: c.nodeName });
      }
      if (!r.children.length && !m.has("#text"))
        m.set("#text", { key: "#text", kind: "text", name: "#text" });
    }
    return [...m.values()];
  }
  function tableCell(row, c) {
    if (c.kind === "attr") return row.getAttribute(c.name) || "";
    if (c.kind === "text") return directText(row);
    const matches = [...row.children].filter((x) => x.nodeName === c.name);
    if (!matches.length) return "";
    if (c.kind === "complex")
      return `↳ ${matches.length} ${matches.length === 1 ? "anidado" : "anidados"}`;
    return directText(matches[0]);
  }
  function setTableCell(row, c, v) {
    if (c.kind === "complex") return;
    if (c.kind === "attr") {
      v === "" ? row.removeAttribute(c.name) : row.setAttribute(c.name, v);
    } else if (c.kind === "text") setDirectText(row, v);
    else {
      let ch = [...row.children].find((x) => x.nodeName === c.name);
      if (!ch && v !== "") {
        ch = state.doc.createElement(c.name);
        row.append(ch);
      }
      if (ch) ch.textContent = v;
    }
  }
  function tableModel() {
    const t = currentTable();
    if (!t) return { rows: [], cols: [], pages: 1, total: 0 };
    let rows = [...t.rows],
      cols = tableColumns(rows);
    if (state.filter)
      rows = rows.filter((r) => cols.some((c) => tableCell(r, c).toLowerCase().includes(state.filter)));
    if (state.sort) {
      const c = cols.find((x) => x.key === state.sort.key);
      if (c)
        rows.sort(
          (a, b) =>
            tableCell(a, c).localeCompare(tableCell(b, c), undefined, { numeric: true }) *
            state.sort.dir,
        );
    }
    const total = rows.length,
      pages = Math.max(1, Math.ceil(total / state.pageSize));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * state.pageSize;
    return { t, cols, all: rows, rows: rows.slice(start, start + state.pageSize), pages, total };
  }
  function renderTableGrid() {
    const m = tableModel();
    e.dataGrid.innerHTML = "";
    if (!m.t) {
      e.gridTitle.textContent = "Tabla de datos";
      e.gridSubtitle.textContent = "No se detectaron colecciones";
      e.selectionStatus.textContent = "0 filas";
      return;
    }
    e.gridTitle.textContent = `<${m.t.rowName}>`;
    e.gridSubtitle.textContent = `${m.t.path} · ${m.total} ${m.total === 1 ? "fila" : "filas"}`;
    const thead = e.dataGrid.createTHead(),
      tbody = e.dataGrid.createTBody(),
      hr = thead.insertRow();
    const selh = document.createElement("th");
    selh.className = "row-selector";
    selh.innerHTML = '<input type="checkbox">';
    hr.append(selh);
    selh.firstChild.onchange = (ev) => {
      m.rows.forEach((r) => (ev.target.checked ? state.selected.add(r) : state.selected.delete(r)));
      renderTableGrid();
    };
    m.cols.forEach((c) => {
      const th = document.createElement("th");
      th.textContent = (c.kind === "attr" ? "@" : "") + c.name;
      th.onclick = () => {
        state.sort =
          state.sort?.key === c.key ? { key: c.key, dir: -state.sort.dir } : { key: c.key, dir: 1 };
        renderTableGrid();
      };
      hr.append(th);
    });
    m.rows.forEach((row) => {
      const tr = tbody.insertRow();
      if (state.selected.has(row)) tr.classList.add("selected");
      const s = tr.insertCell();
      s.className = "row-selector";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = state.selected.has(row);
      cb.onchange = () => {
        cb.checked ? state.selected.add(row) : state.selected.delete(row);
        selectNode(row, false);
        renderTableGrid();
      };
      s.append(cb);
      m.cols.forEach((c) => {
        const td = tr.insertCell();
        td.textContent = tableCell(row, c);
        td.title = td.textContent;
        if (c.kind !== "complex") {
          td.className = "editable";
          td.tabIndex = 0;
          td.ondblclick = () => editTableCell(td, row, c);
          td.onkeydown = (ev) => {
            if (ev.key === "Enter") {
              ev.preventDefault();
              editTableCell(td, row, c);
            }
          };
        } else td.style.color = "var(--muted)";
        td.onclick = () => selectNode(row, false);
      });
      tr.onclick = (ev) => {
        if (!ev.target.closest("input")) selectNode(row, false);
      };
    });
    e.selectionStatus.textContent = `${m.total} ${m.total === 1 ? "fila" : "filas"} · ${state.selected.size} en selección`;
    e.pageStatus.textContent = `${state.page} / ${m.pages}`;
    e.prevPageBtn.disabled = state.page <= 1;
    e.nextPageBtn.disabled = state.page >= m.pages;
  }
  function editTableCell(td, row, c) {
    if (td.querySelector("input")) return;
    const old = tableCell(row, c),
      inp = document.createElement("input");
    inp.value = old;
    inp.style.cssText =
      "width:100%;height:27px;border:0;outline:0;background:transparent;color:inherit;font:inherit";
    td.textContent = "";
    td.append(inp);
    inp.focus();
    inp.select();
    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      const v = inp.value;
      td.textContent = v;
      if (v !== old) {
        setTableCell(row, c, v);
        changed("Editar " + c.key, pathOf(row));
      }
    };
    inp.onblur = commit;
    inp.onkeydown = (ev) => {
      if (ev.key === "Enter") inp.blur();
      if (ev.key === "Escape") {
        done = true;
        td.textContent = old;
      }
    };
  }
  function selectNode(node, rerender = true) {
    state.node = node;
    renderInspector();
    renderTree();
    if (rerender) renderStructured();
  }
  function renderInspector() {
    const n = state.node;
    e.inspectorEmpty.classList.toggle("hidden", !!n);
    e.inspector.classList.toggle("hidden", !n);
    if (!n) return;
    e.inspectorPath.textContent = pathOf(n);
    e.nodeNameInput.value = n.nodeName;
    e.nodeTextInput.value = directText(n);
    e.attributeList.innerHTML = "";
    [...n.attributes].forEach((a) => {
      const r = document.createElement("div");
      r.className = "attribute-row";
      const ni = document.createElement("input");
      ni.value = a.name;
      const vi = document.createElement("input");
      vi.value = a.value;
      const del = document.createElement("button");
      del.className = "mini-btn";
      del.textContent = "×";
      vi.onchange = () => {
        n.setAttribute(a.name, vi.value);
        changed("Editar atributo", pathOf(n));
      };
      ni.onchange = () => {
        if (!validName(ni.value)) return toast("El nombre del atributo no es válido.", "error");
        const v = n.getAttribute(a.name);
        n.removeAttribute(a.name);
        n.setAttribute(ni.value, v);
        changed("Renombrar atributo", pathOf(n));
      };
      del.onclick = () => {
        n.removeAttribute(a.name);
        changed("Eliminar atributo", pathOf(n));
      };
      r.append(ni, vi, del);
      e.attributeList.append(r);
    });
  }
  function renameNode(node, newName) {
    const repl = state.doc.createElement(newName);
    [...node.attributes].forEach((a) => repl.setAttribute(a.name, a.value));
    while (node.firstChild) repl.append(node.firstChild);
    node.replaceWith(repl);
    return repl;
  }
  async function promptText(message, def = "") {
    const v = window.prompt(message, def);
    return v === null ? null : v.trim();
  }
  async function addChild() {
    if (!state.node) return;
    const name = await promptText("Nombre del elemento hijo");
    if (!name) return;
    if (!validName(name)) return toast("El nombre del elemento no es válido.", "error");
    const ch = state.doc.createElement(name);
    state.node.append(ch);
    state.collapsed.delete(pathOf(state.node));
    changed("Añadir <" + name + ">", pathOf(state.node));
    state.node = ch;
    renderInspector();
    renderStructured();
  }
  async function addAttribute() {
    if (!state.node) return;
    const name = await promptText("Nombre del atributo");
    if (!name) return;
    if (!validName(name)) return toast("El nombre del atributo no es válido.", "error");
    if (state.node.hasAttribute(name)) return toast("El atributo ya existe.", "error");
    state.node.setAttribute(name, "");
    changed("Añadir @" + name, pathOf(state.node));
  }
  function duplicateNode(node = state.node) {
    if (!node?.parentElement) return toast("No se puede duplicar el elemento raíz.", "error");
    const c = node.cloneNode(true);
    node.after(c);
    changed("Duplicar <" + node.nodeName + ">", pathOf(c));
    state.node = c;
    renderInspector();
    renderStructured();
  }
  function deleteNode(node = state.node) {
    if (!node || node === state.doc?.documentElement)
      return toast("No se puede eliminar el elemento raíz.", "error");
    const parent = node.parentElement,
      p = pathOf(parent);
    node.remove();
    state.node = parent;
    changed("Eliminar elemento", p);
  }
  function addRow() {
    const t = currentTable();
    if (!t) return toast("Selecciona una colección.", "error");
    const tpl = t.rows[0];
    if (!tpl) return;
    const n = tpl.cloneNode(true);
    [...n.attributes].forEach((a) => n.setAttribute(a.name, ""));
    n.querySelectorAll("*").forEach((x) => {
      if (!x.children.length) x.textContent = "";
    });
    if (!n.children.length) n.textContent = "";
    t.parent.append(n);
    state.selected.clear();
    state.selected.add(n);
    state.node = n;
    changed("Añadir fila", pathOf(n));
  }
  function duplicateRow() {
    const n = [...state.selected][0] || state.node;
    if (!n?.parentElement) return toast("Selecciona una fila.", "error");
    duplicateNode(n);
  }
  function deleteRows() {
    if (!state.selected.size) return toast("Selecciona al menos una fila.", "error");
    const parent = [...state.selected][0]?.parentElement;
    [...state.selected].forEach((n) => n.remove());
    state.selected.clear();
    state.node = parent;
    changed("Eliminar filas", parent ? pathOf(parent) : null);
  }
  function syncSource() {
    if (!state.doc) return;
    e.sourceEditor.value = pretty(serialize());
    e.sourceMessage.textContent = "El código corresponde al documento actual.";
    lineNumbers();
  }
  function lineNumbers() {
    e.lineNumbers.textContent = Array.from(
      { length: (e.sourceEditor.value.match(/\n/g) || []).length + 1 },
      (_, i) => i + 1,
    ).join("\n");
  }
  function applySource() {
    try {
      state.doc = parseXml(e.sourceEditor.value);
      state.node = null;
      state.collapsed.clear();
      state.selected.clear();
      state.dirty = true;
      snapshot("Aplicar código");
      refresh();
      e.sourceMessage.textContent = "Se aplicaron los cambios al documento.";
      toast("Código aplicado", "success");
    } catch (err) {
      e.sourceMessage.textContent = err.message;
      toast(err.message, "error");
    }
  }
  function switchView(v) {
    $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === v));
    $$(".view").forEach((x) => x.classList.toggle("active", x.id === v + "View"));
    if (v === "source" && !e.sourceEditor.value) syncSource();
    if (v === "table") renderTableGrid();
  }
  function switchSide(s) {
    $$(".side-tab").forEach((t) => t.classList.toggle("active", t.dataset.side === s));
    e.outlinePanel.classList.toggle("active", s === "outline");
    e.collectionsPanel.classList.toggle("active", s === "collections");
  }
  function runXPath() {
    if (!state.doc) return toast("Primero abre un XML.", "error");
    const expr = e.xpathInput.value.trim();
    if (!expr) return;
    try {
      const r = state.doc.evaluate(expr, state.doc, null, XPathResult.ANY_TYPE, null),
        results = [];
      if ([4, 5].includes(r.resultType)) {
        let n;
        while ((n = r.iterateNext())) results.push(n);
      } else if (r.resultType === 1) results.push(r.numberValue);
      else if (r.resultType === 2) results.push(r.stringValue);
      else if (r.resultType === 3) results.push(r.booleanValue);
      e.xpathSummary.textContent = `${results.length} resultado${results.length === 1 ? "" : "s"}`;
      e.xpathResults.innerHTML = "";
      if (!results.length)
        e.xpathResults.innerHTML = '<div class="empty-mini">No hay coincidencias.</div>';
      results.slice(0, 1000).forEach((n, i) => {
        const d = document.createElement("div");
        d.className = "xpath-result";
        const isNode = n && typeof n === "object" && "nodeType" in n;
        d.innerHTML = `<div class="xpath-index">${i + 1}</div><div><div class="xpath-node-path">${isNode ? (n.nodeType === 2 ? pathOf(n.ownerElement) + "/@" + n.name : pathOf(n)) : "VALOR"}</div><div class="xpath-node-value">${esc(isNode ? (n.nodeType === 2 ? n.value : new XMLSerializer().serializeToString(n)) : String(n))}</div></div>`;
        e.xpathResults.append(d);
      });
    } catch (err) {
      e.xpathSummary.textContent = "Error de XPath";
      e.xpathResults.innerHTML = `<div class="validation-item">${esc(err.message)}</div>`;
    }
  }
  function readFile(file, cb) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => cb(String(r.result), file.name);
    r.onerror = () => toast("No se pudo leer el archivo.", "error");
    r.readAsText(file);
  }
  function resetValidation() {
    e.xsdResults.textContent = "";
    e.xsdCount.textContent = "Sin validar";
    e.xsdStatus.textContent = e.xsdEditor.value ? "Esquema cargado" : "Sin esquema";
  }
  async function validateXsd() {
    if (!state.doc) return toast("Primero abre un XML.", "error");
    const xsd = e.xsdEditor.value.trim();
    if (!xsd) return toast("Primero abre o pega un XSD.", "error");
    e.xsdResults.innerHTML = '<div class="empty-mini">Cargando el motor de validación…</div>';
    try {
      const lib = await import("https://esm.sh/libxml2-wasm@0.7.1");
      let schema, validator, doc;
      try {
        schema = lib.XmlDocument.fromString(xsd);
        validator = lib.XsdValidator.fromDoc(schema);
        doc = lib.XmlDocument.fromString(serialize());
        validator.validate(doc);
        e.xsdStatus.textContent = "Válido";
        e.xsdCount.textContent = "0 incidencias";
        e.xsdResults.innerHTML = '<div class="validation-ok">✓ El XML cumple el esquema XSD.</div>';
      } finally {
        doc?.dispose?.();
        validator?.dispose?.();
        schema?.dispose?.();
      }
    } catch (err) {
      e.xsdStatus.textContent = "Revisar";
      e.xsdCount.textContent = "Incidencia";
      e.xsdResults.innerHTML = `<div class="validation-item"><b>Revisa la validación</b><div>${esc(err.message || String(err))}</div></div>`;
    }
  }
  function runDiff() {
    if (!state.doc || !state.compare) return toast("Primero abre un segundo XML.", "error");
    try {
      const a = pretty(serialize()).split("\n"),
        b = pretty(new XMLSerializer().serializeToString(parseXml(state.compare))).split("\n"),
        n = Math.max(a.length, b.length);
      let html = "",
        adds = 0,
        dels = 0;
      for (let i = 0; i < n; i++) {
        if (a[i] === b[i])
          html += `<div class="diff-line"><span class="diff-no">${i + 1}</span><span class="diff-no">${i + 1}</span><span>${esc(a[i] || "")}</span></div>`;
        else {
          if (a[i] != null) {
            dels++;
            html += `<div class="diff-line del"><span class="diff-no">${i + 1}</span><span class="diff-no"></span><span>- ${esc(a[i])}</span></div>`;
          }
          if (b[i] != null) {
            adds++;
            html += `<div class="diff-line add"><span class="diff-no"></span><span class="diff-no">${i + 1}</span><span>+ ${esc(b[i])}</span></div>`;
          }
        }
      }
      e.diffMeta.textContent = `${state.name} ↔ ${state.compareName} · ${adds} ${adds === 1 ? "línea añadida" : "líneas añadidas"} · ${dels} ${dels === 1 ? "línea retirada" : "líneas retiradas"}`;
      e.diffResults.innerHTML = html;
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function updateStatus() {
    if (!state.doc) {
      e.fileStatus.textContent = "Sin documento abierto";
      e.nodeCountStatus.textContent = "0 elementos";
      e.sizeStatus.textContent = "0 B";
      return;
    }
    const elements = state.doc.querySelectorAll("*").length,
      attrs = [...state.doc.querySelectorAll("*")].reduce((n, x) => n + x.attributes.length, 0),
      size = new Blob([serialize()]).size;
    e.fileStatus.textContent = (state.dirty ? "● " : "") + state.name;
    e.nodeCountStatus.textContent = `${elements} ${elements === 1 ? "elemento" : "elementos"}`;
    e.sizeStatus.textContent = bytes(size);
    e.sidebarStats.innerHTML = `${elements} ${elements === 1 ? "elemento" : "elementos"}<br>${attrs} ${attrs === 1 ? "atributo" : "atributos"}<br>${state.tables.length} ${state.tables.length === 1 ? "colección" : "colecciones"}<br>${bytes(size)}`;
    e.wellFormedStatus.textContent = "Bien formado";
    e.wellFormedStatus.className = "status-pill ok";
  }
  function refresh(keepPath = null) {
    e.xpathResults.textContent = "";
    e.xpathSummary.textContent = "Ejecuta una consulta sobre el XML actual.";
    e.diffResults.textContent = "";
    if (state.compareName) e.diffMeta.textContent = "Se comparará con " + state.compareName;
    resetValidation();
    if (!state.doc) return;
    const oldTable = currentTable()?.path;
    state.tables = detectTables();
    state.tableId = state.tables.find((t) => t.path === oldTable)?.id || state.tables[0]?.id || null;
    if (keepPath) state.node = findByPath(keepPath) || state.node;
    renderTree();
    renderTables();
    renderStructured();
    renderInspector();
    syncSource();
    updateStatus();
    updateUndo();
  }
  function load(text, name = "documento.xml") {
    try {
      const nextDoc = parseXml(text);
      if (
        state.dirty &&
        !window.confirm("Hay cambios sin guardar. ¿Quieres reemplazar el documento actual?")
      )
        return false;
      state.doc = nextDoc;
      state.name = name;
      e.statusLeft.textContent = "Documento abierto";
      e.xpathResults.textContent = "";
      e.xpathSummary.textContent = "Ejecuta una consulta sobre el XML actual.";
      e.xsdResults.textContent = "";
      e.xsdCount.textContent = "Sin validar";
      e.xsdStatus.textContent = e.xsdEditor.value ? "Esquema cargado" : "Sin esquema";
      e.diffResults.textContent = "";
      state.compare = "";
      state.compareName = "";
      e.compareFileInput.value = "";
      e.diffMeta.textContent = "Elige el archivo que quieres comparar.";
      state.dirty = false;
      state.node = state.doc.documentElement;
      state.collapsed.clear();
      state.selected.clear();
      state.history = [];
      state.hi = -1;
      state.filter = "";
      state.search = "";
      e.gridSearch.value = "";
      e.structuredSearch.value = "";
      state.sort = null;
      state.page = 1;
      state.tables = detectTables();
      state.tableId = state.tables[0]?.id || null;
      snapshot("Abrir documento");
      refresh(pathOf(state.node));
      switchView("structured");
      toast("Se abrió " + name, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function openPaste() {
    e.pasteMessage.textContent = "";
    e.pasteEditor.removeAttribute("aria-invalid");
    e.pasteDialog.showModal();
    e.pasteEditor.focus();
  }
  function processPaste() {
    const text = e.pasteEditor.value.replace(/^\uFEFF/, "").trim();
    try {
      if (!text) throw new Error("Pega el contenido de un XML antes de procesarlo.");
      parseXml(text);
      if (load(text, "pegado.xml") === false) return;
      state.dirty = true;
      updateStatus();
      e.pasteEditor.value = "";
      e.pasteDialog.close();
    } catch (err) {
      e.pasteMessage.textContent = err.message;
      e.pasteEditor.setAttribute("aria-invalid", "true");
      e.pasteEditor.focus();
    }
  }
  function open() {
    e.fileInput.value = "";
    e.fileInput.click();
  }
  function save() {
    if (e.sourceView.classList.contains("active") && e.sourceEditor.value !== pretty(serialize())) {
      applySource();
      if (e.sourceEditor.value !== pretty(serialize())) return;
    }
    if (!state.doc) return toast("No hay un documento para guardar.", "error");
    const text = pretty(serialize()),
      blob = new Blob([text], { type: "application/xml" }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = state.name || "documento.xml";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    state.dirty = false;
    updateStatus();
    toast("Descarga de XML iniciada.", "success");
  }
  async function copyXml() {
    const xml = e.sourceView.classList.contains("active") ? e.sourceEditor.value : serialize();
    if (!xml.trim()) return toast("No hay XML para copiar.", "error");
    try {
      parseXml(xml);
      const text = pretty(xml);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const field = document.createElement("textarea"),
          previous = document.activeElement;
        field.value = text;
        field.readOnly = true;
        field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
        document.body.append(field);
        try {
          field.focus();
          field.select();
          if (!document.execCommand("copy"))
            throw new Error("No se pudo copiar. Selecciona y copia el XML desde Código.");
        } finally {
          field.remove();
          previous?.focus();
        }
      }
      toast("XML copiado al portapapeles.", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function checkXml() {
    if (!state.doc) return toast("Primero abre un XML.", "error");
    try {
      parseXml(e.sourceView.classList.contains("active") ? e.sourceEditor.value : serialize());
      toast("El XML está bien formado.", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }
  function toggleTheme() {
    state.theme = state.theme === "light" ? "dark" : "light";
    document.documentElement.classList.toggle("dark", state.theme === "dark");
    document.documentElement.classList.toggle("light", state.theme === "light");
    storage.set("nexo-xml-theme", state.theme);
  }
  function init() {
    document.documentElement.classList.toggle("dark", state.theme === "dark");
    document.documentElement.classList.toggle("light", state.theme !== "dark");
    e.pasteBtn.onclick = e.emptyPasteBtn.onclick = openPaste;
    e.cancelPasteBtn.onclick = () => e.pasteDialog.close();
    e.processPasteBtn.onclick = processPaste;
    e.pasteDialog.onkeydown = (ev) => ev.stopPropagation();
    e.openBtn.onclick = e.emptyOpenBtn.onclick = open;
    e.fileInput.onchange = (ev) => readFile(ev.target.files[0], load);
    e.loadSampleBtn.onclick = () => load(SAMPLE, "inventario.xml");
    e.saveBtn.onclick = save;
    e.copyBtn.onclick = copyXml;
    e.undoBtn.onclick = undo;
    e.redoBtn.onclick = redo;
    e.validateBtn.onclick = checkXml;
    e.themeBtn.onclick = toggleTheme;
    e.expandAllBtn.onclick = expandAll;
    e.collapseAllBtn.onclick = collapseAll;
    e.structuredSearch.oninput = (ev) => {
      state.search = ev.target.value.trim();
      renderStructured();
    };
    e.gridSearch.oninput = (ev) => {
      state.filter = ev.target.value.toLowerCase();
      state.page = 1;
      renderTableGrid();
    };
    e.addRowBtn.onclick = addRow;
    e.duplicateRowBtn.onclick = duplicateRow;
    e.deleteRowBtn.onclick = deleteRows;
    e.prevPageBtn.onclick = () => {
      if (state.page > 1) {
        state.page--;
        renderTableGrid();
      }
    };
    e.nextPageBtn.onclick = () => {
      const m = tableModel();
      if (state.page < m.pages) {
        state.page++;
        renderTableGrid();
      }
    };
    e.pageSizeSelect.onchange = (ev) => {
      state.pageSize = +ev.target.value;
      state.page = 1;
      renderTableGrid();
    };
    e.prettyBtn.onclick = () => {
      if (state.doc) {
        e.sourceEditor.value = pretty(e.sourceEditor.value);
        lineNumbers();
      }
    };
    e.minifyBtn.onclick = () => {
      if (state.doc) {
        e.sourceEditor.value = e.sourceEditor.value.replace(/>\s+</g, "><");
        lineNumbers();
      }
    };
    e.applySourceBtn.onclick = applySource;
    e.sourceEditor.oninput = () => {
      state.dirty = true;
      updateStatus();
      lineNumbers();
      e.sourceMessage.textContent =
        "Cambios sin aplicar. Pulsa Aplicar código antes de guardar o cambiar de vista.";
    };
    e.sourceEditor.onscroll = () => (e.lineNumbers.scrollTop = e.sourceEditor.scrollTop);
    e.runXpathBtn.onclick = runXPath;
    e.xpathInput.onkeydown = (ev) => {
      if (ev.key === "Enter") runXPath();
    };
    $$(".chip[data-xpath]").forEach(
      (b) =>
        (b.onclick = () => {
          e.xpathInput.value = b.dataset.xpath;
          runXPath();
        }),
    );
    e.openXsdBtn.onclick = () => e.xsdFileInput.click();
    e.xsdFileInput.onchange = (ev) =>
      readFile(ev.target.files[0], (t, n) => {
        state.xsd = t;
        e.xsdEditor.value = t;
        resetValidation();
        e.xsdStatus.textContent = n;
      });
    e.xsdEditor.oninput = resetValidation;
    e.runXsdBtn.onclick = validateXsd;
    e.openCompareBtn.onclick = () => e.compareFileInput.click();
    e.compareFileInput.onchange = (ev) =>
      readFile(ev.target.files[0], (t, n) => {
        e.diffResults.textContent = "";
        state.compare = t;
        state.compareName = n;
        e.diffMeta.textContent = "Se comparará con " + n;
      });
    e.runDiffBtn.onclick = runDiff;
    e.applyInspectorBtn.onclick = () => {
      if (!state.node) return;
      const p = pathOf(state.node),
        name = e.nodeNameInput.value.trim();
      if (!validName(name)) return toast("El nombre del elemento no es válido.", "error");
      if (name !== state.node.nodeName) state.node = renameNode(state.node, name);
      setDirectText(state.node, e.nodeTextInput.value);
      changed("Editar nodo", pathOf(state.node) || p);
    };
    e.addAttributeBtn.onclick = addAttribute;
    e.addChildBtn.onclick = addChild;
    e.duplicateNodeBtn.onclick = () => duplicateNode();
    e.deleteNodeBtn.onclick = () => deleteNode();
    $$(".tab").forEach((t) => (t.onclick = () => switchView(t.dataset.view)));
    $$(".side-tab").forEach((t) => (t.onclick = () => switchSide(t.dataset.side)));
    window.addEventListener("keydown", (ev) => {
      const m = ev.ctrlKey || ev.metaKey;
      if (m && ev.key.toLowerCase() === "o") {
        ev.preventDefault();
        open();
      }
      if (m && ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        save();
      }
      if (m && !ev.shiftKey && ev.key.toLowerCase() === "z") {
        ev.preventDefault();
        undo();
      }
      if ((m && ev.key.toLowerCase() === "y") || (m && ev.shiftKey && ev.key.toLowerCase() === "z")) {
        ev.preventDefault();
        redo();
      }
    });
    ["dragenter", "dragover"].forEach((t) =>
      window.addEventListener(t, (ev) => {
        ev.preventDefault();
        e.dropOverlay.classList.remove("hidden");
      }),
    );
    ["dragleave", "drop"].forEach((t) =>
      window.addEventListener(t, (ev) => {
        ev.preventDefault();
        if (t === "dragleave" && ev.relatedTarget) return;
        e.dropOverlay.classList.add("hidden");
      }),
    );
    window.addEventListener("drop", (ev) => {
      const f = ev.dataTransfer?.files?.[0];
      if (f) readFile(f, load);
    });
    window.addEventListener("beforeunload", (ev) => {
      if (state.dirty) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    });
    updateUndo();
  }
  init();
})();
