export const MAX_KIBANA_EXPORT_BYTES = 10 * 1024 * 1024;

export type Fields = Record<string, unknown>;
export const record = (value: unknown): Fields | undefined => (value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : undefined);
export const fields = (value: unknown): Fields => record(value) ?? {};
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function embedded(value: unknown): Fields {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return {};
  const decoded = record(typeof value === 'string' ? JSON.parse(value) : value);
  if (!decoded) throw new Error('Expected a saved object configuration');
  return decoded;
}

export type KibanaFileErrorCode = 'fileTooLarge' | 'badLine' | 'duplicate' | 'noDashboards' | 'legacyVersion';

export class KibanaFileError extends Error {
  constructor(public readonly code: KibanaFileErrorCode, public readonly detail?: string) {
    super(detail ? `${code} (${detail})` : code);
  }
}

export interface Reference {
  type: string;
  id: string;
  name: string;
}

export interface SavedObject {
  id: string;
  type: string;
  attributes: Fields;
  references: Reference[];
}

export interface KibanaPanel {
  id: string;
  type: string;
  title: string;
  grid: Fields;
  config: Fields;
  object?: SavedObject;
  missingReference?: Reference;
}

export interface KibanaDashboard {
  object: SavedObject;
  panels: KibanaPanel[];
  invalidLayout: boolean;
}

export interface KibanaView {
  id: string;
  name: string;
  dataView?: { name: string };
  index: string;
  timeField: string;
  missing: boolean;
  runtimeFields: Set<string>;
  fieldFormats?: Fields;
}

export interface KibanaExport {
  dashboards: KibanaDashboard[];
  views: KibanaView[];
}

export function panelTitle(panel: KibanaPanel): string {
  if (panel.title) return panel.title;
  const title = text(panel.object?.attributes.title);
  // Kibana supplies a translated suffix when an inline visualization is converted to Lens.
  const inlineLens = panel.object?.type === 'lens' && panel.object.attributes === panel.config.attributes;
  return (inlineLens ? title.replace(/\s*(?:（已转换）|\(converted\))\s*$/, '') : title) || panel.id;
}

const objectKey = (type: string, id: string) => `${type}\0${id}`;
export const directViewId = (index: string, timeField: string) => `index:${index}\0${timeField}`;

function references(value: unknown): Reference[] {
  return list(value)
    .map(fields)
    .flatMap((ref) => {
      const type = text(ref.type);
      const id = text(ref.id);
      const name = text(ref.name);
      return type && id && name ? [{ type, id, name }] : [];
    });
}

function normalizePanel(dashboard: SavedObject, raw: Fields, position: number, ids: Set<string>, objects: Map<string, SavedObject>): KibanaPanel {
  const config = embedded(raw.embeddableConfig);
  const grid = fields(raw.gridData);
  const sourceId = text(raw.panelIndex) || text(grid.i) || String(position + 1);
  let id = sourceId;
  while (ids.has(id)) id += '_';
  ids.add(id);
  const type = text(raw.type);
  const title = text(config.title) || text(raw.title);
  const prefix = `${sourceId}:`;
  const scopedRefs = dashboard.references.filter((ref) => ref.name.startsWith(prefix)).map((ref) => ({ ...ref, name: ref.name.slice(prefix.length) }));
  const refName = text(raw.panelRefName);
  const namedRef =
    scopedRefs.find((ref) => ref.name === 'savedObjectRef' || (refName && ref.name === refName)) ??
    (refName ? dashboard.references.find((ref) => ref.name === refName) : undefined);
  const savedId = text(config.savedObjectId) || text(raw.id);
  const savedType = type === 'discover_session' ? 'search' : type === 'legacy_vis' ? 'visualization' : type;
  const reference = namedRef ?? (savedId ? { type: savedType, id: savedId, name: '' } : undefined);

  if (reference) {
    const object = objects.get(objectKey(reference.type, reference.id));
    return { id, type, title, grid, config, object, missingReference: object ? undefined : reference };
  }

  const attrs = record(config.attributes) ?? (savedType === 'visualization' ? record(config.savedVis) : undefined);
  const object = attrs ? { id, type: savedType, attributes: attrs, references: [...scopedRefs, ...references(attrs.references), ...references(config.references)] } : undefined;
  return { id, type, title, grid, config, object };
}

