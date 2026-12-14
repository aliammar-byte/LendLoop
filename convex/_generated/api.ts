import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import { anyApi } from "convex/server";
import type * as automation from "../automation";
import type * as loans from "../loans";
import type * as tools from "../tools";
import type * as users from "../users";

const fullApi: ApiFromModules<{
  automation: typeof automation;
  loans: typeof loans;
  tools: typeof tools;
  users: typeof users;
}> = anyApi as any;

export const api: FilterApi<typeof fullApi, FunctionReference<any, "public">> = anyApi as any;
export const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">> = anyApi as any;
