import * as PIXI from "pixi.js";

/**
 * 타격 이펙트 + 데미지 숫자.
 * 엔진 원작 코드 game/RS_HitEffect.js, game/HitEffectManager.js 의 동작을 그대로 옮겼습니다.
 * - 맞은 자리(대상 기준 상대 위치)에 타격 애니메이션을 한 번 재생
 * - 숫자는 대상 위 40px 에서 시작해 HIT_INFO_TIME(82) 프레임 동안 1프레임에 1px 씩 올라감
 * - 처음 17프레임은 HitTextZoom 표대로 크게(280%) 나타났다가 100% 로 줄어듦
 * - 마지막 32프레임 동안 흐려짐
 * 원작 코드는 60fps 기준 프레임 단위이므로 경과 시간(초) × 60 으로 바꿔 씁니다.
 */
export const HIT_INFO_TIME = 82;

const HitTextZoom = [
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 100, 110, 120, 130, 140, 150,
    160, 170, 180, 190, 200, 210, 220, 230, 240, 250,
    260, 270, 280,
];

/**
 * @param {import("./Effects").default} effects
 * @param {{
 *   actor: { x: number, y: number }, dx?: number, dy?: number,
 *   effect?: string | null, damage?: number | null, color?: string, big?: boolean, small?: boolean,
 * }} options dx, dy: 대상 발 위치 기준 맞은 자리. color: effects.digits 이름 (white, yellow, red, green, fire, ice, lightning, poison, crack).
 *   big: 치명타·균열타 (×1.4), small: 지속 피해 (×0.8)
 */
export const addHitEffect = (effects, { actor, dx = 0, dy = 0, effect = "hit", damage = null, color = "white", big = false, small = false }) => {
    if (effect) effects.anim(effect, dx, dy, { follow: actor });
    if (damage == null) return;

    const str = String(Math.max(0, Math.round(damage)));
    const digitWidth = effects.digits?.width ?? 10;
    const container = new PIXI.Container();
    const sprites = [...str].map(ch => {
        const texture = effects.digitTexture(color, ch);
        const sprite = new PIXI.Sprite(texture || PIXI.Texture.EMPTY);
        container.addChild(sprite);
        return sprite;
    });

    let hitInfoTime = HIT_INFO_TIME;
    const place = () => {
        const time = Math.max(0, Math.min(HIT_INFO_TIME, Math.round(hitInfoTime)));
        const zoom = HitTextZoom[time] * (big ? 1.4 : small ? 0.8 : 1); // 치명타는 크게, 지속 피해는 작게
        const width = digitWidth * zoom / 100;
        let x = actor.x + dx - str.length * width / 2;
        const y = actor.y + dy - (40 + (HIT_INFO_TIME - hitInfoTime));
        for (const sprite of sprites) {
            sprite.position.set(Math.round(x), Math.round(y));
            sprite.scale.set(zoom / 100);
            x += width;
        }
        container.alpha = Math.min(1, hitInfoTime / 32);
    };
    place();
    // 테스트·디버그용 이름: "dmg:<색>[:big][:dot]"
    container.name = `dmg:${color}${big ? ":big" : ""}${small ? ":dot" : ""}`;

    effects.add({
        display: container,
        update: (dt) => {
            hitInfoTime -= dt * 60;
            if (hitInfoTime <= 0) return false;
            place();
            return true;
        },
    });
};
