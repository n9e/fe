const COLLECT_TAG_PREFIX = '__collect__:';

export type CollectTemplateCate = 'snmp' | 'zabbix';

export function getCollectTemplateCate(value?: string): CollectTemplateCate | undefined {
  const cate = typeof value === 'string' ? value.toLowerCase() : undefined;
  return cate === 'snmp' || cate === 'zabbix' ? cate : undefined;
}

export function splitCollectTemplateTags(tags: string[] = []) {
  const normalTags: string[] = [];
  const templateNames: string[] = [];
  for (const tag of tags) {
    if (!tag.startsWith(COLLECT_TAG_PREFIX) || tag.length === COLLECT_TAG_PREFIX.length) {
      normalTags.push(tag);
      continue;
    }
    const name = tag.slice(COLLECT_TAG_PREFIX.length);
    try {
      templateNames.push(decodeURIComponent(name));
    } catch {
      // An invalid escape cannot identify a template.
      continue;
    }
  }
  return { normalTags, templateNames: Array.from(new Set(templateNames)) };
}

export function mergeCollectTemplateTags(tags: string[], templateName?: string) {
  return Array.from(new Set([...tags, ...(templateName ? [`${COLLECT_TAG_PREFIX}${encodeURIComponent(templateName)}`] : [])]));
}
