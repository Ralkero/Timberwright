import { labelLayerRef, useLabels } from './annotate';
import { useAssist } from './assist';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { evaluate, initKernel } from './core/geometry/solid';
import { toWorld } from './core/math';
import { execute } from './core/commands/commands';
import { serializeProject, parseProject } from './core/io/format';
import { buildInventory } from './core/report/inventory';
import { runChecks } from './core/validate/checks';
import { detectRenderer, viewportRef, webgl2Available } from './render/viewport';
import { autosaveNow, readAutosave, startAutosave } from './state/files';
import { useApp } from './state/store';
import { App } from './ui/App';
import { checkpointCount, recoveryNow, openWelcome, useTutor } from './tutorial';
import { LESSONS } from './tutorial/lessons';
import { startUpdateCheck, useUpdate } from './update/update';
import './styles.css';

const webgl = webgl2Available() && !new URLSearchParams(location.search).has('plan');
if (webgl) {
  const r = detectRenderer();
  // Software or very weak graphics start on the fastest preset; the user can change it in Settings.
  if (r.software || r.weak) useApp.setState({ graphics: 'performance' });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App webgl={webgl} /></StrictMode>);

initKernel(wasmUrl).then(
  () => useApp.setState({ kernelReady: true }),
  (e: unknown) => useApp.getState().toast('error', `The cutting engine could not start (${e instanceof Error ? e.message : String(e)}). Uncut lumber still works; cuts will not be shown.`),
);

void readAutosave().then((rec) => {
  const fresh = new URLSearchParams(location.search).has('fresh'); // used by automated tests: no recovery prompt, no welcome
  if (rec && !fresh) useApp.setState({ recovery: rec });
  else if (!fresh && !useTutor.getState().introDismissed) openWelcome();
});
startAutosave();
// Automated tests open the page with ?fresh and must stay off the network unless they ask for the check (?update).
{ const q = new URLSearchParams(location.search); if (!q.has('fresh') || q.has('update')) startUpdateCheck(q.has('update') ? 0 : 4000); }

// Hooks for the automated tests and the benchmark script. They expose only what the interface itself uses.
(window as unknown as Record<string, unknown>).__timberwright = { lessons: LESSONS, checkpointCount, recoveryNow, useAssist, useApp, useTutor, useLabels, useUpdate, labelLayerRef, viewportRef, autosaveNow, execute, evaluate, toWorld, serializeProject, parseProject, buildInventory, runChecks };