function normalizeDashboard(object: SavedObject, objects: Map<string, SavedObject>): KibanaDashboard {
  try {
    const source = object.attributes.panelsJSON ?? object.attributes.panels;
    const serialized: unknown = typeof source === 'string' ? JSON.parse(source) : source;
    if (!Array.isArray(serialized)) return { object, panels: [], invalidLayout: true };
    const ids = new Set<string>();
    return {
      object,
      panels: serialized.map((panel, index) => {
        try {
          return normalizePanel(object, fields(panel), index, ids, objects);
        } catch {
          const id = `invalid-${index + 1}`;
          return { id, type: 'invalid', title: text(fields(panel).title), grid: {}, config: {} };
        }
      }),
      invalidLayout: false,
    };
  } catch {
    return { object, panels: [], invalidLayout: true };
  }
}

function collectViews(dashboards: KibanaDashboard[], objects: Map<string, SavedObject>): KibanaView[] {
  const views = new Map<string, KibanaView>();

  const addView = (id: string) => {
    if (!id || views.has(id)) return;
    const obj = objects.get(objectKey('index-pattern', id));
    const attrs = obj?.attributes ?? {};
    const name = text(attrs.name);
    let runtimeFields = new Set<string>();
    try {
      runtimeFields = new Set(Object.keys(embedded(attrs.runtimeFieldMap)));
      for (const field of list(typeof attrs.fields === 'string' ? JSON.parse(attrs.fields) : attrs.fields).map(fields)) {
        if (field.scripted === true && text(field.name)) runtimeFields.add(text(field.name));
      }
    } catch {
      // Malformed exported field metadata cannot supply additional fields.
    }
    let fieldFormats: Fields | undefined;
    try {
      fieldFormats = embedded(attrs.fieldFormatMap);
    } catch {
      // An invalid field formatter does not prevent the data view from being mapped.
    }
    views.set(id, {
      id,
      name: name || text(attrs.title) || id,
      dataView: { name },
      index: text(attrs.title),
      timeField: text(attrs.timeFieldName),
      missing: !obj,
      runtimeFields,
      ...(fieldFormats && Object.keys(fieldFormats).length ? { fieldFormats } : {}),
    });
  };
  const inspect = (obj: SavedObject) => {
    obj.references.filter((ref) => ref.type === 'index-pattern').forEach((ref) => addView(ref.id));
    try {
      if (obj.type === 'lens') {
        const states = fields(embedded(obj.attributes.state).datasourceStates);
        for (const layer of Object.values(fields(fields(states.formBased ?? states.indexpattern).layers)).map(fields)) {
          if (text(layer.indexPatternId)) addView(text(layer.indexPatternId));
        }
      }
      if (obj.type !== 'visualization') return;
      const vis = embedded(obj.attributes.visState);
      const params = fields(vis.params);
      const index = text(params.index_pattern);
      const timeField = text(params.time_field);
      if (vis.type === 'metrics' && params.use_kibana_indexes !== true && !params.index_pattern_ref_name && index) {
        const id = directViewId(index, timeField);
        views.set(id, { id, name: index, index, timeField, missing: false, runtimeFields: new Set() });
      }
    } catch {
      // The panel converter reports invalid visualization configurations.
    }
  };
  for (const dashboard of dashboards) {
    inspect(dashboard.object);
    for (const panel of dashboard.panels) {
      if (panel.object) inspect(panel.object);
    }
  }
  return [...views.values()];
}

export function parseKibanaExport(contents: string): KibanaExport {
  if (new Blob([contents]).size > MAX_KIBANA_EXPORT_BYTES) throw new KibanaFileError('fileTooLarge');
  const objects = new Map<string, SavedObject>();
  contents
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((line, index) => {
      if (!line.trim()) return;
      let entry: Fields;
      try {
        const parsed = record(JSON.parse(line));
        if (!parsed) throw new Error();
        entry = parsed;
      } catch {
        throw new KibanaFileError('badLine', String(index + 1));
      }
      if (!entry.type && ('exportedCount' in entry || 'missingRefCount' in entry)) return;
      const { id, type } = entry;
      const attrs = record(entry.attributes);
      if (typeof id !== 'string' || !id.trim() || typeof type !== 'string' || !type.trim() || !attrs) {
        throw new KibanaFileError('badLine', String(index + 1));
      }
      if (type === 'dashboard' && /^[0-7]\./.test(text(entry.coreMigrationVersion))) {
        throw new KibanaFileError('legacyVersion', text(entry.coreMigrationVersion));
      }
      const key = objectKey(type, id);
      if (objects.has(key)) throw new KibanaFileError('duplicate', `${type}/${id}`);
      objects.set(key, { type, id, attributes: attrs, references: references(entry.references) });
    });
  const dashboards = [...objects.values()].filter(({ type }) => type === 'dashboard').map((object) => normalizeDashboard(object, objects));
  if (!dashboards.length) throw new KibanaFileError('noDashboards');
  return { dashboards, views: collectViews(dashboards, objects) };
}
