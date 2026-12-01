import _ from 'lodash';

// Only the search part of an SLS query uses double-quoted search literals.
// Do not apply its escaping to SQL after a pipe, or to another data source.
function isSlsQuotedValue(prefix: string): boolean {
  let quoted = false;
  for (let i = 0; i < prefix.length; i++) {
    if (prefix[i] === '\\') {
      i++;
    } else if (prefix[i] === '"') {
      quoted = !quoted;
    } else if (prefix[i] === '|' && !quoted) {
      return false;
    }
  }
  return quoted;
}

/** Interpolate field values once, encoding query parameters separately from URL structure. */
export default function replaceLinkVariables(link: string, values: object, reservedVariables: string[] = []): string {
  const replace = (template: string, slsSearch = false) =>
    template.replace(/\$\{([^}]+)\}|\$([\w.:-]+)/g, (match, bracedKey, bareKey, offset: number) => {
      const key = bracedKey ?? bareKey;
      if (reservedVariables.includes(key)) return match;
      const value = Object.prototype.hasOwnProperty.call(values, key) ? values[key] : _.get(values, key.split('.'));
      const text = String(value);
      return slsSearch && isSlsQuotedValue(template.slice(0, offset)) ? text.replace(/\\/g, '\\\\').replace(/"/g, '\\"') : text;
    });

  const hashIndex = link.indexOf('#');
  const fragment = hashIndex === -1 ? '' : link.slice(hashIndex);
  const url = hashIndex === -1 ? link : link.slice(0, hashIndex);
  const queryIndex = url.indexOf('?');
  if (queryIndex === -1) return replace(link);

  const path = url.slice(0, queryIndex);
  const search = url.slice(queryIndex + 1);
  const params = new URLSearchParams(search);
  const slsSearch = /\/log\/explorer\/?$/.test(path) && params.get('data_source_name') === 'aliyun-sls' && params.get('mode') !== 'sql' && params.get('power_sql') !== 'true';
  const replacedSearch = search
    .split('&')
    .map((param) => {
      const separator = param.indexOf('=');
      if (separator === -1) return param;
      const name = param.slice(0, separator);
      const value = new URLSearchParams(param).get(decodeURIComponent(name));
      if (value === null || !/\$\{[^}]+\}|\$[\w.:-]+/.test(value)) return param;
      // Decode the template before interpolation, then encode the result exactly once.
      // Values containing &, #, +, %, or another $variable remain literal field data.
      return `${name}=${encodeURIComponent(replace(value, slsSearch && name === 'query'))}`;
    })
    .join('&');

  return `${replace(path)}?${replacedSearch}${replace(fragment)}`;
}
