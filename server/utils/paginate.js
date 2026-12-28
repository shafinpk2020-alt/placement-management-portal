'use strict';
/**
 * Pages for long lists.
 *
 * A route opts in by calling readPage(req.query, sorts). Without ?page or
 * ?page_size it gets null and answers exactly as it always did, so older
 * callers keep working. With them, the answer gains a `paging` object:
 *
 *   ?page=2&page_size=25&sort=name&dir=desc
 *   paging: { page, page_size, pages, total, from, to, sort, dir }
 */
const PAGE_SIZES = [10, 25, 50, 100];
const DEFAULT_SIZE = 25;

function bad(message) {
  return Object.assign(new Error(message), { status: 400, expose: true });
}

/** `sorts` maps the names a caller may sort by to SQL written here, never by the caller. */
function readPage(query, sorts = {}) {
  if (query.page === undefined && query.page_size === undefined) return null;
  const page = query.page === undefined ? 1 : Number(query.page);
  if (typeof query.page === 'object' || !Number.isInteger(page) || page < 1 || page > 1e6) throw bad('The page must be a whole number from 1.');
  const size = query.page_size === undefined ? DEFAULT_SIZE : Number(query.page_size);
  if (typeof query.page_size === 'object' || !PAGE_SIZES.includes(size)) throw bad(`The page size must be one of ${PAGE_SIZES.join(', ')}.`);
  const sort = query.sort || null;
  if (sort && (typeof sort !== 'string' || !Object.hasOwn(sorts, sort))) throw bad('This list cannot be sorted that way.');
  if (query.dir !== undefined && !['asc', 'desc'].includes(query.dir)) throw bad('The order must be asc or desc.');
  return { page, size, sort, dir: query.dir === 'desc' ? 'desc' : 'asc' };
}

/** For the Events Center lists, which have always been paged: the same checks, with their own usual size. */
function readPageOr(query, sorts, usualSize) {
  const p = readPage({ ...query, page: query.page || 1, page_size: query.page_size || String(DEFAULT_SIZE) }, sorts);
  if (!query.page_size) p.size = usualSize;
  return p;
}

/** ORDER BY text. Missing values go last either way, and `tie` keeps equal rows in one order on every page. */
function orderBy(p, sorts, usual, tie) {
  if (!p?.sort) return usual;
  const x = sorts[p.sort];
  return `(${x}) IS NULL, (${x}) ${p.dir === 'desc' ? 'DESC' : 'ASC'}, ${tie || usual}`;
}

/** Page numbers for `total` rows. Past the end means the last page, for example after a row was removed. */
function paging(p, total) {
  const pages = Math.max(1, Math.ceil(total / p.size));
  const page = Math.min(pages, p.page);
  const offset = (page - 1) * p.size;
  return { limit: p.size, offset, info: { page, page_size: p.size, pages, total, from: total ? offset + 1 : 0, to: Math.min(total, offset + p.size), sort: p.sort, dir: p.sort ? p.dir : null } };
}

/** For lists that need JavaScript to filter them: cuts one page out of all the rows. */
function slicePage(p, rows) {
  const { limit, offset, info } = paging(p, rows.length);
  return { rows: rows.slice(offset, offset + limit), info };
}

module.exports = { PAGE_SIZES, DEFAULT_SIZE, readPage, readPageOr, orderBy, paging, slicePage };
