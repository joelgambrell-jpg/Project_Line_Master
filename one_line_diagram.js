/**
 * ================================================================
 * NEXUS ONE-LINE DIAGRAM ENGINE
 * FILE: one_line_diagram.js
 * ================================================================
 *
 * PURPOSE
 * -------
 * Provides one reusable electrical one-line diagram engine that can
 * operate in two modes:
 *
 * 1. EDIT MODE
 *    Used by one_line_diagram.html.
 *
 *    Includes:
 *    - equipment pool
 *    - move and resize tools
 *    - connections
 *    - labels and zones
 *    - properties
 *    - save controls
 *    - undo and redo
 *
 * 2. VIEW MODE
 *    Used by the main NEXUS dashboard pane.
 *
 *    Includes:
 *    - diagram display
 *    - zoom and pan
 *    - fit-to-pane
 *    - equipment navigation
 *    - no layout editing
 *
 * IMPORTANT ARCHITECTURE RULE
 * ---------------------------
 * Equipment records remain owned by the NEXUS dashboard.
 *
 * Diagram storage contains only:
 * - node positions
 * - node sizes
 * - node shape overrides
 * - connections
 * - labels
 * - grouping zones
 * - phase-collapse state
 *
 * Do not duplicate full equipment records in diagram storage.
 *
 * CURRENT STORAGE
 * ---------------
 * localStorage through one_line_storage.js.
 *
 * FUTURE STORAGE
 * --------------
 * Firebase can replace the storage adapter without rebuilding the
 * diagram interface.
 *
 * PUBLIC API
 * ----------
 * window.NEXUS.OneLine.mount(options)
 * window.NEXUS.OneLine.unmount(container)
 * window.NEXUS.OneLine.setContext(container, options)
 * window.NEXUS.OneLine.setEquipment(container, equipment)
 * window.NEXUS.OneLine.setDiagram(container, diagramId)
 * window.NEXUS.OneLine.fitDiagram(container)
 * window.NEXUS.OneLine.saveDiagram(container)
 * window.NEXUS.OneLine.refresh(container)
 *
 * ================================================================
 */

