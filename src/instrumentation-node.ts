import metadata from '../package.json';
import getLogger from "@/utils/logger";
import { initConfig } from "@/utils/config";

const conf = initConfig();

const logger = getLogger(conf);

logger.info('registering instrumentation');
logger.info(` > syno-photos-slideshow is ready`);
const version = `${metadata.version}`;
logger.info(` > syno-photos-slideshow v.${version}`);
logger.debug(` > syno-photos-slideshow develop url: http://localhost:3000/`);
logger.debug(` > Configuration:`);
logger.debug(JSON.stringify(conf));

const CACHE_MAX_MEMORY_BYTES = 25 * 1024 * 1024;
const MEMORY_LOG_INTERVAL_MS = 5 * 60 * 1000;

if (process.env.NODE_ENV !== "test") {
  setInterval(() => {
    const memory = process.memoryUsage();

    logger.info({
      memory: {
        rssMb: Math.round(memory.rss / 1024 / 1024),
        heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
        externalMb: Math.round(memory.external / 1024 / 1024),
      },
      nextCache: {
        configuredMaxMb: Math.round(CACHE_MAX_MEMORY_BYTES / 1024 / 1024),
      },
    }, "Resource usage");
  }, MEMORY_LOG_INTERVAL_MS);
}
