import type { PrinterConnection } from "./fleet-manager.js";
import { decodeIp, getCamera } from "./camera-store.js";

/** Where to reach a printer's LAN-only services (FTPS on 990, chamber camera on 6000). */
export interface LanTarget {
  host: string;
  accessCode: string;
}

export interface LanTargetOverrides {
  ip?: string;
  accessCode?: string;
}

/**
 * Resolve the LAN address and access code of a printer.
 *
 * LAN-mode printers carry both in their config. Cloud-mode printers' configured host is
 * the cloud MQTT broker, so their LAN IP comes from live status (net.info) and their access
 * code from set_camera_access or, failing that, the cloud device list (stored at sync).
 *
 * @throws Error naming what is missing and how to supply it.
 */
export async function resolveLanTarget(
  conn: PrinterConnection,
  overrides: LanTargetOverrides = {},
): Promise<LanTarget> {
  const { config } = conn;
  const stored = getCamera(config.serialNumber);
  const isCloud = config.mode === "cloud";

  const host =
    overrides.ip ||
    (isCloud ? await liveLanIp(conn) : config.host) ||
    stored?.ip;
  if (!host) {
    throw new Error(
      `Could not determine ${config.name}'s LAN IP. Pass ip=..., or make sure the printer is online.`,
    );
  }

  const accessCode = overrides.accessCode || stored?.accessCode || config.accessCode;
  if (!accessCode) {
    throw new Error(
      `No LAN access code for ${config.name}. Run sync_cloud_printers, or set_camera_access ` +
        "with the 8-character code from the printer's WLAN settings.",
    );
  }
  return { host, accessCode };
}

async function liveLanIp(conn: PrinterConnection): Promise<string | undefined> {
  try {
    const status = await conn.mqtt.requestStatus();
    return decodeIp(status.net?.info?.[0]?.ip) || undefined;
  } catch (e: any) {
    console.error(`[lan-target] status request failed for ${conn.config.name}: ${e.message}`);
    return undefined;
  }
}
