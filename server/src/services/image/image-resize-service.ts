import { resize } from "imgkit";
import { existsSync, mkdirSync } from "fs";
import { Logger } from "@utils/logger";

const CACHE_DIR = "public/.thumbs";
const MAX_DIMENSION = 2048;
const MIN_DIMENSION = 16;

export class ImageResizeService {
    private logger = new Logger("ImageResizeService");

    constructor() {
        if (!existsSync(CACHE_DIR)) {
            mkdirSync(CACHE_DIR, { recursive: true });
        }
        this.logger.info("ImageResizeService initialized");
    }

    async getResizedImage(
        filename: string,
        width: number | null,
        height: number | null,
    ): Promise<{ buffer: Buffer; contentType: string } | null> {
        if (!width && !height) {
            return null;
        }

        if (width && (width < MIN_DIMENSION || width > MAX_DIMENSION)) {
            this.logger.warn("Invalid width requested", { width, filename });
            return null;
        }
        if (height && (height < MIN_DIMENSION || height > MAX_DIMENSION)) {
            this.logger.warn("Invalid height requested", { height, filename });
            return null;
        }

        const cacheKey = `${width ?? 0}x${height ?? 0}`;
        const cachePath = this.getCachePath(filename, cacheKey);
        const sourcePath = `public/images/${filename}`;

        const cacheFile = Bun.file(cachePath);
        if (await cacheFile.exists()) {
            this.logger.debug("Serving cached resize", { filename, cacheKey });
            return {
                buffer: Buffer.from(await cacheFile.arrayBuffer()),
                contentType: "image/webp",
            };
        }

        const sourceFile = Bun.file(sourcePath);
        if (!(await sourceFile.exists())) {
            this.logger.warn("Source image not found", { filename });
            return null;
        }

        this.logger.info("Generating resized image", {
            filename,
            width,
            height,
        });

        const sourceBuffer = Buffer.from(await sourceFile.arrayBuffer());

        const resized = await resize(sourceBuffer, {
            width: width ?? undefined,
            height: height ?? undefined,
        });

        const cacheDir = `${CACHE_DIR}/${cacheKey}`;
        if (!existsSync(cacheDir)) {
            mkdirSync(cacheDir, { recursive: true });
        }

        await Bun.write(cachePath, resized);
        this.logger.info("Cached resized image", {
            cachePath,
            size: resized.length,
        });

        return {
            buffer: resized,
            contentType: "image/webp",
        };
    }

    private getCachePath(filename: string, cacheKey: string): string {
        const baseName = filename.replace(/\.[^.]+$/, "");
        return `${CACHE_DIR}/${cacheKey}/${baseName}.webp`;
    }
}
