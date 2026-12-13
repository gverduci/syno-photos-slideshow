"use server"

import { LoginResponse } from "@/types/loginResponse";
import { getLoginUrl } from "@/utils/utils";
import { getConfig } from '@/utils/config';
import getLogger from '@/utils/logger';

export type SynologyLoginResponse = {
  data: {
    did: string, // "6789...",
    sid: string, // "1234...",
    synotoken: string // "adafagahah"
  },
  error: {
    code: number
  },
  success: boolean // true
}

const LOGIN_TIMEOUT_MS = 20000; // 20 seconds for NAS hard drive spin-up
const MAX_LOGIN_RETRIES = 2; // Up to 2 retries (total 3 attempts)
const RETRY_DELAY_MS = 1000;
const LOGIN_FAILURE_COOLDOWN_MS = 60 * 1000;

let inFlightLogin: Promise<LoginResponse> | null = null;
let loginFailureUntil = 0;

async function executeLoginAttempt(attempt: number, loginUrl: string): Promise<LoginResponse | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);
  try {
    const res = await fetch(loginUrl, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (res && res.ok) {
      const cookie = res.headers.get('Set-Cookie') || "";
      const resJson: SynologyLoginResponse = await res.json();
      if (resJson.success && resJson.data?.sid) {
        return {
          cookie,
          synotoken: resJson.data.synotoken || "",
          sid: resJson.data.sid,
        };
      } else {
        getLogger().error(
          `Synology login attempt ${attempt} returned error code: ${resJson.error?.code}`
        );
      }
    } else if (res) {
      getLogger().error(
        `Synology login attempt ${attempt} returned HTTP status ${res.status}`
      );
    }
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      getLogger().error(
        `Login request timeout after ${LOGIN_TIMEOUT_MS / 1000} seconds (attempt ${attempt})`
      );
    } else {
      getLogger().error(`Error during login (attempt ${attempt}): ${error}`);
    }
  }
  return null;
}

/**
 * Executes a direct Synology API Login with up to 2 retries and 20s timeout per attempt
 */
export async function performLogin(): Promise<LoginResponse> {
  const config = getConfig();
  const loginUrl = getLoginUrl(config);
  const totalAttempts = 1 + MAX_LOGIN_RETRIES;

  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    getLogger().info(`Attempting Synology login (attempt ${attempt}/${totalAttempts})`);
    const auth = await executeLoginAttempt(attempt, loginUrl);
    if (auth) {
      getLogger().info(`Synology login successful on attempt ${attempt}`);
      globalThis.auth = auth;
      loginFailureUntil = 0;
      return auth;
    }
    if (attempt < totalAttempts) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }

  getLogger().error(`All ${totalAttempts} Synology login attempts failed`);
  const failedAuth: LoginResponse = { cookie: "", synotoken: "", sid: "" };
  loginFailureUntil = Date.now() + LOGIN_FAILURE_COOLDOWN_MS;
  globalThis.auth = failedAuth;
  return failedAuth;
}

/**
 * Synology API Login with centralized session management and optional force-refresh
 * @param forceFresh if true, forces a new login to Synology and updates globalThis.auth
 */
export async function login(forceFresh: boolean = false): Promise<LoginResponse> {
  const now = Date.now();
  if (!forceFresh && globalThis.auth && globalThis.auth.sid) {
    return globalThis.auth;
  }

  if (inFlightLogin) {
    return inFlightLogin;
  }

  if (!forceFresh && now < loginFailureUntil) {
    const remainingCooldown = Math.ceil((loginFailureUntil - now) / 1000);
    getLogger().warn(`Login cooldown active. Please wait ${remainingCooldown} seconds.`);
    return globalThis.auth ?? { cookie: "", synotoken: "", sid: "" };
  }

  inFlightLogin = performLogin().finally(() => {
    inFlightLogin = null;
  });

  return inFlightLogin;
}

export default login;
