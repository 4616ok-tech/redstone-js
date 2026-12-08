/**
 * 단일 HTML 빌드용 Vite 플러그인.
 *
 * public/resources/ 의 모든 파일을 가상 모듈 `virtual:embedded-resources` 로 만들어
 * JS 번들 안에 넣습니다. (JSON/TMJ 는 객체 그대로, 이미지·소리는 data: URL)
 * enabled 가 false 이면 null 을 내보내서 일반 빌드에는 아무것도 들어가지 않습니다.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

const VIRTUAL_ID = "virtual:embedded-resources";
const RESOLVED_ID = "\0" + VIRTUAL_ID;

const JSON_EXTENSIONS = new Set([".json", ".tmj"]);
const MIME_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
};

const listFiles = (dir) => readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
});

/**
 * @param {{ enabled: boolean, resourcesDir: string, faviconPath: string }} options
 * @returns {import("vite").Plugin}
 */
export default function embedResources({ enabled, resourcesDir, faviconPath }) {
    return {
        name: "jewel-embed-resources",

        resolveId(id) {
            return id === VIRTUAL_ID ? RESOLVED_ID : null;
        },

        load(id) {
            if (id !== RESOLVED_ID) return null;
            if (!enabled) return "export default null;";

            const files = {};
            for (const file of listFiles(resourcesDir)) {
                const key = relative(resourcesDir, file).split(sep).join("/");
                const ext = extname(file).toLowerCase();
                if (JSON_EXTENSIONS.has(ext)) {
                    files[key] = { json: JSON.parse(readFileSync(file, "utf8")) };
                } else if (MIME_TYPES[ext]) {
                    files[key] = { url: `data:${MIME_TYPES[ext]};base64,${readFileSync(file).toString("base64")}` };
                } else {
                    this.warn(`단일 파일에 넣지 않음 (지원하지 않는 형식): ${key}`);
                    continue;
                }
                this.addWatchFile(file);
            }
            return `export default ${JSON.stringify(files)};`;
        },

        transformIndexHtml(html) {
            if (!enabled) return html;
            const favicon = readFileSync(faviconPath).toString("base64");
            return html.replace('href="favicon.png"', `href="data:image/png;base64,${favicon}"`);
        },
    };
}
