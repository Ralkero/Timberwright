import { useEffect, useRef } from 'react';
import { Viewport, viewportRef } from '../render/viewport';
import { useApp } from '../state/store';
import { LabelLayer, labelLayerRef, useLabels } from '../annotate';
import { useBlocker } from '../assist';
import { Plan2D } from './Plan2D';

export function ViewportHost({ webgl }: { webgl: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const pick = useApp((s) => s.pick);
  const preliminary = useApp((s) => s.project.preliminary);
  const empty = useApp((s) => Object.keys(s.project.components).length === 0 && Object.keys(s.project.references).length === 0);
  const tool = useApp((s) => s.tool);
  const canMove = !useBlocker(tool === 'move' ? 'move' : null); // the panel says what is missing
  const section = useApp((s) => s.section.enabled);
  useEffect(() => {
    if (!webgl || !host.current) return;
    const vp = new Viewport(host.current);
    viewportRef.current = vp;
    const labels = new LabelLayer(vp);
    labelLayerRef.current = labels;
    return () => { labels.dispose(); labelLayerRef.current = null; vp.dispose(); viewportRef.current = null; };
  }, [webgl]);
  const vp = () => viewportRef.current;
  const labelMode = useLabels((l) => l.mode);
  const labelsHidden = useLabels((l) => l.hidden);
  const labelsOn = labelMode !== 'off' && !labelsHidden;
  const toggleLabels = () => { const l = useLabels.getState(); if (l.mode === 'off') l.setMode('auto'); else l.setHidden(!l.hidden); };
  return (
    <div className="vp-host" ref={host} data-testid="viewport">
      {!webgl && <Plan2D />}
      {webgl && (
        <div className="vp-tools">
          <button type="button" title="Zoom in" aria-label="Zoom in" data-testid="vp-zoom-in" onClick={() => vp()?.zoom(1.25)}>+</button>
          <button type="button" title="Zoom out" aria-label="Zoom out" data-testid="vp-zoom-out" onClick={() => vp()?.zoom(0.8)}>−</button>
          <button type="button" title="Fit everything in view (F)" aria-label="Fit everything" data-testid="vp-fit" onClick={() => vp()?.fit()}>Fit</button>
          <button type="button" className="small-text" title={labelsOn ? 'Hide the name labels in the drawing (L)' : 'Show the name labels in the drawing (L)'} aria-label="Show labels in the drawing" aria-pressed={labelsOn} data-testid="vp-labels" onClick={toggleLabels}>Labels</button>
        </div>
      )}
      {!webgl && <div className="vp-note">Plan view only — this computer's browser could not start 3D graphics. Sizes, cuts, lists and saving all still work.</div>}
      {webgl && preliminary && !empty && <div className="vp-note" data-testid="prelim-note">Preliminary drawing for planning — not for construction, not an engineering or code review.</div>}
      {webgl && empty && tool === 'select' && <div className="vp-note">Empty project. Add lumber from the <b>Build</b> tab, draw layout lines from <b>Layout</b>, or open one of the <b>Examples</b>. Drag to turn the view, right-drag to slide it, wheel to zoom.</div>}
      {pick && <div className="vp-banner" data-testid="pick-banner"><span>{pick.prompt}</span><button type="button" onClick={() => { pick.onCancel?.(); useApp.getState().requestPick(null); }}>Finish (Esc)</button></div>}
      {!pick && tool === 'move' && canMove && <div className="vp-banner"><span>Drag a selected piece to move it</span></div>}
      {section && <div className="vp-note" style={{ top: 'auto', bottom: 8 }}>Section cut is on (view only)</div>}
    </div>
  );
}
