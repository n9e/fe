import { sortPanelsByGridLayout, ajustPanels, processRepeats } from '../../Panels/utils';
import type { IVariable } from '../../Variables/types';
import type { DashboardReferenceConfig } from '../../Variables/utils/variableReferences';
import { renameVariableReferences } from '../../Variables/utils/variableReferences';

/** Apply the form edits and rename once, then rebuild the runtime from the rewritten definitions. */
export function prepareVariableRename<Config extends DashboardReferenceConfig>(config: Config, oldName: string, newName: string, variables: IVariable[]) {
  const definitions = variables.map(({ value, options, ...definition }) => definition);
  const { var: previousDefinitions, ...dashboard } = config;
  const { configs, changes } = renameVariableReferences({ ...dashboard, var: definitions }, oldName, newName);
  // Limit rewriting to configuration fields. Selected values and option labels can contain literal template syntax.
  const variablesWithOptions = configs.var.map((definition, index) => ({ ...variables[index], ...definition }));
  const panels = configs.panels ? processRepeats(sortPanelsByGridLayout(ajustPanels(configs.panels)), variablesWithOptions, { preserveRowState: false }) : undefined;
  return { configs, changes, variablesWithOptions, panels };
}
