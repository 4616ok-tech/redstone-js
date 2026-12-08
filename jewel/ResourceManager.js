import * as PIXI from "pixi.js";

/**
 * 리소스 위치.
 * - 기본값: 사이트와 같은 위치의 resources/ 폴더 (저장소의 public/resources/)
 * - 다른 서버에 올린 리소스를 쓰려면 빌드할 때 VITE_RESOURCE_BASE 환경 변수를 지정합니다.
 *   예) VITE_RESOURCE_BASE=https://cdn.example.com/jewel yarn build
 */
const RESOURCE_BASE = (import.meta.env.VITE_RESOURCE_BASE || `${import.meta.env.BASE_URL}resources`).replace(/\/+$/, "");

/**
 * @param {string} path 상대 경로 또는 절대 URL
 * @param {string} [base] 기준 URL (생략하면 리소스 폴더)
 */
export const resolveUrl = (path, base = `${RESOURCE_BASE}/`) => {
    return new URL(path, new URL(base, document.baseURI)).href;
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
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`${response.status} ${url}`);
        }
        return response.json();
    }

    /**
     * @param {string} url
     * @returns {Promise<PIXI.Texture>}
     */
    loadTexture(url) {
        return PIXI.Assets.load(url);
    }

    /**
     * TexturePacker 형식(JSON Hash)의 스프라이트시트
     * @param {string} url
     * @returns {Promise<PIXI.Spritesheet>}
     */
    loadSpritesheet(url) {
        return PIXI.Assets.load(url);
    }
}
