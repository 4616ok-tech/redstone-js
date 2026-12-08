import * as PIXI from "pixi.js";
import embedded from "virtual:embedded-resources";

/**
 * 단일 HTML 빌드(yarn build:single)에서는 리소스가 JS 안에 들어 있습니다(embedded).
 * 이때는 실제로 존재하지 않는 가상 주소를 기준으로 경로를 계산하고, 파일은 embedded 에서 꺼냅니다.
 */
const EMBEDDED_BASE = "https://embedded.invalid/resources/";

/**
 * 리소스 위치.
 * - 기본값: 사이트와 같은 위치의 resources/ 폴더 (저장소의 public/resources/)
 * - 다른 서버에 올린 리소스를 쓰려면 빌드할 때 VITE_RESOURCE_BASE 환경 변수를 지정합니다.
 *   예) VITE_RESOURCE_BASE=https://cdn.example.com/jewel yarn build
 */
const RESOURCE_BASE = embedded
    ? EMBEDDED_BASE
    : `${(import.meta.env.VITE_RESOURCE_BASE || `${import.meta.env.BASE_URL}resources`).replace(/\/+$/, "")}/`;

/**
 * @param {string} path 상대 경로 또는 절대 URL
 * @param {string} [base] 기준 URL (생략하면 리소스 폴더)
 */
export const resolveUrl = (path, base = RESOURCE_BASE) => {
    return new URL(path, new URL(base, document.baseURI)).href;
};

/** 단일 HTML 빌드에 들어 있는 파일 찾기 */
const findEmbedded = (url) => {
    if (!embedded || !url.startsWith(EMBEDDED_BASE)) return null;
    const file = embedded[decodeURI(url.slice(EMBEDDED_BASE.length))];
    if (!file) throw new Error(`단일 파일 안에 리소스가 없습니다: ${url.slice(EMBEDDED_BASE.length)}`);
    return file;
};

/**
 * 모든 리소스는 manifest.json 을 거쳐서 불러옵니다.
 * 게임 코드는 파일 경로를 직접 알지 않고 manifest 의 이름(key)만 사용합니다.
 */
export default new class ResourceManager {
    /** @type {any} */
    manifest = null;
    /** @type {string} */
    manifestUrl = null;

    /** 단일 HTML 빌드인지 */
    get isEmbedded() {
        return !!embedded;
    }

    async loadManifest() {
        this.manifestUrl = resolveUrl("manifest.json");
        this.manifest = await this.loadJSON(this.manifestUrl);
        return this.manifest;
    }

    /**
     * manifest.json 기준의 상대 경로를 절대 URL로 바꿉니다.
     * @param {string} path
     */
    url(path) {
        return resolveUrl(path, this.manifestUrl);
    }

    async loadJSON(url) {
        const file = findEmbedded(url);
        if (file) return structuredClone(file.json);

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`${response.status} ${url}`);
        }
        return response.json();
    }

    /** 그림 파일의 실제 주소 (단일 HTML 빌드에서는 data: URL) */
    imageSrc(url) {
        return findEmbedded(url)?.url ?? url;
    }

    /**
     * @param {string} url
     * @returns {Promise<PIXI.Texture>}
     */
    loadTexture(url) {
        return PIXI.Assets.load(findEmbedded(url)?.url ?? url);
    }

    /**
     * TexturePacker 형식(JSON Hash)의 스프라이트시트.
     * 이미지 경로(meta.image)는 JSON 파일 위치 기준입니다.
     * @param {string} url
     * @returns {Promise<PIXI.Spritesheet>}
     */
    loadSpritesheet(url) {
        // 같은 시트를 다시 읽으면 PIXI 텍스처 캐시가 겹치므로 한 번만 만듦
        this.sheets ??= new Map();
        if (!this.sheets.has(url)) {
            const promise = this.parseSpritesheet(url);
            promise.catch(() => this.sheets.delete(url));
            this.sheets.set(url, promise);
        }
        return this.sheets.get(url);
    }

    async parseSpritesheet(url) {
        const data = await this.loadJSON(url);
        if (!data.meta?.image) {
            throw new Error(`스프라이트시트에 meta.image 가 없습니다: ${url}`);
        }
        const texture = await this.loadTexture(resolveUrl(data.meta.image, url));
        const sheet = new PIXI.Spritesheet(texture.baseTexture, data);
        await sheet.parse();
        return sheet;
    }
}
