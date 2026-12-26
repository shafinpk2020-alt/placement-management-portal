'use strict';
/**
 * Express 4 catches errors thrown synchronously by a route handler, but not a
 * promise rejected by an `async` handler. Such a rejection used to be
 * unhandled, and Node exits on an unhandled rejection, so one bad request
 * could stop the whole portal.
 *
 * This forwards a rejected promise from any route handler or middleware to
 * `next(err)`, so it reaches the error handler in index.js like any other
 * error. Load it once, before the routes.
 */
const Layer = require('express/lib/router/layer');

if (!Layer.prototype.__asyncErrorsPatched) {
  Layer.prototype.handle_request = function handleRequest(req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return next(); // an error handler, not a request handler
    try {
      const result = fn(req, res, next);
      if (result && typeof result.then === 'function') {
        result.then(undefined, (err) => next(err || new Error('Request failed.')));
      }
    } catch (err) {
      next(err);
    }
  };
  Layer.prototype.__asyncErrorsPatched = true;
}
