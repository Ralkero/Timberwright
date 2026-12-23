import { Toggle } from '../ui/inputs';
import { APP_VERSION, useUpdate } from './update';

/** A strip under the top bar when a newer release exists. Never appears on its own for any other reason. */
export function UpdateNotice() {
  const u = useUpdate();
  const a = u.available;
  if (!a || u.status !== 'available' || u.dismissed === a.version) return null;
  return (
    <div className="update-bar" role="status" data-testid="update-notice">
      {u.started ? (<>
        <span><b>The new version is downloading.</b> It is saved in your <b>Downloads</b> folder as <b>{a.fileName}</b>. When it has finished: save your work, close this window, delete the old Timberwright file, and put the new one in its place. Then open the new one.</span>
        <button type="button" className="btn small" data-testid="update-later" onClick={u.dismiss}>Close this message</button>
      </>) : (<>
        <span><b>A newer Timberwright is ready</b> — version {a.version} (you have {APP_VERSION}). Your drawings are not affected.</span>
        <a className="btn primary small" data-testid="update-download" href={a.url} target="_blank" rel="noopener noreferrer" onClick={u.markStarted}>Download version {a.version}</a>
        <a className="update-link" data-testid="update-notes" href={a.page} target="_blank" rel="noopener noreferrer">What changed</a>
        <button type="button" className="btn small" data-testid="update-later" onClick={u.dismiss}>Not now</button>
      </>)}
    </div>
  );
}

/** Settings: switch the check on or off, check now, and see which version this is. */
export function UpdateSettings() {
  const u = useUpdate();
  const say: Record<string, string> = {
    idle: '', checking: 'Checking…', current: 'This is the latest version.', failed: 'Could not check just now. Timberwright works the same without it.',
    offline: 'This computer is offline. Nothing to check.', available: u.available ? `Version ${u.available.version} is available.` : '',
  };
  return (<>
    <Toggle id="set-update" on={u.enabled} onChange={u.setEnabled} title="When the computer is online, Timberwright asks GitHub once whether a newer version has been released. Nothing about you or your drawings is sent.">Tell me about new versions</Toggle>
    <button type="button" className="btn" data-testid="update-check" disabled={u.status === 'checking'} onClick={() => void u.check(true)}>Check now</button>
    <span className="update-status" data-testid="update-status" aria-live="polite">Version {APP_VERSION}. {say[u.status]}</span>
  </>);
}
