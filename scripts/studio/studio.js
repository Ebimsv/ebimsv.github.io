/* global document, window, FormData, fetch, FileReader */
const byId = (id) => document.getElementById(id);
const draftForm = byId("draft-form");
const createForm = byId("create-form");
const taxonomyForm = byId("taxonomy-form");
const dialog = byId("create-dialog");
const feedback = byId("feedback");
const errorBox = byId("error");
const panelButtons = [...document.querySelectorAll("[data-panel]")];
const draftField = (name) => draftForm.elements.namedItem(name);
const taxonomyField = (name) => taxonomyForm.elements.namedItem(name);
const formKind = createForm.elements.namedItem("kind");
const fieldsInEditor = new Set([
  "id",
  "slug",
  "status",
  "title",
  "description",
  "language",
  "category",
  "seriesId",
  "seriesOrder",
  "tags",
  "coverImage",
  "sourcePlatform",
  "sourceId",
]);

let session;
let dashboard;
let selected;
let editing;
let dirty = false;
let running = false;
let portfolio = [];

async function api(action, data = {}) {
  const response = await fetch(`/api/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Studio-Token": session },
    body: JSON.stringify(data),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error);
  return value.result;
}

function message(text) {
  feedback.textContent = text;
}

function error(target, value) {
  target.textContent = value ? value.message : "";
  target.hidden = !value;
}

function perform(operation, { pending = "Working…", target = errorBox } = {}) {
  return async (event) => {
    event?.preventDefault();
    if (running) return;
    running = true;
    error(errorBox);
    error(byId("dialog-error"));
    message(pending);
    const button = event?.submitter ?? event?.currentTarget;
    if (button?.tagName === "BUTTON") button.disabled = true;
    try {
      await operation();
      if (feedback.textContent === pending) message("");
    } catch (failure) {
      error(target, failure);
      message("");
    } finally {
      running = false;
      if (button?.tagName === "BUTTON") button.disabled = false;
    }
  };
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, callback) {
  const node = element("button", text);
  node.type = "button";
  node.addEventListener("click", perform(callback));
  return node;
}

function options(select, values, empty) {
  const previous = select.value;
  const nodes = empty === undefined ? [] : [element("option", empty)];
  if (nodes.length) nodes[0].value = "";
  for (const [value, text] of values) {
    const item = element("option", text);
    item.value = value;
    nodes.push(item);
  }
  select.replaceChildren(...nodes);
  if (nodes.some((node) => node.value === previous)) select.value = previous;
}

function show(panel) {
  for (const item of panelButtons) {
    const active = item.dataset.panel === panel;
    byId(item.dataset.panel).hidden = !active;
    if (active) {
      item.setAttribute("aria-current", "page");
      byId("trail").textContent = `Workspace / ${item.textContent.trim()}`;
    } else item.removeAttribute("aria-current");
  }
  const heading = byId(`${panel}-title`);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function confirmDraftChange() {
  return !dirty || window.confirm("Discard unsaved draft changes?");
}

function renderEntries() {
  const filter = byId("filter").value;
  const entries = dashboard.entries.filter((entry) => {
    if (filter === "series") return entry.kind === "series";
    if (filter === "public") return !entry.private;
    if (filter === "private") return entry.private;
    return true;
  });
  const rows = entries.map((entry) => {
    const row = element("li");
    const title = element("strong", entry.title);
    title.dir = "auto";
    const detail = element("div", undefined, "entry-details");
    detail.append(
      title,
      element(
        "small",
        [
          entry.kind === "series" ? "Series" : "Article",
          entry.language?.toUpperCase(),
          entry.slug,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    const actions = element("div", undefined, "entry-actions");
    actions.append(
      element("span", entry.private ? "Private draft" : entry.status, "status"),
    );
    if (entry.private)
      actions.append(
        button("Edit", async () => {
          if (confirmDraftChange()) await openDraft(entry.kind, entry.slug);
        }),
      );
    row.append(detail, actions);
    return row;
  });
  byId("entries").replaceChildren(
    ...(rows.length
      ? rows
      : [element("li", "No entries in this view.", "empty")]),
  );
}

async function refresh() {
  dashboard = await api("dashboard");
  const counts = [
    [
      "Private articles",
      dashboard.entries.filter(
        (entry) => entry.private && entry.kind === "writing",
      ).length,
    ],
    [
      "Published articles",
      dashboard.entries.filter(
        (entry) =>
          !entry.private &&
          entry.kind === "writing" &&
          entry.status === "published",
      ).length,
    ],
    [
      "Series",
      dashboard.entries.filter((entry) => entry.kind === "series").length,
    ],
    [
      "Archived articles",
      dashboard.entries.filter(
        (entry) =>
          !entry.private &&
          entry.kind === "writing" &&
          entry.status === "archived",
      ).length,
    ],
  ];
  byId("metrics").replaceChildren(
    ...counts.map(([label, count]) => {
      const node = element("div", undefined, "metric");
      node.append(element("strong", String(count)), element("span", label));
      return node;
    }),
  );
  renderEntries();
  byId("problems").textContent = dashboard.problems.join("\n");
  byId("problems").hidden = !dashboard.problems.length;
  byId("inbox-path").textContent = `${dashboard.workspace}/medium-inbox`;
  options(
    byId("medium-file"),
    dashboard.inbox.map((name) => [name, name]),
    "Choose an input",
  );
}

function updateDirection() {
  const language = draftField("language").value;
  draftField("body").lang = language;
  draftField("body").dir = language === "fa" ? "rtl" : "ltr";
}

function renderDraft() {
  const { meta, body, images } = editing;
  const series = selected.kind === "series";
  byId("editor-title").textContent = series
    ? "Series editor"
    : "Article editor";
  byId("editor-caption").textContent = `Private draft · ${meta.slug}`;
  draftForm.hidden = false;
  byId("article-fields").hidden = series;
  byId("article-preview").hidden = series;
  const taxonomy = dashboard.taxonomy.data;
  options(
    draftField("category"),
    taxonomy.categories.map(({ id, label }) => [id, label]),
    "No category",
  );
  const choices = new Map(
    dashboard.entries
      .filter((entry) => entry.kind === "series")
      .map(({ id, title }) => [id, title]),
  );
  options(draftField("seriesId"), [...choices], "No series");
  byId("tags").replaceChildren(
    ...taxonomy.tags.map(({ id, label }) => {
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.value = id;
      checkbox.checked = meta.tags?.includes(id) ?? false;
      const item = element("label", undefined, "check");
      item.append(checkbox, document.createTextNode(label));
      return item;
    }),
  );
  for (const name of [
    "title",
    "description",
    "language",
    "category",
    "seriesId",
    "seriesOrder",
  ])
    draftField(name).value = meta[name] ?? "";
  draftField("body").value = body;
  for (const [name, key] of [
    ["coverPath", "src"],
    ["coverAlt", "alt"],
    ["coverCaption", "caption"],
    ["coverCredit", "credit"],
  ])
    draftField(name).value = meta.coverImage?.[key] ?? "";
  draftField("advanced").value = JSON.stringify(
    Object.fromEntries(
      Object.entries(meta).filter(([key]) => !fieldsInEditor.has(key)),
    ),
    null,
    2,
  );
  byId("images").replaceChildren(
    ...images.map((image) => element("li", `./media/${image}`)),
  );
  byId("image-file").value = "";
  updateDirection();
  dirty = false;
}

async function openDraft(kind, slug) {
  editing = await api("draft", { kind, slug });
  selected = { kind, slug };
  renderDraft();
  show("editor");
}

async function saveDraft() {
  if (!draftForm.reportValidity())
    throw new Error("Check the required editor fields.");
  const value = (name) => draftField(name).value.trim();
  const advanced = JSON.parse(value("advanced") || "{}");
  if (!advanced || typeof advanced !== "object" || Array.isArray(advanced))
    throw new Error("Advanced metadata must be a JSON object.");
  const meta = {
    ...Object.fromEntries(
      Object.entries(advanced).filter(([key]) => !fieldsInEditor.has(key)),
    ),
    title: value("title"),
    description: value("description"),
  };
  if (selected.kind === "writing") {
    meta.language = value("language");
    if (value("category")) meta.category = value("category");
    if (value("seriesId")) meta.seriesId = value("seriesId");
    if (value("seriesOrder")) meta.seriesOrder = Number(value("seriesOrder"));
    meta.tags = [...byId("tags").querySelectorAll("input:checked")].map(
      ({ value }) => value,
    );
  }
  if (
    value("coverPath") ||
    value("coverAlt") ||
    value("coverCaption") ||
    value("coverCredit")
  )
    meta.coverImage = {
      src: value("coverPath"),
      alt: value("coverAlt"),
      ...(value("coverCaption") && { caption: value("coverCaption") }),
      ...(value("coverCredit") && { credit: value("coverCredit") }),
    };
  editing = await api("save", {
    ...selected,
    meta,
    body: draftField("body").value,
    revision: editing.revision,
  });
  dirty = false;
  await refresh();
  renderDraft();
  message("Draft saved privately.");
}

function loadTaxonomy() {
  for (const name of ["categories", "tags"])
    taxonomyField(name).value = dashboard.taxonomy.data[name]
      .map(({ id, label }) => `${id} | ${label}`)
      .join("\n");
}

function taxonomyLines(name) {
  return taxonomyField(name)
    .value.split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [id, ...parts] = line.split("|");
      const label = parts.join("|").trim();
      if (!label) throw new Error(`Use id | label for ${name}.`);
      return { id: id.trim(), label };
    });
}

async function renderPortfolio() {
  portfolio = await api("portfolio");
  options(
    byId("portfolio-file"),
    portfolio.map(({ path }) => [path, path]),
  );
  showPortfolioSource();
}

function showPortfolioSource() {
  byId("portfolio-source").textContent =
    portfolio.find(({ path }) => path === byId("portfolio-file").value)
      ?.source ?? "";
}

function showPreview({ url }) {
  byId("preview-link").href = url;
  byId("preview-frame").src = url;
  byId("preview").hidden = false;
  byId("preview-title").tabIndex = -1;
  byId("preview-title").focus();
  message("Local Astro preview is ready.");
}

function mediumResults(output) {
  byId("medium-results").hidden = false;
  byId("medium-output").textContent = output;
  let entries;
  try {
    entries = JSON.parse(output).articles;
  } catch {
    entries = [];
  }
  const rows = (entries ?? []).map((item) => {
    const row = element("li");
    const detail = element("div", undefined, "entry-details");
    const title = element("strong", item.title || item.input || item.id);
    title.dir = "auto";
    detail.append(
      title,
      element(
        "small",
        [item.id, item.state, ...(item.warnings ?? [])]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    row.append(
      detail,
      button("Use ID", async () => {
        byId("medium-ids").value = item.id;
        byId("medium-all").checked = false;
        byId("medium-ids").focus();
      }),
    );
    return row;
  });
  byId("medium-entries").replaceChildren(...rows);
  if (!rows.length) byId("medium-output").parentElement.open = true;
}

for (const node of panelButtons)
  node.addEventListener(
    "click",
    perform(async () => {
      const panel = node.dataset.panel;
      if (panel === "portfolio") await renderPortfolio();
      if (panel === "taxonomy") loadTaxonomy();
      show(panel);
    }),
  );

function newDialog() {
  if (running || !confirmDraftChange()) return;
  createForm.reset();
  updateNewFields();
  dialog.showModal();
}

function updateNewFields() {
  byId("new-language").hidden = formKind.value === "series";
  byId("new-template").hidden = formKind.value === "series";
}

for (const node of document.querySelectorAll("#new-draft, [data-new]"))
  node.addEventListener("click", newDialog);
formKind.addEventListener("change", updateNewFields);
byId("cancel-create").addEventListener("click", () => dialog.close());
byId("filter").addEventListener("change", () => {
  if (dashboard) renderEntries();
});
byId("refresh").addEventListener("click", perform(refresh));
byId("refresh-inbox").addEventListener("click", perform(refresh));
byId("validate").addEventListener(
  "click",
  perform(async () => message(await api("validate"))),
);
byId("validate-public").addEventListener(
  "click",
  perform(async () => message(await api("validate-public"))),
);
byId("portfolio-file").addEventListener("change", showPortfolioSource);
byId("taxonomy-reset").addEventListener(
  "click",
  perform(async () => {
    await refresh();
    loadTaxonomy();
  }),
);
taxonomyForm.addEventListener(
  "submit",
  perform(async () => {
    await api("taxonomy", {
      data: {
        categories: taxonomyLines("categories"),
        tags: taxonomyLines("tags"),
      },
      revision: dashboard.taxonomy.revision,
    });
    await refresh();
    loadTaxonomy();
    message(
      "The shared taxonomy passed validation and was saved to the local checkout.",
    );
  }),
);
createForm.addEventListener(
  "submit",
  perform(
    async () => {
      const data = Object.fromEntries(new FormData(createForm));
      await api("create", data);
      dialog.close();
      await refresh();
      await openDraft(data.kind, data.slug);
      message("Private draft created.");
    },
    { target: byId("dialog-error") },
  ),
);
draftForm.addEventListener("input", () => {
  dirty = true;
});
draftField("language").addEventListener("change", updateDirection);
window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});
draftForm.addEventListener("submit", perform(saveDraft));
byId("editor-validate").addEventListener(
  "click",
  perform(async () => {
    await saveDraft();
    message(await api("validate"));
  }),
);
byId("article-preview").addEventListener(
  "click",
  perform(async () => {
    await saveDraft();
    message("Starting private Astro preview…");
    showPreview(await api("preview-article", { slug: selected.slug }));
  }),
);
byId("site-preview").addEventListener(
  "click",
  perform(async () => showPreview(await api("preview-site")), {
    pending: "Starting website preview…",
  }),
);
byId("stop-preview").addEventListener(
  "click",
  perform(async () => {
    await api("preview-stop");
    byId("preview-frame").removeAttribute("src");
    byId("preview").hidden = true;
    byId("site-preview").focus();
    message("Preview stopped.");
  }),
);
byId("upload-image").addEventListener(
  "click",
  perform(async () => {
    const file = byId("image-file").files[0];
    if (!file || file.size > 8 * 1024 * 1024)
      throw new Error("Choose an image up to 8 MiB.");
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",", 2)[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const result = await api("image", { ...selected, name: file.name, base64 });
    byId("images").append(element("li", result.path));
    byId("image-file").value = "";
    message(
      `Image added. Reference ${result.path} in Markdown or as the cover path.`,
    );
  }),
);

for (const node of document.querySelectorAll("[data-medium]"))
  node.addEventListener(
    "click",
    perform(async () => {
      const action = node.dataset.medium;
      const file = byId("medium-file").value;
      const ids = byId("medium-ids")
        .value.split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      const all = byId("medium-all").checked;
      let output;
      if (action === "scan") output = await api("medium-scan", { file });
      else if (action === "dry-run" || action === "import") {
        if (
          action === "import" &&
          !window.confirm(
            "Import the selected source material into the private workspace?",
          )
        )
          return;
        output = await api("medium-import", {
          file,
          ids,
          all,
          dryRun: action === "dry-run",
        });
        if (action === "import") await refresh();
      } else if (["review", "validate", "ready"].includes(action)) {
        if (ids.length !== 1) throw new Error("Enter one article ID.");
        if (
          action === "ready" &&
          !window.confirm(
            "Record this draft as reviewed in the private inventory?",
          )
        )
          return;
        output = await api(
          action === "review" ? "medium-review" : "medium-validate",
          { id: ids[0], ready: action === "ready" },
        );
      } else output = await api(`medium-${action}`);
      mediumResults(output);
      message(
        action === "report"
          ? "JSON and CSV reports saved privately."
          : "Medium operation finished.",
      );
    }),
  );

await perform(async () => {
  const response = await fetch("/api/session");
  if (!response.ok)
    throw new Error("Open Studio at its exact loopback address.");
  ({ token: session } = await response.json());
  await refresh();
})();
