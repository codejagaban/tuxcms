import { useState } from 'react';

// The width of the page editor's side panel, dragged by the editor and
// remembered between visits. Without a saved width the panel follows the
// screen (see Inspector).

const STORAGE_KEY = 'tuxcms.editorPanelWidth';
export const PANEL_MIN = 320;

/** The widest the panel may be: never so wide that the preview has no room. */
export const panelMax = () => Math.max(PANEL_MIN, Math.min(760, Math.round(window.innerWidth * 0.6)));

export const clampPanel = (value) => Math.round(Math.min(panelMax(), Math.max(PANEL_MIN, value)));

/** The saved width in pixels, or null to follow the screen, and a setter that saves. */
export function usePanelWidth() {
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return saved >= PANEL_MIN ? clampPanel(saved) : null;
    } catch {
      return null;
    }
  });

  const save = (next) => {
    setWidth(next);
    try {
      if (next === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // A private window may refuse; the width then lasts for this visit.
    }
  };

  return [width, save];
}
