/* Equipment work queue is now rendered by the core workspace. Keep legacy auxiliary tool loading. */
(function(){
"use strict";
function isEditorPage(){return new URLSearchParams(location.search).get("mode")!=="view";}
  function loadSmartTools() {
    if (!isEditorPage()) return;

    if (!document.querySelector('link[data-nx-smart-tools="1"]')) {
      const stylesheet = document.createElement("link");
      stylesheet.rel = "stylesheet";
      stylesheet.href = "one_line_smart_tools.css?v=2";
      stylesheet.dataset.nxSmartTools = "1";
      document.head.appendChild(stylesheet);
    }

    if (!document.querySelector('script[data-nx-smart-tools="1"]')) {
      const script = document.createElement("script");
      script.src = "one_line_smart_tools.js?v=20261210-properties";
      script.defer = true;
      script.dataset.nxSmartTools = "1";
      document.head.appendChild(script);
    }

    if (!document.querySelector('script[data-nx-completion-cleanup="1"]')) {
      const cleanup = document.createElement("script");
      cleanup.src = "one_line_completion_key_cleanup.js?v=1";
      cleanup.defer = true;
      cleanup.dataset.nxCompletionCleanup = "1";
      document.head.appendChild(cleanup);
    }

    if (!document.querySelector('script[data-nx-sidebar-completion-cleanup="1"]')) {
      const sidebarCleanup = document.createElement("script");
      sidebarCleanup.src = "one_line_sidebar_completion_cleanup.js?v=1";
      sidebarCleanup.defer = true;
      sidebarCleanup.dataset.nxSidebarCompletionCleanup = "1";
      document.head.appendChild(sidebarCleanup);
    }
  }


loadSmartTools();
})();
