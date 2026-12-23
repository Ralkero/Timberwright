import { filesPractice } from '../practice';
import type { Lesson } from '../types';
import { U, all, info, panels, press, selectTool, tab, typeIn } from './kit';

const NAME = 'My practice job';
export const lesson10: Lesson = {
  id: 'saving', number: 10, title: 'Saving and managing projects', minutes: '5–7 min',
  blurb: 'Name and save a project, keep a copy, read the materials list, run the checks, and find help again.',
  setup: filesPractice,
  limits: ['Projects are files on this computer. Timberwright has no online storage and no sharing; copy the file yourself to back it up.', 'Opening a file is not practised here, because it needs a file chosen from your disk.', 'The checks look for drawing problems only. They are not a structural, span or building-code review.'],
  steps: [
    info('intro', 'One project, one file', 'A Timberwright project is a single file on this computer, ending in **.timberwright**. Nothing is sent anywhere. This lesson uses a throw-away practice project.', undefined, { place: 'center' }),
    { id: 'name', kind: 'property', title: 'Name the project', body: 'With nothing selected, Details shows the project itself.', action: `Type **${NAME}** in the **Name** box and press **Enter**.`, target: U('project-name'), place: 'left', require: all(panels, selectTool, (c) => { if (c.app.selection.length || c.app.selectedRef) { c.app.select([]); c.app.selectRef(null); } }),
      done: (c) => c.project.name.trim().toLowerCase() === NAME.toLowerCase(),
      wrong: (c) => (c.project.name !== c.base.project.name ? `The project is now called “${c.project.name}”. Any name is fine in your own work — for the lesson, type ${NAME}.` : null),
      showMe: async () => { await typeIn('project-name', NAME); } },
    info('unsaved', 'Saved or not?', 'The status line always says whether there are changes not yet saved. A dot after the name in the top bar means the same.', U('status-saved'), { place: 'top' }),
    { id: 'save', kind: 'project', title: 'Save', body: 'The first save asks where to put the file (or places it in your Downloads folder, depending on the browser). After that, Save writes to the same file.', action: 'Click **Save** and finish the save. You can delete the practice file afterwards.', target: U('file-save'), place: 'bottom',
      done: (c) => c.app.savedProject === c.project && c.clicked(/^(file-save|file-saveas|key:s)$/),
      wrong: (c) => (c.clicked('file-save') && c.app.savedProject !== c.project ? 'The save did not finish — perhaps the file window was cancelled. Click Save again, or Skip Step.' : null),
      hint: 'If a file window opens, choose a folder such as Documents and click Save.' },
    { id: 'copy', kind: 'project', title: 'Work on a copy', body: '**Duplicate project** turns what is on screen into a separate copy with its own name, leaving the saved file as it was. Use it before trying something you may not keep.', action: 'Click **Export → Duplicate project**.', target: [U('file-duplicate'), U('tab-export')], place: 'bottom',
      done: (c) => c.project.id !== c.base.project.id && / \(copy\)$/.test(c.project.name),
      showMe: async (c) => { if (c.app.ribbon !== 'Export') await press('tab-export'); await press('file-duplicate'); } },
    info('format', 'About the file', '**Save as…** writes the copy to its own file. Project files are plain text and small; keep dated copies of anything that matters. Older files open in newer versions of Timberwright.', U('file-saveas'), { place: 'bottom', require: tab('Export') }),
    info('recovery', 'If the power goes out', 'Every few seconds Timberwright keeps a safety copy of unsaved work inside the browser. If it closes unexpectedly, the next start offers to **restore** it. It is a safety net, not a substitute for Save. (Practice projects are never written there.)', U('status-saved'), { place: 'top' }),
    { id: 'inventory', kind: 'panel', title: 'The materials list', body: 'A count of every piece by size and length — the start of a lumber order.', action: 'Click **Measure → Materials list**.', target: [U('open-inventory'), U('tab-measure')], place: 'bottom',
      done: (c) => c.app.bottomTab === 'inventory', showMe: async (c) => { if (c.app.ribbon !== 'Measure') await press('tab-measure'); await press('open-inventory'); } },
    { id: 'pick', kind: 'select', title: 'From the list to the drawing', body: 'Each row in the piece list is a real piece.', action: 'Click any row in the list of pieces to select it in the drawing.', target: U('bottom-panel'), place: 'top', require: (c) => { if (c.app.bottomTab !== 'inventory') c.app.set({ bottomTab: 'inventory' }); if (c.app.selection.length) c.app.select([]); },
      done: (c) => c.app.selection.length >= 1 && c.clicked('inv-row'),
      showMe: async () => { const r = document.querySelector<HTMLElement>('[data-testid="inv-row"]'); r?.scrollIntoView({ block: 'center' }); r?.click(); } },
    { id: 'csv', kind: 'project', title: 'Take the list with you', body: 'The list can be saved as a file that any spreadsheet program opens, for pricing or printing.', action: 'Click **Export → Materials list (CSV)**.', target: [U('export-csv'), U('tab-export')], place: 'bottom',
      done: (c) => c.clicked('export-csv'), showMe: async (c) => { if (c.app.ribbon !== 'Export') await press('tab-export'); await press('export-csv'); } },
    { id: 'checks', kind: 'project', title: 'Check the drawing', body: 'The checks look for drawing problems: pieces passing through each other, cuts that failed, copies out of step with their pattern. They do **not** check strength, spans or code.', action: 'Click **Measure → Check the model**, then the **Check the model** button in the panel.', target: [U('checks-run'), U('open-checks'), U('tab-measure')], place: 'top',
      done: (c) => c.app.bottomTab === 'checks' && c.clicked('checks-run'),
      showMe: async (c) => { if (c.app.ribbon !== 'Measure') await press('tab-measure'); await press('open-checks'); await press('checks-run'); } },
    { id: 'new', kind: 'project', title: 'A new project', body: '**New** clears the bench. In your own work Timberwright asks first if there are unsaved changes.', action: 'Click **New**.', target: U('file-new'), place: 'bottom', require: (c) => { if (c.app.bottomTab !== 'none') c.app.set({ bottomTab: 'none' }); },
      done: (c) => c.pieces().length === 0 && c.project.id !== c.base.project.id, showMe: async () => { await press('file-new'); } },
    info('open', 'Opening a file', '**Open** shows the files on this computer; choose one ending in .timberwright. The three examples under **Examples** are always available too.', U('file-open'), { place: 'bottom' }),
    info('help', 'Getting help again', '**Help** has these lessons, your progress, and **What’s this?** — click it, then click any button to read what it does.', U('help-menu'), { place: 'bottom' }),
    info('done', 'Back to your own work', 'When you finish, the practice project is put away and your own project comes back exactly as you left it — unsaved changes, view and all.', undefined, { place: 'center' }),
  ],
};
