/**
 * Tiled 맵 에디터(https://www.mapeditor.org)의 JSON 맵(.tmj) 읽기.
 *
 * 지원하는 범위 (docs/RESOURCES.md 에도 정리되어 있음)
 * - 직교(orthogonal) 맵, 고정 크기(infinite 아님)
 * - 맵에 포함된(Embedded) 타일셋, 이미지 한 장짜리 타일셋
 * - 타일 레이어 데이터 형식: CSV (JSON 안에서는 숫자 배열)
 * - 그룹 레이어 안의 레이어도 읽음
 * - 타일 뒤집기/회전 플래그는 무시
 */

const GID_MASK = 0x0fffffff; // 상위 4비트는 뒤집기/회전 플래그

const toProps = (list) => {
    const props = {};
    (list || []).forEach(p => { props[p.name] = p.value; });
    return props;
};

/**
 * @typedef {{ firstgid: number, name: string, image: string, tileWidth: number, tileHeight: number,
 *   columns: number, tileCount: number, margin: number, spacing: number, tileProps: Record<number, any> }} Tileset
 * @typedef {{ name: string, visible: boolean, opacity: number, collision: boolean, data: Uint32Array }} TileLayer
 * @typedef {{ kind: string, name: string, x: number, y: number, properties: Record<string, any> }} MapObject
 */

/**
 * @param {any} json .tmj 파일 내용
 * @param {string} mapUrl 맵 파일의 URL (타일셋 이미지 경로의 기준)
 */
export function parseTiledMap(json, mapUrl) {
    if (json.infinite) {
        throw new Error("무한(infinite) 맵은 지원하지 않습니다. Tiled의 맵 속성에서 Infinite를 꺼 주세요.");
    }
    if (json.orientation !== "orthogonal") {
        throw new Error(`"${json.orientation}" 방향 맵은 지원하지 않습니다. orthogonal 맵만 지원합니다.`);
    }

    const map = {
        width: json.width,
        height: json.height,
        tileWidth: json.tilewidth,
        tileHeight: json.tileheight,
        properties: toProps(json.properties),
        /** @type {Tileset[]} */
        tilesets: [],
        /** @type {TileLayer[]} */
        tileLayers: [],
        /** @type {MapObject[]} */
        objects: [],
        /** @type {MapObject | null} */
        spawn: null,
        spawns: {},
    };

    for (const ts of json.tilesets || []) {
        if (ts.source) {
            throw new Error(`외부 타일셋(${ts.source})은 지원하지 않습니다. Tiled에서 타일셋을 맵에 포함(Embed)해 주세요.`);
        }
        if (!ts.image) {
            throw new Error(`타일셋 "${ts.name}": 이미지 한 장으로 된 타일셋만 지원합니다.`);
        }
        const tileProps = {};
        (ts.tiles || []).forEach(t => { tileProps[t.id] = toProps(t.properties); });

        map.tilesets.push({
            firstgid: ts.firstgid,
            name: ts.name,
            image: new URL(ts.image, mapUrl).href,
            tileWidth: ts.tilewidth,
            tileHeight: ts.tileheight,
            columns: ts.columns,
            tileCount: ts.tilecount,
            margin: ts.margin || 0,
            spacing: ts.spacing || 0,
            tileProps,
        });
    }
    map.tilesets.sort((a, b) => a.firstgid - b.firstgid);

    const readLayers = (layers) => {
        for (const layer of layers || []) {
            if (layer.type === "group") {
                readLayers(layer.layers);
                continue;
            }
            const props = toProps(layer.properties);

            if (layer.type === "tilelayer") {
                if (layer.encoding && layer.encoding !== "csv") {
                    throw new Error(`레이어 "${layer.name}": 타일 레이어 형식을 CSV로 저장해 주세요 (현재: ${layer.encoding}).`);
                }
                if (layer.width !== map.width || layer.height !== map.height) {
                    throw new Error(`레이어 "${layer.name}": 레이어 크기가 맵 크기와 다릅니다.`);
                }
                map.tileLayers.push({
                    name: layer.name,
                    visible: layer.visible !== false,
                    opacity: layer.opacity ?? 1,
                    collision: props.collision === true,
                    data: Uint32Array.from(layer.data, gid => gid & GID_MASK),
                });
            }
            else if (layer.type === "objectgroup") {
                for (const obj of layer.objects || []) {
                    const object = {
                        kind: obj.type || obj.class || obj.name,
                        name: obj.name,
                        x: obj.x,
                        y: obj.y,
                        properties: toProps(obj.properties),
                    };
                    if (object.kind === "spawn") {
                        // 이름 있는 도착 지점 (포탈로 들어올 때). 이름이 default 이거나 첫 번째가 기본
                        map.spawns[object.name || "default"] = object;
                        if (!map.spawn || object.name === "default") map.spawn = object;
                    } else {
                        map.objects.push(object);
                    }
                }
            }
        }
    };
    readLayers(json.layers);

    return map;
}

/**
 * @param {{ tilesets: Tileset[] }} map
 * @param {number} gid
 * @returns {Tileset | null}
 */
export function findTileset(map, gid) {
    let found = null;
    for (const ts of map.tilesets) {
        if (ts.firstgid <= gid) found = ts;
        else break;
    }
    return found;
}
