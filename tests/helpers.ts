import { execute, type Command, type CommandResult } from '../src/core/commands/commands';
import { emptyProject, type Project } from '../src/core/model/types';

/** Tiny scripting helper used by tests: runs commands through the public API and fails loudly. */
export class Builder {
  project: Project;
  last!: CommandResult;
  constructor(p: Project = emptyProject('Test')) { this.project = p; }
  run(cmd: Command): CommandResult {
    const r = execute(this.project, cmd);
    if (!r.report.ok) throw new Error(`Command ${cmd.type} failed: ${r.report.errors.join('; ')}`);
    this.project = r.project; this.last = r;
    return r;
  }
  /** Run and return the id of the first thing created. */
  add(cmd: Command): string {
    const r = this.run(cmd);
    const id = cmd.type === 'addComponent' || cmd.type === 'duplicate' || cmd.type === 'group' ? r.report.created[0] : r.report.createdRefs[0] ?? r.report.created[0];
    if (!id) throw new Error(`Command ${cmd.type} created nothing`);
    return id;
  }
  tryRun(cmd: Command): CommandResult { const r = execute(this.project, cmd); if (r.report.ok) this.project = r.project; this.last = r; return r; }
  c(id: string) { const c = this.project.components[id]; if (!c) throw new Error(`no component ${id}`); return c; }
}
