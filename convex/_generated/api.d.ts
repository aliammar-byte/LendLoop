/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as automation from "../automation.js";
import type * as crons from "../crons.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_automationProvider from "../lib/automationProvider.js";
import type * as lib_availability from "../lib/availability.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_pagination from "../lib/pagination.js";
import type * as lib_signatures from "../lib/signatures.js";
import type * as lib_toolCatalog from "../lib/toolCatalog.js";
import type * as lib_validation from "../lib/validation.js";
import type * as loans from "../loans.js";
import type * as nativeAutomation from "../nativeAutomation.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  automation: typeof automation;
  crons: typeof crons;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/automationProvider": typeof lib_automationProvider;
  "lib/availability": typeof lib_availability;
  "lib/errors": typeof lib_errors;
  "lib/pagination": typeof lib_pagination;
  "lib/signatures": typeof lib_signatures;
  "lib/toolCatalog": typeof lib_toolCatalog;
  "lib/validation": typeof lib_validation;
  loans: typeof loans;
  nativeAutomation: typeof nativeAutomation;
  tools: typeof tools;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
