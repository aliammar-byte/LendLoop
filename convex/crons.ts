import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily("native overdue reminders", { hourUTC: 8 }, internal.nativeAutomation.scanOverdue, {});

export default crons;
