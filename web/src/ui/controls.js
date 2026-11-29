// Small reusable behaviors for tabs and segmented toggles, shared by panels.

// Tabs: clicking a tab marks it selected. If the page has matching panels
// (data-panel="same name as data-tab"), only that panel is shown.
//
// `onChange` is a callback: a function we hand over to be called later,
// here with the selected tab's name. Later phases pass one in to react.
export function setupTabs(tablist, panelsRoot = null, onChange = () => {}) {
  const tabs = tablist.querySelectorAll('[role="tab"]');

  function select(name) {
    for (const tab of tabs) {
      tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
    }
    if (panelsRoot) {
      for (const panel of panelsRoot.querySelectorAll("[data-panel]")) {
        panel.hidden = panel.dataset.panel !== name;
      }
    }
    onChange(name);
  }

  // An event listener: "when this tab is clicked, run this function".
  // `tab.dataset.tab` reads the tab's data-tab="..." attribute from the HTML.
  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab.dataset.tab));
  }

  return { select };
}

// Segmented control: a row of buttons where exactly one is "pressed".
export function setupSegmented(group, onChange = () => {}) {
  const options = group.querySelectorAll(".segmented__option");

  function select(value) {
    for (const option of options) {
      option.setAttribute("aria-pressed", String(option.dataset.value === value));
    }
    onChange(value);
  }

  for (const option of options) {
    option.addEventListener("click", () => select(option.dataset.value));
  }

  return { select };
}

// True when the user is typing in a text field, so single-key shortcuts
// (like "/" for search) don't fire in the middle of typing.
export function isTypingInField(event) {
  const el = event.target;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable;
}
