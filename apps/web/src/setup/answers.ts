import type { Profile } from "../api";

export type Channel = Profile["channels"][number];
export const CHANNEL: Record<Channel, string> = { email: "Email", whatsapp: "WhatsApp", claude: "Claude" };
export const CHANNELS = Object.keys(CHANNEL) as Channel[];

export const FREQUENCIES: Record<Profile["frequency"], { label: string; short: string; hint: string }> = {
  "30m": { label: "every 30 minutes", short: "30 min", hint: "For roles that fill fast" },
  "1h": { label: "every hour", short: "Hour", hint: "Up to 24 checks a day" },
  "1d": { label: "every day", short: "Day", hint: "One summary at 08:00" },
  "1w": { label: "every week", short: "Week", hint: "One summary on Monday at 08:00" },
};

export const SETUPS = ["Any set-up", "Remote only", "Hybrid or remote", "On site"];
