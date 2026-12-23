/** Where each control lives: which ribbon tab, panel or tool form has to be open for it to be on screen. */
import type { ToolId } from '../state/store';

const RIBBON: [RegExp, string][] = [
  [/^tool-add-/, 'Build'], [/^tool-ref-/, 'Layout'],
  [/^(tool-(move|rotate|duplicate|align|between|linear-array|radial-array)|act-)/, 'Modify'],
  [/^tool-cut-/, 'Cut'], [/^(tool-(measure|measure-angle|section)|open-(register|checks|inventory))$/, 'Measure'],
  [/^(view|mode)-/, 'View'], [/^(file-saveas|file-duplicate|export-)/, 'Export'], [/^(set-|reset-workspace|open-(lumber|about|diagnostics))/, 'Settings'],
];
export const ribbonOf = (id: string): string | null => RIBBON.find(([re]) => re.test(id))?.[1] ?? null;

const FORM: [RegExp, (t: ToolId) => boolean][] = [
  [/^array-/, (t) => t === 'linear-array' || t === 'radial-array'], [/^cut-(end|at|miter|bevel|measured|apply)/, (t) => t === 'cut-cross'], [/^rip-/, (t) => t === 'cut-rip'],
  [/^notch-/, (t) => t === 'cut-notch'], [/^hole-/, (t) => t === 'cut-hole'], [/^cutref-/, (t) => t === 'cut-ref'], [/^bound-/, (t) => t === 'cut-boundary'], [/^split-/, (t) => t === 'cut-split'],
  [/^between-/, (t) => t === 'between'], [/^move-/, (t) => t === 'move'], [/^rot-/, (t) => t === 'rotate'], [/^dup-/, (t) => t === 'duplicate'], [/^(align|space)-/, (t) => t === 'align' || t === 'spacing'],
  [/^ref-(?!row)/, (t) => t.startsWith('ref-')], [/^add-/, (t) => t.startsWith('add-')], [/^measure-(pin|readout|distance)/, (t) => t === 'measure' || t === 'measure-angle'], [/^section-/, (t) => t === 'section'],
];
/** Does this control belong to a tool's form? Then: does it belong to THIS tool's? */
export const formOf = (id: string): ((t: ToolId) => boolean) | null => FORM.find(([re]) => re.test(id))?.[1] ?? null;
/** Fields that describe the selected piece. */
export const isPieceField = (id: string) => /^(prop-|op-\d|return-pattern)/.test(id);
export const inDetails = (id: string) => !!formOf(id) || isPieceField(id) || /^(arrayedit-|refedit-|project-name$|tool-done$)/.test(id);
export const inProjectPanel = (id: string) => /^(left-tab-|layer-|layers-|part-|parts-|asm-|ref-row-|pattern-row-)/.test(id);
