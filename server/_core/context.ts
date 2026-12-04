import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { parse } from "cookie";
import { STAFF_COOKIE_NAME } from "@shared/const";
import { getStaffSessionUser } from "../db";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await getStaffSessionUser(parse(opts.req.headers.cookie || "")[STAFF_COOKIE_NAME]);
  } catch {
    user = null;
  }
  try {
    if (!user) user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    if (!user) user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
