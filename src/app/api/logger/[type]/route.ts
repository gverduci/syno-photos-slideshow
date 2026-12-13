import getLogger from "@/utils/logger";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

type requestParams = {
  params: Promise<{ type: string }>
}

export async function POST(request: NextRequest, props: requestParams) {
  const params = await props.params;
  const body = await request.json();
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const loggedMessage = messages
    .map((entry: { msg?: unknown }) => typeof entry?.msg === "string" ? entry.msg : undefined)
    .find((entry: string | undefined) => Boolean(entry));

  const message = loggedMessage
    || (params.type === "error"
      ? "Browser error without a message"
      : params.type === "warn"
        ? "Browser warning without a message"
        : `Browser ${params.type} log without a message`);

  const logger = getLogger();
  switch (params.type) {
    case "info":
      logger.info(message);
      break;
    case "error":
      logger.error(message);
      break;
    case "debug":
      logger.debug(message);
      break;
    case "warn":
      logger.warn(message);
      break;
    default:
      logger.info(message);
      break;
  }

  return NextResponse.json({ message: `Success ${params.type}!`});
}