(function initializeNexusOneLineModule() {
  "use strict";

  // ==============================================================
  // 01. MODULE CONSTANTS
  // ==============================================================

  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

  const DEFAULT_NODE_WIDTH = 180;
  const DEFAULT_NODE_HEIGHT = 100;

  const MIN_NODE_WIDTH = 70;
  const MIN_NODE_HEIGHT = 45;

  const GRID_SIZE = 20;
  const MAX_HISTORY = 80;
  const AUTOSAVE_DELAY = 650;

  const MIN_ZOOM = 0.18;
  const MAX_ZOOM = 2.8;

  /**
   * Each mounted component receives an independent instance.
   *
   * WeakMap allows the browser to release the instance when its host
   * element is removed.
   */
  const instances = new WeakMap();

  let instanceSequence = 0;

  // ==============================================================
  // 02. REALISTIC SAMPLE EQUIPMENT
  // ==============================================================

  /**
   * FUTURE DASHBOARD INTEGRATION
   * ----------------------------
   * The dashboard will supply dashboardEquipment through mount():
   *
   * NEXUS.OneLine.mount({
   *   equipment: dashboardEquipment
   * });
   *
   * This sample data exists only so the standalone workspace can be
   * developed and tested without the Ohio dashboard.
   */
  const sampleEquipment = [
    {
      equipmentId: "1A01A",
      type: "Transformer",
      building: "A",
      phase: 1,
      pod: "POD/ROMP 1",
      progress: { percent: 100 }
    },
    {
      equipmentId: "1A02A",
      type: "ATS",
      building: "A",
      phase: 1,
      pod: "POD/ROMP 1",
      progress: { percent: 75 }
    },
    {
      equipmentId: "1A03A",
      type: "Switchgear",
      building: "A",
      phase: 1,
      pod: "POD/ROMP 1",
      progress: { percent: 50 }
    },
    {
      equipmentId: "1A04A",
      type: "Panelboard",
      building: "A",
      phase: 1,
      pod: "POD/ROMP 1",
      progress: { percent: 100 }
    },
    {
      equipmentId: "2A01A",
      type: "Switchgear",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 25 }
    },
    {
      equipmentId: "2A02A",
      type: "Panelboard",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 75 }
    },
    {
      equipmentId: "2A03A",
      type: "PDU",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 50 }
    },
    {
      equipmentId: "2A04A",
      type: "UPS",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 100 }
    },
    {
      equipmentId: "2A05A",
      type: "Meter",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 100 }
    },
    {
      equipmentId: "2A06A",
      type: "Load Bank",
      building: "A",
      phase: 2,
      pod: "POD/ROMP 2",
      progress: { percent: 0 }
    },
    {
      equipmentId: "3B01A",
      type: "ATS",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 75 }
    },
    {
      equipmentId: "3B02A",
      type: "Switchgear",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 50 }
    },
    {
      equipmentId: "3B03A",
      type: "Panelboard",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 75 }
    },
    {
      equipmentId: "3B04A",
      type: "Generator",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 100 }
    },
    {
      equipmentId: "3B05A",
      type: "PDU",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 100 }
    },
    {
      equipmentId: "3B06A",
      type: "UPS",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 50 }
    },
    {
      equipmentId: "3B07A",
      type: "Busway",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: {}
    },
    {
      equipmentId: "3B08A",
      type: "Disconnect",
      building: "A",
      phase: 3,
      pod: "POD/ROMP 3",
      progress: { percent: 0 }
    }
  ];

  // ==============================================================
  // 03. BASIC FACTORY FUNCTIONS
  // ==============================================================

  function createNode(id, x, y) {
    return {
      id,
      x,
      y,
      w: DEFAULT_NODE_WIDTH,
      h: DEFAULT_NODE_HEIGHT,
      shape: "auto",
      locked: false
    };
  }

  function createZone(id, text, x, y, width, height) {
    return {
      id,
      text,
      x,
      y,
      w: width,
      h: height,
      locked: false
    };
  }

  function createConnection(from, to, arrow) {
    return {
      id: createUniqueId("connection"),
      from,
      to,
      arrow: Boolean(arrow),
      bends: []
    };
  }

  function createUniqueId(prefix) {
    return (
      prefix +
      "-" +
      Date.now() +
      "-" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  // ==============================================================
  // 04. DEFAULT SAMPLE LAYOUTS
  // ==============================================================

  /**
   * Building and phase layouts are intentionally independent.
   *
   * Moving equipment in Phase 1 must not reposition it in the full
   * building diagram.
   */
  function createDefaultLayouts() {
    const layouts = {
      overall: {
        nodes: [
          createNode("1A01A", 250, 180),
          createNode("1A02A", 610, 180),
          createNode("1A03A", 900, 180),
          createNode("1A04A", 900, 360),

          createNode("2A01A", 300, 660),
          createNode("2A02A", 220, 870),
          createNode("2A03A", 470, 870),
          createNode("2A04A", 720, 870),
          createNode("2A05A", 220, 1060),
          createNode("2A06A", 470, 1060),

          createNode("3B01A", 1040, 660),
          createNode("3B02A", 900, 870),
          createNode("3B03A", 1160, 870),
          createNode("3B04A", 1450, 
                     870),
          createNode("3B05A", 900, 1060),
          createNode("3B06A", 1160, 1060)
        ],

        zones: [
          createZone("zone-phase-1", "PHASE 1", 540, 90, 570, 430),
          createZone("zone-phase-2", "PHASE 2", 150, 560, 680, 650),
          createZone("zone-phase-3", "PHASE 3", 850, 560, 780, 650)
        ],

        labels: [
          {
            id: "utility-label",
            text: "UTILITY SERVICE",
            x: 40,
            y: 230,
            locked: false
          }
        ],

        connections: [],

        collapsed: false
      },

      "phase-1": {
        nodes: [
          createNode("1A01A", 250, 260),
          createNode("1A02A", 600, 260),
          createNode("1A03A", 920, 260),
          createNode("1A04A", 920, 500)
        ],

        zones: [],
        labels: [],
        connections: [],
        collapsed: false
      },

      "phase-2": {
        nodes: [
          createNode("2A01A", 520, 220),
          createNode("2A02A", 230, 500),
          createNode("2A03A", 500, 500),
          createNode("2A04A", 770, 500),
          createNode("2A05A", 230, 760),
          createNode("2A06A", 500, 760)
        ],

        zones: [],
        labels: [],
        connections: [],
        collapsed: false
      },

      "phase-3": {
        nodes: [
          createNode("3B01A", 590, 220),
          createNode("3B02A", 300, 500),
          createNode("3B03A", 590, 500),
          createNode("3B04A", 900, 500),
          createNode("3B05A", 300, 760),
          createNode("3B06A", 590, 760)
        ],

        zones: [],
        labels: [],
        connections: [],
        collapsed: false
      }
    };

    layouts.overall.connections = [
      createConnection("1A01A", "1A02A"),
      createConnection("1A02A", "1A03A"),
      createConnection("1A03A", "1A04A"),

      createConnection("1A01A", "2A01A"),
      createConnection("1A01A", "3B01A"),

      createConnection("2A01A", "2A02A"),
      createConnection("2A01A", "2A03A"),
      createConnection("2A01A", "2A04A"),
      createConnection("2A02A", "2A05A"),
      createConnection("2A03A", "2A06A"),

      createConnection("3B01A", "3B02A"),
      createConnection("3B01A", "3B03A"),
      createConnection("3B03A", "3B04A", true),
      createConnection("3B02A", "3B05A"),
      createConnection("3B03A", "3B06A")
    ];

    layouts["phase-1"].connections = [
      createConnection("1A01A", "1A02A"),
      createConnection("1A02A", "1A03A"),
      createConnection("1A03A", "1A04A")
    ];

    layouts["phase-2"].connections = [
      createConnection("2A01A", "2A02A"),
      createConnection("2A01A", "2A03A"),
      createConnection("2A01A", "2A04A"),
      createConnection("2A02A", "2A05A"),
      createConnection("2A03A", "2A06A")
    ];

    layouts["phase-3"].connections = [
      createConnection("3B01A", "3B02A"),
      createConnection("3B01A", "3B03A"),
      createConnection("3B03A", "3B04A", true),
      createConnection("3B02A", "3B05A"),
      createConnection("3B03A", "3B06A")
    ];

    return layouts;
  }

  const defaultLayouts = createDefaultLayouts();

  // ==============================================================
  // 05. PUBLIC MOUNT FUNCTION
  // ==============================================================

  /**
   * Mounts one independent diagram component.
   *
   * @param {Object} options
   * @param {string|HTMLElement} options.container
   * @param {"edit"|"view"} [options.mode]
   * @param {string} [options.projectId]
   * @param {string} [options.buildingId]
   * @param {string} [options.diagramId]
   * @param {Array} [options.equipment]
   * @param {Function} [options.onOpenEquipment]
   * @param {Function} [options.onOpenWorkspace]
   * @param {Function} [options.onSave]
   * @param {Function} [options.onError]
   */
  function mount(options) {
    const normalizedOptions = normalizeMountOptions(options);
    const root = resolveContainer(normalizedOptions.container);

    if (!root) {
      throw new Error(
        "NEXUS One-Line could not find the requested container."
      );
    }

    /**
     * Prevent duplicate component instances inside one host.
     */
    if(unmount(root)===false)throw new Error("Save the current drawing before replacing the workspace.");

    instanceSequence += 1;

    const instance = createInstance(root, normalizedOptions);

    instances.set(root, instance);

    try {
      buildInterface(instance);
      collectElements(instance);
      bindEvents(instance);
      loadDiagram(instance, instance.diagramId);
      startLiveUpdates(instance);

      return createInstanceController(instance);
    } catch (error) {
      reportError(instance, error);
      throw error;
    }
  }

  function normalizeMountOptions(options) {
    const supplied = options || {};

    return {
      container: supplied.container,
      mode: supplied.mode === "view" ? "view" : "edit",
      projectId: supplied.projectId || "sample-project",
      buildingId: supplied.buildingId || "A",
      diagramId: supplied.diagramId || "overall",

      /*
       * viewerOnly removes every path back into the editor. Use this
       * for QR-code access and other field-facing read-only screens.
       */
      viewerOnly: Boolean(supplied.viewerOnly),

      /*
       * embedded tells the renderer that it is being hosted inside a
       * dashboard pane. It keeps the visual compact and avoids
       * workspace-style chrome.
       */
      embedded: Boolean(supplied.embedded),

      /*
       * autoRefreshMs is a compatibility fallback. A Firebase storage
       * adapter should use subscribe() for true real-time updates.
       */
      autoRefreshMs: Math.max(
        0,
        toFiniteNumber(supplied.autoRefreshMs, 0)
      ),

      equipment: Array.isArray(supplied.equipment)
        ? supplied.equipment
        : sampleEquipment,
      onOpenEquipment:
        typeof supplied.onOpenEquipment === "function"
          ? supplied.onOpenEquipment
          : null,
      onOpenWorkspace:
        typeof supplied.onOpenWorkspace === "function"
          ? supplied.onOpenWorkspace
          : null,
      onSave:
        typeof supplied.onSave === "function"
          ? supplied.onSave
          : null,
      onError:
        typeof supplied.onError === "function"
          ? supplied.onError
          : null
    };
  }

  function resolveContainer(container) {
    if (container instanceof HTMLElement) {
      return container;
    }

    if (typeof container === "string") {
      return document.querySelector(container);
    }

    return null;
  }

  function createInstance(root, options) {
    return {
      instanceId: "nexus-one-line-" + instanceSequence,

      root,

      mode: options.mode,

      projectId: options.projectId,

      buildingId: options.buildingId,

      diagramId: options.diagramId,

      viewerOnly: options.viewerOnly,

      embedded: options.embedded,

      autoRefreshMs: options.autoRefreshMs,

      equipment: normalizeEquipment(options.equipment),
      equipmentIndex: null,
      dragRenderFrame: null,
      routeCache: new Map(),
      routeGeometryKey: "",
      equipmentIsSample: options.equipment === sampleEquipment,

      callbacks: {
        onOpenEquipment: options.onOpenEquipment,
        onOpenWorkspace: options.onOpenWorkspace,
        onSave: options.onSave,
        onError: options.onError
      },

      elements: {},

      state: createEmptyLayout(),

      tool: "select",

      poolTab: "all",
      poolLimit: 100,
      poolQueryKey: "",

      visibleFilter: "all",

      selection: [],
      trace: null,
      miniBounds: null,

      history: [],

      future: [],

      transform: {
        x: 0,
        y: 0,
        scale: 1
      },

      drag: null,

      pan: null,

      /*
       * Active touch pointers used for phone and iPad navigation.
       * One finger pans in view mode. Two fingers pinch/spread around
       * their midpoint while preserving the world point beneath them.
       */
      touchPointers: new Map(),

      pinch: null,

      connectStart: null,
      placementId: null,

      gridOn: true,

      snapOn: true,

      poolHidden: false,
      propertiesHidden: false,

      saveTimer: null,
      saveStatus: "saved",
      saveRevision:0,saveInFlight:false,saveRequested:false,

      toastTimer: null,

      resizeObserver: null,

      /*
       * Storage subscriptions are used by the viewer-only QR page and
       * dashboard panes. Firebase adapters should return an unsubscribe
       * function from subscribe(context, callback).
       */
      storageUnsubscribe: null,

      refreshTimer: null,

      eventCleanup: []
    };
  }

  function normalizeEquipment(equipment) {
    return equipment
      .filter(function filterValidEquipment(item) {
        return item && getEquipmentId(item);
      })
      .map(function copyEquipment(item) {
        return item;
      });
  }

  function createEmptyLayout() {
    return {
      nodes: [],
      zones: [],
      labels: [],
      connections: [],
      collapsed: false
    };
  }

  // ==============================================================
  // 06. COMPONENT MARKUP
  // ==============================================================

  function buildInterface(instance) {
    instance.root.innerHTML =
      instance.mode === "edit"
        ? createEditMarkup(instance)
        : createViewMarkup(instance);
  }

  function createEditMarkup(instance) {
    const arrowMarkerId = instance.instanceId + "-arrow";
    const glowFilterId = instance.instanceId + "-selected-glow";
    const smallGridId = instance.instanceId + "-small-grid";
    const gridId = instance.instanceId + "-grid";

    return `
      <div
        class="nexus-one-line"
        data-mode="edit"
        data-instance="${escapeHtml(instance.instanceId)}"
      >
        <header class="nx-header">
          <div class="brand">
            <img class="c2-quality-wordmark" src="./c2-quality-logo.svg?v=1" alt="C² QUALITY">
          </div>

          <div class="title-block">
            <h1>One-Line Workspace <small style="font-size:11px;font-weight:400;color:#b9c3cf">Beta · 2026-12-11.12</small></h1>
            <p data-role="diagram-subtitle">
              Building ${escapeHtml(instance.buildingId)} • Overall
            </p>
          </div>

          <div class="header-actions">
            <span class="editing-pill">
              <span class="dot"></span>
              Edit Mode
            </span>

            <span
              class="save-state"
              data-role="save-state" role="status" aria-live="polite"
            >
              Saved
            </span>

            <button
              type="button"
              class="btn ghost"
              data-action="undo"
              title="Undo (Ctrl+Z)"
            >
              ↶ Undo
            </button>

            <button
              type="button"
              class="btn ghost"
              data-action="redo"
              title="Redo (Ctrl+Y)"
            >
              ↷ Redo
            </button>

            <button
              type="button"
              class="btn ghost"
              data-action="viewer-qr"
              title="Create a viewer-only QR code"
            >
              Viewer QR
            </button>

            <button
              type="button"
              class="btn primary"
              data-action="save"
            >
              Save now
            </button>
          </div>
        </header>

        <div class="c2-save-warning" data-role="save-warning" role="alert" hidden><strong>Changes have not been saved.</strong> Keep this drawing open and select Retry save.</div>
        <section class="control-strip">
          <label>
            Current building

            <select data-role="building-select" disabled title="Building is supplied by the project context">
              <option value="${escapeHtml(instance.buildingId)}">
                Building ${escapeHtml(instance.buildingId)}
              </option>
            </select>
          </label>

          <label>
            Drawing

            <select data-role="diagram-select" aria-label="Drawing to edit">
              ${createDiagramOptions(instance)}
            </select>
          </label>

          <label>
            Display filter

            <select data-role="view-select" aria-label="Filter equipment in current drawing">
              ${createVisibleEquipmentOptions(instance)}
            </select>
          </label>

          <span class="c2-drawing-context" data-role="drawing-context" aria-live="polite"></span>
          <div class="tool-group primary-tools">
            <button
              type="button"
              class="btn tool active"
              data-tool="select"
              title="Select and move"
            >
              Select
            </button>

            <button
              type="button"
              class="btn tool"
              data-tool="connect"
              title="Select two equipment items"
            >
              Connect
            </button>

            <button
              type="button"
              class="btn tool"
              data-action="fit"
            >
              Fit
            </button>

            <button
              type="button"
              class="btn tool"
              data-action="zoom-out"
              aria-label="Zoom out"
            >
              −
            </button>

            <button
              type="button"
              class="btn tool"
              data-action="zoom-in"
              aria-label="Zoom in"
            >
              +
            </button>

            <button
              type="button"
              class="btn tool"
              data-action="fullscreen"
            >
              Full Screen
            </button>
          </div>

          <button type="button" class="btn tool" data-action="multi-select" aria-pressed="false">Select multiple</button>
          <details class="more-menu">
            <summary class="btn tool">
              More tools
            </summary>

            <div class="menu-panel">
              <button type="button" data-action="add-label">Add label</button>
              <button type="button" data-action="add-zone">Add zone</button>
              <button
                type="button"
                data-action="auto-arrange"
              >
                Auto Arrange
              </button>

              <button
                type="button"
                data-action="collapse-phases"
              >
                Collapse Phases
              </button>

              <button
                type="button"
                data-action="toggle-grid"
              >
                Grid: On
              </button>
            </div>
          </details>
        </section>

        <main
          class="workspace"
          data-role="workspace"
        >
          ${createPoolMarkup()}

          ${createCanvasMarkup({
            instance,
            arrowMarkerId,
            glowFilterId,
            smallGridId,
            gridId,
            mode: "edit"
          })}

          ${createPropertiesMarkup()}
        </main>

        <div
          class="toast hidden"
          data-role="toast"
          aria-live="polite"
        ></div>
      </div>
    `;
  }

  function createViewMarkup(instance) {
    const arrowMarkerId = instance.instanceId + "-arrow";
    const glowFilterId = instance.instanceId + "-selected-glow";
    const smallGridId = instance.instanceId + "-small-grid";
    const gridId = instance.instanceId + "-grid";

    return `
      <div
        class="nexus-one-line${instance.embedded ? " is-embedded" : ""}${instance.viewerOnly ? " is-viewer-only" : ""}"
        data-mode="view"
        data-instance="${escapeHtml(instance.instanceId)}"
      >
        <section class="one-line-view-shell">
          <div class="one-line-view-toolbar">
            <div class="one-line-view-title">
              <strong>Field Viewer</strong><span class="c2-view-only">Read-only drawing</span>

              <span data-role="diagram-subtitle">
                Building ${escapeHtml(instance.buildingId)} • Overall
              </span>
            </div>

            <div class="one-line-view-actions">
              <button
                type="button"
                class="btn tool"
                data-action="fit"
              >
                Fit
              </button>

              <button
                type="button"
                class="btn tool"
                data-action="zoom-out"
                aria-label="Zoom out"
              >
                −
              </button>

              <button
                type="button"
                class="btn tool"
                data-action="zoom-in"
                aria-label="Zoom in"
              >
                +
              </button>

              ${
                instance.viewerOnly
                  ? ""
                  : `
                    <button
                      type="button"
                      class="btn primary"
                      data-action="open-workspace"
                    >
                      Open Workspace
                    </button>
                  `
              }
            </div>
          </div>

          ${createCanvasMarkup({
            instance,
            arrowMarkerId,
            glowFilterId,
            smallGridId,
            gridId,
            mode: "view"
          })}
        </section>

        <div
          class="toast hidden"
          data-role="toast"
          aria-live="polite"
        ></div>
      </div>
    `;
  }

  function createPoolMarkup() {
    return `
      <aside
        class="pool panel nx-unplaced-equipment-pool"
        data-role="pool-panel"
      >
        <div class="panel-head">
          <div>
            <strong>Equipment</strong><span data-role="pool-progress" class="c2-pool-progress"></span>

            <span
              class="count"
              data-role="pool-count"
            >
              0
            </span>
          </div>

          <button
            type="button"
            class="icon-btn"
            data-action="hide-pool"
            title="Hide equipment list" aria-label="Hide equipment list"
          >
            ×
          </button>
        </div>

        <div class="pool-search">
          <input
            data-role="pool-search"
            aria-label="Search equipment list"
            type="search"
            placeholder="Search ID or type..."
            autocomplete="off"
          />
        </div>

        <div class="pool-tabs">
          <button
            type="button"
            class="pool-tab active"
            data-pool-tab="all" aria-pressed="true"
          >
            All
          </button>

          <button
            type="button"
            class="pool-tab"
            data-pool-tab="unplaced" aria-pressed="false"
          >
            Unplaced
          </button>
        </div>

        <div
          class="pool-list"
          data-role="pool-list"
        ></div>
      </aside>
    `;
  }

  function createCanvasMarkup(configuration) {
    const {
      instance,
      arrowMarkerId,
      glowFilterId,
      smallGridId,
      gridId,
      mode
    } = configuration;

    const viewMode = mode === "view";

    return `
      <section
        class="canvas-wrap panel"
        data-role="canvas-wrap"
      >
        ${
          viewMode
            ? ""
            : `
              <div class="canvas-toolbar">
                <button
                  type="button"
                  class="small-link"
                  data-action="show-pool"
                >
                  Equipment
                </button>

                <button type="button" class="small-link" data-action="toggle-properties" aria-expanded="true">Hide map &amp; properties</button>
                <button type="button" class="btn tool" data-action="cancel-placement" hidden>Cancel</button>
                <span data-role="canvas-hint">
                  Drag to pan · Scroll to zoom
                </span>

                <span data-role="zoom-label">
                  100%
                </span>
              </div>
            `
        }

        <div class="c2-navigation" data-role="quick-navigation">
          <input type="search" data-role="quick-search" placeholder="Find equipment by ID or type" aria-label="Find equipment">
          <select data-role="quick-result" aria-label="Choose equipment"><option value="">Choose equipment</option></select>
          <button type="button" data-action="quick-find" class="btn tool">Find</button><button type="button" data-action="quick-clear" class="btn tool" hidden>Clear search</button><span data-role="quick-match-count" aria-live="polite"></span>
          <details class="c2-trace-menu" data-role="trace-menu" hidden><summary class="btn tool">Trace connections</summary><div class="c2-trace-options"><button type="button" data-action="trace-up" class="btn tool" title="Highlight modeled upstream connections">Toward source</button><button type="button" data-action="trace-down" class="btn tool" title="Highlight modeled downstream connections">Toward loads</button><button type="button" data-action="trace-clear" class="btn tool">Clear trace</button></div></details>
          ${viewMode?"":'<button type="button" data-action="check-diagram" class="btn tool">Check diagram</button>'}
          <span data-role="trace-status" aria-live="polite"></span><button type="button" data-action="trace-clear" data-role="clear-active-trace" class="btn tool" hidden>Clear trace</button>
          <section class="c2-check-results" data-role="check-results" hidden aria-live="polite"></section>
        </div>
        ${viewMode?`<div class="c2-view-guidance" data-role="viewer-guidance">Tap equipment to inspect its record. Drag to pan · Pinch or scroll to zoom.</div><div class="c2-connection-actions" data-role="viewer-actions" hidden><strong data-role="viewer-selected-name"></strong><button type="button" class="btn tool" data-action="viewer-record">Equipment record</button><button type="button" class="btn tool" data-action="viewer-source">Trace toward source</button><button type="button" class="btn tool" data-action="viewer-loads">Trace toward loads</button><button type="button" class="btn tool" data-action="viewer-done">Done</button></div>`:""}
        <div class="c2-connection-actions c2-connect-step" data-role="connect-step" hidden><strong data-role="connect-step-title"></strong><span data-role="connect-step-source"></span><button type="button" class="btn tool" data-action="change-source" hidden>Change source</button><span data-role="connect-step-message" aria-live="polite"></span></div>
        <div class="c2-connection-actions" data-role="equipment-actions" hidden><strong data-role="selected-equipment-name"></strong><button type="button" class="btn tool" data-action="selected-record">Equipment record</button><button type="button" class="btn tool" data-action="connect-selected">Connect from here</button><button type="button" class="btn tool" data-action="selected-source">Trace source</button><button type="button" class="btn tool" data-action="selected-loads">Trace loads</button><button type="button" class="btn tool" data-action="clear-selection">Done</button></div>
        <div class="c2-connection-actions" data-role="multi-actions" hidden><strong data-role="multi-count"></strong><button type="button" class="btn tool" data-action="align-left">Align left</button><button type="button" class="btn tool" data-action="align-top">Align top</button><button type="button" class="btn tool" data-action="distribute-horizontal">Space horizontally</button><button type="button" class="btn tool" data-action="distribute-vertical">Space vertically</button><button type="button" class="btn tool" data-action="toggle-lock">Lock selection</button><button type="button" class="btn tool" data-action="remove-multiple">Remove selected</button><button type="button" class="btn tool" data-action="finish-multiple">Done</button></div>
        <div class="c2-connection-actions" data-role="connection-actions" hidden><strong data-role="connection-name"></strong><button type="button" class="btn tool" data-action="adjust-route">Adjust route</button><button type="button" class="btn tool" data-action="reset-route">Automatic route</button><button type="button" class="btn tool" data-action="remove-connection">Remove connection</button><button type="button" class="btn tool" data-action="close-connection">Done</button></div>
        <div
          class="canvas-viewport"
          data-role="viewport"
        >
          <svg
            data-role="diagram-svg"
            xmlns="${SVG_NAMESPACE}"
            tabindex="0"
            aria-label="C² Quality one-line diagram"
          >
            <defs>
              <pattern
                id="${smallGridId}"
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 20 0 L 0 0 0 20"
                  fill="none"
                  stroke="#dedede"
                  stroke-width="0.7"
                ></path>
              </pattern>

              <pattern
                id="${gridId}"
                width="100"
                height="100"
                patternUnits="userSpaceOnUse"
              >
                <rect
                  width="100"
                  height="100"
                  fill="url(#${smallGridId})"
                ></rect>

                <path
                  d="M 100 0 L 0 0 0 100"
                  fill="none"
                  stroke="#c7c7c7"
                  stroke-width="1"
                ></path>
              </pattern>

              <marker
                id="${arrowMarkerId}"
                markerWidth="9"
                markerHeight="9"
                refX="8"
                refY="4.5"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path
                  d="M0,0 L9,4.5 L0,9 z"
                  fill="#111"
                ></path>
              </marker>

              <filter
                id="${glowFilterId}"
                x="-40%"
                y="-40%"
                width="180%"
                height="180%"
              >
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="5"
                  flood-color="#d51f26"
                  flood-opacity="0.9"
                ></feDropShadow>
              </filter>
            </defs>

            <rect
              data-role="grid-rect"
              x="-12000"
              y="-8000"
              width="24000"
              height="16000"
              fill="url(#${gridId})"
            ></rect>

            <g data-role="world-layer">
              <g data-role="zones-layer"></g>
              <g data-role="connections-layer"></g>
              <g data-role="nodes-layer"></g>
              <g data-role="labels-layer"></g>
              <g data-role="overlay-layer"></g>
            </g>
          </svg>
        </div>

        ${
          viewMode
            ? `
              <div class="status-bar one-line-view-status">
                <span data-role="stats-status">
                  0 equipment • 0 connections
                </span>

                <span data-role="zoom-label">
                  100%
                </span>
              </div>
            `
            : `
              <div class="status-bar">
                <span data-role="selected-status">
                  Selected: none
                </span>

                <span data-role="stats-status">
                  0 equipment • 0 connections
                </span>

                <span data-role="snap-status">
                  Grid: On • Snap: On
                </span>

                <span data-role="autosave-status">
                  Auto-save: Saved
                </span>
              </div>
            `
        }
      </section>
    `;
  }

  function createPropertiesMarkup() {
    return `
      <aside
        class="properties panel"
        data-role="properties-panel"
      >
        <div class="mini-map-wrap">
          <div class="section-title">
            Mini Map
          </div>

          <svg
            data-role="mini-map"
            viewBox="0 0 320 170"
            aria-label="Diagram mini map"
          ></svg>
        </div>

        <div class="properties-wrap" data-role="context-properties">
          <div class="section-title" data-role="property-title">
            Properties
          </div>

          <div
            class="empty-properties"
            data-role="empty-properties"
          >
            Select equipment, a label, a zone, or a connection.
          </div>

          <form
            class="property-form hidden"
            data-role="property-form"
          >
            <div data-role="equipment-readout" class="readout"></div>
            <label data-role="name-row">
              Display name
              <input data-role="property-name" />
            </label>
            <details data-role="advanced-properties" class="c2-advanced-properties"><summary>Drawing appearance</summary>

            <label data-role="shape-row">
              Shape

              <select data-role="property-shape">
                <option value="auto">Automatic</option>
                <option value="switchgear">Switchgear</option>
                <option value="ats">ATS</option>
                <option value="transformer">Transformer</option>
                <option value="generator">Generator</option>
                <option value="panelboard">Panelboard</option>
                <option value="ups">UPS</option>
                <option value="pdu">PDU</option>
                <option value="meter">Meter</option>
                <option value="busway">Busway</option>
                <option value="disconnect">Disconnect</option>
                <option value="rectangle">Rectangle</option>
              </select>
            </label>

            <div
              class="two-col"
              data-role="size-row"
            >
              <label>
                Width

                <input
                  data-role="property-width"
                  type="number"
                  min="${MIN_NODE_WIDTH}"
                  max="900"
                />
              </label>

              <label>
                Height

                <input
                  data-role="property-height"
                  type="number"
                  min="${MIN_NODE_HEIGHT}"
                  max="700"
                />
              </label>
            </div>

            </details>
            <label
              class="checkbox"
              data-role="arrow-row"
            >
              <input
                data-role="property-arrow"
                type="checkbox"
              />

              Show direction arrow
            </label>

            <label
              class="checkbox"
              data-role="lock-row"
            >
              <input
                data-role="property-locked"
                type="checkbox"
              />

              Lock drawing position
            </label>

            <button
              type="button"
              class="btn primary full"
              data-action="open-equipment"
            >
              Open Equipment
            </button>

            <button
              type="button"
              class="btn danger full"
              data-action="remove-selected"
            >
              Return to Pool / Delete
            </button>
          </form>
        </div>

        <div class="legend">
          <div class="section-title">
            Completion
          </div>

          <div>
            <span class="swatch green"></span>
            100% Complete
          </div>

          <div>
            <span class="swatch orange"></span>
            51–99% Complete
          </div>

          <div>
            <span class="swatch purple"></span>
            1–50% Complete
          </div>

          <div>
            <span class="swatch red"></span>
            0% Complete
          </div>

          <div>
            <span class="swatch gray"></span>
            No Data
          </div>
        </div>
      </aside>
    `;
  }

  function createDiagramOptions(instance) {
    const phases = getAvailablePhases(instance);

    const options = [
      `<option value="overall">Building ${escapeHtml(
        instance.buildingId
      )} — Overall</option>`
    ];

    phases.forEach(function addPhaseOption(phase) {
      options.push(
        `<option value="phase-${phase}">Phase ${phase}</option>`
      );
    });

    return options.join("");
  }

  function createVisibleEquipmentOptions(instance) {
    const phases = getAvailablePhases(instance);

    const options = [
      `<option value="all">All Equipment</option>`
    ];

    phases.forEach(function addPhaseOption(phase) {
      options.push(
        `<option value="phase-${phase}">Phase ${phase}</option>`
      );
    });

    return options.join("");
  }

  // ==============================================================
  // 07. ELEMENT COLLECTION
  // ==============================================================

  function collectElements(instance) {
    const root = instance.root;

    instance.elements = {
      component: query(root, ".nexus-one-line"),

      workspace: queryRole(root, "workspace"),

      subtitle: queryRole(root, "diagram-subtitle"),

      saveState: queryRole(root, "save-state"),

      autosaveStatus: queryRole(root, "autosave-status"),

      selectedStatus: queryRole(root, "selected-status"),

      statsStatus: queryRole(root, "stats-status"),

      snapStatus: queryRole(root, "snap-status"),

      zoomLabels: queryAllRole(root, "zoom-label"),

      buildingSelect: queryRole(root, "building-select"),

      diagramSelect: queryRole(root, "diagram-select"),

      viewSelect: queryRole(root, "view-select"),

      viewport: queryRole(root, "viewport"),

      svg: queryRole(root, "diagram-svg"),

      grid: queryRole(root, "grid-rect"),

      world: queryRole(root, "world-layer"),

      zones: queryRole(root, "zones-layer"),

      connections: queryRole(root, "connections-layer"),

      nodes: queryRole(root, "nodes-layer"),

      labels: queryRole(root, "labels-layer"),

      overlay: queryRole(root, "overlay-layer"),

      canvasWrap: queryRole(root, "canvas-wrap"),

      poolPanel: queryRole(root, "pool-panel"),

      poolList: queryRole(root, "pool-list"),

      poolCount: queryRole(root, "pool-count"),

      poolSearch: queryRole(root, "pool-search"),

      miniMap: queryRole(root, "mini-map"),

      propertyForm: queryRole(root, "property-form"),

      emptyProperties: queryRole(root, "empty-properties"),

      propertyName: queryRole(root, "property-name"),

      propertyShape: queryRole(root, "property-shape"),

      propertyWidth: queryRole(root, "property-width"),

      propertyHeight: queryRole(root, "property-height"),

      propertyArrow: queryRole(root, "property-arrow"),

      propertyLocked: queryRole(root, "property-locked"),

      shapeRow: queryRole(root, "shape-row"),

      sizeRow: queryRole(root, "size-row"),

      arrowRow: queryRole(root, "arrow-row"),

      lockRow: queryRole(root, "lock-row"),

      equipmentReadout: queryRole(root, "equipment-readout"),

      toast: queryRole(root, "toast"),

      openEquipmentButton: queryAction(root, "open-equipment"),

      removeButton: queryAction(root, "remove-selected")
    };
  }

  function query(root, selector) {
    return root.querySelector(selector);
  }

  function queryAll(root, selector) {
    return Array.from(root.querySelectorAll(selector));
  }

  function queryRole(root, role) {
    return root.querySelector(`[data-role="${role}"]`);
  }

  function queryAllRole(root, role) {
    return queryAll(root, `[data-role="${role}"]`);
  }

  function queryAction(root, action) {
    return root.querySelector(`[data-action="${action}"]`);
  }

  // ==============================================================
  // 08. EVENT BINDING AND CLEANUP
  // ==============================================================

  function bindEvents(instance) {
    const root = instance.root;
    const elements = instance.elements;
    addListener(instance,window,"beforeunload",event=>{if(!canEdit(instance)||instance.saveStatus==="saved")return;if(!flushPendingLocalSave(instance)){event.preventDefault();event.returnValue="";}});
    addListener(instance,document,"visibilitychange",()=>{if(document.visibilityState==="hidden"&&window.NexusOneLineStorage?.getBackendInfo?.().type==="localStorage")flushPendingLocalSave(instance);});

    queryAll(root, "[data-tool]").forEach(function bindTool(button) {
      addListener(instance, button, "click", function handleToolClick() {
        setTool(instance, button.dataset.tool);render(instance);
      });
    });

    queryAll(root, "[data-pool-tab]").forEach(
      function bindPoolTab(button) {
        addListener(
          instance,
          button,
          "click",
          function handlePoolTabClick() {
            instance.poolTab = button.dataset.poolTab;

            queryAll(root, "[data-pool-tab]").forEach(
              function updatePoolTabState(tabButton) {
                tabButton.classList.toggle(
                  "active",
                  tabButton === button
                );
                tabButton.setAttribute("aria-pressed",String(tabButton===button));
              }
            );

            renderPool(instance);
          }
        );
      }
    );

    bindAction(instance, "save", function handleSave() {
      saveDiagramInstance(instance, true);
    });

    bindAction(instance, "viewer-qr", function handleViewerQr() {
      const url = createQrSetupUrl(instance);

      window.open(
        url,
        "_blank",
        "noopener,noreferrer"
      );
    });

    bindAction(instance, "undo", function handleUndo() {
      undo(instance);
    });

    bindAction(instance, "redo", function handleRedo() {
      redo(instance);
    });

    const quickSearch = queryRole(root, "quick-search");
    const quickResult = queryRole(root, "quick-result");
    if (quickSearch) {
      addListener(instance, quickSearch, "input", () => refreshQuickSearch(instance));
      addListener(instance, quickSearch, "keydown", event => { if(event.key === "Enter"){event.preventDefault();quickFind(instance);} });
    }
    if (quickResult) addListener(instance, quickResult, "change", () => { if(quickResult.value) quickFind(instance); });
    bindAction(instance,"toggle-properties",()=>{instance.propertiesHidden=!instance.propertiesHidden;const w=instance.elements.workspace;if(w)w.classList.toggle("c2-details-hidden",instance.propertiesHidden);const b=queryAction(root,"toggle-properties");if(b){b.textContent=instance.propertiesHidden?"Show map & properties":"Hide map & properties";b.setAttribute("aria-expanded",String(!instance.propertiesHidden));}requestAnimationFrame(()=>applyTransform(instance));});
    bindAction(instance,"cancel-placement",()=>{setTool(instance,"select");instance.selection=[];render(instance);});
    bindAction(instance,"multi-select",()=>{setTool(instance,"select");instance.multiSelect=!instance.multiSelect;render(instance);});
    bindAction(instance,"finish-multiple",()=>{instance.multiSelect=false;instance.selection=[];render(instance);});
    bindAction(instance,"remove-multiple",()=>removeSelected(instance));
    bindAction(instance,"selected-record",()=>openSelectedEquipment(instance));
    bindAction(instance,"change-source",()=>{instance.connectStart=null;instance.selection=[];instance.connectMessage="";render(instance);});
    bindAction(instance,"connect-selected",()=>{const n=instance.selection[0];if(n?.kind!=="node"||!canEdit(instance))return;setTool(instance,"connect");connectClick(instance,n.id);});
    bindAction(instance,"viewer-record",()=>openSelectedEquipment(instance));
    bindAction(instance,"viewer-source",()=>traceEquipment(instance,"upstream"));
    bindAction(instance,"viewer-loads",()=>traceEquipment(instance,"downstream"));
    bindAction(instance,"viewer-done",()=>{instance.selection=[];instance.trace=null;render(instance);});
    bindAction(instance,"selected-source",()=>traceEquipment(instance,"upstream"));
    bindAction(instance,"selected-loads",()=>traceEquipment(instance,"downstream"));
    bindAction(instance,"clear-selection",()=>{instance.selection=[];instance.trace=null;render(instance);});
    bindAction(instance,"adjust-route",()=>adjustSelectedRoute(instance));
    bindAction(instance,"reset-route",()=>resetSelectedRoute(instance));
    bindAction(instance,"remove-connection",()=>{if(selectedConnection(instance))removeSelected(instance);});
    bindAction(instance,"close-connection",()=>{instance.selection=[];render(instance);});
    bindAction(instance,"quick-find",()=>quickFind(instance));
    bindAction(instance,"quick-clear",()=>{const input=queryRole(instance.root,"quick-search");if(input){input.value="";refreshQuickSearch(instance);input.focus();}});
    bindAction(instance,"check-diagram",()=>showDiagramCheck(instance));
    bindAction(instance,"trace-up",()=>traceEquipment(instance,"upstream"));
    bindAction(instance,"trace-down",()=>traceEquipment(instance,"downstream"));
    bindAction(instance,"trace-clear",()=>{instance.trace=null;applyTrace(instance);});
    if(elements.miniMap){
      addListener(instance,elements.miniMap,"pointerdown",event=>{if(event.button!==0)return;event.preventDefault();elements.miniMap.setPointerCapture?.(event.pointerId);moveFromMiniMap(instance,event);});
      addListener(instance,elements.miniMap,"pointermove",event=>{if(elements.miniMap.hasPointerCapture?.(event.pointerId))moveFromMiniMap(instance,event);});
    }
    bindAction(instance, "fit", function handleFit() {
      fitDiagramInstance(instance);
    });

    bindAction(instance, "zoom-in", function handleZoomIn() {
      zoom(instance, 1);
    });

    bindAction(instance, "zoom-out", function handleZoomOut() {
      zoom(instance, -1);
    });

    bindAction(instance, "fullscreen", function handleFullscreen() {
      toggleFullscreen(instance);
    });

    bindAction(instance, "add-label", function handleAddLabel() {
      addLabel(instance);
    });

    bindAction(instance, "add-zone", function handleAddZone() {
      addZone(instance);
    });

    bindAction(
      instance,
      "auto-arrange",
      function handleAutoArrange() {
        autoArrange(instance);
      }
    );

    bindAction(instance, "align-left", function handleAlignLeft() {
      alignSelection(instance, "x");
    });

    bindAction(instance, "align-top", function handleAlignTop() {
      alignSelection(instance, "y");
    });

    bindAction(
      instance,
      "distribute-horizontal",
      function handleDistributeHorizontal() {
        distributeSelection(instance, "x");
      }
    );

    bindAction(
      instance,
      "distribute-vertical",
      function handleDistributeVertical() {
        distributeSelection(instance, "y");
      }
    );

    bindAction(
      instance,
      "toggle-lock",
      function handleToggleLock() {
        toggleSelectionLock(instance);
      }
    );

    bindAction(
      instance,
      "collapse-phases",
      function handleCollapsePhases() {
        togglePhaseCollapse(instance);
      }
    );

    bindAction(instance, "toggle-grid", function handleToggleGrid() {
      toggleGrid(instance);
    });

    bindAction(instance, "hide-pool", function handleHidePool() {
      instance.poolHidden = true;
      renderPool(instance);
      requestAnimationFrame(()=>applyTransform(instance));
    });

    bindAction(instance, "show-pool", function handleShowPool() {
      instance.poolHidden = false;
      renderPool(instance);
      requestAnimationFrame(()=>applyTransform(instance));
    });

    bindAction(
      instance,
      "open-equipment",
      function handleOpenEquipment() {
        openSelectedEquipment(instance);
      }
    );

    bindAction(
      instance,
      "remove-selected",
      function handleRemoveSelected() {
        removeSelected(instance);
      }
    );

    bindAction(
      instance,
      "open-workspace",
      function handleOpenWorkspace() {
        if (instance.callbacks.onOpenWorkspace) {
          instance.callbacks.onOpenWorkspace({
            projectId: instance.projectId,
            buildingId: instance.buildingId,
            diagramId: instance.diagramId
          });

          return;
        }

        const url = createWorkspaceUrl(instance);

        window.open(url, "_blank", "noopener,noreferrer");
      }
    );

    if (elements.poolSearch) {
      addListener(
        instance,
        elements.poolSearch,
        "input",
        function handlePoolSearch() {
          renderPool(instance);
        }
      );
    }

    if (elements.diagramSelect) {
      addListener(
        instance,
        elements.diagramSelect,
        "change",
        function handleDiagramChange() {
          loadDiagram(instance, elements.diagramSelect.value);
        }
      );
    }

    if (elements.viewSelect) {
      addListener(
        instance,
        elements.viewSelect,
        "change",
        function handleViewChange() {
          if(instance.diagramId!=="overall"){elements.viewSelect.value=instance.visibleFilter;return;}
          if(instance.drag)cancelDrag(instance);
          instance.visibleFilter = elements.viewSelect.value;
          instance.selection = [];instance.trace=null;instance.multiSelect=false;setTool(instance,"select");
          render(instance);
          fitDiagramInstance(instance);
          showToast(instance,instance.visibleFilter==="all"?"Showing all equipment.":"Display filtered to "+formatDiagramName(instance.visibleFilter)+". Drawing contents unchanged.");
        }
      );
    }

    [
      elements.propertyName,
      elements.propertyShape,
      elements.propertyWidth,
      elements.propertyHeight,
      elements.propertyArrow,
      elements.propertyLocked
    ]
      .filter(Boolean)
      .forEach(function bindPropertyField(field) {
        addListener(
          instance,
          field,
          "change",
          function handlePropertyChange() {
            updateProperties(instance);
          }
        );
      });

    if (elements.viewport) {
      addListener(
        instance,
        elements.viewport,
        "dragover",
        function handleDragOver(event) {
          if (!canEdit(instance)) {
            return;
          }

          event.preventDefault();
        }
      );

      addListener(
        instance,
        elements.viewport,
        "drop",
        function handleDrop(event) {
          handleEquipmentDrop(instance, event);
        }
      );

      addListener(
        instance,
        elements.viewport,
        "wheel",
        function handleWheel(event) {
          event.preventDefault();

          zoom(
            instance,
            event.deltaY < 0 ? 1 : -1,
            event.clientX,
            event.clientY
          );
        },
        { passive: false }
      );

      /*
       * Touch navigation is handled in the capture phase so a pinch can
       * begin even when the first finger lands on an equipment node.
       * Mouse and pen behavior continue through the existing pan tools.
       */
      addListener(
        instance,
        elements.viewport,
        "pointerdown",
        function handleTouchPointerDown(event) {
          handleGesturePointerDown(instance, event);
        },
        { capture: true, passive: false }
      );

      addListener(
        instance,
        elements.viewport,
        "pointermove",
        function handleTouchPointerMove(event) {
          handleGesturePointerMove(instance, event);
        },
        { capture: true, passive: false }
      );

      addListener(
        instance,
        elements.viewport,
        "pointerup",
        function handleTouchPointerUp(event) {
          handleGesturePointerEnd(instance, event);
        },
        { capture: true, passive: false }
      );

      addListener(
        instance,
        elements.viewport,
        "pointercancel",
        function handleTouchPointerCancel(event) {
          handleGesturePointerEnd(instance, event);
        },
        { capture: true, passive: false }
      );

      addListener(
        instance,
        elements.viewport,
        "pointerdown",
        function handleViewportPointerDown(event) {
          if (event.pointerType !== "touch") {
            startPan(instance, event);
          }
        }
      );

      addListener(
        instance,
        elements.viewport,
        "pointermove",
        function handleViewportPointerMove(event) {
          if (event.pointerType !== "touch") {
            movePan(instance, event);
          }
        }
      );

      addListener(
        instance,
        elements.viewport,
        "pointerup",
        function handleViewportPointerUp(event) {
          if (event.pointerType !== "touch") {
            instance.pan = null;
          }
        }
      );

      addListener(
        instance,
        elements.viewport,
        "pointercancel",
        function handleViewportPointerCancel(event) {
          if (event.pointerType !== "touch") {
            instance.pan = null;
          }
        }
      );

      addListener(
        instance,
        elements.viewport,
        "contextmenu",
        function preventContextMenu(event) {
          event.preventDefault();
        }
      );
    }

    if (elements.svg) {
      addListener(
        instance,
        elements.svg,
        "click",
        function handleCanvasClick(event) {
          if (
            event.target === elements.svg ||
            event.target === elements.grid ||
            (instance.placementId && !event.target.closest(".node,.connection,.label-item,.resize-handle,.bend-handle,.port"))
          ) {
            if(instance.placementId){placeEquipmentAt(instance,instance.placementId,getWorldPoint(instance,event.clientX,event.clientY));return;}
            if(instance.tool==="connect"&&instance.connectStart){instance.connectMessage="Select a receiving equipment item, not empty space.";updateCanvasHint(instance);return;}
            if(instance.multiSelect)return;
            instance.selection = [];
            instance.connectStart = null;

            render(instance);
          }
        }
      );

      addListener(
        instance,
        elements.svg,
        "keydown",
        function handleSvgKeyDown(event) {
          handleKeyboard(instance, event);
        }
      );
    }

    /**
     * Keyboard handling is attached with addEventListener rather than
     * window.onkeydown so NEXUS dashboard keyboard behavior is not
     * replaced.
     */
    addListener(
      instance,
      window,
      "keydown",
      function handleWindowKeyDown(event) {
        handleKeyboard(instance, event);
      }
    );

    /**
     * ResizeObserver watches only this component's host. This allows
     * the dashboard pane to resize without replacing window resize
     * handlers used elsewhere in NEXUS.
     */
    if (typeof ResizeObserver === "function") {
      instance.resizeObserver = new ResizeObserver(
        function handleComponentResize() {
          applyTransform(instance);
        }
      );

      instance.resizeObserver.observe(instance.root);
    } else {
      addListener(
        instance,
        window,
        "resize",
        function handleWindowResize() {
          applyTransform(instance);
        }
      );
    }
  }

  function bindAction(instance, action, handler) {
    queryAll(
      instance.root,
      `[data-action="${action}"]`
    ).forEach(function bindActionButton(button) {
      addListener(instance, button, "click", handler);
    });
  }

  function addListener(
    instance,
    target,
    eventName,
    handler,
    options
  ) {
    if (!target) {
      return;
    }

    target.addEventListener(eventName, handler, options);

    instance.eventCleanup.push(function removeBoundListener() {
      target.removeEventListener(eventName, handler, options);
    });
  }

  // ==============================================================
  // 09. STORAGE ADAPTER
  // ==============================================================

  function createStorageContext(instance) {
    return {
      projectId: instance.projectId,
      buildingId: instance.buildingId,
      diagramId: instance.diagramId
    };
  }

  /**
   * This function supports both:
   *
   * Current adapter:
   * NexusOneLineStorage.load(diagramId)
   *
   * New adapter being added next:
   * NexusOneLineStorage.load(context)
   */
  function isPromiseLike(value) {
    return Boolean(value && typeof value.then === "function");
  }

  function resolveAsyncLayout(instance, promise) {
    Promise.resolve(promise)
      .then(function handleResolvedLayout(layout) {
        if (layout) {
          applyLiveLayout(instance, layout);
        }
      })
      .catch(function handleAsyncLoadError(error) {
        reportError(instance, error);
      });
  }

  function storageLoad(instance) {
    const adapter = window.NexusOneLineStorage;

    if (!adapter || typeof adapter.load !== "function") {
      return null;
    }

    const context = createStorageContext(instance);

    try {
      const contextualResult = adapter.load(context);

      if (isPromiseLike(contextualResult)) {
        resolveAsyncLayout(instance, contextualResult);
        return null;
      }

      if (contextualResult) {
        return contextualResult;
      }
    } catch (contextError) {
      /* Fall through to the legacy diagramId signature. */
    }

    try {
      const legacyResult = adapter.load(instance.diagramId);

      if (isPromiseLike(legacyResult)) {
        resolveAsyncLayout(instance, legacyResult);
        return null;
      }

      return legacyResult;
    } catch (legacyError) {
      reportError(instance, legacyError);
      return null;
    }
  }

  /**
   * Supports both the existing and upcoming storage signatures.
   */
  function storageSave(instance, layout) {
    const adapter = window.NexusOneLineStorage;

    if (!adapter || typeof adapter.save !== "function") {
      throw new Error("NexusOneLineStorage is not available.");
    }

    const context = createStorageContext(instance);

    try {
      return adapter.save(context, layout);
    } catch (contextError) {
      return adapter.save(instance.diagramId, layout);
    }
  }

  // ==============================================================
  // 10. LIVE STORAGE SUBSCRIPTION
  // ==============================================================

  /**
   * Start a real-time diagram subscription when the active storage
   * adapter supports it.
   *
   * Firebase adapter contract:
   *
   * subscribe(context, callback) -> unsubscribeFunction
   *
   * The callback may provide a layout object. When no layout is
   * supplied, the engine reloads through the adapter's load method.
   */
  function startLiveUpdates(instance) {
    stopLiveUpdates(instance);

    const adapter = window.NexusOneLineStorage;
    const context = createStorageContext(instance);

    if (
      adapter &&
      typeof adapter.subscribe === "function"
    ) {
      const unsubscribe = adapter.subscribe(
        context,
        function handleStorageUpdate(layout) {
          applyLiveLayout(instance, layout);
        }
      );

      if (typeof unsubscribe === "function") {
        instance.storageUnsubscribe = unsubscribe;
      }

      return;
    }

    /*
     * Polling is only a fallback for adapters that do not expose a
     * subscription. localStorage cannot provide cross-device updates.
     */
    if (instance.autoRefreshMs > 0) {
      instance.refreshTimer = window.setInterval(
        function pollDiagramStorage() {
          applyLiveLayout(instance, storageLoad(instance));
        },
        Math.max(1000, instance.autoRefreshMs)
      );
    }
  }

  function stopLiveUpdates(instance) {
    if (
      instance.storageUnsubscribe &&
      typeof instance.storageUnsubscribe === "function"
    ) {
      try {
        instance.storageUnsubscribe();
      } catch (error) {
        reportError(instance, error);
      }
    }

    instance.storageUnsubscribe = null;

    if (instance.refreshTimer) {
      window.clearInterval(instance.refreshTimer);
      instance.refreshTimer = null;
    }
  }

  function applyLiveLayout(instance, suppliedLayout) {
    if(canEdit(instance)&&(instance.drag||instance.saveStatus!=="saved")){showToast(instance,"Another update arrived while you have local changes. Your current drawing was kept.");return;}
    const layout = suppliedLayout || storageLoad(instance);

    if (!layout) {
      return;
    }

    const next=normalizeLayout(layout);
    if(JSON.stringify(next)===JSON.stringify(instance.state))return;
    const viewer=instance.mode==="view";
    const previous=instance.selection.filter(x=>x.kind==="node");
    const oldIds=new Set(instance.state.nodes.map(n=>n.id));
    instance.state=next;
    const ids=new Set(next.nodes.map(n=>n.id));
    instance.selection=viewer?previous.filter(x=>ids.has(x.id)):[];
    const oldTrace=instance.trace;instance.trace=null;instance.connectStart=null;
    if(viewer&&oldTrace&&ids.has(oldTrace.id)&&instance.selection.some(x=>x.id===oldTrace.id))traceEquipment(instance,oldTrace.direction);
    render(instance);

    /*
     * Viewer screens should continually present the whole project
     * visual after a live layout update.
     */
    if (instance.mode === "view" && !oldIds.size) {
      requestAnimationFrame(function fitLiveDiagram() {
        fitDiagramInstance(instance);
      });
    }
  }

  // ==============================================================
  // 10. DIAGRAM LOADING AND CONTEXT
  // ==============================================================

  function loadDiagram(instance, diagramId) {
    if(instance.drag)cancelDrag(instance);
    if(!flushPendingLocalSave(instance)){if(instance.elements.diagramSelect)instance.elements.diagramSelect.value=instance.diagramId;return false;}
    instance.trace = null;
    instance.placementId=null;instance.multiSelect=false;setTool(instance,"select");
    instance.diagramId = diagramId || "overall";

    const savedLayout = storageLoad(instance);
    const defaultLayout = getDefaultLayout(instance.diagramId);

    instance.state = normalizeLayout(
      savedLayout || clone(defaultLayout)
    );

    instance.selection = [];
    instance.history = [];
    instance.future = [];
    instance.connectStart = null;
    const search=queryRole(instance.root,"quick-search");if(search)search.value="";
    if(instance.elements.poolSearch)instance.elements.poolSearch.value="";

    instance.transform = {
      x: 0,
      y: 0,
      scale: 1
    };

    if (instance.elements.diagramSelect) {
      ensureDiagramOption(instance, instance.diagramId);
      instance.elements.diagramSelect.value =
        instance.diagramId;
    }

    instance.visibleFilter =
      instance.diagramId === "overall"
        ? "all"
        : instance.diagramId;

    if (instance.elements.viewSelect) {
      ensureViewOption(instance, instance.visibleFilter);
      instance.elements.viewSelect.value =
        instance.visibleFilter;
    }

    updateSubtitle(instance);

    render(instance);

    requestAnimationFrame(function fitLoadedDiagram() {
      fitDiagramInstance(instance);
    });
  }

  function getDefaultLayout(diagramId) {
    if (defaultLayouts[diagramId]) {
      return defaultLayouts[diagramId];
    }

    return createEmptyLayout();
  }

  function normalizeLayout(layout) {
    const safe = layout || {};

    return {
      nodes: Array.isArray(safe.nodes)
        ? safe.nodes.map(normalizeNode)
        : [],

      zones: Array.isArray(safe.zones)
        ? safe.zones.map(normalizeZone)
        : [],

      labels: Array.isArray(safe.labels)
        ? safe.labels.map(normalizeLabel)
        : [],

      connections: Array.isArray(safe.connections)
        ? safe.connections.map(normalizeConnection)
        : [],

      collapsed: Boolean(safe.collapsed)
    };
  }

  function normalizeNode(node) {
    return {
      id: String(node.id || ""),
      x: toFiniteNumber(node.x, 0),
      y: toFiniteNumber(node.y, 0),
      w: Math.max(
        MIN_NODE_WIDTH,
        toFiniteNumber(node.w, DEFAULT_NODE_WIDTH)
      ),
      h: Math.max(
        MIN_NODE_HEIGHT,
        toFiniteNumber(node.h, DEFAULT_NODE_HEIGHT)
      ),
      shape: node.shape || "auto",
      locked: Boolean(node.locked)
    };
  }

  function normalizeZone(zone) {
    return {
      id: String(zone.id || createUniqueId("zone")),
      text: String(zone.text || "ZONE"),
      x: toFiniteNumber(zone.x, 0),
      y: toFiniteNumber(zone.y, 0),
      w: Math.max(100, toFiniteNumber(zone.w, 500)),
      h: Math.max(100, toFiniteNumber(zone.h, 300)),
      locked: Boolean(zone.locked)
    };
  }

  function normalizeLabel(label) {
    return {
      id: String(label.id || createUniqueId("label")),
      text: String(label.text || "LABEL"),
      x: toFiniteNumber(label.x, 0),
      y: toFiniteNumber(label.y, 0),
      locked: Boolean(label.locked)
    };
  }

  function normalizeConnection(connection) {
    return {
      id: String(
        connection.id || createUniqueId("connection")
      ),
      from: String(connection.from || ""),
      to: String(connection.to || ""),
      arrow: Boolean(connection.arrow),
      bends: Array.isArray(connection.bends)
        ? connection.bends.map(function normalizeBend(bend) {
            return {
              x: toFiniteNumber(bend.x, 0),
              y: toFiniteNumber(bend.y, 0)
            };
          })
        : []
    };
  }

  function ensureDiagramOption(instance, diagramId) {
    const select = instance.elements.diagramSelect;

    if (!select) {
      return;
    }

    const exists = Array.from(select.options).some(
      function optionMatches(option) {
        return option.value === diagramId;
      }
    );

    if (exists) {
      return;
    }

    const option = document.createElement("option");
    option.value = diagramId;
    option.textContent = formatDiagramName(diagramId);

    select.appendChild(option);
  }

  function ensureViewOption(instance, filter) {
    const select = instance.elements.viewSelect;

    if (!select) {
      return;
    }

    const exists = Array.from(select.options).some(
      function optionMatches(option) {
        return option.value === filter;
      }
    );

    if (exists) {
      return;
    }

    const option = document.createElement("option");
    option.value = filter;
    option.textContent =
      filter === "all"
        ? "All Equipment"
        : formatDiagramName(filter);

    select.appendChild(option);
  }

  function updateDrawingContext(instance){
    const status=queryRole(instance.root,"drawing-context");if(!status)return;
    const filter=instance.visibleFilter||"all";
    const full=filter==="all"||filter===instance.diagramId;
    status.textContent=full?"Showing all equipment for this drawing":"Filtered display · "+formatDiagramName(filter)+" only";
    status.classList.toggle("is-filtered",!full);
    const select=instance.elements.viewSelect;if(select){select.disabled=instance.diagramId!=="overall";select.title=select.disabled?"Phase drawings display their assigned phase. Change Drawing to edit another phase.":"Filters the current drawing without changing its saved contents.";
    }
  }
  function updateSubtitle(instance) {
    if (!instance.elements.subtitle) {
      return;
    }

    const diagramName =
      instance.diagramId === "overall"
        ? "Overall"
        : formatDiagramName(instance.diagramId);

    instance.elements.subtitle.textContent =
      "Building " +
      instance.buildingId +
      " • " +
      diagramName;
  }

  // ==============================================================
  // 11. HISTORY AND SAVE STATE
  // ==============================================================

  function checkpoint(instance) {
    if (!canEdit(instance)) {
      return;
    }

    instance.history.push(clone(instance.state));

    if (instance.history.length > MAX_HISTORY) {
      instance.history.shift();
    }

    instance.future = [];

    updateUndoRedoButtons(instance);
  }

  function undo(instance) {
    if (!canEdit(instance) || !instance.history.length) {
      return;
    }

    instance.future.push(clone(instance.state));
    instance.state = instance.history.pop();
    instance.selection = [];

    render(instance);
    queueSave(instance);
  }

  function redo(instance) {
    if (!canEdit(instance) || !instance.future.length) {
      return;
    }

    instance.history.push(clone(instance.state));
    instance.state = instance.future.pop();
    instance.selection = [];

    render(instance);
    queueSave(instance);
  }

  function updateUndoRedoButtons(instance) {
    const undoButton = queryAction(instance.root, "undo");
    const redoButton = queryAction(instance.root, "redo");

    if (undoButton) {
      undoButton.disabled = !instance.history.length;
    }

    if (redoButton) {
      redoButton.disabled = !instance.future.length;
    }
  }

  // Flush the existing local adapter before a context switch; never write a pending diagram into the next context.
  function flushPendingLocalSave(instance){
    if(!canEdit(instance))return true;
    if(instance.saveInFlight){showToast(instance,"Saving is still in progress. Keep this drawing open.");return false;}
    if(instance.saveStatus==="saved")return true;
    if(window.NexusOneLineStorage?.getBackendInfo?.().type==="localStorage")return saveDiagramInstance(instance,false)===true&&!instance.saveInFlight&&instance.saveStatus==="saved";
    showToast(instance,"Save your current diagram before switching.");return false;
  }
  function queueSave(instance) {
    if (!canEdit(instance)) {
      return;
    }

    instance.saveRevision++;
    setSaveState(instance, "Unsaved Changes", "unsaved");

    clearTimeout(instance.saveTimer);

    instance.saveTimer = window.setTimeout(
      function performAutosave() {
        saveDiagramInstance(instance, false);
      },
      AUTOSAVE_DELAY
    );
  }

  function saveDiagramInstance(instance, manualSave) {
    if(!canEdit(instance))return false;
    clearTimeout(instance.saveTimer);
    if(instance.saveInFlight){instance.saveRequested=true;return false;}
    if(instance.drag?.started)cancelDrag(instance);
    const revision=instance.saveRevision;
    const snapshot=clone(instance.state);
    const context={projectId:instance.projectId,buildingId:instance.buildingId,diagramId:instance.diagramId};
    instance.saveInFlight=true;instance.saveRequested=false;
    setSaveState(instance,"Saving","saving");
    function failed(error){
      instance.saveInFlight=false;instance.saveRequested=false;
      clearTimeout(instance.saveTimer);
      setSaveState(instance,"Save failed — retry","failed");
      showToast(instance,"Could not save. Keep this drawing open and select Retry save.");
      reportError(instance,error);
      return false;
    }
    function completed(result){
      if(result===false)return failed(new Error("Storage rejected the save."));
      instance.saveInFlight=false;
      const newer=instance.saveRevision!==revision;
      const requested=instance.saveRequested;instance.saveRequested=false;
      if(newer){setSaveState(instance,"Unsaved Changes","unsaved");}
      else {setSaveState(instance,"Saved","saved");if(manualSave)showToast(instance,"Diagram saved.");}
      if(instance.callbacks.onSave){try{instance.callbacks.onSave({...context,manual:Boolean(manualSave),state:clone(snapshot)});}catch(error){reportError(instance,error);}}
      if(newer||requested){clearTimeout(instance.saveTimer);instance.saveTimer=window.setTimeout(()=>saveDiagramInstance(instance,false),0);}
      return true;
    }
    try{
      const result=storageSave(instance,snapshot);
      if(isPromiseLike(result)){Promise.resolve(result).then(completed,failed);return true;}
      return completed(result);
    }catch(error){return failed(error);}
  }

  function setSaveState(instance, text, status) {
    instance.saveStatus=status;
    const warning=queryRole(instance.root,"save-warning");if(warning)warning.hidden=status!=="failed";
    const button=queryAction(instance.root,"save");if(button){button.textContent=status==="failed"?"Retry save":status==="saving"?"Saving…":"Save now";button.disabled=!!instance.saveInFlight;}
    const saveState = instance.elements.saveState;
    const autosave = instance.elements.autosaveStatus;

    if (saveState) {
      saveState.textContent = text;
      saveState.dataset.status = status;
    }

    if (autosave) {
      autosave.textContent = status==="saved"?"All changes saved":status==="unsaved"?"Autosave pending":status==="saving"?"Saving changes…":"Not saved — retry";
      autosave.dataset.status = status;
    }
  }

  // ==============================================================
  // 12. MAIN RENDER FUNCTION
  // ==============================================================

  function render(instance) {
    updateDrawingContext(instance);
    updateCanvasHint(instance);
    updateConnectionActions(instance);
    updateContextTools(instance);
    renderZones(instance);
    renderConnections(instance);
    renderNodes(instance);
    renderLabels(instance);
    renderOverlay(instance);

    if (canEdit(instance)) {
      renderPool(instance);
      renderProperties(instance);
    }

    applyTransform(instance);
    updateStatus(instance);
    renderMiniMap(instance);
    refreshQuickSearch(instance);
    applyTrace(instance);
    updateCollapseButton(instance);
    updateUndoRedoButtons(instance);
  }

  // ==============================================================
  // 13. EQUIPMENT HELPERS
  // ==============================================================

  function getEquipmentId(equipment) {
    return (
      equipment.equipmentId ||
      equipment.id ||
      equipment.equipmentID ||
      equipment.equipment_id ||
      ""
    );
  }

  function getEquipment(instance, equipmentId) {
    if(!instance.equipmentIndex){
      instance.equipmentIndex=new Map();
      for(const item of instance.equipment){const id=String(getEquipmentId(item));if(!instance.equipmentIndex.has(id))instance.equipmentIndex.set(id,item);}
    }
    return instance.equipmentIndex.get(String(equipmentId));
  }

  function getEquipmentPhase(equipment) {
    const phase =
      equipment &&
      (
        equipment.phase ??
        equipment.phaseNumber ??
        equipment.phaseId
      );

    if (phase === null || phase === undefined || phase === "") {
      return null;
    }

    const number = Number(
      String(phase).replace(/[^\d.-]/g, "")
    );

    return Number.isFinite(number) ? number : null;
  }

  function getEquipmentBuilding(equipment) {
    return String(
      equipment &&
      (
        equipment.building ??
        equipment.buildingId ??
        equipment.buildingName ??
        ""
      )
    );
  }

  function getEquipmentType(equipment) {
    return String(
      equipment &&
      (
        equipment.type ??
        equipment.equipmentType ??
        equipment.category ??
        "Equipment"
      )
    );
  }

  function getEquipmentPod(equipment) {
    return String(
      equipment &&
      (
        equipment.pod ??
        equipment.romp ??
        equipment.podRomp ??
        equipment.location ??
        ""
      )
    );
  }

  function getCompletionPercent(equipment) {
    if (!equipment) {
      return null;
    }

    const progress = equipment.progress || {};

    const candidates = [
      progress.percent,
      progress.percentage,
      progress.completionPercent,
      progress.completePercent,
      progress.percentComplete,

      equipment.percent,
      equipment.percentage,
      equipment.completionPercent,
      equipment.completePercent,
      equipment.percentComplete,
      equipment.completion
    ];

    for (const candidate of candidates) {
      const parsed = parseFloat(
        String(candidate ?? "").replace("%", "")
      );

      if (Number.isFinite(parsed)) {
        return Math.max(
          0,
          Math.min(100, Math.round(parsed))
        );
      }
    }

    if (equipment.complete === true) {
      return 100;
    }

    if (equipment.complete === false) {
      return 0;
    }

    return null;
  }

  function getCompletionColor(equipment) {
    const percent = getCompletionPercent(equipment);

    if (percent === null) {
      return "#999999";
    }

    if (percent === 100) {
      return "#98cb70";
    }

    if (percent >= 51) {
      return "#f2bd3f";
    }

    if (percent >= 1) {
      return "#d67ab6";
    }

    return "#de3b34";
  }

  function getAvailablePhases(instance) {
    return Array.from(
      new Set(
        instance.equipment
          .map(getEquipmentPhase)
          .filter(function removeNullPhases(phase) {
            return phase !== null;
          })
      )
    ).sort(function sortPhases(a, b) {
      return a - b;
    });
  }

  function getVisibleEquipment(instance) {
    let equipment = instance.equipment;

    /**
     * Building filtering is permissive during sample development.
     * Equipment with no building field remains visible.
     */
    equipment = equipment.filter(function filterBuilding(item) {
      const equipmentBuilding = getEquipmentBuilding(item);

      return (
        !equipmentBuilding ||
        equipmentBuilding === String(instance.buildingId)
      );
    });

    const filter =
      instance.visibleFilter ||
      (
        instance.diagramId === "overall"
          ? "all"
          : instance.diagramId
      );

    if (filter === "all") {
      return equipment;
    }

    const phaseMatch = String(filter).match(/phase-(\d+)/i);

    if (!phaseMatch) {
      return equipment;
    }

    const requestedPhase = Number(phaseMatch[1]);

    return equipment.filter(function filterPhase(item) {
      return getEquipmentPhase(item) === requestedPhase;
    });
  }

  function getVisibleEquipmentIds(instance) {
    return new Set(
      getVisibleEquipment(instance).map(function mapId(item) {
        return String(getEquipmentId(item));
      })
    );
  }

  // ==============================================================
  // 14. EQUIPMENT POOL
  // ==============================================================

  function renderPool(instance) {
    const elements = instance.elements;

    if (
      !elements.poolList ||
      !elements.poolPanel ||
      !elements.workspace
    ) {
      return;
    }

    const placedIds = new Set(
      instance.state.nodes.map(function mapNodeId(node) {
        return String(node.id);
      })
    );

    const searchText = elements.poolSearch
      ? elements.poolSearch.value.toLowerCase().trim()
      : "";

    const visible=getVisibleEquipment(instance);
    const remaining=visible.filter(e=>!placedIds.has(String(getEquipmentId(e)))).length;
    const progress=queryRole(instance.root,"pool-progress");if(progress)progress.textContent=remaining+" to place · "+(visible.length-remaining)+" placed";
    const list = visible.filter(
      function filterPoolEquipment(equipment) {
        const equipmentId = String(getEquipmentId(equipment));
        const placed = placedIds.has(equipmentId);

        const matchesTab =
          instance.poolTab === "all" ||
          (
            instance.poolTab === "placed" &&
            placed
          ) ||
          (
            instance.poolTab === "unplaced" &&
            !placed
          );

        const searchableText = [
          equipmentId,
          getEquipmentType(equipment),
          getEquipmentPod(equipment),
          getEquipmentPhase(equipment)
        ]
          .join(" ")
          .toLowerCase();

        return (
          matchesTab &&
          searchableText.includes(searchText)
        );
      }
    );

    const queryKey=JSON.stringify([instance.projectId,instance.buildingId,instance.diagramId,instance.visibleFilter,instance.poolTab,searchText]);
    if(instance.poolQueryKey!==queryKey){instance.poolLimit=100;instance.poolQueryKey=queryKey;elements.poolList.scrollTop=0;}
    const previousScroll=elements.poolList.scrollTop;
    elements.poolCount.textContent = String(list.length);
    elements.poolList.innerHTML = "";

    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "pool-empty";
      empty.textContent=searchText?"No matching equipment. Clear or change your search.":instance.poolTab==="unplaced"?(visible.length?"All equipment in this view has been placed.":"No equipment in this view."):"No equipment in this view.";

      elements.poolList.appendChild(empty);
    }

    list.slice(0,instance.poolLimit).forEach(function renderPoolItem(equipment) {
      const equipmentId = String(getEquipmentId(equipment));
      const placed = placedIds.has(equipmentId);
      const percent = getCompletionPercent(equipment);
      const completionColor =
        getCompletionColor(equipment);

      const item = document.createElement("div");

      item.className =
        "pool-item" +
        (
          placed
            ? " placed"
            : ""
        );

      item.draggable = !placed;
      item.tabIndex=0;item.setAttribute("role","button");item.setAttribute("aria-label",(placed?"Locate ":"Place ")+equipmentId);
      item.classList.toggle("c2-placement-selected",instance.placementId===equipmentId);
      item.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();item.click();}});

      const accent = document.createElement("span");
      accent.className = "pool-accent";
      accent.style.background = completionColor;

      const description = document.createElement("div");

      const name = document.createElement("div");
      name.className = "pool-name";
      name.textContent = equipmentId;

      const type = document.createElement("div");
      type.className = "pool-type";

      const phase = getEquipmentPhase(equipment);

      type.textContent =
        getEquipmentType(equipment) +
        (
          phase === null
            ? ""
            : " • Phase " + phase
        ) +
        (
          placed
            ? " • Placed"
            : ""
        );

      description.appendChild(name);
      description.appendChild(type);

      const percentage = document.createElement("span");
      percentage.className = "pool-pct";
      percentage.style.color = completionColor;
      percentage.textContent =
        percent === null
          ? "—"
          : percent + "%";

      item.appendChild(accent);
      item.appendChild(description);
      item.appendChild(percentage);
      const action=document.createElement("span");action.className="c2-pool-action";action.textContent=placed?"Locate":instance.placementId===equipmentId?"Selected":"Place";item.appendChild(action);

      if (!placed) {
        item.addEventListener(
          "dragstart",
          function handlePoolDragStart(event) {
            event.dataTransfer.setData(
              "text/equipment-id",
              equipmentId
            );
          }
        );
      }

      item.addEventListener(
        "click",
        function handlePoolItemClick() {
          if (!placed) {
            setTool(instance,"select");instance.placementId=equipmentId;instance.selection=[];render(instance);return;
          }
          if(instance.tool==="connect"){fitEquipmentInstance(instance,[equipmentId]);return;}
          setTool(instance,"select");

          instance.selection = [
            {
              kind: "node",
              id: equipmentId
            }
          ];

          render(instance);
          fitEquipmentInstance(instance,[equipmentId]);
        }
      );

      elements.poolList.appendChild(item);
    });

    if(list.length>instance.poolLimit){
      const more=document.createElement("button");more.type="button";more.className="btn ghost full c2-pool-more";more.textContent="Show more ("+instance.poolLimit+" of "+list.length+")";
      more.addEventListener("click",()=>{instance.poolLimit+=100;renderPool(instance);});elements.poolList.appendChild(more);
    }
    elements.poolList.scrollTop=previousScroll;
    const shouldHidePool=instance.poolHidden;
    const show=queryAction(instance.root,"show-pool");if(show){show.hidden=!shouldHidePool;show.setAttribute("aria-expanded",String(!shouldHidePool));}

    elements.workspace.classList.toggle(
      "pool-hidden",
      shouldHidePool
    );
  }

  // ==============================================================
  // 15. SVG HELPER
  // ==============================================================

  function createSvgElement(tagName, attributes) {
    const element = document.createElementNS(
      SVG_NAMESPACE,
      tagName
    );

    Object.entries(attributes || {}).forEach(
      function applyAttribute(entry) {
        const key = entry[0];
        const value = entry[1];

        if (value !== null && value !== undefined) {
          element.setAttribute(key, String(value));
        }
      }
    );

    return element;
  }

  // ==============================================================
  // 16. ZONES
  // ==============================================================

  function renderZones(instance) {
    const layer = instance.elements.zones;

    if (!layer) {
      return;
    }

    layer.innerHTML = "";

    if (
      instance.state.collapsed &&
      instance.diagramId === "overall"
    ) {
      return;
    }

    instance.state.zones.forEach(function renderZone(zone) {
      const group = createSvgElement("g", {
        class:
          "zone" +
          (
            isSelected(instance, "zone", zone.id)
              ? " selected"
              : ""
          ) +
          (
            zone.locked
              ? " locked"
              : ""
          ),
        transform:
          "translate(" +
          zone.x +
          " " +
          zone.y +
          ")"
      });

      const body = createSvgElement("rect", {
        width: zone.w,
        height: zone.h,
        rx: 10
      });

      const title = createSvgElement("text", {
        x: 16,
        y: 28,
        fill: getPhaseColor(zone.text)
      });

      title.textContent = zone.text;

      group.appendChild(body);
      group.appendChild(title);

      if (canEdit(instance)) {
        group.addEventListener(
          "pointerdown",
          function handleZonePointerDown(event) {
            startDrag(instance, event, "zone", zone.id);
          }
        );
      }

      group.addEventListener(
        "click",
        function handleZoneClick(event) {
          event.stopPropagation();

          selectItem(
            instance,
            "zone",
            zone.id,
            event
          );
        }
      );

      layer.appendChild(group);
    });
  }

  function getPhaseColor(text) {
    const value = String(text);

    if (value.includes("1")) {
      return "#5f7e21";
    }

    if (value.includes("2")) {
      return "#754aa5";
    }

    if (value.includes("3")) {
      return "#c86416";
    }

    return "#444444";
  }

  // ==============================================================
  // 17. NODES AND ELECTRICAL SHAPES
  // ==============================================================

  function renderNodes(instance) {
    const layer = instance.elements.nodes;

    if (!layer) {
      return;
    }

    layer.innerHTML = "";

    if (
      instance.state.collapsed &&
      instance.diagramId === "overall"
    ) {
      renderPhaseSummaries(instance);
      return;
    }

    const allowedIds = getVisibleEquipmentIds(instance);

    instance.state.nodes
      .filter(function filterVisibleNode(node) {
        return allowedIds.has(String(node.id));
      })
      .forEach(function renderNode(node) {
        const equipment = getEquipment(instance, node.id);

        const group = createSvgElement("g", {
          class:
            "node" + (instance.tool==="connect"&&instance.connectStart===node.id?" c2-connection-source":"") +
            (
              isSelected(instance, "node", node.id)
                ? " selected"
                : ""
            ) +
            (
              node.locked
                ? " locked"
                : ""
            ),
          transform:
            "translate(" +
            node.x +
            " " +
            node.y +
            ")"
        });

        group.dataset.equipmentId = String(node.id);
        drawNodeBody(group, node, equipment);

        if (canEdit(instance)) {
          // A connection always starts through the named source action or Connect tool; automatic routing chooses ports.

          group.addEventListener(
            "pointerdown",
            function handleNodePointerDown(event) {
              startDrag(
                instance,
                event,
                "node",
                node.id
              );
            }
          );
        }

        // Distinguish an equipment tap from a completed drag, even if
        // pointerup re-renders the SVG before the browser synthesizes click.
        let equipmentPointer = null;
        group.addEventListener("pointerdown", function(event) {
          equipmentPointer = {x:event.clientX,y:event.clientY};
        }, true);
        group.addEventListener(
          "click",
          function handleNodeClick(event) {
            event.stopPropagation();

            if (
              canEdit(instance) &&
              instance.tool === "connect"
            ) {
              connectClick(instance, node.id);
              return;
            }

            if(instance.placementId){showToast(instance,"Choose empty drawing space to place "+instance.placementId+".");return;}
            selectItem(
              instance,
              "node",
              node.id,
              event
            );
            const isTap = !equipmentPointer || Math.hypot(event.clientX-equipmentPointer.x,event.clientY-equipmentPointer.y) < 8;
            if (!canEdit(instance) && !event.shiftKey && !event.ctrlKey && !event.metaKey && isTap) {
              showEquipmentDetails(instance, node.id);
            }
          }
        );

        group.addEventListener(
          "dblclick",
          function handleNodeDoubleClick(event) {
            event.stopPropagation();
            if (canEdit(instance) && instance.tool === "connect") return;
            openEquipment(instance, node.id);
          }
        );

        layer.appendChild(group);
      });
  }

  function determineShape(equipment, node) {
    if (
      node.shape &&
      node.shape !== "auto"
    ) {
      return node.shape;
    }

    const type = getEquipmentType(equipment).toLowerCase();

    const mappings = [
      ["ats", "ats"],
      ["automatic transfer", "ats"],
      ["transform", "transformer"],
      ["generator", "generator"],
      ["switchgear", "switchgear"],
      ["panel", "panelboard"],
      ["ups", "ups"],
      ["pdu", "pdu"],
      ["meter", "meter"],
      ["busway", "busway"],
      ["bus duct", "busway"],
      ["disconnect", "disconnect"],
      ["load bank", "load-bank"]
    ];

    for (const mapping of mappings) {
      if (type.includes(mapping[0])) {
        return mapping[1];
      }
    }

    return "rectangle";
  }

  function drawNodeBody(group, node, equipment) {
    const width = node.w;
    const height = node.h;
    const shape = determineShape(equipment, node);
    const completionColor =
      getCompletionColor(equipment);

    let body;

    if (shape === "ats") {
      body = createSvgElement("polygon", {
        class: "body",
        points:
          "20,0 " +
          (width - 20) +
          ",0 " +
          width +
          "," +
          height / 2 +
          " " +
          (width - 20) +
          "," +
          height +
          " 20," +
          height +
          " 0," +
          height / 2,
        fill: completionColor
      });
    } else if (
      shape === "generator" ||
      shape === "meter"
    ) {
      body = createSvgElement("ellipse", {
        class: "body",
        cx: width / 2,
        cy: height / 2,
        rx: width / 2,
        ry: height / 2,
        fill: completionColor
      });
    } else if (shape === "transformer") {
      body = createSvgElement("polygon", {
        class: "body",
        points:
          width * 0.12 +
          ",0 " +
          width * 0.88 +
          ",0 " +
          width +
          "," +
          height / 2 +
          " " +
          width * 0.88 +
          "," +
          height +
          " " +
          width * 0.12 +
          "," +
          height +
          " 0," +
          height / 2,
        fill: completionColor
      });
    } else {
      body = createSvgElement("rect", {
        class: "body",
        width,
        height,
        rx:
          shape === "ups"
            ? 14
            : 4,
        fill: completionColor
      });
    }

    group.appendChild(body);

    drawEquipmentSymbol(
      group,
      shape,
      width,
      height
    );

    const equipmentId = createSvgElement("text", {
      class: "id",
      x: width / 2,
      y: height * 0.36,
      "text-anchor": "middle"
    });

    equipmentId.textContent =
      getEquipmentId(equipment) ||
      node.id;

    const equipmentType = createSvgElement("text", {
      class: "type",
      x: width / 2,
      y: height * 0.58,
      "text-anchor": "middle"
    });

    equipmentType.textContent =
      getEquipmentType(equipment).toUpperCase();

    const percent = getCompletionPercent(equipment);

    const completionText = createSvgElement("text", {
      class: "pct",
      x: width / 2,
      y: height * 0.8,
      "text-anchor": "middle"
    });

    completionText.textContent =
      percent === null
        ? "NO DATA"
        : percent + "%";

    group.appendChild(equipmentId);
    group.appendChild(equipmentType);
    group.appendChild(completionText);

    if (node.locked && canEditByGroup(group)) {
      const lockText = createSvgElement("text", {
        x: width - 12,
        y: 16,
        "text-anchor": "end",
        "font-size": 14
      });

      lockText.textContent = "LOCKED";

      group.appendChild(lockText);
    }
  }

  function canEditByGroup(group) {
    const component = group.closest(".nexus-one-line");

    return (
      component &&
      component.dataset.mode === "edit"
    );
  }

  function drawEquipmentSymbol(
    group,
    shape,
    width,
    height
  ) {
    let pathData;

    if (shape === "ats") {
      pathData =
        "M18 " +
        height / 2 +
        "h18 " +
        "m-9 0 15-12 " +
        "m-15 12 15 12 " +
        "M" +
        (width - 18) +
        " " +
        height / 2 +
        "h-18 " +
        "m9 0-15-12 " +
        "m15 12-15 12";
    } else if (shape === "transformer") {
      pathData =
        "M28 18q18 12 0 24q18 12 0 24 " +
        "M48 18q18 12 0 24q18 12 0 24";
    } else if (shape === "generator") {
      pathData =
        "M18 " +
        height / 2 +
        "h12 " +
        "M" +
        (width - 30) +
        " " +
        height / 2 +
        "h12";
    } else if (shape === "meter") {
      pathData =
        "M" +
        (width / 2 - 18) +
        " " +
        height / 2 +
        "a18 18 0 1 0 36 0" +
        "a18 18 0 1 0-36 0 " +
        "M" +
        width / 2 +
        " " +
        height / 2 +
        "l12-10";
    } else if (shape === "disconnect") {
      pathData =
        "M20 " +
        height / 2 +
        "h28 " +
        "M48 " +
        height / 2 +
        "l28-20 " +
        "M76 " +
        height / 2 +
        "h28";
    } else if (shape === "busway") {
      pathData =
        "M18 " +
        height / 2 +
        "H" +
        (width - 18);
    } else if (shape === "load-bank") {
      pathData =
        "M20 22 " +
        "H" +
        (width - 20) +
        " V" +
        (height - 22) +
        " H20 Z " +
        "M35 35 L" +
        (width - 35) +
        " " +
        (height - 35) +
        " M" +
        (width - 35) +
        " 35 L35 " +
        (height - 35);
    } else {
      pathData =
        "M20 20v" +
        (height - 40);
    }

    const symbol = createSvgElement("path", {
      class: "symbol",
      d: pathData
    });

    group.appendChild(symbol);
  }

  function drawPorts(instance, group, node) {
    const ports = [
      ["top", node.w / 2, 0],
      ["right", node.w, node.h / 2],
      ["bottom", node.w / 2, node.h],
      ["left", 0, node.h / 2]
    ];

    ports.forEach(function drawPort(port) {
      const name = port[0];
      const x = port[1];
      const y = port[2];

      const circle = createSvgElement("circle", {
        class: "port",
        cx: x,
        cy: y,
        r: 5,
        "data-port": name
      });

      circle.addEventListener(
        "pointerdown",
        function handlePortPointerDown(event) {
          event.stopPropagation();

          setTool(instance, "connect");
          instance.connectStart = node.id;
          updateCanvasHint(instance);

          showToast(
            instance,
            "Select the equipment to connect."
          );
        }
      );

      group.appendChild(circle);
    });
  }

  // ==============================================================
  // 18. CONNECTIONS
  // ==============================================================

  function renderConnections(instance) {
    const layer = instance.elements.connections;

    if (!layer) {
      return;
    }

    layer.innerHTML = "";

    const visibleIds = getVisibleEquipmentIds(instance);
    const nodesById=new Map(instance.state.nodes.map(n=>[String(n.id),n]));
    const geometryKey=JSON.stringify(instance.state.nodes.map(n=>[n.id,n.x,n.y,n.w,n.h]));
    if(instance.routeGeometryKey!==geometryKey){instance.routeCache.clear();instance.routeGeometryKey=geometryKey;}
    const activeRoutes=new Set();

    instance.state.connections.forEach(
      function renderConnection(connection) {
        if (
          !visibleIds.has(String(connection.from)) ||
          !visibleIds.has(String(connection.to))
        ) {
          return;
        }

        const fromNode=nodesById.get(String(connection.from));
        const toNode=nodesById.get(String(connection.to));

        if (!fromNode || !toNode) {
          return;
        }

        const routeKey=JSON.stringify([connection.id,connection.from,connection.to,connection.bends||[]]);
        activeRoutes.add(routeKey);
        let points=instance.routeCache.get(routeKey);
        if(!points){points=routeConnection(fromNode,toNode,connection.bends||[],instance.state.nodes);instance.routeCache.set(routeKey,points);}

        const path = createSvgElement("path", {
          class:
            "connection" +
            (
              isSelected(
                instance,
                "connection",
                connection.id
              )
                ? " selected"
                : ""
            ),
          d: createPathData(points)
        });

        path.dataset.connectionId = String(connection.id);
        path.dataset.fromEquipmentId=String(connection.from);
        path.dataset.toEquipmentId=String(connection.to);
        if (connection.arrow) {
          path.setAttribute(
            "marker-end",
            "url(#" +
              instance.instanceId +
              "-arrow)"
          );
        }

        path.addEventListener(
          "click",
          function handleConnectionClick(event) {
            event.stopPropagation();

            selectItem(
              instance,
              "connection",
              connection.id,
              event
            );
          }
        );

        if (canEdit(instance)) {
          path.addEventListener(
            "dblclick",
            function handleConnectionDoubleClick(event) {
              event.stopPropagation();

              checkpoint(instance);

              const point = getWorldPoint(
                instance,
                event.clientX,
                event.clientY
              );

              connection.bends.push({
                x: snapValue(instance, point.x),
                y: snapValue(instance, point.y)
              });

              queueSave(instance);
              render(instance);
            }
          );
        }

        layer.appendChild(path);

        // Route corners are not electrical junctions; do not draw junction dots.
        [].forEach(
          function drawJunction(point) {
            const junction = createSvgElement("circle", {
              class: "junction",
              cx: point.x,
              cy: point.y,
              r: 4
            });

            layer.appendChild(junction);
          }
        );
      }
    );
    for(const key of instance.routeCache.keys())if(!activeRoutes.has(key))instance.routeCache.delete(key);
  }

  // Route only the visual line, never alter its modeled endpoints or saved bends.
  function routeConnection(fromNode,toNode,bends,allNodes=[]){
    const a={x:fromNode.x+fromNode.w/2,y:fromNode.y+fromNode.h/2};
    const b={x:toNode.x+toNode.w/2,y:toNode.y+toNode.h/2};
    if(bends.length)return [a,...bends,b];
    const obstacles=allNodes.filter(n=>n!==fromNode&&n!==toNode).map(n=>({l:n.x-12,r:n.x+n.w+12,t:n.y-12,b:n.y+n.h+12}));
    // Fast path for a clear straight connection; preserve obstacle checks.
    if(a.x===b.x||a.y===b.y){const blocked=obstacles.some(r=>a.x===b.x?a.x>r.l&&a.x<r.r&&Math.max(a.y,b.y)>r.t&&Math.min(a.y,b.y)<r.b:a.y>r.t&&a.y<r.b&&Math.max(a.x,b.x)>r.l&&Math.min(a.x,b.x)<r.r);if(!blocked)return [a,b];}
    const xs=[(a.x+b.x)/2,a.x,b.x],ys=[(a.y+b.y)/2,a.y,b.y];
    // Only nearby obstacles contribute candidate channels, keeping search bounded.
    for(const r of obstacles){if(r.r>=Math.min(a.x,b.x)-80&&r.l<=Math.max(a.x,b.x)+80&&r.b>=Math.min(a.y,b.y)-80&&r.t<=Math.max(a.y,b.y)+80){xs.push(r.l-8,r.r+8);ys.push(r.t-8,r.b+8);}}
    const channels=(v,mid)=>[...new Set(v)].sort((x,y)=>Math.abs(x-mid)-Math.abs(y-mid)).slice(0,24);
    let best=null,bestScore=Infinity;
    function check(points){
      const p=points.filter((q,i)=>!i||q.x!==points[i-1].x||q.y!==points[i-1].y);
      let score=0;
      for(let i=1;i<p.length;i++){const u=p[i-1],v=p[i];score+=Math.abs(u.x-v.x)+Math.abs(u.y-v.y)+8;
        for(const r of obstacles){const hit=u.x===v.x?u.x>r.l&&u.x<r.r&&Math.max(u.y,v.y)>r.t&&Math.min(u.y,v.y)<r.b:u.y>r.t&&u.y<r.b&&Math.max(u.x,v.x)>r.l&&Math.min(u.x,v.x)<r.r;if(hit)score+=100000;}
      }
      if(score<bestScore){best=p;bestScore=score;}
    }
    for(const x of channels(xs,(a.x+b.x)/2))check([a,{x,y:a.y},{x,y:b.y},b]);
    for(const y of channels(ys,(a.y+b.y)/2))check([a,{x:a.x,y},{x:b.x,y},b]);
    return best||[a,b];
  }

  function createPathData(points) {
    return points
      .map(function mapPoint(point, index) {
        return (
          (
            index === 0
              ? "M"
              : "L"
          ) +
          point.x +
          " " +
          point.y
        );
      })
      .join(" ");
  }

  function selectedConnection(instance){
    const sel=instance.selection.length===1?instance.selection[0]:null;
    return canEdit(instance)&&sel?.kind==="connection"?getSelectedObject(instance,sel):null;
  }
  function updateConnectionActions(instance){
    const viewerBar=queryRole(instance.root,"viewer-actions");if(viewerBar){const n=instance.selection.length===1?instance.selection[0]:null;viewerBar.hidden=n?.kind!=="node";if(!viewerBar.hidden)queryRole(instance.root,"viewer-selected-name").textContent=n.id;const guidance=queryRole(instance.root,"viewer-guidance");if(guidance)guidance.hidden=!viewerBar.hidden;}
    const equipmentBar=queryRole(instance.root,"equipment-actions");
    if(equipmentBar){const n=instance.selection.length===1?instance.selection[0]:null;equipmentBar.hidden=!!instance.multiSelect||!canEdit(instance)||n?.kind!=="node"||instance.tool!=="select"||!!instance.placementId;if(!equipmentBar.hidden)queryRole(instance.root,"selected-equipment-name").textContent=n.id;}
    const bar=queryRole(instance.root,"connection-actions");if(!bar)return;
    const c=selectedConnection(instance);bar.hidden=!c||!!instance.multiSelect||instance.tool!=="select"||!!instance.placementId;
    if(bar.hidden)return;
    queryRole(instance.root,"connection-name").textContent=c.from+" → "+c.to;
    queryAction(instance.root,"reset-route").disabled=!c.bends.length;
  }
  function adjustSelectedRoute(instance){
    const c=selectedConnection(instance);if(!c)return;
    const from=instance.state.nodes.find(n=>n.id===c.from),to=instance.state.nodes.find(n=>n.id===c.to);
    if(!from||!to){showToast(instance,"Connection endpoint missing. Check diagram.");return;}
    if(!c.bends.length){
      const points=routeConnection(from,to,[],instance.state.nodes);
      const bends=points.slice(1,-1);
      if(!bends.length){const a=points[0],b=points[points.length-1];bends.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2});}
      checkpoint(instance);c.bends=bends.map(p=>({x:p.x,y:p.y}));queueSave(instance);render(instance);
    }
    showToast(instance,"Drag the round handles to change the route. Automatic route resets it.");
  }
  function resetSelectedRoute(instance){
    const c=selectedConnection(instance);if(!c||!c.bends.length)return;
    checkpoint(instance);c.bends=[];queueSave(instance);render(instance);showToast(instance,"Automatic route restored. Undo to reverse.");
  }
  function connectClick(instance, equipmentId) {
    if (!canEdit(instance)) {
      return;
    }

    if(instance.state.collapsed){instance.connectMessage="Expand phases before connecting equipment.";updateCanvasHint(instance);return;}
    if(!instance.state.nodes.some(n=>n.id===equipmentId)||!getVisibleEquipmentIds(instance).has(String(equipmentId)))return;
    if (!instance.connectStart) {
      instance.connectStart = equipmentId;instance.connectMessage="";

      instance.selection = [
        {
          kind: "node",
          id: equipmentId
        }
      ];

      updateCanvasHint(instance);
      showToast(
        instance,
        "Now select the equipment this connection feeds."
      );

      render(instance);

      return;
    }

    if (instance.connectStart === equipmentId) {
      instance.connectMessage="Source and destination must be different.";updateCanvasHint(instance);showToast(instance,"Choose a different receiving equipment item.");
      return;
    }

    const duplicate = instance.state.connections.some(
      function connectionAlreadyExists(connection) {
        return (
          (
            connection.from === instance.connectStart &&
            connection.to === equipmentId
          ) ||
          (
            connection.from === equipmentId &&
            connection.to === instance.connectStart
          )
        );
      }
    );

    if (duplicate) {
      showToast(
        instance,
        "Those equipment items are already connected."
      );

      // Keep the source selected so a different receiving item can be chosen.
      instance.connectMessage="Already connected. Choose another destination.";updateCanvasHint(instance);
      return;
    }

    checkpoint(instance);

    const connection=createConnection(instance.connectStart,equipmentId);
    instance.state.connections.push(connection);
    instance.connectStart=null;
    instance.selection=[{kind:"connection",id:connection.id}];
    queueSave(instance);setTool(instance,"select");render(instance);
    showToast(instance,"Connected "+connection.from+" to "+connection.to+". Undo to reverse.");
  }

  // ==============================================================
  // 19. LABELS
  // ==============================================================

  function renderLabels(instance) {
    const layer = instance.elements.labels;

    if (!layer) {
      return;
    }

    layer.innerHTML = "";

    if (
      instance.state.collapsed &&
      instance.diagramId === "overall"
    ) {
      return;
    }

    instance.state.labels.forEach(
      function renderLabel(label) {
        const group = createSvgElement("g", {
          class:
            "label-item" +
            (
              isSelected(
                instance,
                "label",
                label.id
              )
                ? " selected"
                : ""
            ) +
            (
              label.locked
                ? " locked"
                : ""
            ),
          transform:
            "translate(" +
            label.x +
            " " +
            label.y +
            ")"
        });

        const text = createSvgElement("text");
        text.textContent = label.text;

        group.appendChild(text);

        if (canEdit(instance)) {
          group.addEventListener(
            "pointerdown",
            function handleLabelPointerDown(event) {
              startDrag(
                instance,
                event,
                "label",
                label.id
              );
            }
          );
        }

        group.addEventListener(
          "click",
          function handleLabelClick(event) {
            event.stopPropagation();

            selectItem(
              instance,
              "label",
              label.id,
              event
            );
          }
        );

        layer.appendChild(group);
      }
    );
  }

  // ==============================================================
  // 20. SELECTION OVERLAY
  // ==============================================================

  function renderOverlay(instance) {
    const layer = instance.elements.overlay;

    if (!layer) {
      return;
    }

    layer.innerHTML = "";

    if (
      !canEdit(instance) ||
      instance.selection.length !== 1
    ) {
      return;
    }

    const selected = instance.selection[0];
    const object = getSelectedObject(instance, selected);

    if (!object) {
      return;
    }

    if (
      (
        selected.kind === "node" ||
        selected.kind === "zone"
      ) &&
      !object.locked
    ) {
      const resizeHandle = createSvgElement("rect", {
        class: "resize-handle",
        x: object.x + object.w - 7,
        y: object.y + object.h - 7,
        width: 14,
        height: 14
      });

      resizeHandle.addEventListener(
        "pointerdown",
        function handleResizePointerDown(event) {
          startResize(
            instance,
            event,
            selected.kind,
            selected.id
          );
        }
      );

      layer.appendChild(resizeHandle);
    }

    if (selected.kind === "connection") {
      (object.bends || []).forEach(
        function drawBendHandle(bend, index) {
          const bendHandle = createSvgElement("circle", {
            class: "bend-handle",
            cx: bend.x,
            cy: bend.y,
            r: Math.max(7,12/instance.transform.scale)
          });

          bendHandle.addEventListener(
            "pointerdown",
            function handleBendPointerDown(event) {
              startBend(
                instance,
                event,
                object.id,
                index
              );
            }
          );

          layer.appendChild(bendHandle);
        }
      );
    }
  }

  // ==============================================================
  // 21. PHASE SUMMARY BLOCKS
  // ==============================================================

  function renderPhaseSummaries(instance) {
    const phases = getAvailablePhases(instance);

    phases.forEach(
      function renderPhaseSummary(phase, index) {
        const list = instance.equipment.filter(
          function filterPhase(equipment) {
            return getEquipmentPhase(equipment) === phase;
          }
        );

        const validPercentages = list
          .map(getCompletionPercent)
          .filter(function filterKnownPercentage(percent) {
            return percent !== null;
          });

        const average = validPercentages.length
          ? Math.round(
              validPercentages.reduce(
                function addPercent(total, percent) {
                  return total + percent;
                },
                0
              ) / validPercentages.length
            )
          : 0;

        const x = 240 + index * 410;
        const y = 360;

        const group = createSvgElement("g", {
          class: "phase-summary",
          transform:
            "translate(" +
            x +
            " " +
            y +
            ")"
        });

        const body = createSvgElement("rect", {
          width: 330,
          height: 150,
          rx: 14,
          fill:
            average === 100
              ? "#98cb70"
              : average >= 51
                ? "#f2bd3f"
                : average >= 1
                  ? "#d67ab6"
                  : "#de3b34"
        });

        group.appendChild(body);

        const lines = [
          {
            text: "PHASE " + phase,
            x: 75,
            y: 42,
            size: 24
          },
          {
            text:
              list.length +
              " EQUIPMENT",
            x: 75,
            y: 82,
            size: 16
          },
          {
            text:
              average +
              "% COMPLETE",
            x: 75,
            y: 116,
            size: 18
          }
        ];

        lines.forEach(function addSummaryText(line) {
          const text = createSvgElement("text", {
            x: line.x,
            y: line.y,
            "font-size": line.size
          });

          text.textContent = line.text;

          group.appendChild(text);
        });

        group.addEventListener(
          "click",
          function handlePhaseSummaryClick() {
            loadDiagram(
              instance,
              "phase-" + phase
            );
          }
        );

        instance.elements.nodes.appendChild(group);
      }
    );
  }

  // ==============================================================
  // 22. PROPERTIES PANEL
  // ==============================================================

  function renderProperties(instance) {
    const elements = instance.elements;

    if (
      !elements.emptyProperties ||
      !elements.propertyForm
    ) {
      return;
    }

    const selected =
      instance.selection.length === 1
        ? instance.selection[0]
        : null;

    const contextPanel=queryRole(instance.root,"context-properties");if(contextPanel)contextPanel.hidden=!selected||!!instance.multiSelect||instance.tool!=="select"||!!instance.placementId;
    const heading=queryRole(instance.root,"property-title");if(heading&&selected)heading.textContent=({node:"Equipment properties",connection:"Connection properties",zone:"Zone properties",label:"Label properties"})[selected.kind]||"Properties";
    elements.emptyProperties.classList.toggle(
      "hidden",
      Boolean(selected)
    );

    elements.propertyForm.classList.toggle(
      "hidden",
      !selected
    );

    if (!selected) {
      return;
    }

    const remove=queryAction(instance.root,"remove-selected");if(remove)remove.textContent=selected.kind==="node"?"Return equipment to list":selected.kind==="connection"?"Remove connection":selected.kind==="zone"?"Remove zone":"Remove label";
    const object = getSelectedObject(
      instance,
      selected
    );

    if (!object) {
      return;
    }

    const advanced=queryRole(instance.root,"advanced-properties");
    if(advanced){advanced.hidden=!["node","zone"].includes(selected.kind);const key=selected.kind+":"+selected.id;if(advanced.dataset.selection!==key){advanced.open=false;advanced.dataset.selection=key;}}
    const nameRow=queryRole(instance.root,"name-row");if(nameRow)nameRow.hidden=!["zone","label"].includes(selected.kind);
    toggleHidden(
      elements.shapeRow,
      selected.kind !== "node"
    );

    toggleHidden(
      elements.sizeRow,
      ![
        "node",
        "zone"
      ].includes(selected.kind)
    );

    toggleHidden(
      elements.arrowRow,
      selected.kind !== "connection"
    );

    toggleHidden(
      elements.lockRow,
      ![
        "node",
        "zone",
        "label"
      ].includes(selected.kind)
    );

    // Equipment records are opened from the contextual action bar.
    toggleHidden(elements.openEquipmentButton,true);

    if (elements.propertyName) {
      elements.propertyName.disabled =
        selected.kind === "node" ||
        selected.kind === "connection";

      elements.propertyName.value =
        selected.kind === "node"
          ? object.id
          : selected.kind === "connection"
            ? object.from + " → " + object.to
            : object.text;
    }

    if (elements.propertyShape) {
      elements.propertyShape.value =
        object.shape || "auto";
    }

    if (elements.propertyWidth) {
      elements.propertyWidth.value =
        object.w || "";
    }

    if (elements.propertyHeight) {
      elements.propertyHeight.value =
        object.h || "";
    }

    if (elements.propertyArrow) {
      elements.propertyArrow.checked =
        Boolean(object.arrow);
    }

    if (elements.propertyLocked) {
      elements.propertyLocked.checked =
        Boolean(object.locked);
    }

    if (elements.removeButton) {
      elements.removeButton.textContent = selected.kind==="node"?"Return equipment to list":"Remove "+selected.kind;
      elements.removeButton.disabled=Boolean(object.locked);
      elements.removeButton.title=object.locked?"Unlock this item before removing it":"";
      toggleHidden(elements.removeButton,selected.kind==="connection");
    }

    if (elements.equipmentReadout) {
      elements.equipmentReadout.innerHTML = "";

      if (selected.kind === "node") {
        const equipment = getEquipment(
          instance,
          object.id
        );

        const type = document.createElement("b");
        type.textContent = object.id+" · "+getEquipmentType(equipment);

        const phase = getEquipmentPhase(equipment);
        const percent = getCompletionPercent(equipment);

        elements.equipmentReadout.appendChild(type);
        elements.equipmentReadout.appendChild(
          document.createElement("br")
        );

        elements.equipmentReadout.appendChild(
          document.createTextNode(
            "Phase " +
              (
                phase === null
                  ? "—"
                  : phase
              ) +
              " • " +
              (
                getEquipmentPod(equipment) ||
                "—"
              )
          )
        );

        elements.equipmentReadout.appendChild(
          document.createElement("br")
        );

        elements.equipmentReadout.appendChild(
          document.createTextNode(
            "Recorded completion: " +
              (
                percent === null
                  ? "No data"
                  : percent + "%"
              )
          )
        );

      } else if(selected.kind==="connection"){
        elements.equipmentReadout.textContent=object.from+" → "+object.to;
      } else {
        elements.equipmentReadout.textContent=selected.kind==="zone"?"Drawing zone":"Drawing label";
      }
    }
  }

  function updateProperties(instance) {
    if (
      !canEdit(instance) ||
      instance.selection.length !== 1
    ) {
      return;
    }

    const selected = instance.selection[0];
    const object = getSelectedObject(instance, selected);
    const elements = instance.elements;

    if (!object) {
      return;
    }

    const before=clone(object);

    if (selected.kind === "node") {
      object.shape =
        elements.propertyShape.value;

      object.w = Math.max(
        MIN_NODE_WIDTH,
        Number(elements.propertyWidth.value) ||
          object.w
      );

      object.h = Math.max(
        MIN_NODE_HEIGHT,
        Number(elements.propertyHeight.value) ||
          object.h
      );

      object.locked =
        elements.propertyLocked.checked;
    } else if (selected.kind === "zone") {
      object.text =
        elements.propertyName.value;

      object.w = Math.max(
        100,
        Number(elements.propertyWidth.value) ||
          object.w
      );

      object.h = Math.max(
        100,
        Number(elements.propertyHeight.value) ||
          object.h
      );

      object.locked =
        elements.propertyLocked.checked;
    } else if (selected.kind === "label") {
      object.text =
        elements.propertyName.value;

      object.locked =
        elements.propertyLocked.checked;
    } else if (selected.kind === "connection") {
      object.arrow =
        elements.propertyArrow.checked;
    }

    if(JSON.stringify(before)===JSON.stringify(object))return;
    const after=clone(object);Object.assign(object,before);checkpoint(instance);Object.assign(object,after);
    queueSave(instance);
    render(instance);
  }

  // ==============================================================
  // 23. SELECTION
  // ==============================================================

  function selectItem(
    instance,
    kind,
    id,
    event
  ) {
    const item = {
      kind,
      id
    };

    if (
      event &&
      (
        event.ctrlKey ||
        event.metaKey || instance.multiSelect
      ) &&
      canEdit(instance)
    ) {
      const existingIndex =
        instance.selection.findIndex(
          function findSelected(selected) {
            return (
              selected.kind === kind &&
              selected.id === id
            );
          }
        );

      if (existingIndex >= 0) {
        instance.selection.splice(existingIndex, 1);
      } else {
        instance.selection.push(item);
      }
    } else {
      instance.selection = [item];
    }

    render(instance);
  }

  function isSelected(instance, kind, id) {
    return instance.selection.some(
      function selectedMatches(selected) {
        return (
          selected.kind === kind &&
          selected.id === id
        );
      }
    );
  }

  function getSelectedObject(instance, selected) {
    const collectionName = {
      node: "nodes",
      zone: "zones",
      label: "labels",
      connection: "connections"
    }[selected.kind];

    if (!collectionName) {
      return null;
    }

    return instance.state[collectionName].find(
      function findObject(object) {
        return object.id === selected.id;
      }
    );
  }

  // ==============================================================
  // 24. DRAGGING, RESIZING, AND BENDS
  // ==============================================================

  function startDrag(
    instance,
    event,
    kind,
    id
  ) {
    if (
      !canEdit(instance) ||
      instance.tool !== "select" || instance.placementId || instance.multiSelect ||
      event.shiftKey || event.ctrlKey || event.metaKey ||
      event.button !== 0
    ) {
      return;
    }

    const primary = getSelectedObject(instance, {
      kind,
      id
    });

    if (!primary || primary.locked) {
      return;
    }

    event.stopPropagation();

    if (!isSelected(instance, kind, id)) {
      instance.selection = [
        {
          kind,
          id
        }
      ];
    }

    const startingPoint = getWorldPoint(
      instance,
      event.clientX,
      event.clientY
    );

    const items = instance.selection
      .filter(function filterMovable(selected) {
        return [
          "node",
          "zone",
          "label"
        ].includes(selected.kind);
      })
      .map(function mapMovable(selected) {
        const object = getSelectedObject(
          instance,
          selected
        );

        return {
          selected,
          object,
          originalX: object ? object.x : 0,
          originalY: object ? object.y : 0
        };
      })
      .filter(function removeLocked(item) {
        return (
          item.object &&
          !item.object.locked
        );
      });

    instance.drag = {
      mode: "move",
      pointerId:event.pointerId,
      screenX:event.clientX,screenY:event.clientY,started:false,
      start: startingPoint,
      items
    };

    bindTemporaryDragEvents(instance);
  }

  function startResize(
    instance,
    event,
    kind,
    id
  ) {
    if (!canEdit(instance)) {
      return;
    }

    event.stopPropagation();

    const object = getSelectedObject(instance, {
      kind,
      id
    });

    if (!object || object.locked) {
      return;
    }

    instance.drag = {
      mode: "resize",
      screenX:event.clientX,screenY:event.clientY,started:false,
      pointerId:event.pointerId,
      object,
      start: getWorldPoint(
        instance,
        event.clientX,
        event.clientY
      ),
      originalWidth: object.w,
      originalHeight: object.h
    };

    bindTemporaryDragEvents(instance);
  }

  function startBend(
    instance,
    event,
    connectionId,
    bendIndex
  ) {
    if (!canEdit(instance)) {
      return;
    }

    event.stopPropagation();
    instance.drag = {
      mode: "bend",
      screenX:event.clientX,screenY:event.clientY,started:false,
      pointerId:event.pointerId,
      object: getSelectedObject(instance, {
        kind: "connection",
        id: connectionId
      }),
      bendIndex,
      originalBend:clone(getSelectedObject(instance,{kind:"connection",id:connectionId}).bends[bendIndex])
    };

    bindTemporaryDragEvents(instance);
  }

  function bindTemporaryDragEvents(instance) {
    const gesture=instance.drag,pointerId=gesture?.pointerId;
    const moveHandler = function moveHandler(event) {
      if(pointerId!=null&&event.pointerId!==pointerId)return;
      if(instance.drag===gesture)moveDrag(instance, event);
    };

    const endHandler = function endHandler(event) {
      if(pointerId!=null&&event.pointerId!==pointerId)return;
      window.removeEventListener("pointercancel",endHandler);
      window.removeEventListener(
        "pointermove",
        moveHandler
      );

      window.removeEventListener(
        "pointerup",
        endHandler
      );

      if(instance.drag===gesture){if(event.type==="pointercancel")cancelDrag(instance);else endDrag(instance);}
    };

    window.addEventListener(
      "pointermove",
      moveHandler
    );

    window.addEventListener(
      "pointerup",
      endHandler,
      false
    );
    window.addEventListener("pointercancel",endHandler);
  }

  function moveDrag(instance, event) {
    if (!instance.drag) {
      return;
    }

    if(!instance.drag.started){
      if(Math.hypot(event.clientX-instance.drag.screenX,event.clientY-instance.drag.screenY)<8)return;
      instance.drag.previousHistory=instance.history.slice();instance.drag.previousFuture=instance.future.slice();
      checkpoint(instance);instance.drag.started=true;
    }
    const point = getWorldPoint(
      instance,
      event.clientX,
      event.clientY
    );

    if (instance.drag.mode === "move") {
      instance.drag.items.forEach(
        function moveItem(item) {
          item.object.x = snapValue(
            instance,
            item.originalX +
              point.x -
              instance.drag.start.x
          );

          item.object.y = snapValue(
            instance,
            item.originalY +
              point.y -
              instance.drag.start.y
          );
        }
      );
    } else if (instance.drag.mode === "resize") {
      instance.drag.object.w = Math.max(
        MIN_NODE_WIDTH,
        snapValue(
          instance,
          instance.drag.originalWidth +
            point.x -
            instance.drag.start.x
        )
      );

      instance.drag.object.h = Math.max(
        MIN_NODE_HEIGHT,
        snapValue(
          instance,
          instance.drag.originalHeight +
            point.y -
            instance.drag.start.y
        )
      );
    } else if (
      instance.drag.mode === "bend" &&
      instance.drag.object
    ) {
      instance.drag.object.bends[
        instance.drag.bendIndex
      ] = {
        x: snapValue(instance, point.x),
        y: snapValue(instance, point.y)
      };
    }

    // Coalesce pointer events into one visual refresh per animation frame.
    // The model still receives every pointer update; the final render is immediate.
    if(instance.dragRenderFrame===null){
      instance.dragRenderFrame=requestAnimationFrame(()=>{
        instance.dragRenderFrame=null;
        if(!instance.drag)return;
        renderZones(instance);renderConnections(instance);renderNodes(instance);
        renderLabels(instance);renderOverlay(instance);applyTrace(instance);
      });
    }
  }

  function cancelDrag(instance){
    const drag=instance.drag;if(!drag)return;
    if(instance.dragRenderFrame!==null){cancelAnimationFrame(instance.dragRenderFrame);instance.dragRenderFrame=null;}
    if(drag.mode==="move"&&drag.started){for(const item of drag.items){item.object.x=item.originalX;item.object.y=item.originalY;}}
    else if(drag.mode==="resize"){drag.object.w=drag.originalWidth;drag.object.h=drag.originalHeight;}
    else if(drag.mode==="bend"&&drag.object){drag.object.bends[drag.bendIndex]=drag.originalBend;}
    if(drag.started){instance.history=drag.previousHistory;instance.future=drag.previousFuture;}
    instance.drag=null;render(instance);showToast(instance,"Movement cancelled.");
  }

  function endDrag(instance) {
    if (!instance.drag) {
      return;
    }

    if(instance.dragRenderFrame!==null){cancelAnimationFrame(instance.dragRenderFrame);instance.dragRenderFrame=null;}
    const changed=instance.drag.started;
    instance.drag = null;
    if(!changed)return;
    queueSave(instance);
    render(instance);
  }

  // ==============================================================
  // 25. REMOVE OR RETURN TO POOL
  // ==============================================================

  function removeSelected(instance){
    if(!canEdit(instance)||!instance.selection.length)return;
    const selected=instance.selection.filter(x=>getSelectedObject(instance,x));
    if(!selected.length)return;
    if(selected.some(x=>getSelectedObject(instance,x).locked)){showToast(instance,"Unlock selected items before removing them.");return;}
    const nodes=new Set(selected.filter(x=>x.kind==="node").map(x=>x.id));
    const zones=new Set(selected.filter(x=>x.kind==="zone").map(x=>x.id));
    const labels=new Set(selected.filter(x=>x.kind==="label").map(x=>x.id));
    const connections=new Set(selected.filter(x=>x.kind==="connection").map(x=>x.id));
    const attached=instance.state.connections.filter(c=>nodes.has(c.from)||nodes.has(c.to));
    for(const c of attached)connections.add(c.id);
    if(nodes.size||connections.size){
      const description=[nodes.size?nodes.size+" equipment item(s) returned to the list":"",connections.size?connections.size+" connection(s) removed":"",zones.size?zones.size+" zone(s) removed":"",labels.size?labels.size+" label(s) removed":""].filter(Boolean).join("; ");
      if(!window.confirm(description+". Continue? Undo can restore the drawing."))return;
    }
    checkpoint(instance);
    instance.state.nodes=instance.state.nodes.filter(n=>!nodes.has(n.id));
    instance.state.connections=instance.state.connections.filter(c=>!connections.has(c.id));
    instance.state.zones=instance.state.zones.filter(n=>!zones.has(n.id));
    instance.state.labels=instance.state.labels.filter(n=>!labels.has(n.id));
    instance.selection=[];instance.trace=null;
    queueSave(instance);render(instance);showToast(instance,"Selection removed. Undo to restore.");
  }

  // ==============================================================
  // 26. ADD LABELS AND ZONES
  // ==============================================================

  function addLabel(instance) {
    if (!canEdit(instance)) {
      return;
    }

    checkpoint(instance);

    const center = getCenterWorldPoint(instance);
    const id = createUniqueId("label");

    instance.state.labels.push({
      id,
      text: "NEW LABEL",
      x: snapValue(instance, center.x),
      y: snapValue(instance, center.y),
      locked: false
    });

    instance.selection = [
      {
        kind: "label",
        id
      }
    ];

    queueSave(instance);
    render(instance);
  }

  function addZone(instance) {
    if (!canEdit(instance)) {
      return;
    }

    checkpoint(instance);

    const center = getCenterWorldPoint(instance);
    const id = createUniqueId("zone");

    instance.state.zones.push(
      createZone(
        id,
        "NEW ZONE",
        snapValue(instance, center.x - 250),
        snapValue(instance, center.y - 150),
        500,
        300
      )
    );

    instance.selection = [
      {
        kind: "zone",
        id
      }
    ];

    queueSave(instance);
    render(instance);
  }

  // ==============================================================
  // 27. ARRANGEMENT TOOLS
  // ==============================================================

  function autoArrange(instance) {
    if (!canEdit(instance)) {
      return;
    }

    checkpoint(instance);

    const visibleIds = getVisibleEquipmentIds(instance);

    const nodes = instance.state.nodes.filter(
      function filterVisibleNode(node) {
        return visibleIds.has(String(node.id))&&!node.locked;
      }
    );

    const groups = {};

    nodes.forEach(function groupByPhase(node) {
      const equipment = getEquipment(instance, node.id);
      const phase = getEquipmentPhase(equipment) || 0;

      if (!groups[phase]) {
        groups[phase] = [];
      }

      groups[phase].push(node);
    });

    let groupY = 180;

    Object.keys(groups)
      .sort(function sortGroupKeys(a, b) {
        return Number(a) - Number(b);
      })
      .forEach(function arrangeGroup(phase) {
        groups[phase].forEach(
          function arrangeNode(node, index) {
            node.x =
              240 +
              (index % 5) * 240;

            node.y =
              groupY +
              Math.floor(index / 5) * 170;
          }
        );

        groupY +=
          Math.ceil(groups[phase].length / 5) *
            170 +
          220;
      });

    queueSave(instance);
    render(instance);
    fitDiagramInstance(instance);

    showToast(
      instance,
      "Equipment arranged. Undo is available."
    );
  }

  function alignSelection(instance, axis) {
    if (!canEdit(instance)) {
      return;
    }

    const items = getMovableSelectedObjects(instance).filter(o=>!o.locked);

    if (items.length < 2) {
      showToast(
        instance,
        "Select two or more items with Ctrl-click."
      );

      return;
    }

    checkpoint(instance);

    const target = Math.min(
      ...items.map(function mapAxis(object) {
        return object[axis];
      })
    );

    items.forEach(function alignObject(object) {
      object[axis] = target;
    });

    queueSave(instance);
    render(instance);
  }

  function distributeSelection(instance, axis) {
    if (!canEdit(instance)) {
      return;
    }

    const items = getMovableSelectedObjects(instance).filter(o=>!o.locked)
      .sort(function sortByAxis(a, b) {
        return a[axis] - b[axis];
      });

    if (items.length < 3) {
      showToast(
        instance,
        "Select three or more items with Ctrl-click."
      );

      return;
    }

    checkpoint(instance);

    const first = items[0][axis];
    const last = items[items.length - 1][axis];
    const gap =
      (last - first) /
      (items.length - 1);

    items.forEach(
      function distributeObject(object, index) {
        object[axis] = snapValue(
          instance,
          first + gap * index
        );
      }
    );

    queueSave(instance);
    render(instance);
  }

  function getMovableSelectedObjects(instance) {
    return instance.selection
      .filter(function filterMovable(selected) {
        return [
          "node",
          "zone",
          "label"
        ].includes(selected.kind);
      })
      .map(function mapSelected(selected) {
        return getSelectedObject(instance, selected);
      })
      .filter(Boolean);
  }

  function toggleSelectionLock(instance) {
    if (!canEdit(instance)) {
      return;
    }

    const items = getMovableSelectedObjects(instance);

    if (!items.length) {
      showToast(
        instance,
        "Select an item first."
      );

      return;
    }

    checkpoint(instance);

    const nextState = !items.every(
      function allLocked(object) {
        return object.locked;
      }
    );

    items.forEach(function setLock(object) {
      object.locked = nextState;
    });

    queueSave(instance);
    render(instance);

    showToast(
      instance,
      nextState
        ? "Selection locked."
        : "Selection unlocked."
    );
  }

  // ==============================================================
  // 28. PHASE COLLAPSE
  // ==============================================================

  function togglePhaseCollapse(instance) {
    if (!canEdit(instance)) {
      return;
    }

    if (instance.diagramId !== "overall") {
      showToast(
        instance,
        "Phase collapsing is available on the overall diagram."
      );

      return;
    }

    checkpoint(instance);

    instance.state.collapsed =
      !instance.state.collapsed;

    queueSave(instance);
    render(instance);
    fitDiagramInstance(instance);
  }

  function updateCollapseButton(instance) {
    const button = queryAction(
      instance.root,
      "collapse-phases"
    );

    if (!button) {
      return;
    }

    button.textContent =
      instance.state.collapsed
        ? "Expand Phases"
        : "Collapse Phases";
  }

  // ==============================================================
  // 29. EQUIPMENT DROP
  // ==============================================================

  function placeEquipmentAt(instance,equipmentId,point){
    if(!canEdit(instance)||!equipmentId||!getEquipment(instance,equipmentId))return false;
    if(instance.state.nodes.some(n=>String(n.id)===String(equipmentId))){showToast(instance,"Equipment already placed.");setTool(instance,"select");renderPool(instance);return false;}
    if(!getVisibleEquipmentIds(instance).has(String(equipmentId))){showToast(instance,"Equipment is outside the current filter.");return false;}
    if(instance.state.collapsed){showToast(instance,"Expand phases before placing equipment.");return false;}
    const candidate=createNode(equipmentId,snapValue(instance,point.x-DEFAULT_NODE_WIDTH/2),snapValue(instance,point.y-DEFAULT_NODE_HEIGHT/2));
    if(instance.state.nodes.some(n=>candidate.x<n.x+n.w&&candidate.x+candidate.w>n.x&&candidate.y<n.y+n.h&&candidate.y+candidate.h>n.y)){showToast(instance,"Not enough space here. Choose an open area.");return false;}
    checkpoint(instance);
    instance.state.nodes.push(candidate);
    instance.selection=[{kind:"node",id:equipmentId}];
    setTool(instance,"select");queueSave(instance);render(instance);
    showToast(instance,equipmentId+" placed. Drag to reposition or select another item.");
    return true;
  }
  function handleEquipmentDrop(instance,event){
    if(!canEdit(instance))return;
    event.preventDefault();
    placeEquipmentAt(instance,event.dataTransfer.getData("text/equipment-id"),getWorldPoint(instance,event.clientX,event.clientY));
  }
  // ==============================================================
  // 30. ZOOM, PAN, GRID, AND FIT
  // ==============================================================

  function getWorldPoint(
    instance,
    clientX,
    clientY
  ) {
    const rectangle =
      instance.elements.svg.getBoundingClientRect();

    return {
      x:
        (
          clientX -
          rectangle.left -
          instance.transform.x
        ) /
        instance.transform.scale,

      y:
        (
          clientY -
          rectangle.top -
          instance.transform.y
        ) /
        instance.transform.scale
    };
  }

  function getCenterWorldPoint(instance) {
    const rectangle =
      instance.elements.svg.getBoundingClientRect();

    return getWorldPoint(
      instance,
      rectangle.left + rectangle.width / 2,
      rectangle.top + rectangle.height / 2
    );
  }

  function snapValue(instance, value) {
    return instance.snapOn
      ? Math.round(value / GRID_SIZE) * GRID_SIZE
      : value;
  }

  function applyTransform(instance) {
    const elements = instance.elements;

    if (
      !elements.world ||
      !elements.grid
    ) {
      return;
    }

    const transformText =
      "translate(" +
      instance.transform.x +
      " " +
      instance.transform.y +
      ") " +
      "scale(" +
      instance.transform.scale +
      ")";

    /*
     * Move and scale the actual diagram equipment,
     * connections, labels, and zones.
     */
    elements.world.setAttribute(
      "transform",
      transformText
    );

    /*
     * Keep the drawing grid covering the entire
     * white SVG workspace.
     *
     * The grid rectangle is already extremely large,
     * so it must not receive the same transform as
     * the equipment layer.
     */
    elements.grid.removeAttribute(
      "transform"
    );

    elements.component?.classList.toggle("c2-zoom-overview",instance.transform.scale<0.38);
    elements.component?.classList.toggle("c2-zoom-medium",instance.transform.scale>=0.38&&instance.transform.scale<0.75);
    updateMiniViewport(instance);
    elements.zoomLabels.forEach(
      function updateZoomLabel(label) {
        label.textContent =
          Math.round(
            instance.transform.scale * 100
          ) + "%";
      }
    );
  }

  function fitDiagramInstance(instance, suppliedItems) {
    const svg = instance.elements.svg;

    if (!svg) {
      return;
    }

    const items = Array.isArray(suppliedItems)
      ? suppliedItems
      : instance.state.collapsed && instance.diagramId === "overall"
        ? [{x:240,y:360,w:Math.max(330,getAvailablePhases(instance).length*410),h:150}]
        : getFitItems(instance);

    if (!items.length) {
      instance.transform = {
        x: 20,
        y: 20,
        scale: 1
      };

      applyTransform(instance);

      return;
    }

    const minimumX = Math.min(
      ...items.map(
        function mapMinimumX(item) {
          const itemX = Number(item.x);

          return Number.isFinite(itemX)
            ? itemX
            : 0;
        }
      )
    );

    const minimumY = Math.min(
      ...items.map(
        function mapMinimumY(item) {
          const itemY = Number(item.y);

          return Number.isFinite(itemY)
            ? itemY
            : 0;
        }
      )
    );

    const maximumX = Math.max(
      ...items.map(
        function mapMaximumX(item) {
          const itemX = Number(item.x);
          const itemWidth = Number(item.w);

          return (
            (
              Number.isFinite(itemX)
                ? itemX
                : 0
            ) +
            (
              Number.isFinite(itemWidth)
                ? itemWidth
                : 180
            )
          );
        }
      )
    );

    const maximumY = Math.max(
      ...items.map(
        function mapMaximumY(item) {
          const itemY = Number(item.y);
          const itemHeight = Number(item.h);

          return (
            (
              Number.isFinite(itemY)
                ? itemY
                : 0
            ) +
            (
              Number.isFinite(itemHeight)
                ? itemHeight
                : 100
            )
          );
        }
      )
    );

    const rectangle =
      svg.getBoundingClientRect();

    if (
      !rectangle ||
      rectangle.width <= 0 ||
      rectangle.height <= 0
    ) {
      return;
    }

    const padding =
      instance.mode === "view"
        ? 45
        : 65;

    const contentWidth = Math.max(
      1,
      maximumX - minimumX
    );

    const contentHeight = Math.max(
      1,
      maximumY - minimumY
    );

    const availableWidth = Math.max(
      1,
      rectangle.width - padding * 2
    );

    const availableHeight = Math.max(
      1,
      rectangle.height - padding * 2
    );

    const calculatedScale = Math.min(
      availableWidth / contentWidth,
      availableHeight / contentHeight,
      1.35
    );

    const safeCalculatedScale =
      Number.isFinite(calculatedScale) &&
      calculatedScale > 0
        ? calculatedScale
        : 1;

    instance.transform.scale = Math.max(
      MIN_ZOOM,
      Math.min(
        MAX_ZOOM,
        safeCalculatedScale
      )
    );
    instance.transform.x =
      (
        rectangle.width -
        contentWidth *
          instance.transform.scale
      ) /
        2 -
      minimumX *
        instance.transform.scale;

    instance.transform.y =
      (
        rectangle.height -
        contentHeight *
          instance.transform.scale
      ) /
        2 -
      minimumY *
        instance.transform.scale;

    applyTransform(instance);
  }

  function fitEquipmentInstance(instance, equipmentIds) {
    const ids = new Set((Array.isArray(equipmentIds) ? equipmentIds : []).map(String));
    const items = instance.state.nodes.filter(function(node){ return ids.has(String(node.id)); });
    if (!items.length) { fitDiagramInstance(instance); return; }
    fitDiagramInstance(instance, items);
  }

  function getFitItems(instance) {
    const visibleIds =
      getVisibleEquipmentIds(instance);

    const nodes =
      instance.state.nodes.filter(
        function visibleNode(node) {
          return visibleIds.has(
            String(node.id)
          );
        }
      );

    /*
     * Only equipment nodes determine the
     * automatic fit dimensions.
     *
     * Zones and text labels are intentionally
     * excluded because a large zone or a label
     * positioned away from the equipment can
     * make the equipment appear extremely small.
     */
    return nodes;
  }

  function zoom(
    instance,
    direction,
    clientX,
    clientY
  ) {
    const svg = instance.elements.svg;

    if (!svg) {
      return;
    }

    const rectangle = svg.getBoundingClientRect();

    const x =
      (
        clientX ??
        rectangle.left + rectangle.width / 2
      ) - rectangle.left;

    const y =
      (
        clientY ??
        rectangle.top + rectangle.height / 2
      ) - rectangle.top;

    const oldScale = instance.transform.scale;

    const nextScale = Math.max(
      MIN_ZOOM,
      Math.min(
        MAX_ZOOM,
        oldScale *
          (
            direction > 0
              ? 1.12
              : 0.89
          )
      )
    );

    instance.transform.x =
      x -
      (
        x - instance.transform.x
      ) *
        (
          nextScale / oldScale
        );

    instance.transform.y =
      y -
      (
        y - instance.transform.y
      ) *
        (
          nextScale / oldScale
        );

    instance.transform.scale = nextScale;

    applyTransform(instance);
  }


  /**
   * PHONE / IPAD GESTURE NAVIGATION
   * --------------------------------
   * One touch pans the viewer. Two touches pinch or spread to zoom.
   * The zoom is centered on the live midpoint between the fingers, so
   * the part of the one-line being inspected stays under the user's hand.
   *
   * In edit mode a single touch on blank canvas pans; equipment retains
   * its editing gesture. Two-finger navigation works in both modes.
   */
  function handleGesturePointerDown(instance, event) {
    if (event.pointerType !== "touch") {
      return;
    }

    instance.touchPointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY
    });

    // Keep a one-finger tap targeted at its equipment node. Capturing it
    // on the viewport or cancelling pointerdown prevents Safari's click.
    // CSS touch-action:none and pointermove handle the pan gesture.
    if (instance.touchPointers.size >= 2 && instance.elements.viewport.setPointerCapture) {
      try {
        instance.elements.viewport.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture is optional on older mobile browsers.
      }
    }

    const onObject = event.target && event.target.closest &&
      event.target.closest(".node,.zone,.label-item,.connection,.port,.resize-handle,.bend-handle");
    if (instance.touchPointers.size === 1 && !instance.placementId && !onObject && (instance.mode === "view" || instance.tool === "select" || instance.tool === "connect")) {
      instance.pan = {
        startX: event.clientX,
        startY: event.clientY,
        originalX: instance.transform.x,
        originalY: instance.transform.y,
        touch: true
      };
    }

    if (instance.touchPointers.size >= 2) {
      if(instance.placementId){instance.placementId=null;updateCanvasHint(instance);renderPool(instance);}
      event.preventDefault();
      event.stopPropagation();

      /* Stop an equipment drag if a second finger changes the action
       * into navigation. The saved layout is not changed until drag end. */
      if(instance.drag)cancelDrag(instance);
      instance.drag = null;
      instance.pan = null;

      const pair = getFirstTwoTouchPoints(instance);

      if (!pair) {
        return;
      }

      const midpoint = getTouchMidpoint(pair[0], pair[1]);
      const distance = getTouchDistance(pair[0], pair[1]);
      const rectangle = instance.elements.svg.getBoundingClientRect();

      instance.pinch = {
        startDistance: Math.max(1, distance),
        startScale: instance.transform.scale,
        worldX:
          (midpoint.x - rectangle.left - instance.transform.x) /
          instance.transform.scale,
        worldY:
          (midpoint.y - rectangle.top - instance.transform.y) /
          instance.transform.scale
      };
    }
  }

  function handleGesturePointerMove(instance, event) {
    if (
      event.pointerType !== "touch" ||
      !instance.touchPointers.has(event.pointerId)
    ) {
      return;
    }

    instance.touchPointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY
    });

    if (instance.touchPointers.size >= 2 && instance.pinch) {
      event.preventDefault();

      const pair = getFirstTwoTouchPoints(instance);

      if (!pair) {
        return;
      }

      const midpoint = getTouchMidpoint(pair[0], pair[1]);
      const distance = getTouchDistance(pair[0], pair[1]);
      const rectangle = instance.elements.svg.getBoundingClientRect();

      const nextScale = Math.max(
        MIN_ZOOM,
        Math.min(
          MAX_ZOOM,
          instance.pinch.startScale *
            (distance / instance.pinch.startDistance)
        )
      );

      instance.transform.scale = nextScale;
      instance.transform.x =
        midpoint.x - rectangle.left -
        instance.pinch.worldX * nextScale;
      instance.transform.y =
        midpoint.y - rectangle.top -
        instance.pinch.worldY * nextScale;

      applyTransform(instance);
      return;
    }

    if (
      instance.pan &&
      instance.pan.touch
    ) {
      event.preventDefault();
      movePan(instance, event);
    }
  }

  function handleGesturePointerEnd(instance, event) {
    if (event.pointerType !== "touch") {
      return;
    }

    const wasPinching = !!instance.pinch;
    instance.touchPointers.delete(event.pointerId);

    if (instance.touchPointers.size < 2) {
      instance.pinch = null;
    }

    if (instance.touchPointers.size === 0) {
      instance.pan = null;
      return;
    }

    /* After a pinch ends with one finger still down, begin a fresh
     * one-finger pan from that finger instead of causing a jump. */
    if (instance.touchPointers.size === 1 && (instance.mode === "view" || wasPinching)) {
      const remaining = Array.from(instance.touchPointers.values())[0];

      instance.pan = {
        startX: remaining.x,
        startY: remaining.y,
        originalX: instance.transform.x,
        originalY: instance.transform.y,
        touch: true
      };
    }
  }

  function getFirstTwoTouchPoints(instance) {
    const points = Array.from(instance.touchPointers.values());

    return points.length >= 2
      ? [points[0], points[1]]
      : null;
  }

  function getTouchDistance(first, second) {
    return Math.hypot(
      second.x - first.x,
      second.y - first.y
    );
  }

  function getTouchMidpoint(first, second) {
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2
    };
  }

  function startPan(instance, event) {
    // Drag the blank drawing surface in either mode; keep primary-button
    // editing on equipment, zones, labels, connections and their handles.
    const onObject = event.target && event.target.closest &&
      event.target.closest(".node,.zone,.label-item,.connection,.port,.resize-handle,.bend-handle");
    const shouldPan =
      (event.button === 0 && !instance.placementId && !onObject && (instance.mode === "view" || instance.tool === "select" || instance.tool === "connect")) ||
      event.button === 1 ||
      event.button === 2 ||
      event.shiftKey;

    if (!shouldPan) {
      return;
    }

    instance.pan = {
      startX: event.clientX,
      startY: event.clientY,
      originalX: instance.transform.x,
      originalY: instance.transform.y
    };

    if (
      instance.elements.viewport &&
      instance.elements.viewport.setPointerCapture
    ) {
      try {
        instance.elements.viewport.setPointerCapture(
          event.pointerId
        );
      } catch (error) {
        // Pointer capture is optional.
      }
    }
  }

  function movePan(instance, event) {
    if (!instance.pan) {
      return;
    }

    instance.transform.x =
      instance.pan.originalX +
      event.clientX -
      instance.pan.startX;

    instance.transform.y =
      instance.pan.originalY +
      event.clientY -
      instance.pan.startY;

    applyTransform(instance);
  }

  function toggleGrid(instance) {
    instance.gridOn = !instance.gridOn;
    instance.snapOn = instance.gridOn;

    if (instance.elements.grid) {
      instance.elements.grid.style.display =
        instance.gridOn
          ? ""
          : "none";
    }

    const button = queryAction(
      instance.root,
      "toggle-grid"
    );

    if (button) {
      button.textContent =
        "Grid: " +
        (
          instance.gridOn
            ? "On"
            : "Off"
        );
    }

    if (instance.elements.snapStatus) {
      instance.elements.snapStatus.textContent =
        "Grid: " +
        (
          instance.gridOn
            ? "On"
            : "Off"
        ) +
        " • Snap: " +
        (
          instance.snapOn
            ? "On"
            : "Off"
        );
    }
  }

  // ==============================================================
  // 31. STATUS AND MINI MAP
  // ==============================================================

  function updateStatus(instance) {
    const visibleIds = getVisibleEquipmentIds(instance);

    const visibleNodeCount =
      instance.state.nodes.filter(
        function countVisibleNode(node) {
          return visibleIds.has(String(node.id));
        }
      ).length;

    const visibleConnectionCount =
      instance.state.connections.filter(
        function countVisibleConnection(connection) {
          return (
            visibleIds.has(String(connection.from)) &&
            visibleIds.has(String(connection.to))
          );
        }
      ).length;

    if (instance.elements.statsStatus) {
      instance.elements.statsStatus.textContent =
        visibleNodeCount +
        " equipment • " +
        visibleConnectionCount +
        " connections";
    }

    if (instance.elements.selectedStatus) {
      instance.elements.selectedStatus.textContent =
        instance.selection.length
          ? "Selected: " +
            instance.selection.length +
            " item" +
            (
              instance.selection.length === 1
                ? ""
                : "s"
            )
          : "Selected: none";
    }
  }

  function renderMiniMap(instance) {
    const miniMap = instance.elements.miniMap;

    if (!miniMap) {
      return;
    }

    miniMap.innerHTML = "";
    instance.miniBounds = null;

    miniMap.appendChild(
      createSvgElement("rect", {
        x: 0,
        y: 0,
        width: 320,
        height: 170,
        fill: "#101012"
      })
    );

    if (!instance.state.nodes.length) {
      return;
    }

    const minimumX = Math.min(
      ...instance.state.nodes.map(
        function mapMinimumX(node) {
          return node.x;
        }
      )
    );

    const minimumY = Math.min(
      ...instance.state.nodes.map(
        function mapMinimumY(node) {
          return node.y;
        }
      )
    );

    const maximumX = Math.max(
      ...instance.state.nodes.map(
        function mapMaximumX(node) {
          return node.x + node.w;
        }
      )
    );

    const maximumY = Math.max(
      ...instance.state.nodes.map(
        function mapMaximumY(node) {
          return node.y + node.h;
        }
      )
    );

    const scale = Math.min(
      290 / Math.max(1, maximumX - minimumX),
      140 / Math.max(1, maximumY - minimumY)
    );

    instance.miniBounds = {x:minimumX,y:minimumY,scale};
    instance.state.nodes.forEach(
      function renderMiniMapNode(node) {
        const equipment = getEquipment(
          instance,
          node.id
        );

        miniMap.appendChild(
          createSvgElement("rect", {
            x:
              15 +
              (node.x - minimumX) * scale,
            y:
              15 +
              (node.y - minimumY) * scale,
            width: Math.max(5, node.w * scale),
            height: Math.max(4, node.h * scale),
            fill: getCompletionColor(equipment),
            stroke: "#ffffff",
            "stroke-width": 0.5
          })
        );
      }
    );
    miniMap.appendChild(createSvgElement("rect",{class:"c2-mini-viewport",fill:"none",stroke:"#fff","stroke-width":1.5,"pointer-events":"none"}));
    updateMiniViewport(instance);
  }

  // Quick navigation uses current modeled equipment and does not change saved topology.
  function validateDiagram(state){
    const issues=[], ids=new Set(), links=new Set(), connected=new Set();
    for(const n of state.nodes){const id=String(n.id||"");if(!id)issues.push({message:"Equipment has no ID.",ids:[]});else if(ids.has(id))issues.push({message:"Duplicate equipment ID: "+id,ids:[id]});ids.add(id);}
    for(const c of state.connections){const a=String(c.from||""),b=String(c.to||"");
      if(!a||!b||!ids.has(a)||!ids.has(b)){issues.push({message:"Connection references missing equipment: "+(a||"(blank)")+" → "+(b||"(blank)"),ids:[a,b].filter(x=>x&&ids.has(x))});continue;}
      if(a===b){issues.push({message:"Equipment connected to itself: "+a,ids:[a]});continue;}
      const key=JSON.stringify([a,b].sort());if(links.has(key))issues.push({message:"Repeated connection: "+a+" ↔ "+b,ids:[a,b]});links.add(key);connected.add(a);connected.add(b);
    }
    for(const id of ids)if(id&&!connected.has(id))issues.push({message:"No modeled connection: "+id,ids:[id]});
    return issues;
  }
  function showDiagramCheck(instance){
    const panel=queryRole(instance.root,"check-results");if(!panel)return;
    const issues=validateDiagram(instance.state);panel.replaceChildren();panel.hidden=false;
    const head=document.createElement("div");head.className="c2-check-head";const label=document.createElement("strong");label.textContent=issues.length?issues.length+" items to review":"No modeled connection issues found";head.appendChild(label);
    const close=document.createElement("button");close.type="button";close.className="btn tool";close.textContent="Close";close.onclick=()=>{panel.hidden=true;};head.appendChild(close);panel.appendChild(head);
    const note=document.createElement("p");note.textContent="Drawing checks only. Unconnected or repeated items may be intentional. This is not electrical design or safety verification.";panel.appendChild(note);
    const list=document.createElement("div");list.className="c2-check-list";
    for(const issue of issues){const row=document.createElement("div");row.className="c2-check-row";const text=document.createElement("span");text.textContent=issue.message;row.appendChild(text);
      if(issue.ids.length){const locate=document.createElement("button");locate.type="button";locate.className="btn tool";locate.textContent="Locate";locate.onclick=()=>{const allowed=getVisibleEquipmentIds(instance);if(instance.state.collapsed||issue.ids.some(id=>!allowed.has(id))){showToast(instance,"Expand phases and adjust the equipment filter first.");return;}instance.selection=issue.ids.map(id=>({kind:"node",id}));render(instance);fitEquipmentInstance(instance,issue.ids);};row.appendChild(locate);}list.appendChild(row);
    }panel.appendChild(list);
  }
  function refreshQuickSearch(instance){
    const input=queryRole(instance.root,"quick-search"),result=queryRole(instance.root,"quick-result");
    if(!input||!result)return;
    const previous=result.value,term=input.value.trim().toLowerCase(),allowed=getVisibleEquipmentIds(instance);
    const entries=instance.state.nodes.filter(n=>allowed.has(String(n.id))).map(n=>({id:String(n.id),type:getEquipmentType(getEquipment(instance,n.id)||{})})).filter(n=>(n.id+" "+n.type).toLowerCase().includes(term));
    const rank=n=>n.id.toLowerCase()===term?0:n.id.toLowerCase().startsWith(term)?1:2;
    if(term)entries.sort((a,b)=>rank(a)-rank(b)||a.id.localeCompare(b.id,undefined,{numeric:true}));
    const exact=term?entries.find(n=>n.id.toLowerCase()===term):null;
    const displayed=entries.slice(0,100);
    if(previous&&!displayed.some(n=>n.id===previous)){const retained=entries.find(n=>n.id===previous);if(retained)displayed.push(retained);}
    result.replaceChildren(new Option(entries.length?(term?"Choose match":"Search or choose equipment"):"No matching equipment",""));
    for(const n of displayed)result.add(new Option(n.id+" — "+n.type,n.id));
    if(exact)result.value=exact.id;
    else if(entries.length===1)result.value=entries[0].id;
    else if(displayed.some(n=>n.id===previous))result.value=previous;
    const count=queryRole(instance.root,"quick-match-count");
    if(count)count.textContent=term?(entries.length?entries.length+" match"+(entries.length===1?"":"es")+(entries.length>100?" · refine search":""):"No matches"):(entries.length>100?"Type to find any of "+entries.length+" items":"");
    const clear=queryAction(instance.root,"quick-clear");if(clear)clear.hidden=!term;
    const find=queryAction(instance.root,"quick-find");if(find)find.disabled=!entries.length;
  }
  function quickFind(instance){
    const result=queryRole(instance.root,"quick-result");
    if(!result)return;
    const id=result.value||(result.options.length===2?result.options[1].value:"");
    if(!id){result.focus();showToast(instance,"Choose an equipment match or enter its exact ID.");return;}
    if(instance.state.collapsed){if(!canEdit(instance)){instance.state.collapsed=false;}else{showToast(instance,"Expand phases before finding individual equipment.");return;}}
    if(canEdit(instance)&&instance.tool==="connect"){fitEquipmentInstance(instance,[id]);instance.connectMessage="Located "+id+". Tap equipment to "+(instance.connectStart?"complete the connection.":"select the source.");updateCanvasHint(instance);return;}
    if(canEdit(instance))setTool(instance,"select");
    instance.trace=null;instance.selection=[{kind:"node",id}];
    render(instance);fitEquipmentInstance(instance,[id]);
    showToast(instance,"Located "+id+".");
  }
  function traceEquipment(instance,direction){
    const selected=instance.selection.find(s=>s.kind==="node");
    const result=queryRole(instance.root,"quick-result");
    const id=String(selected?.id||result?.value||"");
    if(!id||!instance.state.nodes.some(n=>String(n.id)===id)){showToast(instance,"Select equipment or use Find first.");return;}
    if(instance.state.collapsed){showToast(instance,"Expand phases before tracing equipment.");return;}
    const nodes=new Set([id]), edges=new Set(), adjacency=new Map();
    const valid=new Set(instance.state.nodes.map(n=>String(n.id)));
    for(const c of instance.state.connections){const from=String(c.from),to=String(c.to);if(!valid.has(from)||!valid.has(to))continue;const key=direction==="upstream"?to:from;const next=direction==="upstream"?from:to;if(!adjacency.has(key))adjacency.set(key,[]);adjacency.get(key).push({id:String(c.id),next});}
    const queue=[id];for(let i=0;i<queue.length;i++)for(const edge of adjacency.get(queue[i])||[]){edges.add(edge.id);if(!nodes.has(edge.next)){nodes.add(edge.next);queue.push(edge.next);}}
    instance.trace={id,direction,nodes,edges};applyTrace(instance);
  }
  function applyTrace(instance){
    const t=instance.trace;
    for(const el of queryAll(instance.root,"[data-equipment-id]")){el.classList.toggle("c2-trace-node",!!t&&t.nodes.has(el.dataset.equipmentId));el.classList.toggle("c2-trace-dim",!!t&&!t.nodes.has(el.dataset.equipmentId));el.classList.toggle("c2-trace-origin",!!t&&t.id===el.dataset.equipmentId);}
    for(const el of queryAll(instance.root,"[data-connection-id]")){el.classList.toggle("c2-trace-edge",!!t&&t.edges.has(el.dataset.connectionId));el.classList.toggle("c2-trace-dim",!!t&&!t.edges.has(el.dataset.connectionId));}
    const status=queryRole(instance.root,"trace-status");if(status)status.textContent=t?`${t.id}: ${t.nodes.size-1} ${t.direction==="upstream"?"toward source":"toward loads"} · modeled connections only, not verified electrical state`:"";
    const clear=queryRole(instance.root,"clear-active-trace");if(clear)clear.hidden=!t;
  }
  function updateMiniViewport(instance){
    const b=instance.miniBounds,m=instance.elements.miniMap,r=m?.querySelector(".c2-mini-viewport"),svg=instance.elements.svg;
    if(!b||!r||!svg)return;const t=instance.transform;
    for(const [k,v] of Object.entries({x:15+(-t.x/t.scale-b.x)*b.scale,y:15+(-t.y/t.scale-b.y)*b.scale,width:svg.clientWidth/t.scale*b.scale,height:svg.clientHeight/t.scale*b.scale}))r.setAttribute(k,v);
  }
  function moveFromMiniMap(instance,event){
    const b=instance.miniBounds,m=instance.elements.miniMap,svg=instance.elements.svg;if(!b||!m||!svg)return;
    const matrix=m.getScreenCTM();if(!matrix)return;const p=m.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const q=p.matrixTransform(matrix.inverse());
    const x=b.x+(q.x-15)/b.scale,y=b.y+(q.y-15)/b.scale,t=instance.transform;t.x=svg.clientWidth/2-x*t.scale;t.y=svg.clientHeight/2-y*t.scale;applyTransform(instance);
  }

  // ==============================================================
  // 32. TOOL STATE
  // ==============================================================

  function updateContextTools(instance){
    if(!canEdit(instance))return;
    const multi=queryRole(instance.root,"multi-actions");if(multi){multi.hidden=instance.tool!=="select"||!!instance.placementId||(!instance.multiSelect&&instance.selection.length<2);queryRole(instance.root,"multi-count").textContent=instance.selection.length+" selected";}
    const toggle=queryAction(instance.root,"multi-select");if(toggle){toggle.setAttribute("aria-pressed",String(!!instance.multiSelect));toggle.classList.toggle("active",!!instance.multiSelect);toggle.textContent=instance.multiSelect?"Finish selecting":"Select multiple";}
    const movable=instance.selection.filter(x=>["node","zone","label"].includes(x.kind)&&!getSelectedObject(instance,x)?.locked);
    const lockable=instance.selection.filter(x=>["node","zone","label"].includes(x.kind));
    for(const name of ["align-left","align-top","distribute-horizontal","distribute-vertical","toggle-lock"]){const btn=queryAction(instance.root,name);if(btn)btn.disabled=name==="toggle-lock"?lockable.length<1:movable.length<(name.startsWith("distribute")?3:2);}
    const lock=queryAction(instance.root,"toggle-lock");if(lock)lock.textContent=lockable.length&&lockable.every(x=>getSelectedObject(instance,x)?.locked)?"Unlock selection":"Lock selection";
    const remove=queryAction(instance.root,"remove-multiple");if(remove)remove.disabled=!instance.selection.length||instance.selection.some(x=>getSelectedObject(instance,x)?.locked);
  }
  function updateCanvasHint(instance){
    const hint=queryRole(instance.root,"canvas-hint");if(!hint)return;
    const step=queryRole(instance.root,"connect-step");if(step){step.hidden=instance.tool!=="connect";if(!step.hidden){queryRole(instance.root,"connect-step-title").textContent=instance.connectStart?"2. Select receiving equipment":"1. Select supplying equipment";queryRole(instance.root,"connect-step-source").textContent=instance.connectStart?"From "+instance.connectStart+" → Choose destination":"Choose an equipment item on the drawing";queryRole(instance.root,"connect-step-message").textContent=instance.connectMessage||"";queryAction(instance.root,"change-source").hidden=!instance.connectStart;}}
    const cancel=queryAction(instance.root,"cancel-placement");if(cancel)cancel.hidden=!instance.placementId&&instance.tool!=="connect";
    instance.elements.viewport?.classList.toggle("c2-placement-mode",!!instance.placementId);
    if(instance.multiSelect&&instance.tool==="select"&&!instance.placementId){hint.textContent="Tap or click items to add or remove them from selection. Choose Done when finished.";return;}
    if(instance.placementId){hint.textContent="Place "+instance.placementId+" — click or tap empty drawing space.";return;}
    hint.textContent=instance.tool==="connect"?(instance.connectStart?"From "+instance.connectStart+" — select receiving equipment. Esc cancels.":"Select the equipment supplying the connection. Esc cancels."):"Select equipment for actions · Drag to move · Scroll to zoom";
  }
  function setTool(instance, toolName) {
    if (!canEdit(instance)) {
      return;
    }

    instance.tool = toolName;
    if(toolName!=="select")instance.multiSelect=false;
    instance.placementId=null;
    instance.connectStart = null;instance.connectMessage="";
    updateCanvasHint(instance);
    updateConnectionActions(instance);

    queryAll(
      instance.root,
      "[data-tool]"
    ).forEach(function updateToolButton(button) {
      button.classList.toggle(
        "active",
        button.dataset.tool === toolName
      );
    });

    if (instance.elements.viewport) {
      instance.elements.viewport.classList.toggle(
        "connect-mode",
        toolName === "connect"
      );
    }
  }

  // ==============================================================
  // 33. EQUIPMENT NAVIGATION
  // ==============================================================

  function openSelectedEquipment(instance) {
    if (
      instance.selection.length !== 1 ||
      instance.selection[0].kind !== "node"
    ) {
      return;
    }

    openEquipment(
      instance,
      instance.selection[0].id
    );
  }

  function showEquipmentDetails(instance, equipmentId) {
    window.dispatchEvent(new CustomEvent("nexus:equipment-selected", {detail: {
      equipmentId: String(equipmentId),
      equipment: instance.equipmentIsSample ? null : getEquipment(instance, equipmentId),
      context: {projectId:instance.projectId, buildingId:instance.buildingId, diagramId:instance.diagramId}
    }}));
  }

  function openEquipment(instance, equipmentId) {
    if (!equipmentId) {
      return;
    }

    showEquipmentDetails(instance, equipmentId);
  }

  function createWorkspaceUrl(instance) {
    const parameters = new URLSearchParams({
      mode: "edit",
      project: instance.projectId,
      building: instance.buildingId,
      diagram: instance.diagramId
    });

    return (
      "one_line_diagram.html?" +
      parameters.toString()
    );
  }

  /**
   * Create the permanent viewer-only URL intended for dashboard cards
   * and phase-door QR codes.
   *
   * Authentication is intentionally not encoded in the QR code. The
   * host NEXUS application must require the user's normal system login.
   */
  function createViewerUrl(instance) {
    const parameters = new URLSearchParams({
      mode: "view",
      viewer: "1",
      project: instance.projectId,
      building: instance.buildingId,
      diagram: instance.diagramId
    });

    const fileName = "one_line_diagram.html";
    const relativeUrl = fileName + "?" + parameters.toString();

    try {
      return new URL(relativeUrl, window.location.href).href;
    } catch (error) {
      return relativeUrl;
    }
  }

  function createQrSetupUrl(instance) {
    const parameters = new URLSearchParams({
      project: instance.projectId,
      building: instance.buildingId,
      diagram: instance.diagramId,
      viewerUrl: createViewerUrl(instance)
    });

    return "one_line_qr.html?" + parameters.toString();
  }

  // ==============================================================
  // 34. FULLSCREEN
  // ==============================================================

  function toggleFullscreen(instance) {
    const target =
      instance.elements.workspace ||
      instance.elements.component;

    if (!target) {
      return;
    }

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(
        function ignoreFullscreenExitError() {}
      );

      return;
    }

    if (target.requestFullscreen) {
      target.requestFullscreen().catch(
        function handleFullscreenError(error) {
          reportError(instance, error);
        }
      );
    }
  }

  // ==============================================================
  // 35. KEYBOARD CONTROLS
  // ==============================================================

  function handleKeyboard(instance, event) {
    if (!canEdit(instance)) {
      return;
    }

    /**
     * Only process keyboard actions while the component or one of its
     * controls is active.
     */
    const activeInsideComponent =
      instance.root.contains(document.activeElement) ||
      instance.root.contains(event.target);

    if (!activeInsideComponent) {
      return;
    }

    if(event.defaultPrevented)return;
    if(event.key==="Escape"&&instance.drag){event.preventDefault();cancelDrag(instance);return;}
    if(event.key==="Escape"&&(instance.placementId||instance.tool==="connect")&&!document.activeElement?.closest?.("dialog")){event.preventDefault();instance.selection=[];setTool(instance,"select");render(instance);return;}
    if(document.activeElement?.closest?.("input,select,textarea,[contenteditable=true],dialog"))return;
    const key = event.key.toLowerCase();

    if (
      (
        event.ctrlKey ||
        event.metaKey
      ) &&
      key === "z"
    ) {
      event.preventDefault();

      if (event.shiftKey) {
        redo(instance);
      } else {
        undo(instance);
      }

      return;
    }

    if (
      (
        event.ctrlKey ||
        event.metaKey
      ) &&
      key === "y"
    ) {
      event.preventDefault();
      redo(instance);

      return;
    }

    const activeTag =
      document.activeElement &&
      document.activeElement.tagName;

    const editingField = [
      "INPUT",
      "SELECT",
      "TEXTAREA"
    ].includes(activeTag);

    if (
      (
        event.key === "Delete" ||
        event.key === "Backspace"
      ) &&
      !editingField
    ) {
      event.preventDefault();
      removeSelected(instance);

      return;
    }

    if (event.key === "Escape") {
      instance.selection = [];instance.multiSelect=false;
      setTool(instance, "select");
      render(instance);
    }
  }

  // ==============================================================
  // 36. TOAST AND ERRORS
  // ==============================================================

  function showToast(instance, message) {
    const toast = instance.elements.toast;

    if (!toast) {
      return;
    }

    toast.textContent = message;
    toast.classList.remove("hidden");

    clearTimeout(instance.toastTimer);

    instance.toastTimer = window.setTimeout(
      function hideToast() {
        toast.classList.add("hidden");
      },
      2200
    );
  }

  function reportError(instance, error) {
    console.error(
      "[NEXUS One-Line]",
      error
    );

    if (
      instance &&
      instance.callbacks &&
      instance.callbacks.onError
    ) {
      try {
        instance.callbacks.onError(error);
      } catch (callbackError) {
        console.error(
          "[NEXUS One-Line] onError callback failed:",
          callbackError
        );
      }
    }
  }

  // ==============================================================
  // 37. PUBLIC INSTANCE METHODS
  // ==============================================================

  // Read-only record snapshot; demo completion values never enter operational records.
  function equipmentRecordSnapshot(instance,id){
    id=String(id);
    const byId=new Map(instance.equipment.map(e=>[String(getEquipmentId(e)),e]));
    const placed=new Set(instance.state.nodes.map(n=>String(n.id)));
    const incoming=new Map(),outgoing=new Map();
    for(const c of instance.state.connections){
      const from=String(c.from),to=String(c.to);
      if(!placed.has(from)||!placed.has(to))continue;
      if(!incoming.has(to))incoming.set(to,[]);
      if(!outgoing.has(from))outgoing.set(from,[]);
      incoming.get(to).push(from);outgoing.get(from).push(to);
    }
    function walk(graph){
      const seen=new Set([id]),queue=[id];
      for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])||[])if(!seen.has(next)){seen.add(next);queue.push(next);}
      return queue.slice(1).map(key=>{const e=byId.get(key);return {id:key,type:e?getEquipmentType(e):null,percent:instance.equipmentIsSample?null:getCompletionPercent(e)};});
    }
    const equipment=instance.equipmentIsSample?null:byId.get(id)||null;
    return {equipmentId:id,equipment:equipment?clone(equipment):null,percent:getCompletionPercent(equipment),sample:instance.equipmentIsSample,placed:placed.has(id),upstream:walk(incoming),downstream:walk(outgoing),context:{projectId:instance.projectId,buildingId:instance.buildingId,diagramId:instance.diagramId}};
  }

  function createInstanceController(instance) {
    return {
      root: instance.root,

      fit: function fit() {
        fitDiagramInstance(instance);
      },

      getEquipmentRecord: function(id){return equipmentRecordSnapshot(instance,id);},

      getEquipment: function getEquipment() {
        return instance.equipment.slice();
      },

      fitEquipment: function fitEquipment(equipmentIds) {
        fitEquipmentInstance(instance, equipmentIds);
      },

      openEquipment: function openEquipment(equipmentId) {
        showEquipmentDetails(instance, equipmentId);
      },

      save: function save() {
        return saveDiagramInstance(instance, true);
      },

      refresh: function refresh() {
        render(instance);
      },

      setEquipment: function setEquipmentData(equipment) {
        setEquipmentInstance(instance, equipment);
      },

      setDiagram: function setDiagramId(diagramId) {
        loadDiagram(instance, diagramId);
      },

      setContext: function setContextOptions(options) {
        setContextInstance(instance, options);
      },

      getState: function getState() {
        return clone(instance.state);
      },

      getViewerUrl: function getViewerUrl() {
        return createViewerUrl(instance);
      },

      openViewerQr: function openViewerQr() {
        window.open(
          createQrSetupUrl(instance),
          "_blank",
          "noopener,noreferrer"
        );
      },

      destroy: function destroy() {
        unmount(instance.root);
      }
    };
  }

  function setEquipmentInstance(instance, equipment) {
    instance.equipmentIsSample = false;
    instance.equipmentIndex = null;
    instance.equipment = normalizeEquipment(
      Array.isArray(equipment)
        ? equipment
        : []
    );

    rebuildContextSelectors(instance);
    render(instance);
  }

  function setContextInstance(instance, options) {
    const supplied = options || {};

    const projectChanged =
      supplied.projectId !== undefined &&
      supplied.projectId !== instance.projectId;

    const buildingChanged =
      supplied.buildingId !== undefined &&
      supplied.buildingId !== instance.buildingId;

    const diagramChanged =
      supplied.diagramId !== undefined &&
      supplied.diagramId !== instance.diagramId;

    if((projectChanged||buildingChanged||diagramChanged)&&instance.drag)cancelDrag(instance);
    if((projectChanged||buildingChanged||diagramChanged)&&!flushPendingLocalSave(instance))return false;
    if (supplied.projectId !== undefined) {
      instance.projectId = supplied.projectId;
    }

    if (supplied.buildingId !== undefined) {
      instance.buildingId = supplied.buildingId;
    }

    if (Array.isArray(supplied.equipment)) {
      instance.equipmentIsSample = false;
    instance.equipmentIndex = null;
      instance.equipment = normalizeEquipment(
        supplied.equipment
      );
    }

    rebuildContextSelectors(instance);

    if (
      projectChanged ||
      buildingChanged ||
      diagramChanged
    ) {
      loadDiagram(
        instance,
        supplied.diagramId ||
          instance.diagramId
      );

      startLiveUpdates(instance);

      return;
    }

    render(instance);
  }

  function rebuildContextSelectors(instance) {
    const diagramSelect =
      instance.elements.diagramSelect;

    const viewSelect =
      instance.elements.viewSelect;

    if (diagramSelect) {
      diagramSelect.innerHTML =
        createDiagramOptions(instance);

      ensureDiagramOption(
        instance,
        instance.diagramId
      );

      diagramSelect.value =
        instance.diagramId;
    }

    if (viewSelect) {
      viewSelect.innerHTML =
        createVisibleEquipmentOptions(instance);

      ensureViewOption(
        instance,
        instance.visibleFilter
      );

      viewSelect.value =
        instance.visibleFilter;
    }

    if (instance.elements.buildingSelect) {
      instance.elements.buildingSelect.innerHTML = "";

      const option = document.createElement("option");
      option.value = instance.buildingId;
      option.textContent =
        "Building " + instance.buildingId;

      instance.elements.buildingSelect.appendChild(
        option
      );
    }

    updateSubtitle(instance);
  }

  // ==============================================================
  // 38. PUBLIC STATIC API FUNCTIONS
  // ==============================================================

  function getInstance(container) {
    const root = resolveContainer(container);

    if (!root) {
      return null;
    }

    return instances.get(root) || null;
  }

  function unmount(container) {
    const root = resolveContainer(container);

    if (!root) {
      return;
    }

    const instance = instances.get(root);

    if (!instance) {
      root.innerHTML = "";
      return;
    }

    if(instance.drag)cancelDrag(instance);
    if(!flushPendingLocalSave(instance))return false;
    clearTimeout(instance.saveTimer);
    clearTimeout(instance.toastTimer);
    if(instance.dragRenderFrame!==null)cancelAnimationFrame(instance.dragRenderFrame);
    stopLiveUpdates(instance);

    instance.eventCleanup.forEach(
      function removeInstanceEvent(removeListener) {
        try {
          removeListener();
        } catch (error) {
          // Continue cleanup even if one listener fails.
        }
      }
    );

    if (instance.resizeObserver) {
      instance.resizeObserver.disconnect();
    }

    instance.eventCleanup = [];
    instance.root.innerHTML = "";

    instances.delete(root);
  }

  function setContext(container, options) {
    const instance = requireInstance(container);

    setContextInstance(instance, options);
  }

  function setEquipment(container, equipment) {
    const instance = requireInstance(container);

    setEquipmentInstance(instance, equipment);
  }

  function setDiagram(container, diagramId) {
    const instance = requireInstance(container);

    loadDiagram(instance, diagramId);
  }

  function fitDiagram(container) {
    const instance = requireInstance(container);

    fitDiagramInstance(instance);
  }

  function saveDiagram(container) {
    const instance = requireInstance(container);

    return saveDiagramInstance(instance, true);
  }

  function refresh(container) {
    const instance = requireInstance(container);

    render(instance);
  }

  function requireInstance(container) {
    const instance = getInstance(container);

    if (!instance) {
      throw new Error(
        "No NEXUS One-Line instance is mounted in that container."
      );
    }

    return instance;
  }

  // ==============================================================
  // 39. GENERAL UTILITIES
  // ==============================================================

  function canEdit(instance) {
    return instance.mode === "edit";
  }

  function toggleHidden(element, hidden) {
    if (!element) {
      return;
    }

    element.classList.toggle("hidden", hidden);
  }

  function toFiniteNumber(value, fallback) {
    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : fallback;
  }

  function formatDiagramName(diagramId) {
    return String(diagramId)
      .replace(/-/g, " ")
      .replace(/\b\w/g, function uppercaseCharacter(character) {
        return character.toUpperCase();
      });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // ==============================================================
  // 40. EXPOSE NEXUS ONE-LINE API
  // ==============================================================

  window.NEXUS = window.NEXUS || {};

  window.NEXUS.OneLine = {
    mount,
    unmount,
    setContext,
    setEquipment,
    setDiagram,
    fitDiagram,
    saveDiagram,
    refresh,

    /**
     * Development data only.
     * The dashboard should pass dashboardEquipment instead.
     */
    sampleEquipment
  };
})();
