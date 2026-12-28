'use strict';
/**
 * Short ways to write the JSON Schemas sent to a provider, and the check that
 * its reply really has that shape. Providers promise the shape; this makes sure.
 */
const S = {
  text: { type: 'string' },
  int: { type: 'integer' },
  bool: { type: 'boolean' },
  oneOf: (...values) => ({ type: 'string', enum: values }),
  list: (items) => ({ type: 'array', items }),
  obj: (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
};

const MAX_TEXT = 6000;
const MAX_LIST = 40;

/** The value cut to the schema's shape, or undefined when it does not fit. */
function shaped(value, schema) {
  if (schema.type === 'string') {
    if (typeof value !== 'string') return undefined;
    const v = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, MAX_TEXT);
    return schema.enum && !schema.enum.includes(v) ? undefined : v;
  }
  if (schema.type === 'integer') return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
  if (schema.type === 'boolean') return typeof value === 'boolean' ? value : undefined;
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return undefined;
    const out = value.slice(0, MAX_LIST).map(v => shaped(v, schema.items));
    return out.includes(undefined) ? undefined : out;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out = {};
  for (const [key, inner] of Object.entries(schema.properties)) {
    out[key] = shaped(value[key], inner);
    if (out[key] === undefined) return undefined;
  }
  return out;
}

module.exports = { S, shaped };
